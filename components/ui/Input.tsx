import React from "react";
import { AlertCircleIcon } from "./Icons";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
  trailingPreview?: string;
}

export function Input({
  id,
  label,
  helperText,
  error,
  trailingPreview,
  className = "",
  ...props
}: InputProps) {
  const helperId = helperText ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [errorId, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-[16px] font-medium text-[#0a0a0a]"
        >
          {label}
        </label>
        {trailingPreview && (
          <span className="tabular-nums text-sm font-semibold text-[#0a0a0a]">
            {trailingPreview}
          </span>
        )}
      </div>

      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`input-doodle mt-1.5 text-[16px] text-[#0a0a0a] placeholder:text-[#3f3f46] ${
          error ? "border-dashed border-2" : ""
        } ${className}`}
        {...props}
      />

      {error && (
        <p
          id={errorId}
          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0a0a0a]"
        >
          <AlertCircleIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {helperText && (
        <p id={helperId} className="mt-1 text-xs text-[#3f3f46]">
          {helperText}
        </p>
      )}
    </div>
  );
}
