import {
  PlanResponseSchema,
  normalizeInput,
  type Issue,
  type NormalizedInput,
  type PlanInput,
  type PlanResponse,
  type Risk,
  type ReviewIteration,
  type WorkhorsePlan,
} from "@/lib/schemas/plan";
import type { LLMClient } from "@/lib/llm/types";
import { normalizeBudget } from "@/lib/validators/budget";
import { validatePlan } from "@/lib/validators/plan";
import type { Finding } from "@/lib/validators/types";
import type { DevilsAdvocateOutput } from "@/lib/schemas/plan";
import { runDevilsAdvocate } from "./devils-advocate";
import { runMastermind } from "./mastermind";
import { runWorkhorse } from "./workhorse";

/** Hard cap on Devil's Advocate reviews. Workhorse gets at most MAX - 1 corrections. */
export const MAX_REVIEW_ROUNDS = 3;

export interface OrchestratorOptions {
  mode: "ai" | "demo";
  now?: Date;
}

interface PlanState {
  plan: WorkhorsePlan;
  corrections: string[];
}

/**
 * Applies deterministic corrections (arithmetic only) to a Workhorse draft.
 * Returns the corrected plan and a human-readable log of what changed.
 */
function applyDeterministicCorrections(plan: WorkhorsePlan, input: NormalizedInput): PlanState {
  const { lines, corrections } = normalizeBudget(plan.budget_split, input.budget);
  return { plan: { ...plan, budget_split: lines }, corrections };
}

function toIssues(round: number, findings: Finding[], advocateIssues: DevilsAdvocateOutput["issues"]): Issue[] {
  const fromValidators: Issue[] = findings.map((f, idx) => ({
    id: `R${round}-D${idx + 1}`,
    source: "deterministic",
    severity: f.severity,
    category: f.category,
    description: f.description,
    fix_instruction: f.fix_instruction,
  }));
  const fromAdvocate: Issue[] = advocateIssues.map((i, idx) => ({
    id: `R${round}-A${idx + 1}`,
    source: "devils_advocate",
    severity: i.severity,
    category: i.category,
    description: i.description,
    fix_instruction: i.fix_instruction,
  }));
  return [...fromValidators, ...fromAdvocate];
}

/** Splits round issues into the two lists the UI shows separately. */
function splitIteration(
  round: number,
  verdict: "PASS" | "FIX",
  issues: Issue[],
  corrections: string[]
): ReviewIteration {
  return {
    round,
    reviewer_verdict: verdict,
    validator_issues: issues.filter((i) => i.source === "deterministic").map((i) => i.description),
    issues_found: issues.filter((i) => i.source === "devils_advocate"),
    corrections_applied: corrections,
  };
}

/**
 * Runs Mastermind → Workhorse → deterministic validation → Devil's Advocate,
 * with a capped correction loop. Deterministic checks run before every review
 * and always decide the outcome. The AI can add issues, but it cannot clear
 * a deterministic one.
 */
export async function orchestrateEventPlan(
  client: LLMClient,
  rawInput: PlanInput,
  options: OrchestratorOptions
): Promise<PlanResponse> {
  const input = normalizeInput(rawInput);
  const agentsExecuted: string[] = [];
  const iterations: ReviewIteration[] = [];
  const warnings: string[] = [];
  let correctionsCount = 0;

  const mastermind = await runMastermind(client, input);
  agentsExecuted.push("mastermind");

  const draft = await runWorkhorse(client, input, mastermind);
  agentsExecuted.push("workhorse");

  let state = applyDeterministicCorrections(draft, input);
  let pendingCorrections = state.corrections;
  correctionsCount += pendingCorrections.length;

  let finalVerdict: "PASS" | "FIX" = "FIX";
  let risks: Risk[] = [];
  let lastIssues: Issue[] = [];

  for (let round = 1; round <= MAX_REVIEW_ROUNDS; round++) {
    const findings = validatePlan(state.plan, input);
    const review = await runDevilsAdvocate(client, input, state.plan, findings);
    agentsExecuted.push("devils_advocate");
    risks = review.risks;

    const issues = toIssues(round, findings, review.issues);
    lastIssues = issues;
    const blocking = issues.some((i) => i.severity !== "low");

    if (!blocking) {
      iterations.push(splitIteration(round, "PASS", issues, pendingCorrections));
      pendingCorrections = [];
      finalVerdict = "PASS";
      break;
    }

    if (round === MAX_REVIEW_ROUNDS) {
      iterations.push(splitIteration(round, "FIX", issues, pendingCorrections));
      pendingCorrections = [];
      finalVerdict = "FIX";
      break;
    }

    // Send the issues back to Workhorse, then re-run deterministic corrections.
    const revised = await runWorkhorse(client, input, mastermind, {
      correction: { previous: state.plan, issues: issues.filter((i) => i.severity !== "low") },
    });
    agentsExecuted.push("workhorse");
    state = applyDeterministicCorrections(revised, input);

    const applied = [
      `Workhorse revised the plan to resolve ${issues.filter((i) => i.severity !== "low").length} issue(s).`,
      ...state.corrections,
    ];
    correctionsCount += applied.length;
    iterations.push(splitIteration(round, "FIX", issues, [...pendingCorrections, ...applied]));
    pendingCorrections = [];
  }

  if (finalVerdict === "FIX") {
    warnings.push(
      `Not fully resolved after ${MAX_REVIEW_ROUNDS} review rounds. Review the remaining issues before using this plan.`
    );
  }
  for (const issue of lastIssues) {
    if (issue.severity === "low") warnings.push(issue.description);
  }

  const response: PlanResponse = {
    input: {
      eventType: input.eventType,
      customEventName: input.customEventName,
      date: input.date,
      budget: input.budget,
      guests: input.guests,
      venue: input.venue,
      startTime: input.startTime,
      durationHours: input.durationHours,
    },
    mastermind,
    plan: state.plan,
    audit: { final_verdict: finalVerdict, iterations, risks },
    metadata: {
      mode: options.mode,
      iterations_count: iterations.length,
      corrections_count: correctionsCount,
      warnings,
      generated_at: (options.now ?? new Date()).toISOString(),
      agents_executed: agentsExecuted,
    },
  };

  // Final contract check. Anything that fails here is a server bug, not user input.
  return PlanResponseSchema.parse(response);
}
