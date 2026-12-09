import React from "react";

/**
 * Monochrome badges. Each variant is distinguished by its border style (solid,
 * dashed, dotted) and fill treatment, so status never depends on colour alone.
 */
export type BadgeVariant = "neutral" | "solid" | "pass" | "warn" | "high" | "running";

export interface BadgeProps {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "border-solid border-[#0a0a0a] bg-[#f4f4f5] text-[#0a0a0a]",
  solid: "border-solid border-[#0a0a0a] bg-[#0a0a0a] text-[#fafafa]",
  pass: "border-solid border-[#0a0a0a] bg-white text-[#0a0a0a] font-semibold",
  warn: "border-dashed border-[#0a0a0a] bg-white text-[#0a0a0a] font-semibold",
  high: "border-2 border-solid border-[#0a0a0a] bg-[#e4e4e7] text-[#0a0a0a] font-semibold",
  running: "border-dotted border-[#0a0a0a] bg-white text-[#0a0a0a] font-semibold",
};

export function Badge({
  variant = "neutral",
  icon,
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}
