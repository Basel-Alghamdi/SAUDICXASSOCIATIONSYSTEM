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
