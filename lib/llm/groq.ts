import { z } from "zod";
import { LLMError, type LLMClient, type LLMRequest } from "./types";

const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
const TIMEOUT_MS = 30_000;

const GroqResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z
          .object({
            content: z.string().nullable().optional(),
          })
          .optional(),
      })
    )
    .optional(),
});

/**
 * Groq OpenAI-compatible chat completions client. The key is sent in the
 * Authorization header and never logged or echoed in errors.
 */
export class GroqLLMClient implements LLMClient {
  readonly mode = "ai" as const;
  private readonly model: string;

  constructor(
    private readonly apiKey: string,
    model?: string
  ) {
    this.model = model?.trim() || DEFAULT_GROQ_MODEL;
  }

  async generate(request: LLMRequest, signal?: AbortSignal): Promise<string> {
    const url = "https://api.groq.com/openai/v1/chat/completions";
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

    let response: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model: this.model,
            messages: [
              { role: "system", content: request.system },
              { role: "user", content: request.user },
            ],
            response_format: { type: "json_object" },
            temperature: 0.3,
            max_tokens: 4096,
          }),
          signal: combined,
          cache: "no-store",
        });
      } catch {
        throw new LLMError(
          `${request.agent} call timed out or failed to connect.`,
          true
        );
      }

      if (response.status !== 429 || attempt === 2) {
        break;
      }

      const retryAfterSec = Number(response.headers.get("retry-after") || "3");
      const delayMs = Math.min(
        10_000,
        Math.max(2_000, Number.isFinite(retryAfterSec) ? retryAfterSec * 1000 : 3_000)
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    if (!response || !response.ok) {
      const status = response?.status ?? 500;
      const retryable = status === 429 || status >= 500;
      throw new LLMError(
        `${request.agent} call failed with HTTP ${status}.`,
        retryable
      );
    }

    const parsed = GroqResponseSchema.safeParse(await response.json());
    const text = parsed.success
      ? (parsed.data.choices?.[0]?.message?.content ?? "")
      : "";
    if (!text) {
      throw new LLMError(`${request.agent} returned an empty response.`, true);
    }
    return text;
  }
}
