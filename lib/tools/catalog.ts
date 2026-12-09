/**
 * Data / tool layer: static planning knowledge that agents and validators
 * consult. Nothing here claims knowledge of a real venue. Capacity is never
 * invented; venues are described by type only.
 */
import type { BudgetLine } from "@/lib/schemas/plan";
import {
  BUDGET_CATEGORIES,
  type NormalizedInput,
} from "@/lib/schemas/plan";

export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

/* ---------------------------- Venue profiles ----------------------------- */

export interface VenueProfile {
  label: string;
  weatherRisk: "none" | "medium" | "high";
  notes: string;
  needsPowerBackup: boolean;
}

export const VENUE_PROFILES: Record<"Indoor" | "Outdoor", VenueProfile> = {
  Indoor: {
    label: "Indoor hall or room",
    weatherRisk: "none",
    notes: "Confirm seating layout, fire-exit clearance, and AC or ventilation for the guest count.",
    needsPowerBackup: false,
  },
  Outdoor: {
    label: "Open-air ground",
    weatherRisk: "high",
    notes: "Needs a weather plan (canopy, rain date), shade, and a backup power source for sound and lights.",
    needsPowerBackup: true,
  },
};

/* ------------------------- Budget benchmarks ------------------------------ */
/* Share of total budget per category, in whole percent. Each row sums to 100.
 * Contingency is always at least 5. These are planning starting points, not
 * quotes. Workhorse adjusts them, and the deterministic validator checks them. */

export const BUDGET_BENCHMARKS: Record<string, Record<BudgetCategory, number>> = {
  "College Fest": {
    Venue: 22, Food: 20, Decorations: 8, Equipment: 18,
    Marketing: 10, Miscellaneous: 12, Contingency: 10,
  },
  Workshop: {
    Venue: 25, Food: 18, Decorations: 5, Equipment: 22,
    Marketing: 10, Miscellaneous: 10, Contingency: 10,
  },
  "Birthday Party": {
    Venue: 25, Food: 35, Decorations: 15, Equipment: 5,
    Marketing: 3, Miscellaneous: 12, Contingency: 5,
  },
  Other: {
    Venue: 25, Food: 22, Decorations: 10, Equipment: 15,
    Marketing: 8, Miscellaneous: 10, Contingency: 10,
  },
};

/** Minimum food spend per guest (INR) before the planner flags food as too thin. */
export const FOOD_FLOOR_PER_GUEST_INR = 60;

export function getBudgetBenchmark(input: NormalizedInput): Record<BudgetCategory, number> {
  const base = { ...(BUDGET_BENCHMARKS[input.eventType] ?? BUDGET_BENCHMARKS.Other!) };

  if (input.venue === "Outdoor") {
    // Outdoor events need more power and canopy equipment, and a larger buffer.
    base.Equipment += 4;
    base.Contingency += 2;
    base.Miscellaneous -= 6;
  }

  // Large guest counts on small budgets: lift Food to the per-guest floor,
  // taking the difference from Miscellaneous and then Decorations.
  const foodNeeded = Math.min(
    45,
    Math.ceil((FOOD_FLOOR_PER_GUEST_INR * input.guests * 100) / input.budget)
  );
  if (base.Food < foodNeeded) {
    let delta = foodNeeded - base.Food;
    const fromMisc = Math.min(delta, Math.max(0, base.Miscellaneous - 2));
    base.Miscellaneous -= fromMisc;
    delta -= fromMisc;
    const fromDeco = Math.min(delta, Math.max(0, base.Decorations - 2));
    base.Decorations -= fromDeco;
    base.Food += fromMisc + fromDeco;
  }

  return base;
}

/* ----------------------- Essentials (forgotten items) --------------------- */

export interface EssentialRule {
  id: string;
  label: string;
  /** Any of these keywords (case-insensitive) in a checklist item satisfies the rule. */
  keywords: string[];
  applies: (input: NormalizedInput) => boolean;
}

export const ESSENTIAL_RULES: EssentialRule[] = [
  {
    id: "permissions",
    label: "Permissions / NOC from the institution or venue",
    keywords: ["permission", "noc", "approval", "authoriz"],
    applies: (i) => i.eventType === "College Fest" || i.eventType === "Workshop",
  },
  {
    id: "security",
    label: "Security, crowd control, or first aid",
    keywords: ["security", "crowd", "first aid", "medical", "safety"],
    applies: (i) => i.guests >= 50 || i.eventType === "College Fest",
  },
  {
    id: "power",
    label: "Power backup for sound, lights, and equipment",
    keywords: ["generator", "power backup", "backup power", "ups", "power"],
    applies: (i) => VENUE_PROFILES[i.venue].needsPowerBackup,
  },
  {
    id: "weather",
    label: "Weather contingency (canopy, rain plan)",
    keywords: ["weather", "canopy", "rain", "tent", "shade"],
    applies: (i) => i.venue === "Outdoor",
  },
  {
    id: "cake",
    label: "Cake, food, and celebration items",
    keywords: ["cake", "catering", "food"],
    applies: (i) => i.eventType === "Birthday Party",
  },
  {
    id: "invitations",
    label: "Invitations or guest RSVP",
    keywords: ["invitation", "invite", "rsvp"],
    applies: (i) => i.eventType === "Birthday Party" || i.eventType === "Workshop",
  },
  {
    id: "registration",
    label: "Registration and attendee list",
    keywords: ["registration", "register", "attendee"],
    applies: (i) => i.eventType === "Workshop",
  },
];

export function getApplicableEssentials(input: NormalizedInput): EssentialRule[] {
  return ESSENTIAL_RULES.filter((rule) => rule.applies(input));
}

/* ------------------------- Schedule templates ----------------------------- */
/* Relative offsets (minutes from start) for a standard run of show. The
 * demo planner uses these; Workhorse receives them as grounding. */

export interface ScheduleTemplateSlot {
  offsetMin: number;
  durationMin: number;
  title: string;
  location: string;
  owner: string;
}

export function getScheduleTemplate(input: NormalizedInput): ScheduleTemplateSlot[] {
  const area = input.venue === "Outdoor" ? "Open ground" : "Main hall";
  const total = input.durationHours * 60;

  if (total < 240) {
    // Compact run of show for short events.
    return [
      { offsetMin: 0, durationMin: 10, title: "Venue setup and sound check", location: area, owner: "Logistics Lead" },
      { offsetMin: 10, durationMin: 10, title: "Guest check-in", location: "Entrance", owner: "Guest Relations" },
      { offsetMin: 20, durationMin: total - 40, title: `${input.eventType} main programme`, location: area, owner: "Programme Lead" },
      { offsetMin: total - 20, durationMin: 10, title: "Closing remarks", location: area, owner: "Stage & AV Lead" },
      { offsetMin: total - 10, durationMin: 10, title: "Teardown and departure", location: area, owner: "Logistics Lead" },
    ];
  }

  // Standard run of show. The main programme runs from minute 165 until one hour before the end.
  return [
    { offsetMin: 0, durationMin: 30, title: "Venue setup and sound check", location: area, owner: "Logistics Lead" },
    { offsetMin: 30, durationMin: 30, title: "Guest check-in and welcome", location: "Entrance", owner: "Guest Relations" },
    { offsetMin: 60, durationMin: 60, title: `${input.eventType} opening address`, location: area, owner: "Programme Lead" },
    { offsetMin: 120, durationMin: 45, title: "Food and refreshments break", location: "Food court", owner: "Catering Lead" },
    { offsetMin: 165, durationMin: total - 225, title: "Main activities and sessions", location: area, owner: "Programme Lead" },
    { offsetMin: total - 60, durationMin: 45, title: "Closing remarks and final photos", location: area, owner: "Stage & AV Lead" },
    { offsetMin: total - 15, durationMin: 15, title: "Teardown and attendee departure", location: area, owner: "Logistics Lead" },
  ];
}

/* -------------------------- Helpers shared by agents ---------------------- */

export function emptyBudgetLines(): BudgetLine[] {
  return BUDGET_CATEGORIES.map((category, index) => ({
    id: `B${index + 1}`,
    category,
    amount: 0,
    percentage: 0,
    notes: "",
  }));
}
