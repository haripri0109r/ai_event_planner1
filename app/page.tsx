import Link from "next/link";
import { cookies } from "next/headers";
import React from "react";
import { Card } from "@/components/ui/Card";
import { CheckCircleIcon } from "@/components/ui/Icons";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

const HOW_IT_WORKS = [
  {
    step: "1",
    name: "Mastermind",
    description:
      "Breaks the event into prioritized tasks, assigns owners, and maps out each stage.",
  },
  {
    step: "2",
    name: "Workhorse",
    description:
      "Builds the conflict-free schedule, exact budget split, and execution checklist.",
  },
  {
    step: "3",
    name: "Devil's Advocate",
    description:
      "Audits the plan against real constraints and sends it back for fixes if needed.",
  },
];

const DELIVERABLES = [
  "Conflict-free timelines with clear durations, locations, and owners",
  "Exact budget splits in ₹ with Indian number formatting and a contingency reserve",
  "A stage-by-stage checklist of event essentials you can tick off as you go",
  "A formatted A4 PDF you can download and share with your team",
];

export default async function LandingPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const isSignedIn = await verifySessionToken(token);

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa] text-[#0a0a0a]">
      {/* Slim Header */}
      <header className="border-b border-[#0a0a0a] bg-white">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="inline-flex flex-col">
            <span className="text-[20px] font-bold tracking-tight text-[#0a0a0a]">
              AI Event Planner
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 180 8"
              className="mt-0.5 h-2 w-40 text-[#0a0a0a]"
              fill="none"
            >
              <path
                d="M2 5.5 C 45 1.5, 110 7, 178 3"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <nav aria-label="Account" className="flex items-center gap-3">
            {isSignedIn ? (
              <Link
                href="/plan"
                className="btn-doodle btn-doodle--primary text-sm"
              >
                Open planner
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-[8px] px-3 py-2 text-sm font-semibold text-[#0a0a0a] underline underline-offset-4 hover:bg-[#f4f4f5]"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="btn-doodle btn-doodle--primary text-sm"
                >
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1120px] flex-1 space-y-12 px-4 py-10 sm:px-6 lg:px-8"
      >
        {/* 1. Hero */}
        <section aria-labelledby="hero-heading" className="max-w-2xl space-y-5">
          <h1
            id="hero-heading"
            className="text-[28px] font-bold leading-tight tracking-tight text-[#0a0a0a] sm:text-[36px]"
          >
            Plan smarter. Spend better. Execute perfectly.
          </h1>
          <p className="text-[16px] leading-relaxed text-[#3f3f46]">
            Three AI agents draft, check, and correct your event plan: schedule,
            budget split, and checklist.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isSignedIn ? (
              <Link
                href="/plan"
                className="btn-doodle btn-doodle--primary text-sm"
              >
                Open planner
              </Link>
            ) : (
              <>
                <Link
                  href="/signup"
                  className="btn-doodle btn-doodle--primary text-sm"
                >
                  Get started
                </Link>
                <Link
                  href="/login"
                  className="btn-doodle btn-doodle--ghost text-sm"
                >
                  Log in
                </Link>
              </>
            )}
          </div>
        </section>

        {/* 2. How it works */}
        <section aria-labelledby="how-heading" className="space-y-4">
          <h2
            id="how-heading"
            className="text-[20px] font-semibold text-[#0a0a0a]"
          >
            How it works
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map((item) => (
              <Card key={item.name} as="article" className="p-6">
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#0a0a0a] bg-[#0a0a0a] text-xs font-bold text-[#fafafa]">
                    {item.step}
                  </span>
                  <h3 className="text-[18px] font-semibold text-[#0a0a0a]">
                    {item.name}
                  </h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#3f3f46]">
                  {item.description}
                </p>
              </Card>
            ))}
          </div>
        </section>

        {/* 3. What you get */}
        <section aria-labelledby="what-heading" className="space-y-4">
          <h2
            id="what-heading"
            className="text-[20px] font-semibold text-[#0a0a0a]"
          >
            What you get
          </h2>
          <Card className="p-6">
            <ul className="space-y-3">
              {DELIVERABLES.map((line) => (
                <li
                  key={line}
                  className="flex items-start gap-2.5 text-[16px] text-[#0a0a0a]"
                >
                  <CheckCircleIcon className="mt-1 h-4 w-4 shrink-0 text-[#0a0a0a]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {/* 4. Trust note */}
        <section aria-label="Verification guarantee">
          <p className="rounded-[12px] border border-dashed border-[#0a0a0a] bg-white px-5 py-4 text-[16px] font-medium text-[#0a0a0a]">
            Every budget and schedule is checked by code, not just by the AI.
          </p>
        </section>
      </main>

      {/* 5. Footer */}
      <footer className="border-t border-[#0a0a0a] bg-white">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-4 py-4 text-sm text-[#3f3f46] sm:px-6 lg:px-8">
          <span className="font-medium text-[#0a0a0a]">AI Event Planner</span>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="text-[#0a0a0a] underline underline-offset-4 hover:text-[#3f3f46]"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="text-[#0a0a0a] underline underline-offset-4 hover:text-[#3f3f46]"
            >
              Sign up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
