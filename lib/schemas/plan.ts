import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

export const EVENT_TYPES = [
  "College Fest",
  "Workshop",
  "Birthday Party",
  "Other",
] as const;

export const VENUE_TYPES = ["Indoor", "Outdoor"] as const;

export const BUDGET_CATEGORIES = [
  "Venue",
  "Food",
  "Decorations",
  "Equipment",
  "Marketing",
  "Miscellaneous",
  "Contingency",
] as const;

export const STAGES = ["Pre-Event", "Setup", "During Event", "Post-Event"] as const;

export const PRIORITIES = ["high", "medium", "low"] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type VenueType = (typeof VENUE_TYPES)[number];

export const MAX_GUESTS = 10_000;
export const MAX_BUDGET_INR = 1_000_000_000; // ₹100 crore
export const MAX_TEXT = 100;
export const MIN_CONTINGENCY_PERCENT = 5;

/* ------------------------------------------------------------------ */
/* Shared primitives                                                   */
/* ------------------------------------------------------------------ */

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must use HH:MM (24-hour) format.");

export const EventTypeSchema = z.enum(EVENT_TYPES);
export const VenueTypeSchema = z.enum(VENUE_TYPES);
export const StageSchema = z.enum(STAGES);
export const PrioritySchema = z.enum(PRIORITIES);

/* ------------------------------------------------------------------ */
/* User input                                                          */
/* ------------------------------------------------------------------ */

/** Today's date in India Standard Time, as YYYY-MM-DD. */
export function todayIst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function getTodayDateString(): string {
  return todayIst();
}

function isRealCalendarDate(value: string): boolean {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export const PlanInputSchema = z
  .object({
    eventType: EventTypeSchema,
    customEventName: z.string().trim().max(MAX_TEXT).optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.")
      .refine(isRealCalendarDate, "Enter a real calendar date.")
      .refine((d) => d >= todayIst(), "Event date must be today or later."),
    budget: z
      .number({ error: "Budget must be a number." })
      .int("Budget must be a whole number of rupees.")
      .positive("Budget must be greater than zero.")
      .max(MAX_BUDGET_INR, "Budget is unusually large. Enter a value up to ₹100 crore."),
    guests: z
      .number({ error: "Guests must be a number." })
      .int("Guests must be a whole number.")
      .min(1, "At least one guest is required.")
      .max(MAX_GUESTS, `Guests must be ${MAX_GUESTS.toLocaleString("en-IN")} or fewer.`),
    venue: VenueTypeSchema,
    startTime: timeString.optional(),
    durationHours: z
      .number({ error: "Duration must be a number." })
      .min(1, "Duration must be at least 1 hour.")
      .max(24, "Duration cannot exceed 24 hours.")
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.eventType === "Other" && !value.customEventName?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["customEventName"],
        message: "Give your event a name when the type is Other.",
      });
    }
  });

export type PlanInput = z.infer<typeof PlanInputSchema>;

/** Normalised input with defaults applied. Used everywhere after validation. */
export interface NormalizedInput extends PlanInput {
  startTime: string;
  durationHours: number;
}

export function normalizeInput(input: PlanInput): NormalizedInput {
  return {
    ...input,
    startTime: input.startTime ?? "09:00",
    durationHours: input.durationHours ?? 8,
  };
}

/* ------------------------------------------------------------------ */
/* Agent outputs (validated before use; the LLM is untrusted)          */
/* ------------------------------------------------------------------ */

export const TaskSchema = z.object({
  id: z.string().min(1).max(12),
  title: z.string().min(3).max(140),
  assigned_to: z.string().min(2).max(60),
  stage: StageSchema,
  priority: PrioritySchema,
});

export const MastermindOutputSchema = z.object({
  tasks: z.array(TaskSchema).min(8).max(15),
  strategy_notes: z.string().max(600),
});

export const ScheduleItemSchema = z.object({
  id: z.string().min(1).max(12),
  time_start: timeString,
  time_end: timeString,
  title: z.string().min(2).max(140),
  owner: z.string().min(2).max(60),
  location: z.string().min(2).max(80),
  notes: z.string().max(240).optional(),
});

export const BudgetLineSchema = z.object({
  id: z.string().min(1).max(12),
  category: z.string().min(2).max(40),
  amount: z.number().finite(),
  percentage: z.number().finite().min(0).max(100),
  notes: z.string().max(240),
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1).max(12),
  stage: StageSchema,
  item: z.string().min(3).max(180),
  owner: z.string().min(2).max(60),
  essential: z.boolean(),
});

export const WorkhorsePlanSchema = z.object({
  schedule: z.array(ScheduleItemSchema).min(1).max(40),
  budget_split: z.array(BudgetLineSchema).min(BUDGET_CATEGORIES.length).max(12),
  checklist: z.array(ChecklistItemSchema).min(1).max(60),
});

export const IssueSeveritySchema = z.enum(["high", "medium", "low"]);

export const IssueSchema = z.object({
  id: z.string().min(1).max(12),
  source: z.enum(["deterministic", "devils_advocate"]),
  severity: IssueSeveritySchema,
  category: z.enum(["budget", "schedule", "checklist", "guests", "risk"]),
  description: z.string().min(3).max(400),
  fix_instruction: z.string().min(3).max(400),
});

export const RiskSchema = z.object({
  risk: z.string().min(3).max(200),
  mitigation: z.string().min(3).max(300),
});

export const DevilsAdvocateOutputSchema = z.object({
  verdict: z.enum(["PASS", "FIX"]),
  issues: z.array(IssueSchema.omit({ source: true })).max(20),
  risks: z.array(RiskSchema).min(0).max(10),
});

/* ------------------------------------------------------------------ */
/* API response                                                        */
/* ------------------------------------------------------------------ */

export const ReviewIterationSchema = z.object({
  round: z.number().int().min(1),
  reviewer_verdict: z.enum(["PASS", "FIX"]),
  /** Plain-text findings from the deterministic validators. */
  validator_issues: z.array(z.string()),
  /** Findings raised by Devil's Advocate. */
  issues_found: z.array(IssueSchema),
  corrections_applied: z.array(z.string()),
});

export const PlanResponseSchema = z.object({
  input: z.object({
    eventType: EventTypeSchema,
    customEventName: z.string().optional(),
    date: z.string(),
    budget: z.number().int(),
    guests: z.number().int(),
    venue: VenueTypeSchema,
    startTime: timeString,
    durationHours: z.number(),
  }),
  mastermind: MastermindOutputSchema,
  plan: WorkhorsePlanSchema,
  audit: z.object({
    final_verdict: z.enum(["PASS", "FIX"]),
    iterations: z.array(ReviewIterationSchema),
    risks: z.array(RiskSchema),
  }),
  metadata: z.object({
    mode: z.enum(["ai", "demo"]),
    iterations_count: z.number().int(),
    corrections_count: z.number().int(),
    warnings: z.array(z.string()),
    generated_at: z.string(),
    agents_executed: z.array(z.string()),
  }),
});

export type Task = z.infer<typeof TaskSchema>;
export type MastermindOutput = z.infer<typeof MastermindOutputSchema>;
export type ScheduleItem = z.infer<typeof ScheduleItemSchema>;
export type BudgetLine = z.infer<typeof BudgetLineSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type WorkhorsePlan = z.infer<typeof WorkhorsePlanSchema>;
export type Issue = z.infer<typeof IssueSchema>;
export type Risk = z.infer<typeof RiskSchema>;
export type DevilsAdvocateOutput = z.infer<typeof DevilsAdvocateOutputSchema>;
export type ReviewIteration = z.infer<typeof ReviewIterationSchema>;
export type PlanResponse = z.infer<typeof PlanResponseSchema>;
