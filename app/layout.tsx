import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Event Planner",
  description:
    "Three AI agents—Mastermind, Workhorse, and Devil's Advocate—collaborate and self-audit to create a practical, checked event schedule, budget split, and checklist.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)] antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
