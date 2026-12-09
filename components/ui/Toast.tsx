import React from "react";
import { CheckCircleIcon } from "./Icons";

export interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-50">
      {message && (
        <div className="animate-fade-in flex items-center gap-2 rounded-[8px] border border-[#0a0a0a] bg-white px-4 py-2.5 text-sm font-medium text-[#0a0a0a] shadow-[var(--shadow-popover)]">
          <CheckCircleIcon className="h-4 w-4 text-[#0a0a0a]" />
          <span>{message}</span>
        </div>
      )}
    </div>
  );
}
