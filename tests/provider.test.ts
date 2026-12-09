import { describe, expect, it, vi } from "vitest";
import { FailoverLLMClient } from "@/lib/llm/provider";
import { LLMError, type LLMClient, type LLMRequest } from "@/lib/llm/types";
import {
  computeDurationMinutes,
  formatDurationLabel,
  formatInr,
  getChecklistPriority,
} from "@/lib/utils/planFormatting";

const SAMPLE_REQ: LLMRequest = {
  agent: "mastermind",
  system: "sys",
  user: "usr",
  context: {
    kind: "initial",
    input: {
      eventType: "College Fest",
      customEventName: "",
      date: "2026-12-10",
      budget: 100000,
      guests: 500,
      venue: "Outdoor",
      startTime: "09:00",
      durationHours: 8,
    },
  },
};

describe("FailoverLLMClient", () => {
  it("falls back to next provider and skips failed provider on subsequent calls", async () => {
    const groqGen = vi.fn().mockRejectedValue(new LLMError("rate limit", true));
    const geminiGen = vi.fn().mockResolvedValue('{"ok":true}');

    const groq: LLMClient = { mode: "ai", generate: groqGen };
    const gemini: LLMClient = { mode: "ai", generate: geminiGen };
    const demo: LLMClient = { mode: "demo", generate: vi.fn() };

    const client = new FailoverLLMClient([
      { name: "groq", client: groq },
      { name: "gemini", client: gemini },
      { name: "demo", client: demo },
    ]);

    expect(client.mode).toBe("ai");
    expect(await client.generate(SAMPLE_REQ)).toBe('{"ok":true}');
    expect(client.lastProvider).toBe("gemini");

    // Second call skips groq directly due to per-request circuit breaker
    await client.generate(SAMPLE_REQ);
    expect(groqGen).toHaveBeenCalledTimes(1);
    expect(geminiGen).toHaveBeenCalledTimes(2);
  });

  it("throws retryable LLMError when all providers fail", async () => {
    const failing: LLMClient = {
      mode: "ai",
      generate: vi.fn().mockRejectedValue(new Error("network")),
    };
    const client = new FailoverLLMClient([{ name: "groq", client: failing }]);
    await expect(client.generate(SAMPLE_REQ)).rejects.toThrow(
      "All AI providers are unavailable. Please try again."
    );
  });
});

describe("planFormatting helpers", () => {
  it("formats INR and durations cleanly", () => {
    expect(formatInr(100000)).toBe("₹1,00,000");
    expect(computeDurationMinutes("09:00", "10:30")).toBe(90);
    expect(formatDurationLabel(90)).toBe("1h 30m");
    expect(formatDurationLabel(45, true)).toBe("45m");
  });

  it("derives checklist priority from essential flag and task map", () => {
    const map = new Map<string, "high" | "medium" | "low">([
      ["Post-Event", "low"],
    ]);
    expect(
      getChecklistPriority(
        {
          id: "c1",
          item: "Permit",
          stage: "Pre-Event",
          owner: "Ops",
          essential: true,
        },
        map
      )
    ).toBe("High");
    expect(
      getChecklistPriority(
        {
          id: "c2",
          item: "Cleanup",
          stage: "Post-Event",
          owner: "Ops",
          essential: false,
        },
        map
      )
    ).toBe("Low");
  });
});
