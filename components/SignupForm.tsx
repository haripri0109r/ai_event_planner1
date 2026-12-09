"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useId, useState } from "react";
import { SignupSchema } from "@/lib/schemas/auth";

type SignupField = "name" | "email" | "password" | "confirmPassword";

export function SignupForm() {
  const router = useRouter();
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const errorId = useId();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<SignupField, string>>
  >({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = SignupSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: Partial<Record<SignupField, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as SignupField | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setError("Fix the highlighted fields.");
      const firstId = nextErrors.name
        ? nameId
        : nextErrors.email
          ? emailId
          : nextErrors.password
            ? passwordId
            : confirmId;
      document.getElementById(firstId)?.focus();
      return;
    }

    setFieldErrors({});
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error ?? "Sign-up failed. Please try again.");
        setSubmitting(false);
        return;
      }
      router.replace("/plan");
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
        <label htmlFor={nameId} className="block text-sm font-semibold">
          Name
        </label>
        <input
          id={nameId}
          name="name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? `${nameId}-err` : undefined}
          className="input-doodle"
        />
        {fieldErrors.name && (
          <p id={`${nameId}-err`} className="text-sm font-medium text-[#0a0a0a]">
            {fieldErrors.name}
          </p>
        )}
      </div>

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
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(fieldErrors.password)}
          aria-describedby={
            fieldErrors.password
              ? `${passwordId}-err ${passwordId}-hint`
              : `${passwordId}-hint`
          }
          className="input-doodle"
        />
        <p id={`${passwordId}-hint`} className="text-xs text-[#3f3f46]">
          At least 10 characters, including a letter and a number.
        </p>
        {fieldErrors.password && (
          <p
            id={`${passwordId}-err`}
            className="text-sm font-medium text-[#0a0a0a]"
          >
            {fieldErrors.password}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor={confirmId} className="block text-sm font-semibold">
          Confirm password
        </label>
        <input
          id={confirmId}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          aria-invalid={Boolean(fieldErrors.confirmPassword)}
          aria-describedby={
            fieldErrors.confirmPassword ? `${confirmId}-err` : undefined
          }
          className="input-doodle"
        />
        {fieldErrors.confirmPassword && (
          <p
            id={`${confirmId}-err`}
            className="text-sm font-medium text-[#0a0a0a]"
          >
            {fieldErrors.confirmPassword}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="btn-doodle btn-doodle--primary w-full"
      >
        {submitting ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-sm text-[#3f3f46]">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#0a0a0a] underline underline-offset-4"
        >
          Log in
        </Link>
      </p>
    </form>
  );
}
