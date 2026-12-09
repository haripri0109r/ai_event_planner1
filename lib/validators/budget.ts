import {
  BUDGET_CATEGORIES,
  MIN_CONTINGENCY_PERCENT,
  type BudgetLine,
} from "@/lib/schemas/plan";
import type { Finding } from "./types";

const CANONICAL = new Map<string, (typeof BUDGET_CATEGORIES)[number]>(
  BUDGET_CATEGORIES.map((c) => [c.toLowerCase(), c])
);

/** Maps a model-supplied category name to the canonical name, or null. */
export function canonicalCategory(name: string): (typeof BUDGET_CATEGORIES)[number] | null {
  return CANONICAL.get(name.trim().toLowerCase()) ?? null;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function sumAmounts(lines: BudgetLine[]): number {
  return lines.reduce((total, line) => total + line.amount, 0);
}

/**
 * Checks budget lines without modifying them. Returns findings for anything
 * that cannot be fixed by rounding: negatives, NaN, unknown or missing
 * categories, duplicates, a wrong total, and low contingency.
 */
export function validateBudget(lines: BudgetLine[], total: number): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (!Number.isFinite(line.amount)) {
      findings.push({
        severity: "high",
        category: "budget",
        description: `${line.category} has a non-numeric amount.`,
        fix_instruction: `Set ${line.category} to a whole-rupee amount.`,
      });
    } else if (line.amount < 0) {
      findings.push({
        severity: "high",
        category: "budget",
        description: `${line.category} is negative (${formatInr(line.amount)}). Allocations cannot be negative.`,
        fix_instruction: `Set ${line.category} to zero or a positive amount and rebalance.`,
      });
    }

    const canonical = canonicalCategory(line.category);
    if (!canonical) {
      findings.push({
        severity: "medium",
        category: "budget",
        description: `"${line.category}" is not one of the seven budget categories.`,
        fix_instruction: `Rename it to one of: ${BUDGET_CATEGORIES.join(", ")}.`,
      });
      continue;
    }
    if (seen.has(canonical)) {
      findings.push({
        severity: "medium",
        category: "budget",
        description: `${canonical} appears more than once.`,
        fix_instruction: `Merge the duplicate ${canonical} lines into one.`,
      });
    }
    seen.add(canonical);
  }

  for (const category of BUDGET_CATEGORIES) {
    if (!seen.has(category)) {
      findings.push({
        severity: "high",
        category: "budget",
        description: `The ${category} category is missing from the budget.`,
        fix_instruction: `Add a ${category} line with an amount and a note.`,
      });
    }
  }

  const finiteSum = sumAmounts(lines.filter((l) => Number.isFinite(l.amount)));
  if (finiteSum !== total) {
    findings.push({
      severity: "high",
      category: "budget",
      description: `Budget lines total ${formatInr(finiteSum)}, but the requested budget is ${formatInr(total)}.`,
      fix_instruction: `Adjust the lines so they total exactly ${formatInr(total)}.`,
    });
  }

  const contingency = lines.find((l) => canonicalCategory(l.category) === "Contingency");
  const minContingency = Math.ceil((total * MIN_CONTINGENCY_PERCENT) / 100);
  if (contingency && Number.isFinite(contingency.amount) && contingency.amount < minContingency) {
    findings.push({
      severity: "medium",
      category: "budget",
      description: `Contingency is ${formatInr(contingency.amount)}, below the ${MIN_CONTINGENCY_PERCENT}% floor (${formatInr(minContingency)}).`,
      fix_instruction: `Raise Contingency to at least ${formatInr(minContingency)} by reducing non-essential categories.`,
    });
  }

  return findings;
}

export interface BudgetNormalizeResult {
  lines: BudgetLine[];
  corrections: string[];
}

/**
 * Deterministic correction. It only fixes arithmetic: it rounds to whole
 * rupees, makes the sum exact by adjusting Contingency (the rounding remainder
 * goes there), and lifts Contingency to the floor by taking from the largest
 * other category. It never invents categories and never hides negatives,
 * which validateBudget still reports.
 */
export function normalizeBudget(lines: BudgetLine[], total: number): BudgetNormalizeResult {
  const corrections: string[] = [];
  const working: BudgetLine[] = lines.map((line) => {
    const canonical = canonicalCategory(line.category) ?? line.category;
    const amount = Number.isFinite(line.amount) && line.amount >= 0 ? Math.round(line.amount) : line.amount;
    return { ...line, category: canonical, amount };
  });

  // Arithmetic can only be corrected when every amount is a usable number.
  if (working.some((l) => !Number.isFinite(l.amount) || l.amount < 0)) {
    return { lines: working, corrections };
  }

  const contingency = working.find((l) => l.category === "Contingency");
  if (contingency) {
    const diff = total - sumAmounts(working);
    if (diff !== 0) {
      contingency.amount += diff;
      corrections.push(
        `Adjusted Contingency by ${formatInr(diff)} so the budget sums exactly to ${formatInr(total)}.`
      );
    }

    const minContingency = Math.ceil((total * MIN_CONTINGENCY_PERCENT) / 100);
    if (contingency.amount < minContingency) {
      const shortfall = minContingency - contingency.amount;
      const donor = working
        .filter((l) => l.category !== "Contingency" && l.amount >= shortfall)
        .sort((a, b) => b.amount - a.amount)[0];
      if (donor) {
        donor.amount -= shortfall;
        contingency.amount += shortfall;
        corrections.push(
          `Moved ${formatInr(shortfall)} from ${donor.category} to Contingency to meet the ${MIN_CONTINGENCY_PERCENT}% floor.`
        );
      }
    }
  }

  for (const line of working) {
    line.percentage = total > 0 ? Math.round((line.amount / total) * 1000) / 10 : 0;
  }

  return { lines: working, corrections };
}
