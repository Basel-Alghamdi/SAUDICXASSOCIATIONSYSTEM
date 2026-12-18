# Madar (مدار) — notes for Replit Agent

**What it is:** the Saudi CX Association's platform. Next.js 16 (App Router, TypeScript strict, Tailwind v4), Supabase (Postgres + Auth + Storage), Arabic RTL, mobile-first PWA.

**Run:** `npm install` then `npm run dev` (port 3000). Deploy: build `npm run build`, run `npm run start`.
**Secrets:** add everything from `.env.example` to Replit Secrets. Missing integrations (Anthropic, Brevo, GitHub) automatically run in mock mode. Supabase is required for login.
**Database:** migrations are in `supabase/migrations/` and applied with `npm run db:migrate` (needs `SUPABASE_DB_URL`). Demo users come from `npm run db:seed`.

## Layout
- `src/app/app/**`: logged-in pages (`/app`, `/app/tickets/*`, `/app/settings/plans`, `/app/audit`)
- `src/app/api/**`: `health`, `version`, `webhooks/github`, `tickets/[id]/status`, `cron/tick`
- `src/features/tickets/**`: «طلبات التطوير» (state machine, labels, AI triage, pipeline, worker). **Protected: do not edit without code-owner review.**
- `src/lib/integrations/**`: adapters (email, AI, GitHub) with mock mode. **Protected.**
- `src/lib/audit.ts`: `logAction()`; every data change must call it. **Protected.**
- `src/components/ui.tsx`: shared UI. Use these components and the `brand-*` Tailwind colors.

## Rules
Follow `CLAUDE.md`: Arabic RTL copy, logical CSS properties (`ms-`/`me-`/`ps-`/`pe-`/`start`/`end`), large touch targets, no secrets in code, additive-only migrations, and tests for every change.

## Design system («Night», from the Madar landing page design)
- Light and dark mode: every colour is a CSS variable with a dark and a light value (`--m-*` blocks in `src/app/globals.css`). Light follows the phone/computer setting; the sun/moon button (`src/components/ThemeToggle.tsx`) overrides it on this device. The public landing page is always dark (`theme-dark`). Never hard-code hex colours in pages; use the tokens below. Text on a solid `bg-indigo-500`/`bg-rose-600` uses `text-on-accent`; white paper previews (certificate, email, QR) use `bg-paper text-paper-ink`.
- Icons: line icons from `lucide-react` (no emojis as icons). Nav icons are named in `src/components/icons.tsx` (`NavIcon`).
- Active tabs/filters: tinted pill `bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200` (not solid colour).
- Tokens live in `src/app/globals.css` (`@theme`): `night-950/900/700`, `snow`, `mist`, `indigo-500`, `violet-300`, `cyan-300`, `mint-300`, `cream-200`, `coral-400`, `ink`. Use them as Tailwind colours (`bg-night-900`, `text-cyan-300` …).
- The generic scales (`white`, `slate`, `brand`, `amber`, `emerald`, `rose`, `sky`, `violet`) are remapped onto the DS, so `bg-white` is a night card and `text-slate-600` is mist. New code should prefer the DS names.
- Type: ABC Favorit Arabic (Arabic) / Coco Gothic Pro (`font-latin`, numbers and Latin), weights 400 and 900, loaded from `src/app/fonts/`.
- Shared components in `src/components/ui.tsx`: `Card`, `PageHeader`, `btn.*` (rounded buttons), `LabelBadge`, `EmptyState`, `Logo`, `Eyebrow`, `Stat` (KPI tile), `formatDate`.
- Colour meaning: cyan = signal/active, mint = healthy/success, cream = ownership/highlight, coral = risk (always with a word, never colour alone).
- The public landing page is `src/app/page.tsx`; its images are in `public/landing/`.

## Programs & events, certificates
- Rules (pure, tested): `src/features/events/model.ts` (kinds, form/registration schemas, auto-accept + waitlist, attendance rate, 24 h reminder window, `.ics`). Data + emails: `src/features/events/service.ts`. Every change calls `logAction`.
- Admin pages: `/app/events` (list), `/app/events/new`, `/app/events/[id]` (share link, auto-accept, accept/decline, attendance checklist, «إصدار الشهادات»), `/app/events/[id]/edit`, `/app/settings/certificate` (template + live preview).
- Public pages: `/events`, `/events/[slug]` (RSVP), `/events/[slug]/ics`, `/events/r/[token]` (ticket + QR), `/checkin/[token]` (staff scan → check-in), `/verify/[code]` (+ `/pdf`).
- Certificates: `src/features/certificates/` — `template.ts` (texts, CPD hours), `pdf.ts` (landscape A4; Arabic shaped with fontkit and drawn as paths; fonts in `fonts/*.ttf`), `CertificatePreview.tsx`.
- Platform jobs (event reminders; later campaigns/risk alerts): `src/features/jobs/` — register new jobs in `register.ts`.
- Tables: `events`, `event_registrations`, `certificates` (migration 0007). Demo data: `scripts/lib/demo-events.mjs`.

## Dashboard («لوحة البيانات»)
- `/app/dashboard` (admin, finance, board): KPI tiles (`Stat`), SVG charts (`src/features/dashboard/charts.tsx`: `BarChart`, `HBars`), date-range filter (`?from=&to=`), CSV export at `/app/dashboard/export`.
- Pure metrics (tested): `src/features/dashboard/metrics.ts`. Data loading: `src/features/dashboard/service.ts` (`loadDashboard(range)`); add a KPI there and render it in the page.
- Renewal rate = completed renewal applications ÷ (renewals + memberships that lapsed) in the period.

## Member monitoring («مراقبة الأعضاء», Engine 04)
- Rule-based leave-risk, `src/features/monitoring/risk.ts` (tested): six factors with fixed weights (expiry 25, attendance 20, last activity 20, engagement 15, payments 10, profile 10). ≥70 high (instant admin alert), 40–69 medium (weekly list, Sundays), <40 low.
- `service.ts`: `computeRisks()`, `refreshRisks()` (snapshots in `member_risk`, one alert email per run), `riskJob()` (hourly via the jobs loop), one-click `inviteToNextEvent` / `sendPersonalEmail`.
- Page: `/app/monitoring` (admin/finance/board).

## Campaigns & notifications («الحملات والإشعارات»)
- Rules (tested): `src/features/campaigns/model.ts` — segments (all active, expiring, event attendees, high-risk, by plan, non-actors), validation, `planBatch` (demo addresses never sent → status «تجريبي»; daily Brevo allowance `BREVO_DAILY_LIMIT`, default 300, 20 kept for transactional; rest deferred), confirmation must match the audience size.
- Service: `src/features/campaigns/service.ts` — compose → draft → preview + count + test-send → confirm → send now or schedule (jobs loop) → click tracking `/c/<token>` → «أعد الإرسال لمن لم يتفاعل».
- In-app announcements: `announcements` table, banner `src/components/AnnouncementBanner.tsx` in the app layout.
- Pages: `/app/campaigns`, `/app/campaigns/new`, `/app/campaigns/[id]` (admin only).

## Admin agent tools («وكيل الإدارة», Engine 01)
- The voice/text assistant (`src/features/voice/`) has admin tools: `create_event`, `event_attendance`, `email_event_attendees` (plus the ticket tools). Defined for ElevenLabs in `scripts/setup-voice-agent.ts` (`npm run voice:setup` updates the agent), implemented in `tools.ts`.
- Always confirm first: the tool's first call only previews (summary / recipient count); the second needs `confirmed=true`. The API re-checks: `POST /api/agent/events` needs `confirmed: true`; `POST /api/agent/events/[id]/email` sends only with `confirm_count` equal to the current audience.
- Typed mode: the assistant sheet has a text box (and a text-only session when the mic is unavailable).

## «مدار» — the AI assistant (chat home, voice) and branding
- Branding: the platform belongs to the Saudi CX Association; its logo is `public/brand/cx-logo.png` (black) / `cx-logo-white.png` (white), shown by `Logo` in `src/components/ui.tsx` through the `.cx-logo` class (theme variable `--m-logo`). App icons: `public/brand/icon-*.png`. «مدار» is the name of the association's AI (assistant, agents) — not the product name.
- Home (`/app`) is a chat with «مدار» (`src/features/voice/MadarChat.tsx`). One conversation for the whole app lives in `MadarProvider` (in the `/app` layout), so it continues when «مدار» opens another page; other pages show it in the floating panel (`VoiceAssistant.tsx`).
- Ways to talk: type; dictate (browser speech-to-text fills the box); call (speech ↔ speech): the browser hears, the agent answers in text mode, and `/api/voice/tts` reads the answer with the Noor voice (ElevenLabs agents can't use Noor directly).
- What «مدار» can read: `lookup` → `/api/agent/lookup?topic=` (overview, members, team, applications, risk, events, campaigns, plans, activity), role-checked in `src/features/voice/lookup.ts`, loaded in `lookupData.ts`. To add a topic: add it to `TOPICS` + `ACCESS`, then a `case` in `lookupData.ts`, then mention it in the `lookup` tool description in `scripts/setup-voice-agent.ts` and run `npm run voice:setup`.
- Actions always ask first (two-step confirm): create event, email event attendees, contact one member (`/api/agent/outreach`), change requests. `open_page` opens any page listed in `PAGES`.
