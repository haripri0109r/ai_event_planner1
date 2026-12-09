"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  EventTypeSchema,
  getTodayDateString,
  PlanInputSchema,
  VenueTypeSchema,
  type EventType,
  type PlanInput,
  type VenueType,
} from "@/lib/schemas/plan";

export interface BriefDraft {
  eventType: EventType;
  customEventName: string;
  date: string;
  budget: string;
  guests: string;
  venue: VenueType;
  startTime: string;
  durationHours: string;
}

export function createInitialBriefDraft(): BriefDraft {
  return {
    eventType: "College Fest",
    customEventName: "",
    date: getTodayDateString(),
    budget: "100000",
    guests: "500",
    venue: "Outdoor",
    startTime: "09:00",
    durationHours: "8",
  };
}

interface EventPlannerFormProps {
  draft: BriefDraft;
  onChangeDraft: React.Dispatch<React.SetStateAction<BriefDraft>>;
  onSubmit: (input: PlanInput) => Promise<void>;
  isLoading: boolean;
}

type FieldKey = keyof PlanInput;
type FieldErrors = Partial<Record<FieldKey | "form", string>>;
type BriefStep = 1 | 2 | 3;

const FIELD_ORDER: FieldKey[] = [
  "eventType",
  "customEventName",
  "date",
  "budget",
  "guests",
  "venue",
  "startTime",
  "durationHours",
];

const STEP_FIELDS: Record<BriefStep, FieldKey[]> = {
  1: ["eventType", "customEventName", "date"],
  2: ["budget", "guests"],
  3: FIELD_ORDER,
};

const STEP_META: Array<{ step: BriefStep; label: string }> = [
  { step: 1, label: "Event" },
  { step: 2, label: "Scale and budget" },
  { step: 3, label: "Logistics and review" },
];

function formatInrPreview(raw: string): string {
  const num = Number(raw);
  if (!raw.trim() || !Number.isFinite(num) || num <= 0) return "";
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
}

export function EventPlannerForm({
  draft,
  onChangeDraft,
  onSubmit,
  isLoading,
}: EventPlannerFormProps) {
  const [step, setStep] = useState<BriefStep>(1);
  const [errors, setErrors] = useState<FieldErrors>({});

  const updateField = <K extends keyof BriefDraft>(
    key: K,
    value: BriefDraft[K]
  ) => {
    onChangeDraft((prev) => ({ ...prev, [key]: value }));
  };

  const buildCandidate = () => ({
    eventType: draft.eventType,
    ...(draft.eventType === "Other"
      ? { customEventName: draft.customEventName }
      : {}),
    date: draft.date,
    budget: draft.budget.trim() === "" ? Number.NaN : Number(draft.budget),
    guests: draft.guests.trim() === "" ? Number.NaN : Number(draft.guests),
    venue: draft.venue,
    ...(draft.startTime.trim() !== "" ? { startTime: draft.startTime } : {}),
    ...(draft.durationHours.trim() !== ""
      ? { durationHours: Number(draft.durationHours) }
      : {}),
  });

  const validateSingleField = (field: FieldKey) => {
    const parsed = PlanInputSchema.safeParse(buildCandidate());
    if (parsed.success) {
      setErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return;
    }

    const issue = parsed.error.issues.find((i) => i.path[0] === field);
    setErrors((prev) => {
      const next = { ...prev };
      if (issue) {
        next[field] = issue.message;
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handleFieldBlur =
    (field: FieldKey) => (e: React.FocusEvent<HTMLElement>) => {
      if (
        e.relatedTarget instanceof HTMLButtonElement &&
        (e.relatedTarget.type === "submit" ||
          e.relatedTarget.dataset.navButton === "true")
      ) {
        return;
      }
      validateSingleField(field);
    };

  const focusFieldById = (id: string) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el instanceof HTMLElement) {
        el.focus();
      }
    });
  };

  const focusFirstInvalid = (nextErrors: FieldErrors, fields: FieldKey[]) => {
    for (const key of fields) {
      if (nextErrors[key]) {
        focusFieldById(key);
        break;
      }
    }
  };

  const validateStep = (targetStep: BriefStep): PlanInput | null => {
    const allowedFields = STEP_FIELDS[targetStep];
    const parsed = PlanInputSchema.safeParse(buildCandidate());
    if (parsed.success) {
      setErrors({});
      return parsed.data;
    }

    const nextErrors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = (issue.path[0] as FieldKey) || "form";
      if (allowedFields.includes(key as FieldKey) && !nextErrors[key]) {
        nextErrors[key] = issue.message;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      focusFirstInvalid(nextErrors, allowedFields);
      return null;
    }

    setErrors({});
    return null;
  };

  const handleNext = () => {
    const parsed = PlanInputSchema.safeParse(buildCandidate());
    const allowedFields = STEP_FIELDS[step];
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = (issue.path[0] as FieldKey) || "form";
        if (allowedFields.includes(key as FieldKey) && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        focusFirstInvalid(nextErrors, allowedFields);
        return;
      }
    }

    setErrors({});
    setStep((prev) => (prev === 1 ? 2 : 3));
  };

  const handleBack = () => {
    setErrors({});
    setStep((prev) => (prev === 3 ? 2 : 1));
  };

  const handleJumpToField = (targetStep: BriefStep, fieldId: FieldKey) => {
    setErrors({});
    setStep(targetStep);
    focusFieldById(fieldId);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step !== 3) {
      handleNext();
      return;
    }

    const validData = validateStep(3);
    if (!validData) {
      return;
    }

    await onSubmit(validData);
  };

  const currentStepLabel =
    STEP_META.find((item) => item.step === step)?.label ?? "Event";

  const eventSummaryValue =
    draft.eventType === "Other" && draft.customEventName.trim()
      ? `Other (${draft.customEventName.trim()})`
      : draft.eventType;

  return (
    <div className="animate-fade-in mx-auto w-full max-w-[640px] space-y-8">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#0a0a0a]">
          Event Brief
        </h1>
        <p className="mt-1 text-[16px] text-[#3f3f46]">
          Enter your event parameters in three short steps.
        </p>
      </div>

      {/* Numbered 3-step progress indicator */}
      <nav aria-label="Brief steps">
        <ol className="grid grid-cols-3 gap-3">
          {STEP_META.map((item) => {
            const isCurrent = step === item.step;
            const isDone = step > item.step;
            return (
              <li
                key={item.step}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-sm ${
                  isCurrent
                    ? "border-[#0a0a0a] bg-white font-semibold text-[#0a0a0a] shadow-[2px_2px_0_#0a0a0a]"
                    : isDone
                      ? "border-[#0a0a0a] bg-[#f4f4f5] font-medium text-[#0a0a0a]"
                      : "border-dashed border-[#0a0a0a] bg-white text-[#3f3f46]"
                }`}
              >
                <span
                  className={`tabular-nums inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#0a0a0a] text-xs font-bold ${
                    isCurrent || isDone
                      ? "bg-[#0a0a0a] text-[#fafafa]"
                      : "bg-white text-[#0a0a0a]"
                  }`}
                >
                  {item.step}
                </span>
                <span className="truncate">{item.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit} noValidate className="space-y-8">
          <div className="border-b border-[#0a0a0a] pb-4">
            <h2 className="text-[20px] font-semibold text-[#0a0a0a]">
              {step}. {currentStepLabel}
            </h2>
          </div>

          {step === 1 && (
            <div className="space-y-6">
              <Select
                id="eventType"
                name="eventType"
                label="Event type"
                value={draft.eventType}
                onChange={(e) =>
                  updateField("eventType", e.target.value as EventType)
                }
                onBlur={handleFieldBlur("eventType")}
                error={errors.eventType}
                helperText="Tailors checklist coverage and budget categories."
              >
                {EventTypeSchema.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>

              {draft.eventType === "Other" && (
                <Input
                  id="customEventName"
                  name="customEventName"
                  type="text"
                  label="Custom event name"
                  maxLength={100}
                  value={draft.customEventName}
                  onChange={(e) =>
                    updateField("customEventName", e.target.value)
                  }
                  onBlur={handleFieldBlur("customEventName")}
                  placeholder="e.g., Community Hackathon"
                  error={errors.customEventName}
                  helperText="Maximum 100 characters."
                />
              )}

              <Input
                id="date"
                name="date"
                type="date"
                label="Event date"
                min={getTodayDateString()}
                value={draft.date}
                onChange={(e) => updateField("date", e.target.value)}
                onBlur={handleFieldBlur("date")}
                error={errors.date}
                helperText="Must be today or a future date."
              />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <Input
                id="budget"
                name="budget"
                type="number"
                label="Total budget (INR)"
                min={1}
                max={100000000}
                step={1}
                value={draft.budget}
                onChange={(e) => updateField("budget", e.target.value)}
                onBlur={handleFieldBlur("budget")}
                trailingPreview={formatInrPreview(draft.budget)}
                error={errors.budget}
                helperText="Allocations sum to this exact amount, with ≥5% Contingency."
                className="tabular-nums"
              />

              <Input
                id="guests"
                name="guests"
                type="number"
                label="Expected guests"
                min={1}
                max={10000}
                step={1}
                value={draft.guests}
                onChange={(e) => updateField("guests", e.target.value)}
                onBlur={handleFieldBlur("guests")}
                error={errors.guests}
                helperText="Integer between 1 and 10,000."
                className="tabular-nums"
              />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8">
              <div className="space-y-6">
                <Select
                  id="venue"
                  name="venue"
                  label="Venue setting"
                  value={draft.venue}
                  onChange={(e) =>
                    updateField("venue", e.target.value as VenueType)
                  }
                  onBlur={handleFieldBlur("venue")}
                  error={errors.venue}
                  helperText="Outdoor venues trigger weather & power backup checks."
                >
                  {VenueTypeSchema.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <Input
                    id="startTime"
                    name="startTime"
                    type="time"
                    label="Start time"
                    value={draft.startTime}
                    onChange={(e) => updateField("startTime", e.target.value)}
                    onBlur={handleFieldBlur("startTime")}
                    error={errors.startTime}
                    helperText="Optional (24h)."
                    className="tabular-nums"
                  />

                  <Input
                    id="durationHours"
                    name="durationHours"
                    type="number"
                    label="Duration (hrs)"
                    min={1}
                    max={24}
                    step={1}
                    value={draft.durationHours}
                    onChange={(e) =>
                      updateField("durationHours", e.target.value)
                    }
                    onBlur={handleFieldBlur("durationHours")}
                    error={errors.durationHours}
                    helperText="Optional (1–24)."
                    className="tabular-nums"
                  />
                </div>
              </div>

              {/* Read-only summary card of all inputs with Edit links */}
              <section
                aria-labelledby="brief-summary-heading"
                className="rounded-[12px] border border-[#0a0a0a] bg-[#f4f4f5] p-4 sm:p-5"
              >
                <h3
                  id="brief-summary-heading"
                  className="text-sm font-semibold uppercase tracking-wider text-[#0a0a0a]"
                >
                  Review your brief
                </h3>
                <dl className="mt-3 divide-y divide-[#0a0a0a]/20 text-sm">
                  <div className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[#3f3f46]">Event</dt>
                    <dd className="flex items-center gap-3 font-medium text-[#0a0a0a]">
                      <span>{eventSummaryValue}</span>
                      <button
                        type="button"
                        onClick={() => handleJumpToField(1, "eventType")}
                        className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[#3f3f46]">Date</dt>
                    <dd className="flex items-center gap-3 font-medium text-[#0a0a0a]">
                      <span className="tabular-nums">
                        {draft.date || "Not set"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToField(1, "date")}
                        className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[#3f3f46]">Budget</dt>
                    <dd className="flex items-center gap-3 font-medium text-[#0a0a0a]">
                      <span className="tabular-nums">
                        {formatInrPreview(draft.budget) || draft.budget || "Not set"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToField(2, "budget")}
                        className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[#3f3f46]">Guests</dt>
                    <dd className="flex items-center gap-3 font-medium text-[#0a0a0a]">
                      <span className="tabular-nums">
                        {draft.guests
                          ? Number(draft.guests).toLocaleString("en-IN")
                          : "Not set"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToField(2, "guests")}
                        className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[#3f3f46]">Venue</dt>
                    <dd className="flex items-center gap-3 font-medium text-[#0a0a0a]">
                      <span>{draft.venue}</span>
                      <button
                        type="button"
                        onClick={() => handleJumpToField(3, "venue")}
                        className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[#3f3f46]">Schedule window</dt>
                    <dd className="flex items-center gap-3 font-medium text-[#0a0a0a]">
                      <span className="tabular-nums">
                        {draft.startTime || "09:00"} ·{" "}
                        {draft.durationHours || "8"} hrs
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToField(3, "startTime")}
                        className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          )}

          {/* Bottom step navigation */}
          <div className="flex items-center justify-between gap-4 border-t border-[#0a0a0a] pt-6">
            {step > 1 ? (
              <Button
                type="button"
                variant="secondary"
                data-nav-button="true"
                onClick={handleBack}
                disabled={isLoading}
              >
                Back
              </Button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <Button
                key="brief-next"
                type="button"
                variant="primary"
                data-nav-button="true"
                onClick={handleNext}
              >
                Next
              </Button>
            ) : (
              <Button
                key="brief-submit"
                type="submit"
                variant="primary"
                isLoading={isLoading}
                loadingText="Planning…"
              >
                Generate plan
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
