import React from "react";
import { SignupForm } from "@/components/SignupForm";

export const metadata = {
  title: "Sign up | AI Event Planner",
};

export default function SignupPage() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center px-4 py-12"
    >
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-bold tracking-tight text-[#0a0a0a]">
            Create your account
          </h1>
          <p className="mt-2 text-sm text-[#3f3f46]">
            Sign up to plan your event with the three-agent team.
          </p>
        </div>
        <SignupForm />
      </div>
    </main>
  );
}
