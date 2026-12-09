import React from "react";
import { SpinnerIcon } from "./Icons";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  isLoading?: boolean;
  loadingText?: string;
}

export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  loadingText,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-[8px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer";

  const sizes = {
    sm: "min-h-[36px] px-3 py-1.5 text-xs",
    md: "min-h-[44px] px-4 py-2.5 text-sm",
  };

  const variants = {
    primary:
      "border border-[#0a0a0a] bg-[#0a0a0a] text-[#fafafa] hover:bg-[#262626] shadow-[2px_2px_0_#0a0a0a]",
    secondary:
      "border border-[#0a0a0a] bg-white text-[#0a0a0a] hover:bg-[#f4f4f5] shadow-[2px_2px_0_#0a0a0a]",
    ghost:
      "border border-transparent text-[#3f3f46] hover:bg-[#f4f4f5] hover:text-[#0a0a0a]",
  };

  return (
    <button
      disabled={disabled || isLoading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {isLoading && <SpinnerIcon />}
      <span>{isLoading && loadingText ? loadingText : children}</span>
    </button>
  );
}
