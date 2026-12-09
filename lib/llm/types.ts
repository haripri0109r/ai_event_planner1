import type {
  DevilsAdvocateOutput,
  MastermindOutput,
  NormalizedInput,
  WorkhorsePlan,
} from "@/lib/schemas/plan";
import type { Finding } from "@/lib/validators/types";

export type AgentName = "mastermind" | "workhorse" | "devils_advocate";

/** Structured context the demo client reads directly. Real providers only see the text. */
export interface AgentContext {
  input: NormalizedInput;
  mastermind?: MastermindOutput;
  draft?: WorkhorsePlan;
  findings?: Finding[];
  kind: "initial" | "correction" | "review";
}

export interface LLMRequest {
  agent: AgentName;
  system: string;
  user: string;
  context: AgentContext;
}

/** Provider-agnostic interface. Implementations return raw text; callers parse and validate. */
export interface LLMClient {
  readonly mode: "ai" | "demo";
  generate(request: LLMRequest, signal?: AbortSignal): Promise<string>;
}

export class LLMError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean
  ) {
    super(message);
    this.name = "LLMError";
  }
}

export type { DevilsAdvocateOutput };
