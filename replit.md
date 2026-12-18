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
- Tokens live in `src/app/globals.css` (`@theme`): `night-950/900/700`, `snow`, `mist`, `indigo-500`, `violet-300`, `cyan-300`, `mint-300`, `cream-200`, `coral-400`, `ink`. Use them as Tailwind colours (`bg-night-900`, `text-cyan-300` …).
- The generic scales (`white`, `slate`, `brand`, `amber`, `emerald`, `rose`, `sky`, `violet`) are remapped onto the DS, so `bg-white` is a night card and `text-slate-600` is mist. New code should prefer the DS names.
- Type: ABC Favorit Arabic (Arabic) / Coco Gothic Pro (`font-latin`, numbers and Latin), weights 400 and 900, loaded from `src/app/fonts/`.
- Shared components in `src/components/ui.tsx`: `Card`, `PageHeader`, `btn.*` (pill buttons), `LabelBadge`, `EmptyState`, `Logo`, `Eyebrow`, `Stat` (KPI tile), `formatDate`.
- Colour meaning: cyan = signal/active, mint = healthy/success, cream = ownership/highlight, coral = risk (always with a word, never colour alone).
- The public landing page is `src/app/page.tsx`; its images are in `public/landing/`.
