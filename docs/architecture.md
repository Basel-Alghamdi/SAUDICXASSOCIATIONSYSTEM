# Madar architecture

## Components
| Layer | Choice | Where |
|---|---|---|
| App | Next.js 16 App Router, TypeScript strict, Tailwind v4, PWA | `src/app` |
| Auth/session | Supabase Auth (`@supabase/ssr`), session refresh + redirect in `src/proxy.ts` | `src/lib/auth.ts` |
| Data | Supabase Postgres, RLS on every table, insert-only `audit_log` | `supabase/migrations` |
| In-app AI | Anthropic Messages API, structured outputs (`messages.parse` + zod), server-side refusal fallback | `src/lib/integrations/ai.ts`, `src/features/tickets/triage.ts` |
| AI developer | `anthropics/claude-code-action@v1` | `.github/workflows/madar-ai-developer.yml` |
| Code host | GitHub (octokit REST + GraphQL), signed webhooks | `src/lib/integrations/github.ts`, `src/app/api/webhooks/github` |
| Email | Brevo (transactional API) | `src/lib/integrations/email.ts` |
| Hosting | Railway (auto-deploy `main`), Replit-compatible | `.replit` |

## Ticket flow

```mermaid
flowchart TD
  A[Staff: «طلب جديد»] -->|submit| B[(tickets: submitted)]
  B -->|after response| C[AI triage<br/>summary + size + plan]
  C --> D[(awaiting_approval)]
  D -->|Email #1 to admins| E{Admin on phone}
  E -->|رفض + reason| R[(rejected)<br/>shown in app only]
  E -->|اعتماد| F[(approved)]
  F -->|size = settings| S[applying_settings<br/>whitelisted change + audit]
  S --> DONE
  F -->|code, slots free| G[(building)<br/>GitHub issue + label madar:approved]
  F -->|code, slots full| Q[(queued)] -->|worker| G
  G -->|Claude Code Action| H[(pr_open)]
  H -->|CI failed, < 2 fixes| H2[comment @claude fix] --> H
  H -->|CI failed again| X[(failed) + tech alert]
  H -->|CI passed; sensitive waits for code owner| M[(merging)<br/>snapshot → squash merge]
  M --> P[(deploying)<br/>poll /api/version]
  P -->|healthy x3| DONE[(done)<br/>Email #2 to requester]
  P -->|unhealthy| RB[(rolling_back)<br/>GraphQL revertPullRequest]
  RB --> RBD[(rolled_back) + tech alert]
  DONE -->|admin «خيارات متقدمة»| RB
```

**Labels users see:** submitted/awaiting_approval → «بانتظار الاعتماد»; approved…deploying → «جاري التنفيذ»; done → «تم الانتهاء»; rejected → «لم يُعتمد»; failed/rolling_back/rolled_back → «نعمل على حلّ مشكلة في التنفيذ».

## Driving the pipeline
- **Events:** the GitHub webhook (signature-verified, idempotent through `webhook_deliveries`) reacts to PRs, CI runs (`workflow_run` named `CI`), reviews and comments.
- **Worker:** `src/instrumentation.ts` starts an in-process loop that runs every 15 s (`src/features/tickets/worker.ts`). It handles the queue, deploy confirmation, health checks and rollbacks, and it polls GitHub as a fallback for missed webhooks. All state lives in Postgres, so when our own deploy restarts the server, the new instance picks up exactly where the old one stopped. `POST /api/cron/tick` (with `CRON_SECRET`) can also drive it externally.
- **Concurrency:** every status change is a conditional update (`WHERE status = <expected>`) validated by the pure state machine (`state.ts`), so duplicate webhooks or overlapping ticks can't double-apply.

## Safety
1. CI (`lint`, `typecheck`, `test`, `build`) is a required check on `main`.
2. `CODEOWNERS` covers protected paths, and the ruleset requires code-owner review, so sensitive changes wait for a human.
3. `createSnapshot()` exports key tables to the private `backups` bucket before every merge; if it fails, nothing is merged.
4. After deploy, `/api/health` is checked 3 times; if it fails, the PR is reverted automatically.
5. Admins have a manual rollback under «خيارات متقدمة».
6. The deterministic size floor (`sizeFloor.ts`) can only raise the AI's risk rating. The requester's text is always treated as data.

## No-failure rule (tickets)
- **Before approval**, triage gets a build-time map of the app's pages and tables (`src/generated/app-map.json`) and returns one of three decisions. *proceed*: missing prerequisites are added to the plan. *clarify*: ONE question, in-app and by email; asked at most once. *decline*: forbidden requests only, with a polite Arabic reason.
- **After approval**, CI gets 5 auto-fix attempts. A decline, a stall (60 min), a closed PR or exhausted CI each trigger automatic re-planning, up to 2 times. Re-approval is needed only if the change became sensitive. Users never see a failure label.

## Membership journey
`/join` (public) → `applications` (submitted) → admin review → `awaiting_board` if the plan requires it → `awaiting_payment` with a pending payment row → Tap (test) or «دفع تجريبي» → `activate()`, which is idempotent. A new membership creates the member or organization plus a membership with a `CX-` number from a sequence; a renewal extends the period. A welcome email follows, and the member shows in `membership_register` (view, `security_invoker`). Reminders run daily from the worker.

## Voice assistant
The browser gets a per-session signed URL from `/api/voice/signed-url`; the key stays on the server. It then talks to the private ElevenLabs agent. The agent's 4 client tools run in the browser and call our own routes (`/api/tickets`, `/api/tickets/mine`, `/api/tickets/pending`, `/api/tickets/by-number/:n`), so auth, roles, limits and audit are unchanged. Approvals are never done by voice.
