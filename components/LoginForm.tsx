"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useId, useState } from "react";
import { LoginSchema } from "@/lib/schemas/auth";

/** Only same-origin relative paths are allowed as redirect targets. */
function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/plan";
  return value;
}

export function LoginForm({ nextPath }: { nextPath: string | null }) {
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = LoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "email" || key === "password") {
          nextErrors[key] ??= issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setError("Fix the highlighted fields.");
      const firstInvalid = nextErrors.email ? emailId : passwordId;
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setFieldErrors({});
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error ?? "Sign-in failed. Please try again.");
        setSubmitting(false);
        return;
      }
      router.replace(safeNextPath(nextPath));
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="card-doodle space-y-5 p-6 sm:p-8"
      aria-describedby={error ? errorId : undefined}
    >
      {error && (
        <div id={errorId} role="alert" className="alert-doodle">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={emailId} className="block text-sm font-semibold">
          Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? `${emailId}-err` : undefined}
          className="input-doodle"
        />
        {fieldErrors.email && (
          <p
            id={`${emailId}-err`}
            className="text-sm font-medium text-[#0a0a0a]"
          >
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor={passwordId} className="block text-sm font-semibold">
          Password
        </label>
        <input
          id={passwordId}
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(fieldErrors.password)}
          aria-describedby={
            fieldErrors.password ? `${passwordId}-err` : undefined
          }
          className="input-doodle"
        />
        {fieldErrors.password && (
          <p
            id={`${passwordId}-err`}
            className="text-sm font-medium text-[#0a0a0a]"
          >
            {fieldErrors.password}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="btn-doodle btn-doodle--primary w-full"
      >
        {submitting ? "Signing in…" : "Log in"}
      </button>

      <p className="text-center text-sm text-[#3f3f46]">
        New here?{" "}
        <Link
          href="/signup"
          className="font-semibold text-[#0a0a0a] underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
