import React, { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";

export const metadata = {
  title: "Log in | AI Event Planner",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center px-4 py-12"
    >
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-bold tracking-tight text-[#0a0a0a]">
            AI Event Planner
          </h1>
          <p className="mt-2 text-sm text-[#3f3f46]">
            Log in to plan your event with the three-agent team.
          </p>
        </div>
        <Suspense fallback={null}>
          <LoginForm nextPath={params.next ?? null} />
        </Suspense>
      </div>
    </main>
  );
}
