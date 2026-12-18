-- Madar (مدار) — 0004 members register
-- Additive: demo-data flag, membership numbers, reminder tracking, and a flat register view.

alter table public.organizations add column if not exists is_demo boolean not null default false;
alter table public.members       add column if not exists is_demo boolean not null default false;
alter table public.applications  add column if not exists is_demo boolean not null default false;
alter table public.memberships   add column if not exists is_demo boolean not null default false;
alter table public.payments      add column if not exists is_demo boolean not null default false;

alter table public.memberships
  add column if not exists membership_number text unique,
  add column if not exists last_reminder_at  timestamptz,
  add column if not exists reminder_count    integer not null default 0;

create index if not exists memberships_ends_at_idx on public.memberships (ends_at);
create index if not exists memberships_plan_idx    on public.memberships (plan_id);

-- One row per membership, with the holder (person or organization) flattened for search/filter.
-- register_status: active (سارية) / expiring (تنتهي خلال 60 يوماً) / expired (منتهية) / pending.
create or replace view public.membership_register
with (security_invoker = on) as
select
  ms.id                          as membership_id,
  ms.membership_number,
  ms.status,
  ms.starts_at,
  ms.ends_at,
  ms.is_demo,
  ms.last_reminder_at,
  ms.reminder_count,
  ms.created_at,
  p.code                         as plan_code,
  p.name_ar                      as plan_name_ar,
  p.kind                         as plan_kind,
  m.id                           as member_id,
  o.id                           as organization_id,
  coalesce(o.name, m.full_name)  as holder_name,
  coalesce(o.contact_email, m.email) as holder_email,
  coalesce(o.contact_phone, m.phone) as holder_phone,
  coalesce(o.city, m.city)       as city,
  case
    when ms.status = 'pending' then 'pending'
    when ms.status in ('expired', 'cancelled') or ms.ends_at < (now() at time zone 'Asia/Riyadh')::date then 'expired'
    when ms.ends_at <= (now() at time zone 'Asia/Riyadh')::date + 60 then 'expiring'
    else 'active'
  end                            as register_status
from public.memberships ms
join public.membership_plans p on p.id = ms.plan_id
left join public.members m       on m.id = ms.member_id
left join public.organizations o on o.id = ms.organization_id;

grant select on public.membership_register to authenticated;

create sequence if not exists public.membership_number_seq start 1001;
