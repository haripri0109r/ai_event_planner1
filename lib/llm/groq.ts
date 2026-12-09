import { z } from "zod";
import { LLMError, type LLMClient, type LLMRequest } from "./types";

const DEFAULT_MODEL = "llama-3.3-70b-versatile";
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
 * Groq OpenAI-compatible chat completions client. The key is read only on the
 * server, sent in the Authorization header, and never logged or echoed in errors.
 */
export class GroqLLMClient implements LLMClient {
  readonly mode = "ai" as const;
  private readonly model: string;

  constructor(
    private readonly apiKey: string,
    model?: string
  ) {
    this.model = model?.trim() || DEFAULT_MODEL;
  }

  async generate(request: LLMRequest, signal?: AbortSignal): Promise<string> {
    const url = "https://api.groq.com/openai/v1/chat/completions";
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

    let response: Response;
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
          temperature: 0.3,
          max_tokens: 4096,
          response_format: { type: "json_object" },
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

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      throw new LLMError(
        `${request.agent} call failed with HTTP ${response.status}.`,
        retryable
      );
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new LLMError(`${request.agent} returned invalid JSON.`, true);
    }

    const parsed = GroqResponseSchema.safeParse(json);
    const text = parsed.success
      ? (parsed.data.choices?.[0]?.message?.content ?? "")
      : "";
    if (!text) {
      throw new LLMError(`${request.agent} returned an empty response.`, true);
    }
    return text;
  }
}
