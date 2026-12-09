import type { NormalizedInput, WorkhorsePlan } from "@/lib/schemas/plan";
import { validateBudget } from "./budget";
import { validateChecklist, validateGuests } from "./checklist";
import { validateSchedule } from "./schedule";
import type { Finding } from "./types";

/** Runs every deterministic check. The result is authoritative: the AI cannot waive it. */
export function validatePlan(plan: WorkhorsePlan, input: NormalizedInput): Finding[] {
  return [
    ...validateBudget(plan.budget_split, input.budget),
    ...validateSchedule(plan.schedule, input),
    ...validateChecklist(plan.checklist, input),
    ...validateGuests(plan.budget_split, input),
  ];
}
