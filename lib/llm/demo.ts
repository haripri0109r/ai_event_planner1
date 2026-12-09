import {
  BUDGET_CATEGORIES,
  type BudgetLine,
  type ChecklistItem,
  type MastermindOutput,
  type NormalizedInput,
  type ScheduleItem,
  type Task,
  type WorkhorsePlan,
} from "@/lib/schemas/plan";
import {
  VENUE_PROFILES,
  getApplicableEssentials,
  getBudgetBenchmark,
  getScheduleTemplate,
  type ScheduleTemplateSlot,
} from "@/lib/tools/catalog";
import { minutesToHhmm, toMinutes } from "@/lib/validators/schedule";
import { LLMError, type AgentContext, type LLMClient, type LLMRequest } from "./types";

/**
 * Deterministic planner used when no API key is configured. It runs through the
 * same orchestrator and validators as the real agents. The first Workhorse draft
 * contains one genuine scheduling clash, so the review-and-fix loop has real
 * work to do. The UI labels all of this output as DEMO MODE.
 */
export class DemoLLMClient implements LLMClient {
  readonly mode = "demo" as const;

  async generate(request: LLMRequest): Promise<string> {
    const ctx = request.context;
    switch (request.agent) {
      case "mastermind":
        return JSON.stringify(buildMastermind(ctx.input));
      case "workhorse":
        return JSON.stringify(buildWorkhorse(ctx));
      case "devils_advocate":
        return JSON.stringify(buildReview(ctx));
      default:
        throw new LLMError("Unknown agent.", false);
    }
  }
}

/* ------------------------------ Mastermind -------------------------------- */

function buildMastermind(input: NormalizedInput): MastermindOutput {
  const essentials = getApplicableEssentials(input);
  const tasks: Task[] = [
    { id: "T1", title: "Confirm event date, budget, and guest count with the organising committee", assigned_to: "Logistics Lead", stage: "Pre-Event", priority: "high" },
    { id: "T2", title: `Book or confirm the ${VENUE_PROFILES[input.venue].label.toLowerCase()}`, assigned_to: "Logistics Lead", stage: "Pre-Event", priority: "high" },
    { id: "T3", title: "Finalise the run of show and assign session owners", assigned_to: "Programme Lead", stage: "Pre-Event", priority: "high" },
    { id: "T4", title: "Approve the budget split and release vendor advances", assigned_to: "Finance Lead", stage: "Pre-Event", priority: "medium" },
    { id: "T5", title: "Publish event details and collect guest registrations", assigned_to: "Marketing & Guest Lead", stage: "Pre-Event", priority: "medium" },
    { id: "T6", title: "Arrange sound, lighting, and stage equipment", assigned_to: "Stage & AV Lead", stage: "Setup", priority: "high" },
    { id: "T7", title: "Set up décor, seating, and signage", assigned_to: "Logistics Lead", stage: "Setup", priority: "medium" },
    { id: "T8", title: "Brief volunteers and assign check-in and crowd roles", assigned_to: "Guest Relations", stage: "Setup", priority: "medium" },
    { id: "T9", title: "Run check-in and manage the programme on the day", assigned_to: "Programme Lead", stage: "During Event", priority: "high" },
    { id: "T10", title: "Coordinate food service and refreshments", assigned_to: "Catering Lead", stage: "During Event", priority: "medium" },
    { id: "T11", title: "Pack down equipment and settle vendor invoices", assigned_to: "Finance Lead", stage: "Post-Event", priority: "medium" },
    { id: "T12", title: "Send thank-you notes and share the event report", assigned_to: "Marketing & Guest Lead", stage: "Post-Event", priority: "low" },
  ];
  if (essentials.length > 0) {
    tasks.push({
      id: "T13",
      title: `Clear compliance items: ${essentials.slice(0, 2).map((e) => e.label.split(" (")[0]!.toLowerCase()).join(" and ")}`,
      assigned_to: "Permissions & Safety Lead",
      stage: "Pre-Event",
      priority: "high",
    });
  }
  return {
    tasks,
    strategy_notes: `Lock permissions and the venue first, then the run of show, then procurement. Budget is weighted for ${input.eventType.toLowerCase()} at ${input.venue.toLowerCase()} venues.`,
  };
}

/* ------------------------------- Workhorse -------------------------------- */

function buildWorkhorse(ctx: AgentContext): WorkhorsePlan {
  const input = ctx.input;
  // The first draft contains one clash; corrections produce a clean schedule.
  const injectClash = ctx.kind === "initial";
  return {
    schedule: buildSchedule(getScheduleTemplate(input), input, injectClash),
    budget_split: buildBudget(input),
    checklist: buildChecklist(input),
  };
}

function buildSchedule(slots: ScheduleTemplateSlot[], input: NormalizedInput, injectClash: boolean): ScheduleItem[] {
  const windowStart = toMinutes(input.startTime);
  return slots.map((slot, idx) => {
    let start = windowStart + slot.offsetMin;
    // Demo clash: the main programme starts 15 minutes before the break ends.
    if (injectClash && slot.title.startsWith("Main activities")) {
      start -= 15;
    }
    const end = start + slot.durationMin;
    return {
      id: `S${idx + 1}`,
      time_start: minutesToHhmm(start),
      time_end: minutesToHhmm(end),
      title: slot.title,
      owner: slot.owner,
      location: slot.location,
    };
  });
}

function buildBudget(input: NormalizedInput): BudgetLine[] {
  const shares = getBudgetBenchmark(input);
  const amounts = new Map<string, number>();
  let allocated = 0;
  for (const category of BUDGET_CATEGORIES) {
    if (category === "Contingency") continue;
    const amount = Math.floor((input.budget * shares[category]) / 100);
    amounts.set(category, amount);
    allocated += amount;
  }
  // Contingency takes the rounding remainder, so the split is exact.
  amounts.set("Contingency", input.budget - allocated);

  return BUDGET_CATEGORIES.map((category, idx) => {
    const amount = amounts.get(category) ?? 0;
    return {
      id: `B${idx + 1}`,
      category,
      amount,
      percentage: Math.round((amount / input.budget) * 1000) / 10,
      notes: budgetNote(category, input),
    };
  });
}

function budgetNote(category: string, input: NormalizedInput): string {
  switch (category) {
    case "Venue":
      return `${VENUE_PROFILES[input.venue].label} for ${input.guests.toLocaleString("en-IN")} guests.`;
    case "Food":
      return "Refreshments and meals, sized to guest count.";
    case "Decorations":
      return "Stage décor, signage, and seating set-up.";
    case "Equipment":
      return input.venue === "Outdoor" ? "Sound, lights, canopy, and generator backup." : "Sound, projection, and stage equipment.";
    case "Marketing":
      return "Posters, digital announcements, and registration tools.";
    case "Miscellaneous":
      return "Permits, transport, and small unplanned purchases.";
    case "Contingency":
      return "Buffer for overruns, weather changes, and last-minute needs.";
    default:
      return "";
  }
}

function buildChecklist(input: NormalizedInput): ChecklistItem[] {
  const essentialText: Record<string, { item: string; stage: ChecklistItem["stage"]; owner: string }> = {
    permissions: { item: "Obtain permission or NOC from the institution or venue", stage: "Pre-Event", owner: "Permissions & Safety Lead" },
    security: { item: "Arrange security, crowd control, and a first aid kit", stage: "Setup", owner: "Permissions & Safety Lead" },
    power: { item: "Arrange generator power backup for sound and lights", stage: "Setup", owner: "Stage & AV Lead" },
    weather: { item: "Prepare a weather contingency: canopy and rain plan", stage: "Pre-Event", owner: "Logistics Lead" },
    cake: { item: "Order cake and celebration food", stage: "Pre-Event", owner: "Catering Lead" },
    invitations: { item: "Send invitations and track RSVPs", stage: "Pre-Event", owner: "Marketing & Guest Lead" },
    registration: { item: "Open registration and prepare the attendee list", stage: "Pre-Event", owner: "Marketing & Guest Lead" },
  };

  const items: ChecklistItem[] = [];
  let n = 1;
  for (const essential of getApplicableEssentials(input)) {
    const spec = essentialText[essential.id];
    if (!spec) continue;
    items.push({ id: `C${n++}`, stage: spec.stage, item: spec.item, owner: spec.owner, essential: true });
  }
  const extras: ChecklistItem[] = [
    { id: `C${n++}`, stage: "Setup", item: "Test sound and microphones before doors open", owner: "Stage & AV Lead", essential: false },
    { id: `C${n++}`, stage: "During Event", item: "Hold a headcount at the entrance and at the midpoint", owner: "Guest Relations", essential: false },
    { id: `C${n++}`, stage: "During Event", item: "Keep a first aid kit and a contact sheet at the desk", owner: "Permissions & Safety Lead", essential: false },
    { id: `C${n++}`, stage: "Post-Event", item: "Settle vendor invoices and return borrowed equipment", owner: "Finance Lead", essential: false },
    { id: `C${n++}`, stage: "Post-Event", item: "Collect guest feedback and write the event report", owner: "Marketing & Guest Lead", essential: false },
  ];
  return [...items, ...extras];
}

/* ------------------------------- Devil's Advocate ------------------------- */

function buildReview(ctx: AgentContext): {
  verdict: "PASS";
  issues: [];
  risks: Array<{ risk: string; mitigation: string }>;
} {
  const input = ctx.input;
  const risks: Array<{ risk: string; mitigation: string }> = [];
  if (input.venue === "Outdoor") {
    risks.push({
      risk: "Rain or extreme heat could disrupt an outdoor event.",
      mitigation: "Book a covered backup space and set a go/no-go decision time 48 hours ahead.",
    });
  }
  if (input.guests >= 200) {
    risks.push({
      risk: "Entry and exit bottlenecks with a large crowd.",
      mitigation: "Use two entry lanes with volunteers and stagger session start times.",
    });
  }
  risks.push({
    risk: "Vendor delivery or power failure on the day.",
    mitigation: "Confirm delivery windows in writing and keep a generator or power bank on standby.",
  });
  return { verdict: "PASS", issues: [], risks };
}
