import { NextResponse } from "next/server";
import { orchestrateEventPlan } from "@/lib/agents/orchestrator";
import { checkIpRateLimit } from "@/lib/http/request";
import { getLLMClient } from "@/lib/llm/provider";
import { PlanInputSchema } from "@/lib/schemas/plan";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request): Promise<NextResponse> {
  const rateLimited = checkIpRateLimit(
    request,
    "plan",
    "Rate limit exceeded. Please wait {seconds} seconds before trying again."
  );
  if (rateLimited) return rateLimited;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = PlanInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      {
        error: "Please fix the highlighted input errors.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const client = getLLMClient();
    const result = await orchestrateEventPlan(client, parsed.data, {
      mode: client.mode,
    });
    const actualMode: "ai" | "demo" =
      client.lastProvider === "demo" ? "demo" : client.mode;
    if (result.metadata.mode !== actualMode) {
      result.metadata.mode = actualMode;
    }
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error("[POST /api/plan] Pipeline error:", err);
    return NextResponse.json(
      {
        error:
          "Unable to generate the event plan right now. Please try again in a moment.",
      },
      { status: 500 }
    );
  }
}
