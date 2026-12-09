import React from "react";

export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
  textValue?: string;
  className?: string;
}

export function ProgressBar({
  value,
  max,
  label,
  textValue,
  className = "",
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-2.5 flex-1 overflow-hidden rounded-full border border-[#0a0a0a] bg-[#f4f4f5]"
      >
        <div
          className="h-full bg-[#0a0a0a] transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
      {textValue && (
        <span className="tabular-nums shrink-0 text-xs font-medium text-[#3f3f46]">
          {textValue}
        </span>
      )}
    </div>
  );
}
