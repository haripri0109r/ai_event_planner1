import {
  MAX_GUESTS,
  type BudgetLine,
  type ChecklistItem,
  type NormalizedInput,
} from "@/lib/schemas/plan";
import {
  FOOD_FLOOR_PER_GUEST_INR,
  getApplicableEssentials,
} from "@/lib/tools/catalog";
import { canonicalCategory, formatInr } from "./budget";
import type { Finding } from "./types";

/** Forgotten-items check: every applicable essential must appear in the checklist. */
export function validateChecklist(items: ChecklistItem[], input: NormalizedInput): Finding[] {
  const haystack = items.map((i) => i.item.toLowerCase());
  const findings: Finding[] = [];

  for (const rule of getApplicableEssentials(input)) {
    const covered = haystack.some((text) => rule.keywords.some((k) => text.includes(k)));
    if (!covered) {
      findings.push({
        severity: "medium",
        category: "checklist",
        description: `Missing essential for ${input.eventType}: ${rule.label}.`,
        fix_instruction: `Add a checklist item covering: ${rule.label}.`,
      });
    }
  }
  return findings;
}

/** Guest feasibility: large counts are flagged, and food must be plausible per guest. */
export function validateGuests(lines: BudgetLine[], input: NormalizedInput): Finding[] {
  const findings: Finding[] = [];

  if (input.guests > 1000) {
    findings.push({
      severity: "low",
      category: "guests",
      description: `${input.guests.toLocaleString("en-IN")} guests is a very large count. Venue capacity is not known to the planner.`,
      fix_instruction: `Confirm venue capacity, entry gates, and crowd management for ${input.guests} guests (limit ${MAX_GUESTS}).`,
    });
  }

  const food = lines.find((l) => canonicalCategory(l.category) === "Food");
  if (food && Number.isFinite(food.amount) && food.amount >= 0) {
    const perGuest = food.amount / input.guests;
    if (perGuest < FOOD_FLOOR_PER_GUEST_INR) {
      findings.push({
        severity: "medium",
        category: "guests",
        description: `Food budget works out to ${formatInr(Math.floor(perGuest))} per guest, below the ${formatInr(FOOD_FLOOR_PER_GUEST_INR)} planning floor for ${input.guests} guests.`,
        fix_instruction: `Raise Food to at least ${formatInr(FOOD_FLOOR_PER_GUEST_INR * input.guests)} by reducing Miscellaneous or Decorations.`,
      });
    }
  }
  return findings;
}
