import type { ChecklistItem, PlanResponse } from "@/lib/schemas/plan";

export type ChecklistPriority = "High" | "Medium" | "Low";

export interface ChecklistGroup {
  title: string;
  items: ChecklistItem[];
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function getEventLabel(input: PlanResponse["input"]): string {
  return input.eventType === "Other" && input.customEventName
    ? input.customEventName
    : input.eventType;
}

export function computeDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined
  ) {
    return 0;
  }
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

export function formatDurationLabel(
  minutes: number,
  compactMinutes = false
): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return `${minutes / 60}h`;
  }
  if (minutes > 60) {
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }
  return compactMinutes ? `${minutes}m` : `${minutes} min`;
}

export function buildTaskPriorityMap(
  tasks: PlanResponse["mastermind"]["tasks"]
): Map<string, "high" | "medium" | "low"> {
  const map = new Map<string, "high" | "medium" | "low">();
  for (const t of tasks) {
    if (!map.has(t.stage)) {
      map.set(t.stage, t.priority);
    }
  }
  return map;
}

export function getChecklistPriority(
  item: ChecklistItem,
  taskPriorities: Map<string, "high" | "medium" | "low">
): ChecklistPriority {
  if (item.essential) return "High";
  if (taskPriorities.get(item.stage) === "low") return "Low";
  return "Medium";
}

export function groupChecklistByStage(
  checklist: ChecklistItem[]
): ChecklistGroup[] {
  return [
    {
      title: "Before Event",
      items: checklist.filter(
        (c) => c.stage === "Pre-Event" || c.stage === "Setup"
      ),
    },
    {
      title: "Event Day",
      items: checklist.filter((c) => c.stage === "During Event"),
    },
    {
      title: "After Event",
      items: checklist.filter((c) => c.stage === "Post-Event"),
    },
  ];
}
