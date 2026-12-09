import { NextResponse } from "next/server";
import { orchestrateEventPlan } from "@/lib/agents/orchestrator";
import { DemoLLMClient } from "@/lib/llm/demo";
import { GeminiLLMClient } from "@/lib/llm/gemini";
import { GroqLLMClient } from "@/lib/llm/groq";
import { PlanInputSchema } from "@/lib/schemas/plan";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export async function POST(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Please wait ${rate.retryAfterSeconds} seconds before trying again.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
        },
      }
    );
  }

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

  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const effectiveGroqKey =
    groqKey || (geminiKey?.startsWith("gsk_") ? geminiKey : undefined);
  const effectiveGeminiKey =
    geminiKey && !geminiKey.startsWith("gsk_") ? geminiKey : undefined;
  const isDemo = !effectiveGroqKey && !effectiveGeminiKey;

  try {
    const client = effectiveGroqKey
      ? new GroqLLMClient(effectiveGroqKey, process.env.GROQ_MODEL)
      : effectiveGeminiKey
        ? new GeminiLLMClient(effectiveGeminiKey, process.env.GEMINI_MODEL)
        : new DemoLLMClient();
    const result = await orchestrateEventPlan(client, parsed.data, {
      mode: isDemo ? "demo" : "ai",
    });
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
