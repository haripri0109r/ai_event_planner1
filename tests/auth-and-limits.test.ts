import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { DemoLLMClient } from "@/lib/llm/demo";
import { LoginSchema } from "@/lib/schemas/auth";

describe("session tokens", () => {
  it("accepts a freshly issued token", async () => {
    const token = await createSessionToken("demo");
    expect(await verifySessionToken(token!)).toBe(true);
  });

  it("rejects a tampered payload", async () => {
    const token = (await createSessionToken("demo"))!;
    const [, sig] = token.split(".");
    const forged = `${btoa(JSON.stringify({ sub: "admin", exp: Date.now() + 1e9 })).replace(/=+$/, "")}.${sig}`;
    expect(await verifySessionToken(forged)).toBe(false);
  });

  it("rejects an expired token", async () => {
    const token = await createSessionToken("demo", Date.now() - 9 * 60 * 60 * 1000);
    expect(await verifySessionToken(token!)).toBe(false);
  });

  it("rejects missing or malformed tokens", async () => {
    expect(await verifySessionToken(undefined)).toBe(false);
    expect(await verifySessionToken("garbage")).toBe(false);
  });
});

describe("rate limiting", () => {
  it("allows five requests per window and blocks the sixth", () => {
    const key = `test-${Math.random()}`;
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) expect(checkRateLimit(key, now).allowed).toBe(true);
    const blocked = checkRateLimit(key, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("login schema", () => {
  it("rejects empty credentials", () => {
    expect(LoginSchema.safeParse({ email: "", password: "" }).success).toBe(false);
  });
});

describe("demo mode", () => {
  it("identifies itself as demo", () => {
    expect(new DemoLLMClient().mode).toBe("demo");
  });
});
