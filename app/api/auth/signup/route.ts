import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { SignupSchema } from "@/lib/schemas/auth";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function POST(request: Request): Promise<NextResponse> {
  const rate = checkRateLimit(`signup:${clientIp(request)}`);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many sign-up attempts. Please wait a minute and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message || "Invalid sign-up details." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
      },
      select: { id: true },
    });

    const token = await createSessionToken(user.id);
    if (!token) {
      return NextResponse.json(
        { error: "Session signing is not configured on this server." },
        { status: 503 }
      );
    }

    const response = NextResponse.json({ ok: true }, { status: 201 });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to create account right now. Please try again later." },
      { status: 503 }
    );
  }
}
