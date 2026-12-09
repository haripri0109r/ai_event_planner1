import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { attachSessionCookie, checkIpRateLimit } from "@/lib/http/request";
import { SignupSchema } from "@/lib/schemas/auth";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  const rateLimited = checkIpRateLimit(
    request,
    "signup",
    "Too many sign-up attempts. Please wait a minute and try again."
  );
  if (rateLimited) return rateLimited;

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

    return attachSessionCookie(
      NextResponse.json({ ok: true }, { status: 201 }),
      token
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to create account right now. Please try again later." },
      { status: 503 }
    );
  }
}
