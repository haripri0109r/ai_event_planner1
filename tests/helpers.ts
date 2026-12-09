import { normalizeInput, type NormalizedInput, type PlanInput } from "@/lib/schemas/plan";

export const FUTURE_DATE = "2099-06-15";

export const collegeFest: PlanInput = {
  eventType: "College Fest",
  date: FUTURE_DATE,
  budget: 100_000,
  guests: 500,
  venue: "Outdoor",
  startTime: "09:00",
  durationHours: 8,
};

export function normalized(overrides: Partial<PlanInput> = {}): NormalizedInput {
  return normalizeInput({ ...collegeFest, ...overrides });
}
