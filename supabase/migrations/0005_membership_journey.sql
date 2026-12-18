-- Madar (مدار) — 0005 membership journey
-- Additive: public application tokens + applicant fields, renewals, board approval, payment checkout,
-- and the journey's email templates.

alter table public.applications
  add column if not exists public_token      uuid not null default gen_random_uuid(),
  add column if not exists kind              text not null default 'new',
  add column if not exists applicant_name    text,
  add column if not exists applicant_email   text,
  add column if not exists applicant_phone   text,
  add column if not exists membership_id     uuid references public.memberships(id) on delete set null,
  add column if not exists agreed_amount_sar numeric(12,2) check (agreed_amount_sar is null or agreed_amount_sar >= 0),
  add column if not exists board_approved_by uuid references auth.users(id),
  add column if not exists board_approved_at timestamptz,
  add column if not exists rejected_reason   text;

create unique index if not exists applications_public_token_idx on public.applications (public_token);
create index if not exists applications_status_idx on public.applications (status, created_at desc);
alter table public.applications drop constraint if exists applications_kind_check;
alter table public.applications add constraint applications_kind_check check (kind in ('new','renewal'));

alter table public.payments
  add column if not exists currency     text not null default 'SAR',
  add column if not exists checkout_url text;

insert into public.message_templates (key, subject_ar, body_ar, description_ar) values
  ('application_received',
   'استلمنا طلب عضويتك — {{plan_name}}',
   '<p>أهلاً {{name}}،</p>
<p>شكراً لاهتمامك بالانضمام إلى جمعية تجربة العميل. استلمنا طلبك لعضوية <strong>{{plan_name}}</strong>، وسنراجعه ونبلغك بالنتيجة قريباً.</p>',
   'يُرسل لمقدّم طلب العضوية عند استلام الطلب'),
  ('application_approved_pay',
   'تمت الموافقة على طلب عضويتك — أكمل الدفع',
   '<p>أهلاً {{name}}،</p>
<p>يسعدنا إبلاغك بالموافقة على طلب عضوية <strong>{{plan_name}}</strong>.</p>
<p>المبلغ المستحق: <strong>{{amount}} ريال</strong>. أكمل الدفع لتفعيل عضويتك.</p>',
   'يُرسل لمقدّم الطلب بعد الموافقة مع رابط الدفع'),
  ('application_rejected',
   'بخصوص طلب عضويتك في جمعية تجربة العميل',
   '<p>أهلاً {{name}}،</p>
<p>نشكرك على اهتمامك. نعتذر عن عدم قبول طلب العضوية في الوقت الحالي.</p>
<p>{{reason}}</p>',
   'يُرسل لمقدّم الطلب عند الاعتذار عن الطلب'),
  ('membership_welcome',
   'أهلاً بك في جمعية تجربة العميل 🎉 — عضويتك {{membership_number}}',
   '<p>أهلاً {{name}}،</p>
<p>تم تفعيل عضويتك <strong>{{plan_name}}</strong> بنجاح.</p>
<p>رقم العضوية: <strong>{{membership_number}}</strong><br>سارية حتى: <strong>{{ends_at}}</strong></p>
<p>يسعدنا انضمامك، وبنتواصل معك بخصوص الفعاليات والبرامج القادمة.</p>',
   'رسالة الترحيب بعد تفعيل العضوية'),
  ('membership_renewal_reminder',
   'تذكير: عضويتك {{membership_number}} تنتهي في {{ends_at}}',
   '<p>أهلاً {{name}}،</p>
<p>نذكّرك بأن عضويتك <strong>{{plan_name}}</strong> تنتهي بتاريخ <strong>{{ends_at}}</strong> (بعد {{days_left}} يوم).</p>
<p>جدّد الآن لتستمر مزاياك بدون انقطاع.</p>',
   'تذكير تجديد العضوية قبل انتهائها')
on conflict (key) do nothing;
