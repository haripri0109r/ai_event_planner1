import { describe, expect, it } from "vitest";
import type { ScheduleItem } from "@/lib/schemas/plan";
import { validateSchedule } from "@/lib/validators/schedule";
import { normalized } from "./helpers";

function slot(id: string, start: string, end: string, title = `Slot ${id}`): ScheduleItem {
  return { id, time_start: start, time_end: end, title, owner: "Logistics Lead", location: "Main hall" };
}

describe("schedule validation", () => {
  it("detects overlapping activities", () => {
    const items = [slot("S1", "09:00", "10:00"), slot("S2", "09:45", "10:30")];
    const findings = validateSchedule(items, normalized());
    expect(findings.some((f) => f.severity === "high" && f.description.includes("Clash"))).toBe(true);
  });

  it("does not flag back-to-back activities", () => {
    const items = [slot("S1", "09:00", "10:00"), slot("S2", "10:00", "11:00")];
    const findings = validateSchedule(items, normalized());
    expect(findings.filter((f) => f.description.includes("Clash"))).toEqual([]);
  });

  it("detects a nested activity hidden inside a longer one", () => {
    const items = [slot("S1", "09:00", "12:00"), slot("S2", "10:00", "10:30")];
    const findings = validateSchedule(items, normalized());
    expect(findings.some((f) => f.description.includes("Clash"))).toBe(true);
  });

  it("rejects zero or negative durations", () => {
    const findings = validateSchedule([slot("S1", "10:00", "10:00")], normalized());
    expect(findings.some((f) => f.severity === "high" && f.description.includes("ends at or before"))).toBe(true);
  });

  it("flags slots outside the event window", () => {
    const findings = validateSchedule([slot("S1", "18:00", "19:00")], normalized({ startTime: "09:00", durationHours: 8 }));
    expect(findings.some((f) => f.description.includes("outside the event window"))).toBe(true);
  });
});
