import { describe, expect, it } from "vitest";
import { BUDGET_CATEGORIES, type BudgetLine } from "@/lib/schemas/plan";
import { getBudgetBenchmark } from "@/lib/tools/catalog";
import { normalizeBudget, sumAmounts, validateBudget } from "@/lib/validators/budget";
import { normalized } from "./helpers";

function linesFrom(amounts: Record<string, number>): BudgetLine[] {
  return BUDGET_CATEGORIES.map((category, i) => ({
    id: `B${i + 1}`,
    category,
    amount: amounts[category] ?? 0,
    percentage: 0,
    notes: "",
  }));
}

describe("budget validation", () => {
  it("accepts an exact split that sums to the requested total", () => {
    const input = normalized();
    const benchmark = getBudgetBenchmark(input);
    const amounts = Object.fromEntries(
      BUDGET_CATEGORIES.map((c) => [c, (100_000 * benchmark[c]) / 100])
    );
    const findings = validateBudget(linesFrom(amounts), 100_000);
    expect(sumAmounts(linesFrom(amounts))).toBe(100_000);
    expect(findings.filter((f) => f.severity === "high")).toEqual([]);
  });

  it("rejects negative allocations", () => {
    const lines = linesFrom({ Venue: -5000, Food: 105_000 });
    const findings = validateBudget(lines, 100_000);
    expect(findings.some((f) => f.severity === "high" && f.description.includes("negative"))).toBe(true);
  });

  it("flags a total that does not match the requested budget", () => {
    const lines = linesFrom({ Venue: 40_000, Food: 30_000, Contingency: 10_000 });
    const findings = validateBudget(lines, 100_000);
    expect(findings.some((f) => f.description.includes("requested budget"))).toBe(true);
  });

  it("flags contingency below the 5% floor", () => {
    const lines = linesFrom({ Venue: 96_000, Contingency: 4_000 });
    const findings = validateBudget(lines, 100_000);
    expect(findings.some((f) => f.description.includes("Contingency"))).toBe(true);
  });
});

describe("budget normalisation", () => {
  it("sends the rounding remainder to Contingency and makes the sum exact", () => {
    // Each line rounds up, so the rounded sum overshoots by 2. The fix must come out of Contingency.
    const lines = linesFrom({ Venue: 33_333.6, Food: 33_333.6, Decorations: 16_666.6, Contingency: 16_666.6 });
    const { lines: fixed, corrections } = normalizeBudget(lines, 100_000);
    expect(sumAmounts(fixed)).toBe(100_000);
    expect(fixed.every((l) => Number.isInteger(l.amount))).toBe(true);
    expect(fixed.find((l) => l.category === "Contingency")!.amount).toBe(16_665);
    expect(fixed.find((l) => l.category === "Venue")!.amount).toBe(33_334);
    expect(corrections.some((c) => c.includes("Contingency"))).toBe(true);
  });

  it("lifts Contingency to the 5% floor from the largest other category", () => {
    const lines = linesFrom({ Venue: 60_000, Food: 36_000, Contingency: 4_000 });
    const { lines: fixed, corrections } = normalizeBudget(lines, 100_000);
    const contingency = fixed.find((l) => l.category === "Contingency")!;
    expect(contingency.amount).toBe(5_000);
    expect(fixed.find((l) => l.category === "Venue")!.amount).toBe(59_000);
    expect(sumAmounts(fixed)).toBe(100_000);
    expect(corrections.some((c) => c.includes("5%") || c.includes("floor"))).toBe(true);
  });

  it("does not hide negative allocations during normalisation", () => {
    const lines = linesFrom({ Venue: -1_000, Food: 101_000 });
    const { lines: out } = normalizeBudget(lines, 100_000);
    expect(out.find((l) => l.category === "Venue")!.amount).toBe(-1_000);
  });
});
