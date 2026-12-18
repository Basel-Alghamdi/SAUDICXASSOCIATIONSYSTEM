# Madar build progress

## «ملخص الصباح» — morning summary (2026-12-18, updated 07:30 Riyadh)

**Production:** https://madar-production-a3df1849.up.railway.app (health ✓). Every PR merged only after green CI, and the production no-code ticket regression passed after each merge (PRs #15–#20).

**Logins** (passwords in `PROGRESS.local.md` on this laptop only; the repo is public):
- admin `admin@madar.demo` · staff `staff@madar.demo` · rehearsal accounts `qa1…qa6@madar.demo` (practise with these; keep `staff@`'s 5-a-day quota for the demo).

### What is real on production, item by item
| Item | Status on production |
|---|---|
| A) No-failure rule | ✓ clarify once / decline only forbidden / auto re-plan; users never see a failure label |
| B) Design system + landing page | ✓ «Night» design system on every page (fonts, colours, components from your zip); public landing page at `/` with the four engines |
| 1) Members + seed | ✓ 197 demo members, search, filters, member page (now also certificates + CPD hours this year) |
| 2) Membership journey | ✓ apply → review → «دفع تجريبي» → CX number → welcome email → renewal reminders |
| 3) Programs & events + RSVP | ✓ create (4 kinds, in-person/online, capacity, CPD, open/closed, members-only/public), public RSVP link, accept/decline/waitlist or auto-accept to capacity, acceptance email with QR + `.ics`, 24 h reminder (jobs loop), QR or checklist check-in, attendance rate. Seed: 12 past events + 3 upcoming. **Tested on production** with real emails to `+madar-event-prod`. |
| 4) Certificates | ✓ editable template with live preview, «إصدار الشهادات» = PDF for every attendee + email + saved on the member, public `/verify/<code>`, CPD hours on the member page. 608 demo certificates. **Tested on production** (PDF emailed). |
| 5) Dashboard | ✓ KPIs (members by type, expiring 30/60, renewal rate, revenue month/year, pending applications, events + attendance, certificates, development requests), charts, date range, CSV export |
| 6) Member monitoring | ✓ transparent leave-risk (6 weighted factors), 70/40 thresholds, «ليش؟» + «الخطوة المقترحة», one-click invite / personal email, hourly recompute, instant admin alert, weekly medium list (Sundays) |
| 7) Campaigns & notifications | ✓ compose in Arabic, 5 segments, preview, live recipient count, test-send to yourself, confirmation dialog with the count, send now or schedule, click tracking, «أعد الإرسال لمن لم يتفاعل», in-app announcements banner. Demo `@example.com` recipients are **never sent** and logged «تجريبي»; Brevo daily limit respected (300/day, 20 kept for transactional) |
| 8) Admin agent tools | ✓ the assistant can create an event, answer «كم حضر …؟», email an event's attendees, always confirming first (server re-checks). It also accepts typed messages. Agent updated with `npm run voice:setup`. |
| 9) Demo reset | ✓ also resets events, certificates, renewals, test campaigns/announcements. **Not run.** |

### Test on your phone, step by step
1. **Install:** open the production URL in Safari → you land on the new landing page → Share → «Add to Home Screen».
2. **Events (admin):** «الفعاليات» → «+ فعالية جديدة» → workshop, tomorrow 18:00, capacity 2, CPD 3, auto-accept on → «إنشاء الفعالية» → «مشاركة / نسخ».
3. **RSVP (any phone, private tab):** open the shared link → register with your Gmail → you see the ticket with a QR. Check Gmail: acceptance email with QR + calendar file.
4. **Check-in:** as admin, scan that QR with the iPhone camera → «تأكيد الحضور» → «✓ تم تسجيل الحضور». (Or tick the box in the event's list.)
5. **Certificates:** «تعديل» the event → set the date to yesterday → «حفظ» → «🎓 إصدار الشهادات» → the PDF arrives in Gmail → tap «تحقق من الشهادة» → «✓ شهادة صحيحة». Also try «قالب الشهادة»: change the signatory and watch the preview.
6. **Dashboard:** «لوحة البيانات» → switch «هذا الشهر / هذه السنة» → «تصدير CSV».
7. **Monitoring:** «مراقبة الأعضاء» → tab «مرتفع» → tap a member → read «ليش؟» and «الخطوة المقترحة» → «ادعه لـ …» (demo address: logged, not sent).
8. **Campaigns:** «الحملات والإشعارات» → «+ حملة جديدة» → segment «حضور فعالية محددة» → see the count → «حفظ ومراجعة» → «أرسل تجربة» to your Gmail → «أرسل الآن» → confirm the count. Then publish an announcement and see the banner on «الرئيسية».
9. **Agent:** as admin tap 🎤 (or type in the box): «كم حضر ورشة قياس رضا العملاء؟» → then «أنشئ ورشة اسمها … يوم … الساعة 7 المسا في مقر الجمعية» → it reads a summary and asks «أنشئها؟» → «إيه». Then «أرسل إيميل لحضور ورشة قياس رضا العملاء: شكراً لحضوركم» → it says the count and asks «أرسل؟».
10. **Tickets still work:** as staff, «طلب جديد» or 🎤 → «غيّروا سعر عضوية السفير إلى ٧٥٠ ريال» → as admin approve → done in ~25 s. (Then set it back to 700 in «العضويات والخطط».)
11. **Before the demo:** `npm run demo:reset` (dry run), then `npm run demo:reset -- --yes`. ⚠️ Changes production data by design; keeps T-0004/T-0005; removes everything titled «[اختبار]».

### Keys / clicks I need from you
- Nothing required.
- Optional: Tap `sk_test_…` key → `npm run secrets` → tell me (otherwise «دفع تجريبي» is used).
- ⚠️ Fonts: «ABC Favorit Arabic» and «Coco Gothic Pro» from your design are now in the public repo. If your team doesn't hold a web licence for them, tell me and I'll switch to a free Arabic font (one-line change).
- Brevo free plan = 300 emails/day. If you upgrade, set `BREVO_DAILY_LIMIT` on Railway.

---

Last update: 2026-12-18 07:30 (Riyadh)

## Current phase: LIVE — full overnight queue (A, B, 1–9) done by 07:30; fixes only after 12:00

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
- **Second overnight (2026-12-18, 04:00–07:30):**
  - The design system is applied by remapping Tailwind's colour scales onto the DS tokens in `globals.css`, so every page (old and new, and future AI-built ones) switches together without touching protected files' markup.
  - Certificate PDFs: pdf-lib can't join Arabic letters, so text is shaped with fontkit and drawn as vector paths (fonts converted to TTF in `src/features/certificates/fonts/`). Renders identically in every viewer.
  - QR check-in = the QR opens `/checkin/<token>` and staff confirm with one tap (works with the iPhone camera, no scanner app).
  - Certificates qualify = accepted + checked in. Serial `CX-CERT-<year>-<n>`; demo serials use a `D` prefix so they never collide.
  - Renewal rate = completed renewal applications ÷ (renewals + memberships that lapsed) in the period. Demo renewal history (124) is seeded so the number is realistic.
  - Leave-risk is rule-based with fixed, visible weights (expiry 25, attendance 20, last activity 20, engagement 15, payments 10, profile 10). Engagement = event registrations + campaign clicks (we don't track email opens).
  - Campaign "acted" = clicked the button (tracked redirect). Sending requires the confirmed count to equal the current audience size.
  - A separate jobs loop (`src/features/jobs/`) runs event reminders, risk and campaigns, on the production instance only, so the protected tickets worker was not touched.
  - The email adapter got an additive `attachments` option (for `.ics` and PDFs) and the DS colours; no behaviour change for existing emails.
  - Freed disk on this laptop: cleared `.next/cache` and the npm download cache (re-downloads on demand).
- **Overnight (2026-12-18):**
  - No-failure rule: triage decides proceed / clarify (once) / decline (forbidden only). A build-time app map (pages + tables) lets triage build missing prerequisites instead of declining. After approval: 5 CI fixes, then up to 2 automatic re-plans; re-approval only if the change became sensitive.
  - The "database" size-floor now matches schema changes only (new table/column, migration), not any mention of a table.
  - CLAUDE.md now says to build missing prerequisites instead of declining (you approved this). Its PR (#9) merged as CLEAN; `--admin` was **not** needed.
  - Closed tickets don't count toward the 5-per-day limit.
  - Demo members are deterministic, `is_demo`, @example.com; emails to @example.com / @madar.demo are always mocked.
  - Members data is visible to admin, finance and board only (personal data).
  - Real membership numbers start at CX-2001 (demo uses CX-1001…1197), issued from a DB sequence.
  - Payments: Tap is used only with an `sk_test_` key; otherwise «دفع تجريبي» runs the same activation code. Admin/finance can also confirm a bank transfer manually.
  - Reminders: daily after 09:00 Riyadh, ≤30 days before expiry, at most every 14 days.
  - Voice: the ElevenLabs Tools API (`tool_ids`) instead of deprecated inline tools; Saudi voice «Fahad - Saudi Professional & Warm» (already in the account; the key can't add library voices); `eleven_flash_v2_5`; `claude-haiku-4-5`; auth required (signed URL per session).
  - QA accounts qa1–qa6 exist so production regressions don't consume the demo staff user's daily quota.
  - `demo:reset` is a dry run by default and needs `--yes`: local and production share one database.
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
### Second overnight queue (2026-12-18 04:00 → 07:30 Riyadh)
| Item | PR | Production regression |
|---|---|---|
| B. Design system «Night» + landing page | #15 | ✓ T-0015 26 s |
| 3+4. Programs & events + certificates | #16 | ✓ T-0016 26 s; events flow on prod ✓ (RSVP → QR → check-in → certificate PDF emailed → verify) |
| 5. Dashboard | #17 | ✓ T-0017 26 s |
| 6. Member monitoring | #18 | ✓ T-0018 24 s |
| 7. Campaigns & notifications | #19 | ✓ |
| 8. Admin agent tools | #20 | see below |

### Overnight queue (2026-12-18 03:06 → 04:00 Riyadh)
| Item | PR | Production regression |
|---|---|---|
| A. No-failure tickets + «إغلاق الطلب» (T-0002, T-0003 closed) | #9 | ✓ T-0006 28 s |
| 5. Members register + demo data | #10 | ✓ T-0007 20 s |
| 6. Membership journey | #11 | ✓ T-0008 25 s; journey on prod ✓ 36 s (CX-2002) |
| 7. Voice assistant | #12 | ✓ T-0010 21 s; voice connects on prod ✓ |
| 8. Demo reset script + docs | #13 | ✓ T-0011 26 s |

**Part A live checks on production (03:51):**
- Decline before approval: «احذفوا كل الأعضاء اللي انتهت عضويتهم من النظام» → T-0012 «لم يُعتمد», with a polite reason that offers a filter as the safe alternative. No approval email was sent.
- One question: «سووا شي في الصفحة» → T-0013 «نحتاج توضيح بسيط منك»: «حياك الله، أي صفحة تقصد وايش التغيير اللي تبي نسويه فيها؟». The clarification email was sent. After the answer → «بانتظار الاعتماد», and email #1 went to the admin. (It was sized sensitive: exporting members' personal data.)

Note: the first regression after #9 failed because the demo staff user had hit its 5-per-day limit (working as designed), not because of #9. I verified this, created the QA accounts, and the re-run passed.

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
