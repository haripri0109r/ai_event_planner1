import React from "react";
import { Card } from "@/components/ui/Card";

export function ResultsSkeleton() {
  return (
    <div aria-label="Loading event plan" className="mt-6 space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <Card key={n} className="p-4">
            <div className="h-3 w-20 rounded bg-[var(--surface-subtle)]" />
            <div className="mt-2 h-6 w-24 rounded bg-[var(--surface-subtle)]" />
          </Card>
        ))}
      </div>

      {[1, 2, 3].map((n) => (
        <Card key={n} className="p-6">
          <div className="h-5 w-48 rounded bg-[var(--surface-subtle)]" />
          <div className="mt-4 space-y-3">
            <div className="h-4 w-full rounded bg-[var(--surface-subtle)]" />
            <div className="h-4 w-5/6 rounded bg-[var(--surface-subtle)]" />
            <div className="h-4 w-4/6 rounded bg-[var(--surface-subtle)]" />
          </div>
        </Card>
      ))}
    </div>
  );
}
