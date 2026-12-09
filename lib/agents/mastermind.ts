import { MastermindOutputSchema, type MastermindOutput, type NormalizedInput } from "@/lib/schemas/plan";
import type { LLMClient } from "@/lib/llm/types";
import { callAgent, userInputBlock } from "./shared";
import { MASTERMIND_SYSTEM_PROMPT } from "./prompts";

/** Agent 1: decomposes the event into 8 to 15 assigned tasks. */
export function runMastermind(client: LLMClient, input: NormalizedInput): Promise<MastermindOutput> {
  return callAgent(
    client,
    {
      agent: "mastermind",
      system: MASTERMIND_SYSTEM_PROMPT,
      user: `Break this event into tasks.\n${userInputBlock(input)}`,
      context: { input, kind: "initial" },
    },
    MastermindOutputSchema
  );
}
