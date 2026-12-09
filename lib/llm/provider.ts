import { DemoLLMClient } from "./demo";
import { GeminiLLMClient } from "./gemini";
import { GroqLLMClient } from "./groq";
import { LLMError, type LLMClient, type LLMRequest } from "./types";

export type ProviderName = "groq" | "gemini" | "demo";

interface ProviderEntry {
  name: ProviderName;
  client: LLMClient;
}

function classifyError(error: unknown): string {
  if (error instanceof LLMError) {
    return error.retryable ? "retryable_llm_error" : "non_retryable_llm_error";
  }
  if (error instanceof Error) {
    return error.name || "error";
  }
  return "unknown_error";
}

/**
 * Tries configured LLM providers in order (Groq -> Gemini -> Demo) and tracks
 * which provider actually produced the response so callers never report demo
 * output as AI output.
 */
export class FailoverLLMClient implements LLMClient {
  readonly mode: "ai" | "demo";
  lastProvider: ProviderName | null = null;
  private readonly failedProviders = new Set<ProviderName>();

  constructor(private readonly providers: ProviderEntry[]) {
    const hasRealProvider = providers.some((p) => p.name !== "demo");
    this.mode = hasRealProvider ? "ai" : "demo";
  }

  async generate(request: LLMRequest, signal?: AbortSignal): Promise<string> {
    for (const entry of this.providers) {
      if (this.failedProviders.has(entry.name)) {
        continue;
      }
      try {
        const text = await entry.client.generate(request, signal);
        this.lastProvider = entry.name;
        return text;
      } catch (error: unknown) {
        this.failedProviders.add(entry.name);
        const category = classifyError(error);
        console.warn(
          `[LLM failover] Provider "${entry.name}" failed (${category}); skipping for remainder of request.`
        );
      }
    }

    throw new LLMError(
      "All AI providers are unavailable. Please try again.",
      true
    );
  }
}

export function getLLMClient(): FailoverLLMClient {
  const providers: ProviderEntry[] = [];

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    providers.push({
      name: "groq",
      client: new GroqLLMClient(groqKey, process.env.GROQ_MODEL),
    });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    providers.push({
      name: "gemini",
      client: new GeminiLLMClient(geminiKey, process.env.GEMINI_MODEL),
    });
  }

  providers.push({
    name: "demo",
    client: new DemoLLMClient(),
  });

  return new FailoverLLMClient(providers);
}
