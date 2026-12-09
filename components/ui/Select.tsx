import React from "react";
import { AlertCircleIcon } from "./Icons";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
}

export function Select({
  id,
  label,
  helperText,
  error,
  className = "",
  children,
  ...props
}: SelectProps) {
  const helperId = helperText ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [errorId, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[16px] font-medium text-[#0a0a0a]"
      >
        {label}
      </label>

      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`input-doodle mt-1.5 text-[16px] text-[#0a0a0a] ${
          error ? "border-dashed border-2" : ""
        } ${className}`}
        {...props}
      >
        {children}
      </select>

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
