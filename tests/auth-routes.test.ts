import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignupSchema } from "@/lib/schemas/auth";
import { hashPassword } from "@/lib/auth/password";
import { proxy } from "@/proxy";

const { findUniqueMock, createMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  createMock: vi.fn(),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    user: {
      findUnique: findUniqueMock,
      create: createMock,
    },
  },
}));

import { POST as signupPost } from "@/app/api/auth/signup/route";
import { POST as loginPost } from "@/app/api/auth/login/route";

function jsonRequest(url: string, body: unknown, ip: string): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("signup validation", () => {
  it("accepts valid signup input and lowercases email", () => {
    const parsed = SignupSchema.safeParse({
      name: "Alex Planner",
      email: "  Alex@Example.COM ",
      password: "Password123",
      confirmPassword: "Password123",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("alex@example.com");
    }
  });

  it("rejects short password, missing number/letter, and mismatched confirmation", () => {
    expect(
      SignupSchema.safeParse({
        name: "Alex",
        email: "alex@example.com",
        password: "short1",
        confirmPassword: "short1",
      }).success
    ).toBe(false);

    expect(
      SignupSchema.safeParse({
        name: "Alex",
        email: "alex@example.com",
        password: "onlyletterslong",
        confirmPassword: "onlyletterslong",
      }).success
    ).toBe(false);

    expect(
      SignupSchema.safeParse({
        name: "Alex",
        email: "alex@example.com",
        password: "Password123",
        confirmPassword: "Password456",
      }).success
    ).toBe(false);
  });
});

describe("signup and login routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 409 on duplicate email during signup", async () => {
    findUniqueMock.mockResolvedValueOnce({ id: "existing-user-1" });
    const req = jsonRequest(
      "http://localhost:3000/api/auth/signup",
      {
        name: "Alex",
        email: "alex@example.com",
        password: "Password123",
        confirmPassword: "Password123",
      },
      `dup-${Math.random()}`
    );
    const res = await signupPost(req);
    expect(res.status).toBe(409);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/already exists/i);
  });

  it("returns 401 with identical message for wrong password and unknown email", async () => {
    const passwordHash = await hashPassword("CorrectPass123");
    findUniqueMock.mockResolvedValueOnce({ id: "user-1", passwordHash });

    const wrongPassRes = await loginPost(
      jsonRequest(
        "http://localhost:3000/api/auth/login",
        { email: "alex@example.com", password: "WrongPassword123" },
        `login-${Math.random()}`
      )
    );
    expect(wrongPassRes.status).toBe(401);
    const wrongPassBody = (await wrongPassRes.json()) as { error: string };
    expect(wrongPassBody.error).toBe("Incorrect email or password.");

    findUniqueMock.mockResolvedValueOnce(null);
    const unknownEmailRes = await loginPost(
      jsonRequest(
        "http://localhost:3000/api/auth/login",
        { email: "nobody@example.com", password: "WrongPassword123" },
        `login-${Math.random()}`
      )
    );
    expect(unknownEmailRes.status).toBe(401);
    const unknownEmailBody = (await unknownEmailRes.json()) as { error: string };
    expect(unknownEmailBody.error).toBe("Incorrect email or password.");
  });
});

describe("protected route proxy", () => {
  it("redirects /plan to /login when signed out", async () => {
    const req = new NextRequest("http://localhost:3000/plan");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fplan"
    );
  });

  it("returns 401 on /api/plan when signed out", async () => {
    const req = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
    });
    const res = await proxy(req);
    expect(res.status).toBe(401);
  });
});
