import { WorkhorsePlanSchema, type Issue, type MastermindOutput, type NormalizedInput, type WorkhorsePlan } from "@/lib/schemas/plan";
import { getApplicableEssentials, getBudgetBenchmark, getScheduleTemplate } from "@/lib/tools/catalog";
import type { LLMClient } from "@/lib/llm/types";
import type { Finding } from "@/lib/validators/types";
import { callAgent, userInputBlock } from "./shared";
import { WORKHORSE_SYSTEM_PROMPT } from "./prompts";

export interface WorkhorseOptions {
  /** The previous plan and the issues to fix. Present only for corrections. */
  correction?: { previous: WorkhorsePlan; issues: Issue[] };
}

/** Agent 2: produces the schedule, budget split, and checklist, or corrects a prior draft. */
export function runWorkhorse(
  client: LLMClient,
  input: NormalizedInput,
  mastermind: MastermindOutput,
  options: WorkhorseOptions = {}
): Promise<WorkhorsePlan> {
  const reference = {
    budget_benchmark_percent: getBudgetBenchmark(input),
    schedule_template: getScheduleTemplate(input),
    required_essentials: getApplicableEssentials(input).map((e) => e.label),
  };

  const parts = [
    "Assigned tasks from Mastermind:",
    JSON.stringify(mastermind.tasks),
    "Planning reference (starting points, not quotes):",
    JSON.stringify(reference),
    "Event:",
    userInputBlock(input),
  ];

  let kind: "initial" | "correction" = "initial";
  const findings: Finding[] = [];
  if (options.correction) {
    kind = "correction";
    const list = options.correction.issues
      .map((i, idx) => `${idx + 1}. [${i.severity}] ${i.description} Fix: ${i.fix_instruction}`)
      .join("\n");
    parts.push(
      "Your previous plan:",
      JSON.stringify(options.correction.previous),
      `Fix every numbered issue below and return the complete corrected plan:\n${list}`
    );
    for (const issue of options.correction.issues) {
      findings.push({ severity: issue.severity, category: issue.category, description: issue.description, fix_instruction: issue.fix_instruction });
    }
  }

  return callAgent(
    client,
    {
      agent: "workhorse",
      system: WORKHORSE_SYSTEM_PROMPT,
      user: parts.join("\n\n"),
      context: { input, mastermind, draft: options.correction?.previous, findings, kind },
    },
    WorkhorsePlanSchema
  );
}
