-- Madar (مدار) — 0002 tickets («طلبات التطوير»)
-- Internal statuses are rich; users only ever see 5 labels (src/features/tickets/labels.ts).

create table public.tickets (
  id                  uuid primary key default gen_random_uuid(),
  number              serial unique,               -- shown as T-0001
  title               text not null,
  description         text not null,
  requester_id        uuid not null references auth.users(id),
  attachments         jsonb not null default '[]'::jsonb, -- storage paths in bucket ticket-attachments

  status              text not null default 'submitted' check (status in (
                        'submitted','awaiting_approval','rejected','approved',
                        'applying_settings','queued','building','pr_open','merging','deploying',
                        'done','failed','rolling_back','rolled_back')),
  size                text check (size in ('settings','small','sensitive')),

  -- AI output
  ai_summary_ar       text,
  ai_plan             jsonb,
  settings_change     jsonb,

  -- Approval
  approved_by         uuid references auth.users(id),
  approved_at         timestamptz,
  rejected_reason     text,

  -- GitHub
  github_issue_number integer,
  github_issue_url    text,
  pr_number           integer,
  pr_url              text,
  pr_node_id          text,
  pr_head_sha         text,
  checks_status       text check (checks_status in ('pending','success','failure')),
  checks_sha          text,
  fix_attempts        integer not null default 0,

  -- Deploy
  merge_commit_sha    text,
  deploy_started_at   timestamptz,
  deployed_at         timestamptz,
  done_summary_ar     text,
  revert_pr_number    integer,
  revert_merge_sha    text,
  last_error          text,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index tickets_requester_idx on public.tickets (requester_id, created_at desc);
create index tickets_status_idx    on public.tickets (status);
create index tickets_issue_idx     on public.tickets (github_issue_number);
create index tickets_pr_idx        on public.tickets (pr_number);
create trigger tickets_updated before update on public.tickets
  for each row execute function public.set_updated_at();

alter table public.tickets enable row level security;
-- Requesters see their own tickets; admins and tech reviewers see all.
create policy tickets_select on public.tickets for select
  using (requester_id = auth.uid() or public.has_role('admin') or public.has_role('tech_reviewer'));
create policy tickets_insert_own on public.tickets for insert
  with check (public.is_staff() and requester_id = auth.uid() and status = 'submitted');
-- No update/delete policies: state changes go through server code (service role) only.

-- Timeline (technical; shown to admins under «خيارات متقدمة»)
create table public.ticket_events (
  id         bigserial primary key,
  ticket_id  uuid not null references public.tickets(id) on delete cascade,
  type       text not null,
  actor_type text not null check (actor_type in ('user','ai','github','system')),
  message_ar text,
  data       jsonb,
  created_at timestamptz not null default now()
);
create index ticket_events_ticket_idx on public.ticket_events (ticket_id, created_at);
alter table public.ticket_events enable row level security;
create policy ticket_events_admin_select on public.ticket_events for select
  using (public.has_role('admin') or public.has_role('tech_reviewer'));

-- GitHub webhook idempotency
create table public.webhook_deliveries (
  delivery_id text primary key,
  event       text not null,
  received_at timestamptz not null default now()
);
alter table public.webhook_deliveries enable row level security;
-- service role only

-- Private storage buckets (Supabase only; skipped on plain Postgres)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('ticket-attachments', 'ticket-attachments', false)
      on conflict (id) do nothing;
    insert into storage.buckets (id, name, public) values ('backups', 'backups', false)
      on conflict (id) do nothing;
  end if;
end $$;

-- Email templates (editable by admins; placeholders are {{name}})
insert into public.message_templates (key, subject_ar, body_ar, description_ar) values
  ('ticket_needs_approval',
   'طلب تطوير جديد يحتاج اعتماد — {{ticket_number}}',
   '<p>وصل طلب تطوير جديد من <strong>{{requester_name}}</strong>.</p>
<p><strong>نص الطلب:</strong><br>{{request_excerpt}}</p>
<p><strong>وش بيتغيّر:</strong><br>{{ai_summary}}</p>
<p><strong>نوع التغيير:</strong> {{size_label}}</p>',
   'يُرسل لكل المسؤولين عند وصول طلب تطوير جديد'),
  ('ticket_done',
   'تم إنهاء طلبك — {{ticket_number}}',
   '<p>أهلاً {{requester_name}}،</p>
<p>تم تنفيذ طلبك وهو الآن متاح في المنصة. حدّث الصفحة لترى التحديث.</p>
<p><strong>وش تغيّر:</strong><br>{{done_summary}}</p>',
   'يُرسل لصاحب الطلب عند اكتمال التنفيذ'),
  ('tech_alert',
   '[مدار] تنبيه فني — {{ticket_number}}',
   '<p><strong>{{problem}}</strong></p>
<p>الحالة: {{status}}</p>
<p>{{links}}</p>
<pre style="white-space:pre-wrap;direction:ltr;text-align:left">{{details}}</pre>',
   'للفريق التقني فقط عند حدوث خطأ')
on conflict (key) do nothing;
