"use client";

import dynamic from "next/dynamic";
import React, { useRef, useState } from "react";
import { AgentTrioPanel } from "@/components/AgentTrioPanel";
import {
  createInitialBriefDraft,
  EventPlannerForm,
  type BriefDraft,
} from "@/components/EventPlannerForm";
import { LogoutButton } from "@/components/LogoutButton";
import { SplashScreen } from "@/components/SplashScreen";
import { Toast } from "@/components/ui/Toast";
import type { PlanInput, PlanResponse } from "@/lib/schemas/plan";

const PlanResults = dynamic(
  () => import("@/components/PlanResults").then((m) => m.PlanResults),
  { ssr: false }
);

type AppStage = "brief" | "running" | "plan";

export function PlannerWorkspace() {
  const [stage, setStage] = useState<AppStage>("brief");
  const [briefDraft, setBriefDraft] = useState<BriefDraft>(() =>
    createInitialBriefDraft()
  );
  const [lastInput, setLastInput] = useState<PlanInput | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<PlanResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [stageAnnouncement, setStageAnnouncement] = useState(
    "Event Brief stage."
  );

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const handlePlanSubmit = async (input: PlanInput) => {
    setLastInput(input);
    setStage("running");
    setIsLoading(true);
    setApiError(null);
    setStageAnnouncement(
      "Running stage: Mastermind, Workhorse, and Devil's Advocate are generating your plan."
    );

    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      const data = (await response.json()) as PlanResponse & { error?: string };

      if (!response.ok) {
        const message =
          data.error || "Unable to generate the event plan. Please try again.";
        setApiError(message);
        return;
      }

      setResult(data);
      setStage("plan");
      setStageAnnouncement(
        `Plan stage: ${data.audit.final_verdict} in ${data.metadata.iterations_count} round(s).`
      );
    } catch {
      setApiError(
        "Network error while contacting the planning service. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackToBrief = () => {
    setApiError(null);
    setStage("brief");
    setStageAnnouncement("Event Brief stage.");
  };

  const handleRetry = () => {
    if (lastInput) {
      void handlePlanSubmit(lastInput);
    } else {
      handleBackToBrief();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa] text-[#0a0a0a]">
      <SplashScreen />

      {/* Slim Full-Width Header */}
      <header className="border-b border-[#0a0a0a] bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-6 py-4 lg:px-8">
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

          <div className="flex items-center gap-4">
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Main Workspace: Only one stage visible at a time */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-8 lg:px-8"
      >
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {stageAnnouncement}
        </div>

        {stage === "brief" && (
          <EventPlannerForm
            draft={briefDraft}
            onChangeDraft={setBriefDraft}
            onSubmit={handlePlanSubmit}
            isLoading={isLoading}
          />
        )}

        {stage === "running" && (
          <AgentTrioPanel
            isLoading={isLoading}
            apiError={apiError}
            result={result}
            onBackToBrief={handleBackToBrief}
            onRetry={handleRetry}
          />
        )}

        {stage === "plan" && result && (
          <PlanResults
            result={result}
            onEditBrief={handleBackToBrief}
            onShowToast={showToast}
          />
        )}
      </main>

      <footer className="border-t border-[#0a0a0a] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-4 text-xs text-[#3f3f46] lg:px-8">
          <span>AI Event Planner</span>
        </div>
      </footer>

      <Toast message={toastMessage} />
    </div>
  );
}
