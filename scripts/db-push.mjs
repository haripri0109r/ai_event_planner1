import { execSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL?.trim();
if (!dbUrl) {
  console.log("[db-push] DATABASE_URL not set; skipping prisma db push.");
  process.exit(0);
}

console.log("[db-push] DATABASE_URL detected; running prisma db push...");
execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
