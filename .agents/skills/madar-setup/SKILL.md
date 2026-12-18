---
name: madar-setup
description: Install Madar (مدار), the Saudi CX Association platform, and connect it to whatever the association already uses (website, database, payments, email, hosting, member lists). Use when asked to set up, install, run, deploy, connect or integrate Madar, or to move the association's existing data or tools onto it.
---

# Madar: install and connect to the system you already have

Madar is a Next.js 16 app (TypeScript, Tailwind 4). It runs as its own app and connects to the association's current tools. The existing website stays as it is.

Read `replit.md` and `CLAUDE.md` before changing any code.

## Rules

- Never print, log or commit a secret. Secrets go in the host's secret store only.
- Ask the owner before each step marked **ASK**. Do not guess values.
- `src/features/tickets`, `src/lib/integrations` and `src/lib/audit.ts` are protected. Change them only where this skill says so, and only after the owner agrees.
- Migrations are additive. Never drop or rewrite a table. Never delete the association's data.
- Stop and report if a step fails twice. Do not work around it.

## Step 1. Find out what they use

Look first, then **ASK** only for what you cannot see. Read the project files (`package.json`, `.replit`, config files, secrets list by name only) and the existing site if you have its address.

Fill this table and show it to the owner before doing anything else:

| Part | What they use today | Path to take (from Step 3) |
|---|---|---|
| Website | | |
| Hosting | | |
| Database and login | | |
| Member list | | |
| Payments | | |
| Email | | |
| Accounting | | |
| Code host | | |

## Step 2. Install the core

```
npm install
npm run dev
```

Madar starts without any outside service. Every part that has no secret yet runs in a clearly labelled mock mode, so nothing breaks while you connect the rest one part at a time.

## Step 3. Connect each part

Take one row at a time. "Built in" means it works with secrets only. "Adapter" means a small code change in one file.

### Database and login

Madar's own data and staff login live in Supabase (Postgres, Auth, Storage). The code needs it.

| They have | Do this |
|---|---|
| A Supabase project | Use it. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`. Madar's tables are new, so theirs are not touched. |
| No database, or Replit DB / Neon / MySQL / Firebase / anything else | Keep theirs for their site. **ASK** the owner to create one Supabase project for Madar, then add the four secrets. Do not rewrite Madar onto another database. |

Then:
```
npm run db:migrate      # safe to run again
npm run db:seed         # first admin and volunteer logins
```
Before `db:seed`, **ASK** the owner to set `DEMO_ADMIN_PASSWORD` and `DEMO_STAFF_PASSWORD`. Tell them the emails it prints. Do not repeat the passwords.

### Member list

| They have | Do this |
|---|---|
| A spreadsheet or CSV export | **ASK** for the file. Map its columns to `members` (`full_name`, `email`, `phone`, `city`, `job_title`) and `memberships` (`plan_id`, `status`, `starts_at`, `ends_at`). Write a one-off import script in `scripts/`, modelled on `scripts/seed-demo-members.mjs`. |
| Members inside another system (their site, a CRM, an accounting tool) | Export to CSV from that system, then follow the row above. |
| Nothing yet | Skip. Members arrive through `/join`. |

For any import: run it as a dry run first, show the owner the row count and five sample rows, import only after they agree, then check the count on `/app/members`. Skip rows with no email and list them.

### Payments

| They have | Do this |
|---|---|
| Tap | Built in. Add `TAP_SECRET_KEY` (test key, `sk_test_…`). |
| No gateway yet | Nothing to do. Membership payment runs on the built-in demo checkout, labelled «دفع تجريبي», through the same activation path. |
| Moyasar, HyperPay, PayTabs, Stripe or another gateway | Adapter. **ASK** first. In `src/lib/integrations/payments.ts` add the gateway beside Tap with the same two functions (create a checkout, read a charge) and the same return shapes. Add a test. Keep the demo checkout as the fallback. |

### Email

| They have | Do this |
|---|---|
| Brevo | Built in. Add `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`. The sender must be verified in Brevo. |
| No provider yet | Nothing to do. Emails are recorded in `email_log` as mocked and not sent. |
| SendGrid, Mailgun, Amazon SES, Resend, SMTP or another provider | Adapter. **ASK** first. In `src/lib/integrations/email.ts`, `sendEmail()` keeps its input and result types; add the provider's send call beside Brevo's. It must still write `email_log` and never throw. |

### AI and voice

| They have | Do this |
|---|---|
| An Anthropic key | Add `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`. |
| An ElevenLabs key | Add `ELEVENLABS_API_KEY`, then `npm run voice:setup` (staff assistant) and `npm run voice:setup-members` (members and visitors). |
| Neither | Skip. The assistant works in text with mock answers until a key is added. |

### Code host (for development requests)

| They have | Do this |
|---|---|
| GitHub | Add `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BOT_TOKEN`, `GITHUB_WEBHOOK_SECRET`, then `bash scripts/setup-github.sh`. |
| GitLab, Bitbucket or none | Skip. Requests that change settings (plan price, benefits, plan on/off, message text) still work. Requests that change code need GitHub. |

### Accounting

There is no direct connector. Finance exports from `/app/dashboard/export` (CSV) and loads it into their accounting tool. Tell the owner this plainly.

### Hosting

| They use | Do this |
|---|---|
| Replit | Deploy with Replit Deployments. `.replit` already sets build and run. |
| Railway | `railway.json` is ready (health check on `/api/health`). |
| Any other Node host | Build `npm run build`, start `npm run start`, Node 22, port 3000. |

After the first deploy set `APP_BASE_URL` and `PRODUCTION_URL` to the public address and deploy again.

### The existing website

| Their site is | Do this |
|---|---|
| A code project you can edit | Add links or buttons to the Madar pages below. |
| WordPress, Wix, Webflow or another builder | Give the owner the links to add in the site's menu. Do not ask for the site's admin password. |
| Not there yet | Madar's own home page (`/`) can be the site. |

| Link on their site | Madar page |
|---|---|
| Join / العضوية | `/join` |
| Events / الفعاليات | `/events` |
| Verify a certificate | `/verify/<code>` |
| Staff sign-in | `/login` |

For one address (for example a subdomain of the association's domain), add the custom domain on the host, then update `APP_BASE_URL` and `PRODUCTION_URL`.

## Step 4. Check

On the public address:
- `GET /api/health` returns `ok: true`.
- `/api/version` answers.
- `/login` works for the admin, and `/app` opens.
- `/join` opens. A test application reaches the payment step.

## Step 5. Report

Give the owner the Step 1 table again, filled in, with one more column: **connected**, **mock mode**, or **skipped and why**. Add the public address and the admin login email.
