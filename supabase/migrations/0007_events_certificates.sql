-- Madar (مدار) — 0007 programs & events, RSVP, attendance, certificates
-- Additive only: new tables, indexes, templates and settings.

create table if not exists public.events (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  kind               text not null default 'event' check (kind in ('program','event','workshop','dialogue')),
  title              text not null check (char_length(title) between 3 and 200),
  description        text not null default '',
  starts_at          timestamptz not null,
  ends_at            timestamptz,
  mode               text not null default 'in_person' check (mode in ('in_person','online')),
  location           text,
  online_url         text,
  capacity           integer check (capacity is null or capacity > 0),
  cpd_hours          numeric(5,1) not null default 0 check (cpd_hours >= 0 and cpd_hours <= 200),
  registration_open  boolean not null default true,
  audience           text not null default 'public' check (audience in ('public','members')),
  auto_accept        boolean not null default false,
  reminder_sent_at   timestamptz,
  certificates_issued_at timestamptz,
  is_demo            boolean not null default false,
  created_by         uuid references auth.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists events_starts_at_idx on public.events (starts_at desc);
create trigger events_updated before update on public.events
  for each row execute function public.set_updated_at();

create table if not exists public.event_registrations (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events(id) on delete cascade,
  member_id      uuid references public.members(id) on delete set null,
  name           text not null check (char_length(name) between 2 and 120),
  email          text not null,
  phone          text,
  is_member      boolean not null default false,
  status         text not null default 'pending' check (status in ('pending','accepted','waitlisted','declined','cancelled')),
  public_token   uuid not null unique default gen_random_uuid(),
  checkin_token  uuid not null unique default gen_random_uuid(),
  checked_in_at  timestamptz,
  checked_in_by  uuid references auth.users(id),
  decided_at     timestamptz,
  decided_by     uuid references auth.users(id),
  reminder_sent_at timestamptz,
  is_demo        boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists event_registrations_event_email_idx on public.event_registrations (event_id, lower(email));
create index if not exists event_registrations_event_idx on public.event_registrations (event_id, status);
create index if not exists event_registrations_member_idx on public.event_registrations (member_id);
create trigger event_registrations_updated before update on public.event_registrations
  for each row execute function public.set_updated_at();

create sequence if not exists public.certificate_serial_seq start 1;

create table if not exists public.certificates (
  id              uuid primary key default gen_random_uuid(),
  serial          text not null unique,
  verify_code     text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  event_id        uuid not null references public.events(id) on delete cascade,
  registration_id uuid not null unique references public.event_registrations(id) on delete cascade,
  member_id       uuid references public.members(id) on delete set null,
  recipient_name  text not null,
  recipient_email text not null,
  program_title   text not null,
  cpd_hours       numeric(5,1) not null default 0,
  event_date      date not null,
  template        jsonb not null default '{}'::jsonb, -- title/signatory snapshot at issue time
  emailed_at      timestamptz,
  is_demo         boolean not null default false,
  issued_by       uuid references auth.users(id),
  issued_at       timestamptz not null default now()
);
create index if not exists certificates_member_idx on public.certificates (member_id, issued_at desc);
create index if not exists certificates_event_idx on public.certificates (event_id);

-- Serial: CX-CERT-<year>-<0001>
create or replace function public.next_certificate_serial() returns text
language sql security definer set search_path = public as $$
  select 'CX-CERT-' || to_char(now() at time zone 'Asia/Riyadh', 'YYYY') || '-' || lpad(nextval('public.certificate_serial_seq')::text, 4, '0');
$$;
revoke all on function public.next_certificate_serial() from public, anon, authenticated;
grant execute on function public.next_certificate_serial() to service_role;

alter table public.events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.certificates enable row level security;
create policy events_staff_select on public.events for select using (public.is_staff());
create policy event_registrations_staff_select on public.event_registrations for select using (public.is_staff());
create policy certificates_staff_select on public.certificates for select using (public.is_staff());

insert into public.settings (key, value) values
  ('certificate_template', '{"title":"شهادة حضور","association":"جمعية تجربة العميل","logo_text":"مدار","signatory_name":"رئيس مجلس الإدارة","signatory_title":"جمعية تجربة العميل","attendance_rule":"checked_in"}'::jsonb)
on conflict (key) do nothing;

insert into public.message_templates (key, subject_ar, body_ar, description_ar) values
  ('event_registration_received',
   'استلمنا تسجيلك في «{{event_title}}»',
   '<p>أهلاً {{name}}،</p>
<p>استلمنا تسجيلك في <strong>{{event_title}}</strong> ({{event_date}}). بنراجع التسجيل ونرسل لك التأكيد قريباً.</p>',
   'يُرسل عند التسجيل في فعالية تحتاج موافقة'),
  ('event_accepted',
   'تم تأكيد تسجيلك في «{{event_title}}» ✅',
   '<p>أهلاً {{name}}،</p>
<p>يسعدنا تأكيد تسجيلك في <strong>{{event_title}}</strong>.</p>
<p>📅 {{event_date}}<br>📍 {{event_place}}</p>
<p>اعرض رمز الدخول هذا عند الوصول:</p>
<p style="text-align:center"><img src="{{qr_url}}" alt="رمز الدخول" width="200" height="200" style="border-radius:12px"></p>
<p>أرفقنا لك ملف التقويم (.ics) لإضافة الموعد لتقويمك.</p>',
   'تأكيد القبول في الفعالية مع رمز QR للدخول وملف التقويم'),
  ('event_waitlisted',
   'أنت في قائمة الانتظار لـ «{{event_title}}»',
   '<p>أهلاً {{name}}،</p>
<p>اكتمل العدد في <strong>{{event_title}}</strong>، وأضفناك لقائمة الانتظار. بنبلغك أول ما يتوفر مقعد.</p>',
   'يُرسل عند امتلاء الفعالية'),
  ('event_declined',
   'بخصوص تسجيلك في «{{event_title}}»',
   '<p>أهلاً {{name}}،</p>
<p>نعتذر، ما قدرنا نأكد تسجيلك في <strong>{{event_title}}</strong> هذه المرة. نتطلع لمشاركتك في فعالياتنا القادمة.</p>',
   'يُرسل عند الاعتذار عن التسجيل'),
  ('event_reminder',
   'تذكير: «{{event_title}}» بكرة',
   '<p>أهلاً {{name}}،</p>
<p>نذكّرك بموعد <strong>{{event_title}}</strong>.</p>
<p>📅 {{event_date}}<br>📍 {{event_place}}</p>
<p style="text-align:center"><img src="{{qr_url}}" alt="رمز الدخول" width="200" height="200" style="border-radius:12px"></p>',
   'تذكير قبل الفعالية بـ 24 ساعة'),
  ('certificate_issued',
   'شهادتك في «{{event_title}}» 🎓',
   '<p>أهلاً {{name}}،</p>
<p>شكراً لحضورك <strong>{{event_title}}</strong>. أرفقنا لك شهادة الحضور ({{cpd_hours}} ساعة تطوير مهني).</p>
<p>الرقم التسلسلي: <strong>{{serial}}</strong>. يمكن لأي جهة التحقق منها عبر الرابط أدناه.</p>',
   'إرسال شهادة الحضور للحاضرين')
on conflict (key) do nothing;
