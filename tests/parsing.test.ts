import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseJsonSafe, stripCodeFences } from "@/lib/llm/json";
import { LLMError, type LLMClient, type LLMRequest } from "@/lib/llm/types";
import { callAgent } from "@/lib/agents/shared";
import { normalized } from "./helpers";

const Shape = z.object({ ok: z.boolean() });

function scriptedClient(replies: string[]): LLMClient & { calls: number } {
  let i = 0;
  return {
    mode: "ai",
    calls: 0,
    async generate() {
      this.calls++;
      return replies[Math.min(i++, replies.length - 1)]!;
    },
  };
}

const request = (): LLMRequest => ({
  agent: "mastermind",
  system: "sys",
  user: "user",
  context: { input: normalized(), kind: "initial" },
});

describe("JSON parsing", () => {
  it("strips a json code fence", () => {
    expect(stripCodeFences('```json\n{"ok":true}\n```')).toBe('{"ok":true}');
  });

  it("parses plain JSON", () => {
    expect(parseJsonSafe('{"ok":true}')).toEqual({ ok: true, value: { ok: true } });
  });

  it("parses fenced JSON with stray prose around it", () => {
    const result = parseJsonSafe('Here you go:\n```json\n{"ok":false}\n```\nThanks');
    expect(result).toEqual({ ok: true, value: { ok: false } });
  });

  it("reports malformed JSON without throwing", () => {
    const result = parseJsonSafe('{"ok": tru');
    expect(result.ok).toBe(false);
  });
});

describe("callAgent retry behaviour", () => {
  it("retries once after malformed JSON and then succeeds", async () => {
    const client = scriptedClient(["not json at all", '{"ok":true}']);
    const result = await callAgent(client, request(), Shape);
    expect(result).toEqual({ ok: true });
    expect(client.calls).toBe(2);
  });

  it("retries once on schema mismatch and then fails with a clear error", async () => {
    const client = scriptedClient(['{"ok":"yes"}', '{"ok":"no"}']);
    await expect(callAgent(client, request(), Shape)).rejects.toBeInstanceOf(LLMError);
    expect(client.calls).toBe(2);
  });
});
