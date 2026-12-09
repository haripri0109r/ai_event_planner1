import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { orchestrateEventPlan } from "@/lib/agents/orchestrator";
import { DemoLLMClient } from "@/lib/llm/demo";
import { buildPlanPdf, buildPlanPdfFilename } from "@/lib/pdf/planPdf";
import { getTodayDateString } from "@/lib/schemas/plan";

describe("PDF builder", () => {
  it("produces a valid PDF starting with %PDF under 1 MB with long event name wrapping", async () => {
    const date = getTodayDateString();
    const result = await orchestrateEventPlan(
      new DemoLLMClient(),
      {
        eventType: "Other",
        customEventName:
          "Annual Intercollegiate Technology Innovation Sustainability and Cultural Confluence Extravaganza 2026",
        date,
        budget: 100_000,
        guests: 500,
        venue: "Outdoor",
        startTime: "09:00",
        durationHours: 8,
      },
      { mode: "demo" }
    );

    const fontPath = path.resolve(
      process.cwd(),
      "public/fonts/NotoSans-Regular.ttf"
    );
    const fontBytes = fs.readFileSync(fontPath);
    const pdfBytes = await buildPlanPdf(result, fontBytes);

    const header = Buffer.from(pdfBytes.slice(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
    expect(pdfBytes.byteLength).toBeLessThan(1_000_000);

    const filename = buildPlanPdfFilename(result);
    expect(filename.endsWith(`-${date}.pdf`)).toBe(true);
  });
});
