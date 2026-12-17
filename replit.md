# Madar (مدار) — notes for Replit Agent

**What it is:** the Saudi CX Association's platform. Next.js 16 (App Router, TypeScript strict, Tailwind v4), Supabase (Postgres + Auth + Storage), Arabic RTL, mobile-first PWA.

**Run:** `npm install` then `npm run dev` (port 3000). Deploy: build `npm run build`, run `npm run start`.
**Secrets:** add everything from `.env.example` to Replit Secrets. Missing integrations (Anthropic, Sender, GitHub) automatically run in mock mode. Supabase is required for login.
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
