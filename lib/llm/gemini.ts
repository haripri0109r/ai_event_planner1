import { z } from "zod";
import { LLMError, type LLMClient, type LLMRequest } from "./types";

const DEFAULT_MODEL = "gemini-2.5-flash";
const TIMEOUT_MS = 30_000;

const GeminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({ parts: z.array(z.object({ text: z.string().optional() })).optional() })
          .optional(),
        finishReason: z.string().optional(),
      })
    )
    .optional(),
});

/**
 * Google Gemini over the REST API. The key is sent in a header and never logged
 * or echoed in errors. Each call has a hard 30-second timeout.
 */
export class GeminiLLMClient implements LLMClient {
  readonly mode = "ai" as const;
  private readonly model: string;

  constructor(
    private readonly apiKey: string,
    model?: string
  ) {
    this.model = model?.trim() || DEFAULT_MODEL;
  }

  async generate(request: LLMRequest, signal?: AbortSignal): Promise<string> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: "user", parts: [{ text: request.user }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.3,
            maxOutputTokens: 4096,
          },
        }),
        signal: combined,
        cache: "no-store",
      });
    } catch {
      throw new LLMError(`${request.agent} call timed out or failed to connect.`, true);
    }

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      throw new LLMError(`${request.agent} call failed with HTTP ${response.status}.`, retryable);
    }

    const parsed = GeminiResponseSchema.safeParse(await response.json());
    const text = parsed.success
      ? parsed.data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? ""
      : "";
    if (!text) {
      throw new LLMError(`${request.agent} returned an empty response.`, true);
    }
    return text;
  }
}
