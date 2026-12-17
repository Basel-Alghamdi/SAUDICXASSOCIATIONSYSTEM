-- Madar (مدار) — 0001 foundation
-- Staff, roles, membership core schema, templates, settings, audit log, email log.
-- RLS is enabled on every table. Server-side code uses the service role for writes
-- that must be audited; browser clients only ever get what the policies below allow.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------
create table public.staff_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null,
  email      text not null,
  role       text not null check (role in ('admin','tech_reviewer','finance','staff_volunteer','board')),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger staff_profiles_updated before update on public.staff_profiles
  for each row execute function public.set_updated_at();

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.staff_profiles where user_id = auth.uid() and active
  );
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.staff_profiles where user_id = auth.uid() and active and role = r
  );
$$;

alter table public.staff_profiles enable row level security;
create policy staff_profiles_select on public.staff_profiles for select
  using (user_id = auth.uid() or public.has_role('admin'));
create policy staff_profiles_admin_write on public.staff_profiles for all
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- ---------------------------------------------------------------------------
-- Membership core (schema now; the membership journey UI is built separately)
-- ---------------------------------------------------------------------------
create table public.membership_plans (
  id                      uuid primary key default gen_random_uuid(),
  code                    text not null unique,
  name_ar                 text not null,
  name_en                 text not null,
  kind                    text not null check (kind in ('individual','organization')),
  price_sar               numeric(12,2) check (price_sar is null or price_sar >= 0), -- null = by agreement
  duration_months         integer not null default 12 check (duration_months > 0),
  benefits                jsonb not null default '[]'::jsonb,
  requires_review         boolean not null default false,
  requires_board_approval boolean not null default false,
  active                  boolean not null default true,
  sort                    integer not null default 0,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create trigger membership_plans_updated before update on public.membership_plans
  for each row execute function public.set_updated_at();

create table public.organizations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  cr_number     text,
  sector        text,
  city          text,
  contact_name  text,
  contact_email text,
  contact_phone text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger organizations_updated before update on public.organizations
  for each row execute function public.set_updated_at();

create table public.members (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  full_name       text not null,
  email           text not null,
  phone           text,
  city            text,
  job_title       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index members_email_idx on public.members (lower(email));
create trigger members_updated before update on public.members
  for each row execute function public.set_updated_at();

create table public.applications (
  id              uuid primary key default gen_random_uuid(),
  plan_id         uuid not null references public.membership_plans(id),
  member_id       uuid references public.members(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  status          text not null default 'submitted' check (status in
                    ('draft','submitted','under_review','awaiting_board','awaiting_payment','approved','rejected','completed','cancelled')),
  data            jsonb not null default '{}'::jsonb,
  notes           text,
  reviewed_by     uuid references auth.users(id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger applications_updated before update on public.applications
  for each row execute function public.set_updated_at();

create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  plan_id         uuid not null references public.membership_plans(id),
  member_id       uuid references public.members(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  application_id  uuid references public.applications(id) on delete set null,
  status          text not null default 'pending' check (status in ('pending','active','expired','cancelled')),
  starts_at       date,
  ends_at         date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger memberships_updated before update on public.memberships
  for each row execute function public.set_updated_at();

create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid references public.applications(id) on delete set null,
  membership_id  uuid references public.memberships(id) on delete set null,
  amount_sar     numeric(12,2) not null check (amount_sar >= 0),
  status         text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  provider       text,
  provider_ref   text,
  paid_at        timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger payments_updated before update on public.payments
  for each row execute function public.set_updated_at();

-- Plans are readable by anyone (the public membership page lists active plans).
alter table public.membership_plans enable row level security;
create policy plans_select on public.membership_plans for select
  using (active or public.is_staff());
create policy plans_admin_write on public.membership_plans for all
  using (public.has_role('admin')) with check (public.has_role('admin'));

alter table public.organizations enable row level security;
alter table public.members       enable row level security;
alter table public.applications  enable row level security;
alter table public.memberships   enable row level security;
alter table public.payments      enable row level security;

create policy organizations_staff_select on public.organizations for select using (public.is_staff());
create policy organizations_admin_write  on public.organizations for all
  using (public.has_role('admin')) with check (public.has_role('admin'));
create policy members_staff_select on public.members for select
  using (public.is_staff() or user_id = auth.uid());
create policy members_admin_write  on public.members for all
  using (public.has_role('admin')) with check (public.has_role('admin'));
create policy applications_staff_select on public.applications for select using (public.is_staff());
create policy applications_admin_write  on public.applications for all
  using (public.has_role('admin')) with check (public.has_role('admin'));
create policy memberships_staff_select on public.memberships for select using (public.is_staff());
create policy memberships_admin_write  on public.memberships for all
  using (public.has_role('admin')) with check (public.has_role('admin'));
create policy payments_finance_select on public.payments for select
  using (public.has_role('admin') or public.has_role('finance'));
create policy payments_admin_write on public.payments for all
  using (public.has_role('admin') or public.has_role('finance'))
  with check (public.has_role('admin') or public.has_role('finance'));

-- ---------------------------------------------------------------------------
-- Message templates + settings
-- ---------------------------------------------------------------------------
create table public.message_templates (
  key            text primary key,
  subject_ar     text not null,
  body_ar        text not null,
  description_ar text,
  updated_at     timestamptz not null default now()
);
create trigger message_templates_updated before update on public.message_templates
  for each row execute function public.set_updated_at();

create table public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
create trigger settings_updated before update on public.settings
  for each row execute function public.set_updated_at();

alter table public.message_templates enable row level security;
create policy templates_staff_select on public.message_templates for select using (public.is_staff());
create policy templates_admin_write  on public.message_templates for all
  using (public.has_role('admin')) with check (public.has_role('admin'));

alter table public.settings enable row level security;
create policy settings_staff_select on public.settings for select using (public.is_staff());
create policy settings_admin_write  on public.settings for all
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- ---------------------------------------------------------------------------
-- Audit log (insert-only, enforced by trigger for every role incl. service role)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigserial primary key,
  actor_type  text not null check (actor_type in ('user','ai','github','system')),
  actor_id    text,
  action      text not null,
  entity      text not null,
  entity_id   text,
  before      jsonb,
  after       jsonb,
  approved_by uuid,
  created_at  timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_entity_idx  on public.audit_log (entity, entity_id);

create or replace function public.audit_log_immutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'audit_log is insert-only';
end;
$$;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.audit_log_immutable();

alter table public.audit_log enable row level security;
create policy audit_admin_select on public.audit_log for select
  using (public.has_role('admin') or public.has_role('tech_reviewer'));
-- No insert/update/delete policies: only server code (service role) writes here.

-- ---------------------------------------------------------------------------
-- Email log
-- ---------------------------------------------------------------------------
create table public.email_log (
  id           bigserial primary key,
  to_email     text not null,
  subject      text not null,
  template_key text,
  status       text not null check (status in ('sent','failed','mocked')),
  provider_id  text,
  error        text,
  created_at   timestamptz not null default now()
);
create index email_log_created_idx on public.email_log (created_at desc);
alter table public.email_log enable row level security;
create policy email_log_admin_select on public.email_log for select
  using (public.has_role('admin') or public.has_role('tech_reviewer'));

-- ---------------------------------------------------------------------------
-- Seed: membership plans
-- ---------------------------------------------------------------------------
insert into public.membership_plans
  (code, name_ar, name_en, kind, price_sar, duration_months, benefits, requires_review, requires_board_approval, sort)
values
  ('AFFILIATE',  'منتسب', 'Affiliate',  'individual',   250,    12,
     '["حضور فعاليات الجمعية بأسعار مخفّضة","النشرة الدورية","شهادة عضوية"]', false, false, 10),
  ('AMBASSADOR', 'سفير',  'Ambassador', 'individual',   700,    12,
     '["جميع مزايا المنتسب","المشاركة في لجان الجمعية","أولوية في البرامج التدريبية"]', true, false, 20),
  ('SUPPORTER',  'داعم',  'Supporter',  'individual',   100000, 12,
     '["جميع مزايا السفير","عضوية شرفية","ظهور في تقارير الجمعية"]', true, true, 30),
  ('STARTUP',    'ناشئة', 'Startup',    'organization', 5000,   12,
     '["عضوية لثلاثة موظفين","ظهور الشعار في موقع الجمعية"]', true, false, 40),
  ('GOLD',       'ذهبية', 'Gold',       'organization', 20000,  12,
     '["عضوية لعشرة موظفين","رعاية فعالية سنوية","ظهور الشعار في الفعاليات"]', true, false, 50),
  ('DIAMOND',    'ماسية', 'Diamond',    'organization', null,   12,
     '["باقة مخصّصة حسب الاتفاق","شراكة استراتيجية"]', true, false, 60);

insert into public.settings (key, value) values
  ('association_name', '"جمعية تجربة العميل"'),
  ('tickets_per_user_per_day', '5');
