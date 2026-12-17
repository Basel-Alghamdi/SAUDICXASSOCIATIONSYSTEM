# Madar runbook

## For volunteers (المتطوعين)

<div dir="rtl">

### تطلب تعديل
1. افتح المنصة ← **طلب جديد**.
2. اكتب وش تبغى يتغيّر ووين، بكلامك العادي. تقدر ترفق صورة.
3. اضغط **إرسال**. تقدر تتابع طلبك من **طلباتي**.
4. أول ما يخلص يوصلك إيميل. حدّث الصفحة وتشوف التعديل.

### تعتمد طلب (للمسؤولين)
1. يوصلك إيميل «طلب تطوير جديد يحتاج اعتماد» ← اضغط **افتح الطلب**.
2. اقرأ «وش بيتغيّر». لو مكتوب «تغيير حساس» فهذا يعني أن الفريق التقني بيراجعه قبل النشر.
3. اضغط **اعتماد**، أو **رفض** واكتب السبب.
4. نصيحة: من متصفح الجوال اختر «إضافة إلى الشاشة الرئيسية» ويصير مدار مثل التطبيق.

</div>

## For the tech team

### First-time setup
1. Fill `.env` (see `.env.example`).
2. `npm run db:migrate`, then `npm run db:seed`.
3. `gh auth login` (repo admin), then `bash scripts/setup-github.sh`. This creates the labels, the `ANTHROPIC_API_KEY` and `MADAR_BOT_TOKEN` secrets, the webhook and the `main` ruleset.
4. Replace `@madar-tech-reviewer` in `CODEOWNERS` with the real reviewer.
5. If `MADAR_BOT_TOKEN` is not used, install the Claude GitHub App on the repo (browser step: run `/install-github-app` in Claude Code).

### Railway variables (production service)
Set these in Railway → the service → Variables (`.env` values, except the two URLs):

| Variable | Value in production |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | from Supabase |
| `APP_BASE_URL`, `PRODUCTION_URL` | the Railway public URL, e.g. `https://madar-production.up.railway.app` |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Anthropic |
| `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME` | Brevo (sender address must be verified in Brevo) |
| `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BOT_TOKEN`, `GITHUB_WEBHOOK_SECRET` | GitHub |
| `TECH_ALERT_EMAIL`, `MAX_ACTIVE_CODE_TICKETS` | team email, `3` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `CRON_SECRET` | optional |

Not needed on Railway: `SUPABASE_DB_URL` (migrations run from a laptop) and `RAILWAY_TOKEN`. Railway sets `RAILWAY_GIT_COMMIT_SHA` itself, and `/api/version` uses it.

### Monitoring
- Each ticket's technical timeline, GitHub links and last error are under «خيارات متقدمة» on the ticket page.
- `سجل الإجراءات` (`/app/audit`) has every change with before/after values.
- Failures email `TECH_ALERT_EMAIL` with links to the ticket, issue, PR and Actions.
- `email_log` records every email, with status sent, failed or mocked.

### Rollback
- **Automatic:** if `/api/health` fails after a deploy, the PR is reverted (GraphQL `revertPullRequest`), the revert is merged once CI passes, and the ticket ends in `rolled_back`.
- **Manual:** ticket page → «خيارات متقدمة» → «التراجع عن هذا التغيير» (admins only). This uses the same mechanism and asks for confirmation.
- **Data:** before every merge a JSON snapshot of the key tables is stored in the Supabase Storage bucket `backups` as `<timestamp>-T-xxxx.json`.
- **Last resort:** Railway → Deployments → redeploy a previous deployment.

### Retrying a failed ticket
Ticket page → «خيارات متقدمة» → «إعادة المحاولة». This sends the ticket back to the build queue with a new GitHub issue.

### Limits
- 5 tickets per user per day.
- At most `MAX_ACTIVE_CODE_TICKETS` (default 3) code tickets build at once; the rest wait in a queue that drains automatically.
- 2 automatic CI fix attempts per PR, then a tech alert.

### Costs (monthly, rough)
| Item | Driver |
|---|---|
| Anthropic API | One triage call per ticket (small) plus Claude Code runs per code ticket (the main cost) |
| GitHub Actions | CI (~3 min/run) plus AI developer runs (up to 45 min each) |
| Railway | One always-on service |
| Supabase | Free tier is enough to start; Pro for daily backups |
| Brevo | Two emails per ticket; the free tier (300 emails/day) is enough |
