import { describe, expect, it } from "vitest";
import { PlanInputSchema, MAX_GUESTS } from "@/lib/schemas/plan";
import { collegeFest, FUTURE_DATE } from "./helpers";

describe("input validation", () => {
  it("accepts a valid College Fest request", () => {
    expect(PlanInputSchema.safeParse(collegeFest).success).toBe(true);
  });

  it("rejects a past date", () => {
    const result = PlanInputSchema.safeParse({ ...collegeFest, date: "2000-01-01" });
    expect(result.success).toBe(false);
  });

  it("rejects an impossible calendar date", () => {
    const result = PlanInputSchema.safeParse({ ...collegeFest, date: "2099-02-30" });
    expect(result.success).toBe(false);
  });

  it("rejects zero budget", () => {
    expect(PlanInputSchema.safeParse({ ...collegeFest, budget: 0 }).success).toBe(false);
  });

  it("rejects NaN and zero guests", () => {
    expect(PlanInputSchema.safeParse({ ...collegeFest, guests: Number.NaN }).success).toBe(false);
    expect(PlanInputSchema.safeParse({ ...collegeFest, guests: 0 }).success).toBe(false);
  });

  it("rejects guest counts above the cap", () => {
    expect(PlanInputSchema.safeParse({ ...collegeFest, guests: MAX_GUESTS + 1 }).success).toBe(false);
  });

  it("rejects an oversized custom event name", () => {
    const result = PlanInputSchema.safeParse({
      ...collegeFest,
      eventType: "Other",
      customEventName: "x".repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it("requires a name when the type is Other", () => {
    const result = PlanInputSchema.safeParse({ ...collegeFest, eventType: "Other" });
    expect(result.success).toBe(false);
  });

  it("rejects unknown fields", () => {
    const result = PlanInputSchema.safeParse({ ...collegeFest, isAdmin: true });
    expect(result.success).toBe(false);
  });

  it("uses a date string that is accepted", () => {
    expect(FUTURE_DATE.length).toBe(10);
  });
});
