# AI Event Planner: The Agent Trio

Built for the **PromptWars x Syntax Squad** hackathon.

Organising an event means deciding the schedule, splitting a limited budget, and tracking many small tasks. A single AI can draft a plan quickly, but it may not catch its own mistakes. AI Event Planner runs three separate agents that plan, check, and correct each other, and deterministic TypeScript validators decide whether the plan is correct.

## Quick start

```bash
npm ci
cp .env.example .env.local      # then edit values
npm run dev                     # http://localhost:3000
```

With no `GEMINI_API_KEY`, the app runs in demo mode through the same orchestrator and validators. **Before the app is shown to anyone, `GEMINI_API_KEY` must be set** so users never mistake mock output for real AI output.

Sign in with `AUTH_USERNAME` / `AUTH_PASSWORD`. In development only, if those are unset, the account is `demo` / `demo-planner`. In production, login is disabled until both are set.

## Architecture

```text
Login (signed cookie, proxy.ts guard)
   |
POST /api/plan  (auth + rate limit 5/min per IP + Zod input validation)
   |
Orchestrator (lib/agents/orchestrator.ts)
   |
   1. Mastermind        -> 8-15 tasks, owners, stages           (LLM)
   2. Workhorse         -> schedule, 7-line budget, checklist   (LLM, uses data tools)
   3. Deterministic validators (budget, schedule, checklist, guests)  (code, authoritative)
   4. Devil's Advocate  -> PASS / FIX + issues + risks           (LLM, sees validator findings)
   5. FIX? -> Workhorse corrects -> revalidate -> review again   (max 3 review rounds)
   |
PlanResponse (Zod-checked before it leaves the server)
```

### Layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| Input and contracts | `lib/schemas/` | Zod schemas for user input, every agent output, and the API response. Types are inferred from them. |
| Data / tool layer | `lib/tools/catalog.ts` | Budget benchmarks per event type, venue profiles, schedule templates, and event-specific essentials. It never invents venue capacity. |
| Agents | `lib/agents/` | Three separate modules with their own system prompts (`prompts.ts`). |
| Deterministic validation | `lib/validators/` | Budget sum and floors, schedule overlaps and windows, checklist essentials, guest and food checks. |
| LLM layer | `lib/llm/` | Provider interface, Gemini REST client with a 30 s timeout, demo client, and safe JSON parsing with one retry. |
| Auth | `lib/auth/`, `proxy.ts`, `app/login` | HMAC-signed session cookie (8 h), constant-time credential check, route guard. |
| Output | `components/PlanResults.tsx` | Timeline, budget table, tickable checklist, audit panel, copy as text, download JSON. |

### Agent responsibilities

- **Mastermind** breaks the event into 8 to 15 tasks, each with an owner, stage, and priority. It assigns all of them to Workhorse.
- **Workhorse** turns the tasks into a schedule, a seven-category budget in whole rupees, and a checklist. When given numbered issues, it returns a corrected complete plan.
- **Devil's Advocate** audits the actual plan, not a summary. It receives the deterministic findings as confirmed facts and returns PASS or FIX with severity-tagged issues and risks.

### What the code enforces (the AI cannot override these)

- Budget lines sum exactly to the requested budget. Rounding remainders go to Contingency.
- No negative or non-numeric allocations. These are reported as high-severity findings.
- Contingency is at least 5% of the budget. If it is short, the shortfall is moved from the largest other category.
- Schedule entries have positive durations, do not overlap (back-to-back is allowed, nested is caught), and stay inside the event window.
- Essentials are present for the event type and venue (permissions, safety, power and weather for outdoor, cake and invitations for birthdays, registration for workshops).
- Food is at least ₹60 per guest, a planning floor. Guest counts above 1,000 produce a warning.

The review loop is capped at 3 Devil's Advocate reviews, so it always terminates. If issues remain after the cap, the plan is returned with `final_verdict: "FIX"` and visible warnings.

## Problem statement alignment

| Problem statement | Where it is implemented |
| --- | --- |
| "Breaks the task into steps and assigns them" | Mastermind creates 8 to 15 tasks, each assigned to an owner role. |
| "Completes each step" | Workhorse produces the schedule, budget, and checklist from those tasks. |
| "Checks for mistakes and risks and sends work back to be fixed" | Validators and Devil's Advocate run each round. FIX sends the issues back to Workhorse. The audit panel shows every round. |
| "Overspending" | Exact-sum budget check, no negatives, Contingency floor. |
| "Clashing timings" | Deterministic overlap detection, including nested activities. |
| "Forgotten items" | Event-specific essentials checked in code. |
| "A single AI may not catch its own mistakes" | A separate Devil's Advocate agent, with its own prompt, audits the output of the first two agents. |

## Security

- The Gemini key is read only on the server and sent in a header. It is not logged and not echoed in errors. `.env*` is git-ignored.
- All input is validated with Zod on the server, with unknown fields rejected and string and number caps applied.
- User text is wrapped in `<user_input_data>` tags and the model is told to treat it as data. Model output is validated with Zod before use. It is never rendered as HTML.
- Login compares credentials in constant time. Errors do not reveal whether a username exists. Redirect targets are restricted to same-origin paths.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Tokens are HMAC-SHA256 signed and expire after 8 hours.
- Rate limits apply to `/api/plan` (5 per minute) and login (5 per minute), per IP.
- Security headers in `next.config.ts`: Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy`, and `X-Frame-Options: DENY`.

## Efficiency

- At most three review rounds and at most two Workhorse corrections. Stops early on PASS.
- Deterministic checks run before each review, so cheap checks never depend on the model.
- Each LLM call is bounded by a 30-second timeout and requests JSON output only.

## Testing

```bash
npm test          # 39 Vitest tests
npm run lint
npm run build
```

Coverage: budget sum, negative and non-numeric rejection, rounding remainder to Contingency, Contingency floor, schedule overlap (including nested and back-to-back), window checks, fenced, plain, and malformed JSON, the one-retry policy, input validation (past dates, zero budget, zero guests, oversized names, unknown fields), session token signing and expiry, rate limiting, the full demo pipeline, and the three-round cap with mocked FIX responses.

## Environment variables

Provider order: **Groq** (`GROQ_API_KEY`), then **Gemini** (`GEMINI_API_KEY`), then deterministic **demo** mode if neither is available.

| Name | Required | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | No | Primary LLM provider (Groq OpenAI-compatible API). |
| `GROQ_MODEL` | No | Groq model override. Defaults to `llama-3.3-70b-versatile`. |
| `GEMINI_API_KEY` | No | Fallback AI provider if Groq is unset or fails. Without either key, demo mode runs. |
| `GEMINI_MODEL` | No | Gemini model override. Defaults to `gemini-2.5-flash`. Check Google's current model list. |
| `DATABASE_URL` | Yes | Postgres connection string (e.g. Neon or Vercel Postgres) for user accounts. |
| `AUTH_SECRET` | Yes in production | At least 32 random characters, for example `openssl rand -base64 48`. |

## Deployment (Vercel)

1. Install the Vercel CLI (`npm i -g vercel`) or use `npx vercel`.
2. Link the project by running `npx vercel link`.
3. Set the environment variables above (`GROQ_API_KEY`, `GEMINI_API_KEY`, `DATABASE_URL`, `AUTH_SECRET`, and optional model overrides) in the Vercel dashboard or with `npx vercel env add <NAME> production`.
4. Deploy to production with `npx vercel --prod`, then open the URL in a private window and verify sign-up, login, and a full run.

Live URL: _not yet deployed_

## Known limitations

- The real Gemini agents were not tested end to end in the build environment, which has no API key. The demo path, the validators, and the orchestration were tested.
- In-memory rate limiting and sessions are per instance. Use a shared store if you scale out.
- Budget benchmarks are planning starting points, not vendor quotes. The planner never knows real venue capacity or prices.
- `prompts/*.md` are reference copies. The runtime uses the constants in `lib/agents/prompts.ts`. Keep them in sync when you edit a prompt.
