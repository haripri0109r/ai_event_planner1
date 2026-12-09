import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rateLimit";

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function checkIpRateLimit(
  request: Request,
  prefix: string,
  errorMessage: string
): NextResponse | null {
  const rate = checkRateLimit(`${prefix}:${getClientIp(request)}`);
  if (rate.allowed) return null;

  return NextResponse.json(
    {
      error: errorMessage.replace(
        "{seconds}",
        String(rate.retryAfterSeconds)
      ),
    },
    {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSeconds) },
    }
  );
}

export function attachSessionCookie(
  response: NextResponse,
  token: string
): NextResponse {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
