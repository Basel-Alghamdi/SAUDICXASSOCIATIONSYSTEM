-- Madar (مدار) — 0008 member monitoring (leave-risk), campaigns & notifications, in-app announcements
-- Additive only.

-- Latest leave-risk per membership (recomputed by the jobs loop; used for alerts and the «high-risk» segment).
create table if not exists public.member_risk (
  membership_id uuid primary key references public.memberships(id) on delete cascade,
  member_id     uuid references public.members(id) on delete set null,
  score         integer not null check (score between 0 and 100),
  level         text not null check (level in ('high','medium','low')),
  reasons       jsonb not null default '[]'::jsonb,
  step          text not null default 'none',
  alerted_at    timestamptz,
  computed_at   timestamptz not null default now()
);
create index if not exists member_risk_level_idx on public.member_risk (level, score desc);

create table if not exists public.campaigns (
  id            uuid primary key default gen_random_uuid(),
  subject       text not null check (char_length(subject) between 3 and 200),
  body          text not null check (char_length(body) between 5 and 20000), -- plain Arabic text; paragraphs by blank lines
  cta_label     text,
  cta_url       text,
  segment       jsonb not null,   -- {"type":"all_active"|"expiring"|"event_attendees"|"high_risk"|"plan", "event_id"?, "plan_code"?}
  status        text not null default 'draft' check (status in ('draft','scheduled','sending','sent','cancelled')),
  scheduled_at  timestamptz,
  sent_at       timestamptz,
  parent_id     uuid references public.campaigns(id) on delete set null, -- «re-send to non-actors»
  stats         jsonb not null default '{}'::jsonb,
  is_demo       boolean not null default false,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists campaigns_status_idx on public.campaigns (status, scheduled_at);
create trigger campaigns_updated before update on public.campaigns
  for each row execute function public.set_updated_at();

create table if not exists public.campaign_recipients (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  member_id    uuid references public.members(id) on delete set null,
  email        text not null,
  name         text,
  status       text not null default 'queued' check (status in ('queued','sent','demo','failed','deferred')),
  token        uuid not null unique default gen_random_uuid(),
  sent_at      timestamptz,
  clicked_at   timestamptz,
  error        text,
  created_at   timestamptz not null default now()
);
create unique index if not exists campaign_recipients_unique_idx on public.campaign_recipients (campaign_id, lower(email));
create index if not exists campaign_recipients_member_idx on public.campaign_recipients (member_id, clicked_at);

create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  text       text not null check (char_length(text) between 3 and 300),
  tone       text not null default 'info' check (tone in ('info','success','warning')),
  link_url   text,
  active     boolean not null default true,
  ends_at    timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.member_risk enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_recipients enable row level security;
alter table public.announcements enable row level security;
create policy member_risk_staff_select on public.member_risk for select using (public.is_staff());
create policy campaigns_staff_select on public.campaigns for select using (public.is_staff());
create policy campaign_recipients_staff_select on public.campaign_recipients for select using (public.is_staff());
create policy announcements_staff_select on public.announcements for select using (public.is_staff());

insert into public.message_templates (key, subject_ar, body_ar, description_ar) values
  ('risk_alert_admins',
   'تنبيه: {{count}} عضو باحتمال مغادرة مرتفع',
   '<p>رصد محرك التنبؤ <strong>{{count}}</strong> عضو باحتمال مغادرة مرتفع (70٪ أو أكثر):</p>
{{list}}
<p>افتح «مراقبة الأعضاء» لترى الأسباب والخطوة المقترحة لكل عضو.</p>',
   'تنبيه فوري للمسؤولين عند ارتفاع احتمال مغادرة عضو'),
  ('risk_weekly_followup',
   'قائمة المتابعة الأسبوعية: {{count}} عضو باحتمال متوسط',
   '<p>هذه قائمة الأعضاء باحتمال مغادرة متوسط (40–69٪) لهذا الأسبوع:</p>
{{list}}',
   'قائمة المتابعة الأسبوعية للمسؤولين'),
  ('member_event_invite',
   'ندعوك لـ «{{event_title}}»',
   '<p>أهلاً {{name}}،</p>
<p>اشتقنا لحضورك! ندعوك لـ <strong>{{event_title}}</strong> بتاريخ {{event_date}}.</p>
<p>{{event_description}}</p>',
   'دعوة عضو لفعالية (من مراقبة الأعضاء)'),
  ('member_personal',
   '{{subject}}',
   '<p>أهلاً {{name}}،</p>
{{body}}',
   'إيميل شخصي لعضو (من مراقبة الأعضاء)'),
  ('campaign',
   '{{subject}}',
   '<p>أهلاً {{name}}،</p>
{{body}}',
   'غلاف حملات البريد')
on conflict (key) do nothing;
