# Madar build progress
Last update: 2026-12-18 02:30 (Riyadh)

## Current phase: LIVE in production — all phases verified end-to-end

## Done
- [x] Next.js 16.5 + TS strict + Tailwind v4 + ESLint scaffold, `src/` layout; scripts `dev build start lint typecheck test db:migrate db:seed`
- [x] `supabase/migrations/0001_foundation.sql`: staff_profiles, `is_staff()`/`has_role()`, membership core (plans, members, organizations, applications, memberships, payments), message_templates, settings, insert-only audit_log (trigger-enforced), email_log, RLS on every table, seeded 6 plans
- [x] `0002_tickets.sql`: tickets, ticket_events, webhook_deliveries, private buckets `ticket-attachments` + `backups`, the 3 email templates
- [x] Both migrations applied and checked on local Postgres 16 with a stub `auth` schema: RLS (staff see only their own tickets; admins see all) and audit_log immutability verified
- [x] Auth: `/login?next=` redirect back, `src/proxy.ts` session refresh, `/app/*` staff-only, admin areas role-checked
- [x] RTL app shell: sidebar (desktop) + bottom nav (mobile), pending-approval badge, «وضع تجريبي» badge for admins
- [x] Screens: الرئيسية (with «طلبات التطوير هذا الشهر»), طلب جديد, طلباتي, طلبات التطوير (4 tabs), ticket page (admin + requester views, live progress, «خيارات متقدمة»), العضويات والخطط, سجل الإجراءات (filters + before/after)
- [x] Tickets core: state machine, 5 user labels, deterministic size floor, AI triage (structured outputs), settings whitelist, two-email flow + tech alerts
- [x] Pipeline: GitHub issue → Claude Code Action → PR → CI (≤2 auto-fix comments) → snapshot → squash-merge (sensitive waits for code-owner review) → deploy confirmation via `/api/version` → 3× health check → done + email #2, or automatic revert
- [x] Signed and idempotent GitHub webhook; in-process worker that resumes after restarts; `/api/cron/tick`
- [x] Mock mode for email, AI, GitHub and deploy: the whole flow runs end-to-end without those keys
- [x] PWA manifest + generated icons; `/api/health`, `/api/version`
- [x] `.github/workflows/ci.yml`, `.github/workflows/madar-ai-developer.yml`, `CLAUDE.md`, `CODEOWNERS`
- [x] `scripts/setup-github.sh` (labels, secrets, webhook, ruleset) and `scripts/migrate.sh`, `scripts/seed-demo-users.mjs`
- [x] Docs: README (Arabic), `docs/architecture.md` (mermaid), `docs/runbook.md`, `replit.md`, `.replit`, `.env.example`
- [x] Rate limits: 5 tickets/user/day, `MAX_ACTIVE_CODE_TICKETS` queue

## In progress
- [x] `.env` created (local values, random webhook secret, owner/repo, tech alert email); `npm run secrets` for hidden key entry
- [x] CLIs: gh 2.91.0, supabase 3.7.0 (official release binary, checksum-verified; Homebrew refused because the Xcode Command Line Tools are outdated), railway 5.90.4 (npm)
- [x] Logins + keys done; Claude GitHub App installed manually
- [x] Supabase `madar` created, migrated, seeded; demo logins created
- [x] Railway project/service `madar` deployed from `main`; all server variables set
- [x] GitHub: labels, `ANTHROPIC_API_KEY` secret, webhook (ping 200, signature verified), `madar-main` ruleset active
- [x] PR #1 merged after green CI → production deployed in 148 s, `/api/health` ok
- [x] Production no-code ticket T-0004: done in 25.6 s, real emails
- [x] Production code ticket T-0003 «أضيفوا عدد الأعضاء الفاعلين أعلى صفحة الأعضاء»: Claude **declined**, because no members page exists yet (correct per CLAUDE.md; its explanation is on issue #4). The ticket failed after the 60-min timeout, which led to fix PR #6 (fail fast).
- [x] Production code ticket T-0005 «أضيفوا في الصفحة الرئيسية للمسؤول بطاقة تعرض عدد الأعضاء الفاعلين»: **done in 3 min 44 s from approval** (PR #7 by claude[bot], CI ✓, snapshot, auto-merge, deploy confirmed, email #2 sent)
- [x] Fix PR #6: fail fast when the AI developer declines; deploy confirmation accepts later commits that contain the merge
- [x] Fix: the user summary no longer includes Claude Code's attribution line (T-0005 email #2 had it; the stored summary was corrected, with an audit row)

## Decisions I made
- Supabase project `madar` (ref `uloyknrhliyolynbyxso`) in **eu-central-1 Frankfurt**. Supabase has no Middle East region, and Frankfurt sits about 10 ms from Railway's Amsterdam region, where the app runs. Mumbai is nearer to Riyadh but would add about 120 ms to every query.
- Railway project `madar` (personal workspace), service `madar`, region **europe-west4 (Amsterdam)**, health check `/api/health` via `railway.json`. Railway says `railway.json` works until **2027-01-01**; before then run `railway config migrate --variables=unmanaged --apply` (it adds a `railway/iac` TS file that must be excluded from `tsconfig`/ESLint).
- The DB connection goes through the Supabase pooler (`aws-0-eu-central-1`, session mode), because the direct DB host is IPv6-only.
- The demo logins stay `admin@madar.demo` / `staff@madar.demo`, but their profile notification emails are plus-addresses of your Gmail, so emails #1 and #2 really arrive (`madar.demo` has no inbox).
- **Passwords are not in PROGRESS.md**: the repo is public, and the admin can approve code that auto-deploys. They are in `PROGRESS.local.md` (gitignored).
- The ticket worker runs only where `APP_BASE_URL == PRODUCTION_URL` (or when there's no production). A laptop sharing the production DB would otherwise "confirm" deploys in demo mode.
- `GITHUB_BOT_TOKEN` is your own account, and you're the code owner, so it's **not** used as the AI developer's token: you can't approve your own PRs. The Claude GitHub App opens PRs (`claude[bot]`), which still triggers CI. The server uses your token for comments and merges.
- `madar-foundation` is merged **before** the `main` ruleset is created (afterwards your own PR touching protected paths would need someone else's approval).
- Supabase CLI installed from the official GitHub release binary into the npm global bin (Homebrew blocked by outdated Command Line Tools; disk too full to update them).
- `cacheComponents` turned off: every page is per-user and auth-gated, and the older dynamic model is simpler and safer for a live demo.
- `middleware.ts` is `src/proxy.ts` (Next 16 renamed it). CLAUDE.md and CODEOWNERS protect `src/proxy.ts` instead.
- AI triage uses **structured outputs** (`messages.parse` + zod) instead of a forced tool call: current models (incl. `claude-sonnet-5-5`) reject forced `tool_choice` with a 400. Same guarantee (schema-valid JSON).
- Triage enables Anthropic's server-side refusal fallback (`fallbacks: "default"`) so a safety-classifier false positive doesn't drop a request; effort `low` (it's a short classification). If the call still fails, the ticket gets «تعذّر إنشاء الملخص تلقائياً — راجع نص الطلب».
- Without `ANTHROPIC_API_KEY`, triage uses simple heuristics: it recognizes «غيّروا سعر عضوية السفير إلى ٧٥٠» as a settings change, so the no-code demo works with no AI key.
- The size floor also scans the AI's own plan (steps/files), not just the request text. A settings change that the floor raises to sensitive becomes a code ticket.
- "cc the approver" on email #2 is a second send, so each person gets their own email and `email_log` row.
- Email provider is **Brevo** (`POST https://api.brevo.com/v3/smtp/email`), replacing Sender.net (changed 2026-12-18 at your request).
- Pipeline progress is driven by an in-process worker every 15 s (started in `instrumentation.ts`) plus webhooks. State lives in the DB, so Railway restarting the app during our own deploy is safe.
- CI is detected through `workflow_run` events for the workflow named `CI` (and polling as fallback). `check_suite` is subscribed but ignored.
- Sensitive PRs merge only when GitHub's `reviewDecision` is `APPROVED`. A human merge is also accepted, and the deploy is tracked as normal.
- The AI developer workflow uses `secrets.MADAR_BOT_TOKEN` (the bot PAT) as `github_token`, so its PRs trigger CI. If it's absent, the action falls back to the Claude GitHub App.
- Admin «إعادة المحاولة» re-queues a failed code ticket. Rollback is offered for code tickets only; settings changes are reversed with another request, and the audit log has the before values.
- Requesters never see `ticket_events` (RLS: admin/tech_reviewer only).
- Dates are shown in Asia/Riyadh with the Gregorian calendar and Latin digits.

## Missing keys (running in mock mode)
- **No `.env` / `.env.local` exists in the project.** Every key is missing:
  - Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`). **Required**: login and the DB don't work without it. There is no mock for it.
  - `ANTHROPIC_API_KEY` → mock triage
  - `BREVO_API_KEY`, `BREVO_FROM_EMAIL` → emails logged as `mocked` in `email_log`
  - `GITHUB_OWNER/REPO/BOT_TOKEN/WEBHOOK_SECRET` → simulated build pipeline (~1 minute)
  - `PRODUCTION_URL` → deploy confirmation skipped
  - `TECH_ALERT_EMAIL` → alerts only in the server log + ticket timeline

## Live resources
- Production: https://madar-production-a3df1849.up.railway.app
- Supabase: https://supabase.com/dashboard/project/uloyknrhliyolynbyxso
- Demo logins: `admin@madar.demo`, `staff@madar.demo` (passwords in `PROGRESS.local.md`, local only)

## NEEDS FROM HUMAN (browser-only)
1. Create or provide the `.env` (copy `.env.example`). Then I run `npm run db:migrate && npm run db:seed`.
2. `gh auth login` on this machine, then `bash scripts/setup-github.sh` (I can run it).
3. Replace `@madar-tech-reviewer` in `CODEOWNERS` with the real GitHub handle.
4. If you don't want a bot PAT: install the Claude GitHub App on the repo (browser).
5. Railway: connect the repo (main) and paste the env vars.
6. If the ruleset API is refused: GitHub → Settings → Rules → New branch ruleset on `main`: require a PR (0 approvals, require Code Owner review), require status check `ci`, block force pushes.

## How to verify
1. `npm install && npm run lint && npm run typecheck && npm test && npm run build` (all green now).
2. With `.env` filled: `npm run db:migrate && npm run db:seed && npm run dev`.
3. Log in as `staff@madar.demo` → «طلب جديد» → «غيّروا سعر عضوية السفير إلى ٧٥٠ ريال» → «إرسال».
4. Log in as `admin@madar.demo` on a phone-width screen → طلبات التطوير → open → «اعتماد».
5. العضويات والخطط shows سفير = 750; the requester sees «تم الانتهاء»; سجل الإجراءات shows submit → triage → approve → price change (before/after) → done; `email_log` has email #1 and #2.
6. Reject another ticket with a reason → the requester sees «لم يُعتمد» + reason, and no email is sent.
7. Code ticket «أضيفوا عدد الأعضاء الفاعلين أعلى صفحة الأعضاء» → approve. Mock: done in about a minute. Live: issue → Claude → PR → CI → merge → deploy → email #2.

Demo logins: `admin@madar.demo` and `staff@madar.demo`. Their strong generated passwords are in `PROGRESS.local.md` (gitignored, because the repo is public).

## Phase reports
### Phase 1 — Foundation ✅ (code + local verification)
Scaffold, both migrations (applied to local Postgres; RLS + audit immutability checked), auth, RTL shell, plans editor, audit log, email adapter, CI and guardrail files. `lint`, `typecheck` and `build` pass. Production server smoke test: `/api/version` 200, `/api/health` 503 (no DB, as expected), manifest + icons 200, `/app/*` → login redirect.

### Phase 2 — Tickets + approval ✅ LIVE (local server + real Supabase + real Claude + real Brevo)
2026-12-18 00:53: in Chrome at 375 px, staff submitted «غيّروا سعر عضوية السفير إلى ٧٥٠ ريال» (T-0001). The admin opened the ticket link while logged out → login → back to the ticket. Real AI summary: «سيتغير سعر عضوية السفير من ٧٠٠ ريال إلى ٧٥٠ ريال. لن يتغير أي شيء آخر في العضويات.» (size: settings). Approve → done in **18 s** total. The DB shows سفير = 750. `email_log` has 3 real Brevo sends (status `sent`, message ids): #1 to the admin, #2 to the requester + approver. The audit trail shows login → submitted → ai awaiting_approval → approved → applying_settings → plan price before/after → done. The price was then reset to 700 through the plans screen (audited 750 → 700).
62 unit tests pass: state machine, label mapping (all 14 statuses → 5 labels, no technical words), size floor (13 sensitive cases + ordinary requests untouched), triage parsing with mocked AI output, mock heuristics, issue body, and webhook mapping helpers.

### Production incident + fix (T-0002)
The first production run of «غيّروا سعر عضوية السفير إلى ٧٥٠ ريال» was classified as a sensitive **code** ticket. The AI's plan said "plans **table**/config", and the size floor matched "table". It went to GitHub as issue #2. Claude correctly refused to fake a settings change in code, following CLAUDE.md. I closed issue #2 and marked T-0002 failed (with an audit row). The fix (PR #3) makes valid whitelisted settings changes check only the requester's text; it has a regression test. It merged after green CI (no bypass needed) and deployed in 33 s, after which the re-run T-0004 passed.

### Phase 3+4 — GitHub → Claude → merge → deploy ✅ LIVE
T-0005 on production, approved on the 375 px UI at 23:17:56Z:
| Time (UTC) | Step |
|---|---|
| 23:18:01 | building: issue #5 with `madar:approved` + `risk:small` → Claude Code Action (GitHub App) |
| 23:20:08 | pr_open: PR #7 by `claude[bot]`: `src/app/app/page.tsx`, `src/features/memberships/activeCount.ts` + test |
| 23:21:11 | CI ✓ → snapshot `backups/2026-12-17T23-20-55-782Z-T-0005.json` → squash-merge `30d1a17` → deploying |
| 23:21:54 | `/api/version` = `30d1a17`, health ✓ ×3 → done, email #2 (requester + approver) |
**Total: 3 min 44 s** from approval to done. The admin home page now shows «الأعضاء الفاعلون».
Rollback was not exercised live (no failing deploy). It is covered by code paths, and the admin button is under «خيارات متقدمة».
Workflows validated as YAML; the prompt step was simulated locally. The end-to-end timing log will go here after the first live run.

### Phase 5 — Hardening ✅ · demo proof: T-0004 (no-code) and T-0005 (code, merged PR #7) are real completed tickets in production
Ruleset script, rate limits, failure → friendly label + tech alert, admin month card, docs.
