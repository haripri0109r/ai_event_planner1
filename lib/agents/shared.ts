import type { z } from "zod";
import { parseJsonSafe } from "@/lib/llm/json";
import { LLMError, type LLMClient, type LLMRequest } from "@/lib/llm/types";
import type { NormalizedInput } from "@/lib/schemas/plan";

/** Wraps untrusted user fields in delimiters so the model treats them as data. */
export function userInputBlock(input: NormalizedInput): string {
  return `<user_input_data>\n${JSON.stringify(input, null, 2)}\n</user_input_data>`;
}

/**
 * Calls an agent and validates its reply against a Zod schema. Parse or schema
 * failures get exactly one retry, with the validation error fed back. Network
 * and provider errors are not retried here; the caller decides.
 */
export async function callAgent<T>(
  client: LLMClient,
  request: LLMRequest,
  schema: z.ZodType<T>,
  signal?: AbortSignal
): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const user =
      attempt === 0
        ? request.user
        : `${request.user}\n\nYour previous reply was invalid (${lastError}). Reply again with only the JSON object that matches the schema.`;

    const text = await client.generate({ ...request, user }, signal);
    const parsed = parseJsonSafe(text);
    if (!parsed.ok) {
      lastError = "the reply was not parseable JSON";
      continue;
    }
    const result = schema.safeParse(parsed.value);
    if (result.success) return result.data;
    lastError = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
  }
  throw new LLMError(`${request.agent} returned invalid output after one retry.`, false);
}
