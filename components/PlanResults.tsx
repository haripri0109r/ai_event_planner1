"use client";

import React, { useRef, useState } from "react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CopyIcon,
  DownloadIcon,
  MapPinIcon,
  PencilIcon,
} from "@/components/ui/Icons";
import { buildPlanPdf, buildPlanPdfFilename } from "@/lib/pdf/planPdf";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Table } from "@/components/ui/Table";
import type { ChecklistItem, PlanResponse } from "@/lib/schemas/plan";

interface PlanResultsProps {
  result: PlanResponse;
  onEditBrief: () => void;
  onShowToast: (message: string) => void;
}

type PlanTab = "timeline" | "budget" | "checklist" | "audit";

const TABS: Array<{ id: PlanTab; label: string }> = [
  { id: "timeline", label: "Timeline" },
  { id: "budget", label: "Budget" },
  { id: "checklist", label: "Checklist" },
  { id: "audit", label: "Audit" },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function computeDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined
  ) {
    return 0;
  }
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

function formatDurationPill(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return `${minutes / 60}h`;
  }
  if (minutes > 60) {
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }
  return `${minutes} min`;
}

function buildPlainTextSummary(result: PlanResponse): string {
  const lines: string[] = [];
  const label =
    result.input.eventType === "Other" && result.input.customEventName
      ? result.input.customEventName
      : result.input.eventType;

  lines.push(`AI EVENT PLANNER — ${label}`);
  lines.push(
    `Date: ${result.input.date} | Venue: ${result.input.venue} | Guests: ${result.input.guests} | Budget: ${formatInr(result.input.budget)}`
  );
  lines.push(
    `Verdict: ${result.audit.final_verdict} | Rounds: ${result.metadata.iterations_count} | Corrections: ${result.metadata.corrections_count}`
  );
  lines.push("");
  lines.push("TIMELINE");
  for (const item of result.plan.schedule) {
    lines.push(
      `- ${item.time_start}–${item.time_end}: ${item.title} (${item.owner})`
    );
  }
  lines.push("");
  lines.push("BUDGET SPLIT");
  for (const b of result.plan.budget_split) {
    lines.push(
      `- ${b.category}: ${formatInr(b.amount)} (${b.percentage}%) — ${b.notes}`
    );
  }
  const totalAllocated = result.plan.budget_split.reduce(
    (sum, b) => sum + b.amount,
    0
  );
  lines.push(
    `Total allocated: ${formatInr(totalAllocated)} of ${formatInr(result.input.budget)}`
  );
  lines.push("");
  lines.push("CHECKLIST");
  for (const c of result.plan.checklist) {
    lines.push(`- [${c.stage}] ${c.item} (${c.owner})`);
  }
  return lines.join("\n");
}

function getItemPriority(
  item: ChecklistItem,
  taskPriorities: Map<string, "high" | "medium" | "low">
): "High" | "Medium" | "Low" {
  const mapped = taskPriorities.get(item.stage);
  if (item.essential) return "High";
  if (mapped === "low") return "Low";
  return "Medium";
}

export function PlanResults({
  result,
  onEditBrief,
  onShowToast,
}: PlanResultsProps) {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<PlanTab>("timeline");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const eventLabel =
    result.input.eventType === "Other" && result.input.customEventName
      ? result.input.customEventName
      : result.input.eventType;

  const totalAllocated = result.plan.budget_split.reduce(
    (sum, item) => sum + item.amount,
    0
  );
  const isBudgetExact = totalAllocated === result.input.budget;

  const completedChecklistCount = result.plan.checklist.filter((c) =>
    Boolean(checkedIds[c.id])
  ).length;

  const taskPriorities = new Map<string, "high" | "medium" | "low">();
  for (const t of result.mastermind.tasks) {
    if (!taskPriorities.has(t.stage)) {
      taskPriorities.set(t.stage, t.priority);
    }
  }

  const checklistGroups: Array<{
    title: string;
    items: ChecklistItem[];
  }> = [
    {
      title: "Before Event",
      items: result.plan.checklist.filter(
        (c) => c.stage === "Pre-Event" || c.stage === "Setup"
      ),
    },
    {
      title: "Event Day",
      items: result.plan.checklist.filter((c) => c.stage === "During Event"),
    },
    {
      title: "After Event",
      items: result.plan.checklist.filter((c) => c.stage === "Post-Event"),
    },
  ];

  const toggleChecklistItem = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextSummary(result));
      onShowToast("Plan copied to clipboard");
    } catch {
      onShowToast("Unable to copy to clipboard");
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const fontResponse = await fetch("/fonts/NotoSans-Regular.ttf");
      if (!fontResponse.ok) {
        throw new Error("Font unavailable");
      }
      const fontBytes = await fontResponse.arrayBuffer();
      const pdfBytes = await buildPlanPdf(result, fontBytes);
      const blob = new Blob([new Uint8Array(pdfBytes)], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildPlanPdfFilename(result);
      link.click();
      URL.revokeObjectURL(url);
      onShowToast("PDF downloaded");
    } catch {
      onShowToast("Unable to generate PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = TABS[nextIndex];
      if (nextTab) {
        setActiveTab(nextTab.id);
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  return (
    <section
      aria-labelledby="results-heading"
      className="animate-fade-in mx-auto w-full max-w-[1120px] space-y-8"
    >
      {/* Summary Bar */}
      <Card className="p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                id="results-heading"
                className="text-[28px] font-bold leading-tight tracking-tight text-[#0a0a0a]"
              >
                {eventLabel}
              </h1>
            </div>

            <p className="tabular-nums text-[16px] text-[#3f3f46]">
              {result.input.date} ·{" "}
              {result.input.guests.toLocaleString("en-IN")} guests ·{" "}
              {formatInr(result.input.budget)} · {result.input.venue} ·{" "}
              {result.metadata.iterations_count} review round(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyText}
            >
              <CopyIcon className="h-3.5 w-3.5" />
              Copy as text
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={downloadingPdf}
              loadingText="Building PDF…"
              onClick={handleDownloadPdf}
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              Download PDF
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onEditBrief}
            >
              <PencilIcon className="h-3.5 w-3.5" />
              Edit brief
            </Button>
          </div>
        </div>
      </Card>

      {/* Tabs across the top: horizontal on desktop, scrollable row on mobile */}
      <div className="space-y-6">
        <div
          role="tablist"
          aria-label="Plan sections"
          className="flex overflow-x-auto whitespace-nowrap rounded-[12px] border border-[#0a0a0a] bg-white p-1.5 shadow-[3px_3px_0_#0a0a0a]"
        >
          {TABS.map((tab, index) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] px-4 py-2 text-sm font-semibold transition-colors duration-150 ${
                  selected
                    ? "bg-[#0a0a0a] text-[#fafafa]"
                    : "bg-white text-[#3f3f46] hover:bg-[#f4f4f5] hover:text-[#0a0a0a]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 1. Timeline Tab */}
        {activeTab === "timeline" && (
          <div
            id="panel-timeline"
            role="tabpanel"
            aria-labelledby="tab-timeline"
            className="animate-fade-in"
          >
            <Card as="article" className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0a0a0a] pb-4">
                <h2 className="text-[20px] font-semibold text-[#0a0a0a]">
                  Event Timeline
                </h2>
                <span className="tabular-nums text-sm font-medium text-[#3f3f46]">
                  Conflict-free · {result.plan.schedule.length} slots
                </span>
              </div>

              <ol className="mt-4 divide-y divide-[#0a0a0a]/20">
                {result.plan.schedule.map((slot) => {
                  const mins = computeDurationMinutes(
                    slot.time_start,
                    slot.time_end
                  );
                  return (
                    <li
                      key={slot.id}
                      tabIndex={0}
                      className="flex flex-col gap-3 rounded-[8px] px-3 py-4 transition-colors duration-150 hover:bg-[#f4f4f5] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                        <div className="flex items-center gap-2.5">
                          <span className="tabular-nums font-mono text-sm font-semibold text-[#0a0a0a]">
                            {slot.time_start} – {slot.time_end}
                          </span>
                          <Badge variant="solid">
                            {formatDurationPill(mins)}
                          </Badge>
                        </div>
                        <div>
                          <p className="text-[16px] font-medium text-[#0a0a0a]">
                            {slot.title}
                          </p>
                          {slot.notes && (
                            <p className="text-sm text-[#3f3f46]">
                              {slot.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#3f3f46]">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <MapPinIcon className="h-3.5 w-3.5" />
                          {result.input.venue}
                        </span>
                        <Badge variant="neutral">{slot.owner}</Badge>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          </div>
        )}

        {/* 2. Budget Tab */}
        {activeTab === "budget" && (
          <div
            id="panel-budget"
            role="tabpanel"
            aria-labelledby="tab-budget"
            className="animate-fade-in"
          >
            <Card as="article" className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0a0a0a] pb-4">
                <h2 className="text-[20px] font-semibold text-[#0a0a0a]">
                  Budget Allocation
                </h2>
                <span className="tabular-nums text-sm font-medium text-[#3f3f46]">
                  Exact INR split · ≥5% Contingency
                </span>
              </div>

              <div className="mt-4">
                <Table>
                  <thead>
                    <tr className="border-b border-[#0a0a0a] text-xs font-semibold uppercase tracking-wider text-[#3f3f46]">
                      <th className="py-3 pr-4 text-left">Category</th>
                      <th className="py-3 pr-4 text-left">Amount</th>
                      <th className="py-3 pr-4 min-w-[180px] text-left">
                        Share
                      </th>
                      <th className="py-3 text-left">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0a0a0a]/20">
                    {result.plan.budget_split.map((row) => {
                      const isContingency =
                        row.category.trim().toLowerCase() === "contingency";
                      return (
                        <tr
                          key={row.category}
                          className={isContingency ? "bg-[#f4f4f5]" : ""}
                        >
                          <td className="py-3.5 pr-4 font-medium text-[#0a0a0a]">
                            <div className="flex items-center gap-2">
                              <span>{row.category}</span>
                              {isContingency && (
                                <Badge variant="solid">Reserve</Badge>
                              )}
                            </div>
                          </td>
                          <td className="tabular-nums py-3.5 pr-4 font-semibold text-[#0a0a0a]">
                            {formatInr(row.amount)}
                          </td>
                          <td className="py-3.5 pr-4">
                            <ProgressBar
                              value={row.percentage}
                              max={100}
                              label={`${row.category} budget share`}
                              textValue={`${row.percentage}%`}
                            />
                          </td>
                          <td className="py-3.5 text-sm text-[#3f3f46]">
                            {row.notes}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#0a0a0a] bg-[#f4f4f5]">
                      <td
                        colSpan={4}
                        className="px-3 py-3.5 text-[16px] font-semibold text-[#0a0a0a]"
                      >
                        <span className="tabular-nums inline-flex items-center gap-2">
                          {isBudgetExact && (
                            <CheckCircleIcon className="h-4 w-4 text-[#0a0a0a]" />
                          )}
                          Total allocated: {formatInr(totalAllocated)} of{" "}
                          {formatInr(result.input.budget)}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </Card>
          </div>
        )}

        {/* 3. Checklist Tab */}
        {activeTab === "checklist" && (
          <div
            id="panel-checklist"
            role="tabpanel"
            aria-labelledby="tab-checklist"
            className="animate-fade-in"
          >
            <Card as="article" className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#0a0a0a] pb-4">
                <div>
                  <h2 className="text-[20px] font-semibold text-[#0a0a0a]">
                    Execution Checklist
                  </h2>
                  <p className="mt-0.5 text-sm text-[#3f3f46]">
                    Grouped by stage. Use Space or click to track completion.
                  </p>
                </div>
                <div className="w-full sm:w-64">
                  <ProgressBar
                    value={completedChecklistCount}
                    max={result.plan.checklist.length}
                    label="Checklist completion progress"
                    textValue={`${completedChecklistCount} of ${result.plan.checklist.length} done`}
                  />
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
                {checklistGroups.map((group) => (
                  <fieldset
                    key={group.title}
                    className="rounded-[12px] border border-[#0a0a0a] bg-[#f4f4f5] p-4"
                  >
                    <legend className="px-2 text-xs font-bold uppercase tracking-wider text-[#0a0a0a]">
                      {group.title}
                    </legend>
                    {group.items.length === 0 ? (
                      <p className="mt-2 text-sm text-[#3f3f46]">
                        No items in this stage.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-3.5">
                        {group.items.map((item) => {
                          const checkboxId = `chk-${item.id}`;
                          const checked = Boolean(checkedIds[item.id]);
                          const priority = getItemPriority(
                            item,
                            taskPriorities
                          );
                          const pVariant: BadgeVariant =
                            priority === "High"
                              ? "high"
                              : priority === "Medium"
                                ? "warn"
                                : "neutral";

                          return (
                            <li
                              key={item.id}
                              className="flex items-start gap-3"
                            >
                              <input
                                id={checkboxId}
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleChecklistItem(item.id)}
                                className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#0a0a0a]"
                              />
                              <label
                                htmlFor={checkboxId}
                                className="flex-1 cursor-pointer text-sm leading-relaxed"
                              >
                                <span
                                  className={
                                    checked
                                      ? "text-[#3f3f46] line-through"
                                      : "font-medium text-[#0a0a0a]"
                                  }
                                >
                                  {item.item}
                                </span>
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <Badge variant={pVariant}>{priority}</Badge>
                                  <span className="text-xs text-[#3f3f46]">
                                    {item.owner}
                                  </span>
                                </div>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </fieldset>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* 4. Audit Tab */}
        {activeTab === "audit" && (
          <div
            id="panel-audit"
            role="tabpanel"
            aria-labelledby="tab-audit"
            className="animate-fade-in"
          >
            <Card as="article" className="space-y-8 p-6">
              {/* Verdict at the top */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0a0a0a] pb-4">
                <div>
                  <h2 className="text-[20px] font-semibold text-[#0a0a0a]">
                    Devil&apos;s Advocate Audit Report
                  </h2>
                  <p className="mt-0.5 text-sm text-[#3f3f46]">
                    Independent review across {result.metadata.iterations_count}{" "}
                    round(s) · {result.metadata.corrections_count}{" "}
                    correction(s) applied
                  </p>
                </div>
                <Badge
                  variant={
                    result.audit.final_verdict === "PASS" ? "pass" : "warn"
                  }
                  icon={
                    result.audit.final_verdict === "PASS" ? (
                      <CheckCircleIcon className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangleIcon className="h-3.5 w-3.5" />
                    )
                  }
                >
                  Final Verdict: {result.audit.final_verdict}
                </Badge>
              </div>

              {/* Numbered review rounds */}
              <div className="space-y-4">
                {result.audit.iterations.map((iter) => {
                  const isPass = iter.reviewer_verdict === "PASS";
                  return (
                    <section
                      key={iter.round}
                      aria-label={`Review Round ${iter.round}`}
                      className={`rounded-[12px] border p-5 ${
                        isPass
                          ? "border-solid border-[#0a0a0a] bg-[#f4f4f5]"
                          : "border-dashed border-[#0a0a0a] bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[16px] font-semibold text-[#0a0a0a]">
                          Review Round {iter.round}
                        </h3>
                        <Badge
                          variant={isPass ? "pass" : "warn"}
                          icon={
                            isPass ? (
                              <CheckCircleIcon className="h-3.5 w-3.5" />
                            ) : (
                              <AlertTriangleIcon className="h-3.5 w-3.5" />
                            )
                          }
                        >
                          {iter.reviewer_verdict}
                        </Badge>
                      </div>

                      {iter.validator_issues.length > 0 && (
                        <div className="mt-3 text-sm">
                          <p className="font-semibold text-[#0a0a0a]">
                            Deterministic validator findings:
                          </p>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-[#3f3f46]">
                            {iter.validator_issues.map((v, idx) => (
                              <li key={idx}>{v}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {iter.issues_found.length > 0 ? (
                        <div className="mt-3 text-sm">
                          <p className="font-semibold text-[#0a0a0a]">
                            Advocate findings:
                          </p>
                          <ul className="mt-2 space-y-2">
                            {iter.issues_found.map((issue) => {
                              const sevVariant: BadgeVariant =
                                issue.severity === "high"
                                  ? "high"
                                  : issue.severity === "medium"
                                    ? "warn"
                                    : "neutral";
                              return (
                                <li
                                  key={issue.id}
                                  className="rounded-[8px] border border-[#0a0a0a] bg-white p-3"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant={sevVariant}>
                                      {issue.severity.toUpperCase()}
                                    </Badge>
                                    <span className="text-xs font-semibold uppercase text-[#3f3f46]">
                                      {issue.category}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-sm font-medium text-[#0a0a0a]">
                                    {issue.description}
                                  </p>
                                  <p className="mt-1 text-xs text-[#3f3f46]">
                                    Fix instruction: {issue.fix_instruction}
                                  </p>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : (
                        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-[#0a0a0a]">
                          <CheckCircleIcon className="h-4 w-4 shrink-0" />
                          All deterministic and reviewer checks passed.
                        </p>
                      )}

                      {iter.corrections_applied.length > 0 && (
                        <div className="mt-3 text-sm">
                          <p className="font-semibold text-[#0a0a0a]">
                            Corrections made:
                          </p>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-[#3f3f46]">
                            {iter.corrections_applied.map((c, idx) => (
                              <li key={idx}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>

              {/* Identified Risks & Mitigations */}
              <div className="border-t border-[#0a0a0a] pt-6">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#3f3f46]">
                  Identified Risks &amp; Mitigations
                </h3>
                <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {result.audit.risks.map((r, idx) => (
                    <li
                      key={idx}
                      className="rounded-[8px] border border-[#0a0a0a] bg-[#f4f4f5] p-3.5 text-sm"
                    >
                      <p className="font-semibold text-[#0a0a0a]">{r.risk}</p>
                      <p className="mt-1 text-[#3f3f46]">
                        Mitigation: {r.mitigation}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Mastermind Task Breakdown */}
              <div className="border-t border-[#0a0a0a] pt-6">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#3f3f46]">
                  Mastermind Task Breakdown ({result.mastermind.tasks.length}{" "}
                  steps)
                </h3>
                <p className="mt-1 text-sm text-[#3f3f46]">
                  {result.mastermind.strategy_notes}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {result.mastermind.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-start justify-between gap-2 rounded-[8px] border border-[#0a0a0a] bg-white p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-[#0a0a0a]">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#3f3f46]">
                          {task.assigned_to} · {task.stage}
                        </p>
                      </div>
                      <Badge variant="neutral">{task.priority}</Badge>
                    </div>
                  ))}
                </div>
              </div>

              {/* Remaining warnings shown last */}
              {result.metadata.warnings.length > 0 && (
                <div role="alert" className="alert-doodle">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#0a0a0a]">
                    <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                    Remaining Audit Warnings
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#3f3f46]">
                    {result.metadata.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </section>
  );
}
