/** A deterministic finding. The orchestrator turns these into numbered Issues. */
export interface Finding {
  severity: "high" | "medium" | "low";
  category: "budget" | "schedule" | "checklist" | "guests" | "risk";
  description: string;
  fix_instruction: string;
}
