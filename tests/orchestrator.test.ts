import { describe, expect, it } from "vitest";
import { DemoLLMClient } from "@/lib/llm/demo";
import type { LLMClient, LLMRequest } from "@/lib/llm/types";
import { MAX_REVIEW_ROUNDS, orchestrateEventPlan } from "@/lib/agents/orchestrator";
import { BUDGET_CATEGORIES } from "@/lib/schemas/plan";
import { PlanResponseSchema } from "@/lib/schemas/plan";
import { collegeFest } from "./helpers";

describe("orchestrator (demo client)", () => {
  it("runs the full pipeline, fixes the clash, and returns a validated plan", async () => {
    const response = await orchestrateEventPlan(new DemoLLMClient(), collegeFest, { mode: "demo" });

    expect(PlanResponseSchema.safeParse(response).success).toBe(true);
    expect(response.metadata.mode).toBe("demo");
    expect(response.audit.final_verdict).toBe("PASS");
    // Round 1 flags the scheduled clash, the Workhorse correction fixes it, round 2 passes.
    expect(response.audit.iterations.length).toBe(2);
    expect(response.audit.iterations[0]!.validator_issues.some((v) => v.includes("Clash"))).toBe(true);
    expect(response.metadata.corrections_count).toBeGreaterThan(0);
  });

  it("budget totals exactly the requested amount and includes all seven categories", async () => {
    const response = await orchestrateEventPlan(new DemoLLMClient(), collegeFest, { mode: "demo" });
    const total = response.plan.budget_split.reduce((sum, l) => sum + l.amount, 0);
    expect(total).toBe(collegeFest.budget);
    expect(response.plan.budget_split.map((l) => l.category)).toEqual([...BUDGET_CATEGORIES]);
  });

  it("produces 8 to 15 tasks from Mastermind", async () => {
    const response = await orchestrateEventPlan(new DemoLLMClient(), collegeFest, { mode: "demo" });
    expect(response.mastermind.tasks.length).toBeGreaterThanOrEqual(8);
    expect(response.mastermind.tasks.length).toBeLessThanOrEqual(15);
  });
});

/** Wraps the demo client but forces Devil's Advocate to FIX every time. */
function alwaysFixClient(): LLMClient & { counts: Record<string, number> } {
  const demo = new DemoLLMClient();
  const counts: Record<string, number> = {};
  return {
    mode: "demo",
    counts,
    async generate(request: LLMRequest) {
      counts[request.agent] = (counts[request.agent] ?? 0) + 1;
      if (request.agent === "devils_advocate") {
        return JSON.stringify({
          verdict: "FIX",
          issues: [
            { id: "I1", severity: "high", category: "risk", description: "Stubborn reviewer objection.", fix_instruction: "Try again." },
          ],
          risks: [{ risk: "Weather", mitigation: "Canopy" }, { risk: "Power", mitigation: "Generator" }],
        });
      }
      return demo.generate(request);
    },
  };
}

describe("orchestrator loop cap", () => {
  it("stops at the review cap and returns warnings when issues remain", async () => {
    const client = alwaysFixClient();
    const response = await orchestrateEventPlan(client, collegeFest, { mode: "demo" });

    expect(MAX_REVIEW_ROUNDS).toBe(3);
    expect(client.counts.devils_advocate).toBe(3);
    // One initial draft plus two corrections (none after the final review).
    expect(client.counts.workhorse).toBe(3);
    expect(response.audit.final_verdict).toBe("FIX");
    expect(response.audit.iterations.length).toBe(3);
    expect(response.metadata.warnings.some((w) => w.includes("review rounds"))).toBe(true);
  });
});
