/** Safe JSON handling for untrusted model output. */

export function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1]!.trim() : trimmed;
}

export type ParseResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

export function parseJsonSafe(text: string): ParseResult {
  const candidate = stripCodeFences(text);
  // Fall back to the outermost object if the model added stray prose.
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  const slice = start !== -1 && end > start ? candidate.slice(start, end + 1) : candidate;
  try {
    return { ok: true, value: JSON.parse(slice) as unknown };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Invalid JSON" };
  }
}
