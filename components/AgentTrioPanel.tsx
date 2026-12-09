"use client";

import React from "react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  SpinnerIcon,
} from "@/components/ui/Icons";
import type { PlanResponse } from "@/lib/schemas/plan";

export type PipelineStatus = "Pending" | "Running" | "Completed" | "Failed";

interface AgentTrioPanelProps {
  isLoading: boolean;
  apiError: string | null;
  result: PlanResponse | null;
  onBackToBrief: () => void;
  onRetry: () => void;
}

function StatusChip({ status }: { status: PipelineStatus }) {
  const config: Record<
    PipelineStatus,
    { variant: BadgeVariant; icon: React.ReactNode }
  > = {
    Pending: {
      variant: "neutral",
      icon: <ClockIcon className="h-3.5 w-3.5" />,
    },
    Running: {
      variant: "running",
      icon: <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />,
    },
    Completed: {
      variant: "pass",
      icon: <CheckCircleIcon className="h-3.5 w-3.5" />,
    },
    Failed: {
      variant: "warn",
      icon: <AlertCircleIcon className="h-3.5 w-3.5" />,
    },
  };

  const { variant, icon } = config[status];
  return (
    <Badge variant={variant} icon={icon}>
      {status}
    </Badge>
  );
}

export function AgentTrioPanel({
  isLoading,
  apiError,
  result,
  onBackToBrief,
  onRetry,
}: AgentTrioPanelProps) {
  const status: PipelineStatus = isLoading
    ? "Running"
    : apiError
      ? "Failed"
      : result
        ? "Completed"
        : "Pending";

  const verdict = result?.audit.final_verdict;
  const rounds = result?.metadata.iterations_count ?? 0;
  const corrections = result?.metadata.corrections_count ?? 0;

  const cardBorderStyle =
    status === "Running"
      ? "border-dotted"
      : status === "Failed"
        ? "border-dashed"
        : "border-solid";

  const steps = [
    {
      number: 1,
      name: "Mastermind",
      role: "Breaks the event brief into prioritized tasks and assigns owners.",
      currentTask: result
        ? `${result.mastermind.tasks.length} tasks created and assigned`
        : isLoading
          ? "Decomposing event constraints into actionable steps…"
          : apiError
            ? "Halted before completion"
            : "Waiting to start",
      roundLabel: result
        ? `Round 1 · ${result.mastermind.tasks.length} tasks`
        : isLoading
          ? "Round 1 in progress"
          : "Round 1",
      verdictBadge: null as React.ReactNode,
    },
    {
      number: 2,
      name: "Workhorse",
      role: "Drafts the conflict-free schedule, exact INR budget, and checklist.",
      currentTask: result
        ? `${result.plan.schedule.length} slots · ${result.plan.budget_split.length} budget lines · ${result.plan.checklist.length} checks`
        : isLoading
          ? "Drafting schedule, INR budget split, and checklist…"
          : apiError
            ? "Halted due to pipeline error"
            : "Waiting for Mastermind",
      roundLabel: result
        ? `Rounds: ${rounds} · Fixes: ${corrections}`
        : isLoading
          ? "Drafting initial plan"
          : "Round 1",
      verdictBadge: null as React.ReactNode,
    },
    {
      number: 3,
      name: "Devil's Advocate",
      role: "Audits for budget gaps, time clashes, and venue risks.",
      currentTask: result
        ? `Audited ${rounds} round(s) · ${corrections} correction(s)`
        : isLoading
          ? "Auditing overspending, time clashes, and missing items…"
          : apiError
            ? "Audit could not complete"
            : "Waiting for Workhorse draft",
      roundLabel: result
        ? `Round ${rounds} · Corrections: ${corrections}`
        : isLoading
          ? "Reviewing draft"
          : "Review pending",
      verdictBadge: verdict ? (
        <Badge
          variant={verdict === "PASS" ? "pass" : "warn"}
          icon={
            verdict === "PASS" ? (
              <CheckCircleIcon className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangleIcon className="h-3.5 w-3.5" />
            )
          }
        >
          {verdict}
        </Badge>
      ) : null,
    },
  ];

  return (
    <section
      aria-labelledby="pipeline-heading"
      className="animate-fade-in mx-auto w-full max-w-[1120px] space-y-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            id="pipeline-heading"
            className="text-[28px] font-bold leading-tight tracking-tight text-[#0a0a0a]"
          >
            Running Agent Pipeline
          </h1>
          <p className="mt-1 text-[16px] text-[#3f3f46]">
            Mastermind, Workhorse, and Devil&apos;s Advocate are collaborating on
            your event plan.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onBackToBrief}
          disabled={isLoading}
        >
          Back to brief
        </Button>
      </div>

      {/* Horizontal stepper on desktop (md:grid-cols-3), vertical on mobile */}
      <ol className="relative grid grid-cols-1 gap-6 md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.name} className="relative flex">
            {index < steps.length - 1 && (
              <div
                aria-hidden="true"
                className="hidden md:block absolute top-1/2 -right-6 z-0 h-0.5 w-6 -translate-y-1/2 bg-[#0a0a0a]"
              />
            )}
            <Card
              as="article"
              className={`relative z-10 flex w-full flex-col justify-between p-6 ${cardBorderStyle}`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="tabular-nums inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#0a0a0a] bg-[#0a0a0a] text-xs font-bold text-[#fafafa]">
                      {step.number}
                    </span>
                    <h2 className="text-[20px] font-semibold text-[#0a0a0a]">
                      {step.name}
                    </h2>
                  </div>
                  <StatusChip status={status} />
                </div>

                <p className="text-sm text-[#3f3f46]">{step.role}</p>

                {isLoading && (
                  <div
                    aria-hidden="true"
                    className="h-1.5 w-full overflow-hidden rounded-full border border-[#0a0a0a] bg-[#f4f4f5]"
                  >
                    <div className="animate-progress-bar h-full w-1/3 bg-[#0a0a0a]" />
                  </div>
                )}

                <p className="text-[16px] font-medium text-[#0a0a0a]">
                  {step.currentTask}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between gap-2 border-t border-[#0a0a0a] pt-3 text-xs font-medium text-[#3f3f46]">
                <span className="tabular-nums">{step.roundLabel}</span>
                {step.verdictBadge}
              </div>
            </Card>
          </li>
        ))}
      </ol>

      {apiError && (
        <div
          role="alert"
          className="alert-doodle flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#0a0a0a]" />
            <div>
              <p className="font-semibold text-[#0a0a0a]">
                Unable to generate plan
              </p>
              <p className="mt-0.5 text-sm text-[#3f3f46]">{apiError}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Button type="button" variant="secondary" onClick={onBackToBrief}>
              Edit brief
            </Button>
            <Button type="button" variant="primary" onClick={onRetry}>
              Retry
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
