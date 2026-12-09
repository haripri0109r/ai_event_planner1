"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/");
      router.refresh();
    }
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={busy}
      className="cursor-pointer rounded-[8px] px-2 py-1 text-sm font-medium text-[#0a0a0a] underline underline-offset-4 hover:bg-[#f4f4f5] disabled:cursor-not-allowed disabled:opacity-55"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
