import type { NormalizedInput, ScheduleItem } from "@/lib/schemas/plan";
import type { Finding } from "./types";

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function durationMinutes(item: Pick<ScheduleItem, "time_start" | "time_end">): number {
  return toMinutes(item.time_end) - toMinutes(item.time_start);
}

/**
 * Checks the schedule deterministically: positive durations, chronological
 * order, no overlaps (back-to-back is fine), and that every slot stays inside
 * the event window. Overlap detection tracks the furthest end seen so far, so
 * nested activities are caught too.
 */
export function validateSchedule(items: ScheduleItem[], input: NormalizedInput): Finding[] {
  const findings: Finding[] = [];
  const windowStart = toMinutes(input.startTime);
  const windowEnd = windowStart + input.durationHours * 60;

  const invalid = items.filter((i) => durationMinutes(i) <= 0);
  for (const item of invalid) {
    findings.push({
      severity: "high",
      category: "schedule",
      description: `"${item.title}" (${item.id}) ends at or before it starts (${item.time_start}–${item.time_end}).`,
      fix_instruction: `Correct the end time of ${item.id} so it is after ${item.time_start}.`,
    });
  }

  const valid = items.filter((i) => durationMinutes(i) > 0);
  const sorted = [...valid].sort((a, b) => toMinutes(a.time_start) - toMinutes(b.time_start));

  // Out-of-order entries in the array are a presentation problem, not a clash.
  const inOrder = valid.every((item, idx) => idx === 0 || toMinutes(valid[idx - 1]!.time_start) <= toMinutes(item.time_start));
  if (!inOrder) {
    findings.push({
      severity: "low",
      category: "schedule",
      description: "Schedule entries are not listed in chronological order.",
      fix_instruction: "Return schedule entries sorted by start time.",
    });
  }

  let furthest: ScheduleItem | null = null;
  for (const item of sorted) {
    if (furthest && toMinutes(item.time_start) < toMinutes(furthest.time_end)) {
      findings.push({
        severity: "high",
        category: "schedule",
        description: `Clash: "${item.title}" (${item.time_start}–${item.time_end}) overlaps "${furthest.title}" (${furthest.time_start}–${furthest.time_end}).`,
        fix_instruction: `Move ${item.id} to start at or after ${furthest.time_end}, or shorten one of them.`,
      });
    }
    if (!furthest || toMinutes(item.time_end) > toMinutes(furthest.time_end)) {
      furthest = item;
    }
  }

  for (const item of valid) {
    const start = toMinutes(item.time_start);
    const end = toMinutes(item.time_end);
    if (start < windowStart || end > windowEnd) {
      findings.push({
        severity: "medium",
        category: "schedule",
        description: `"${item.title}" (${item.time_start}–${item.time_end}) falls outside the event window ${input.startTime}–${minutesToHhmm(windowEnd)}.`,
        fix_instruction: `Keep ${item.id} inside ${input.startTime}–${minutesToHhmm(windowEnd)}.`,
      });
    }
    if (durationMinutes(item) > 300) {
      findings.push({
        severity: "low",
        category: "schedule",
        description: `"${item.title}" runs for ${durationMinutes(item)} minutes, which is unusually long for one slot (over 5 hours).`,
        fix_instruction: `Split ${item.id} into shorter blocks or confirm the duration.`,
      });
    }
  }

  return findings;
}

export function minutesToHhmm(total: number): string {
  const clamped = Math.max(0, Math.min(total, 23 * 60 + 59));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
