import React from "react";
import { Card } from "./Card";

export interface StatProps {
  label: string;
  value: string;
  subtext?: string;
}

export function Stat({ label, value, subtext }: StatProps) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">
        {label}
      </p>
      <p className="tabular-nums mt-1 text-xl font-semibold text-[var(--text-primary)]">
        {value}
      </p>
      {subtext && (
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtext}</p>
      )}
    </Card>
  );
}
