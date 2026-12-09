import {
  DevilsAdvocateOutputSchema,
  type DevilsAdvocateOutput,
  type NormalizedInput,
  type WorkhorsePlan,
} from "@/lib/schemas/plan";
import type { LLMClient } from "@/lib/llm/types";
import type { Finding } from "@/lib/validators/types";
import { callAgent, userInputBlock } from "./shared";
import { DEVILS_ADVOCATE_SYSTEM_PROMPT } from "./prompts";

/** Agent 3: audits the actual plan. Deterministic findings are passed in as confirmed facts. */
export function runDevilsAdvocate(
  client: LLMClient,
  input: NormalizedInput,
  plan: WorkhorsePlan,
  findings: Finding[]
): Promise<DevilsAdvocateOutput> {
  const confirmed =
    findings.length === 0
      ? "None. The deterministic validators found no problems."
      : findings.map((f, idx) => `${idx + 1}. [${f.severity}] ${f.description}`).join("\n");

  return callAgent(
    client,
    {
      agent: "devils_advocate",
      system: DEVILS_ADVOCATE_SYSTEM_PROMPT,
      user: [
        "Deterministic validator findings:",
        confirmed,
        "Event:",
        userInputBlock(input),
        "<plan_under_review>",
        JSON.stringify(plan),
        "</plan_under_review>",
      ].join("\n"),
      context: { input, draft: plan, findings, kind: "review" },
    },
    DevilsAdvocateOutputSchema
  );
}
