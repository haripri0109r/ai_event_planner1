import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { attachSessionCookie, checkIpRateLimit } from "@/lib/http/request";
import { LoginSchema } from "@/lib/schemas/auth";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  const rateLimited = checkIpRateLimit(
    request,
    "login",
    "Too many sign-in attempts. Please wait a minute and try again."
  );
  if (rateLimited) return rateLimited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email and password." },
      { status: 400 }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, passwordHash: true },
    });

    // Same message for a wrong email and a wrong password, to avoid account enumeration.
    if (
      !user ||
      !(await verifyPassword(parsed.data.password, user.passwordHash))
    ) {
      return NextResponse.json(
        { error: "Incorrect email or password." },
        { status: 401 }
      );
    }

    const token = await createSessionToken(user.id);
    if (!token) {
      return NextResponse.json(
        { error: "Sign-in is not configured on this server." },
        { status: 503 }
      );
    }

    return attachSessionCookie(NextResponse.json({ ok: true }), token);
  } catch {
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again later." },
      { status: 503 }
    );
  }
}
