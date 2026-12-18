-- Madar (مدار) — 0003 "no failure" tickets
-- Additive: new statuses (clarification before approval, re-planning after approval, admin close),
-- clarification + close fields, re-plan counter, channel (web/voice), clarification email template.

alter table public.tickets drop constraint tickets_status_check;
alter table public.tickets add constraint tickets_status_check check (status in (
  'submitted','needs_clarification','awaiting_approval','rejected','approved',
  'applying_settings','queued','building','replanning','pr_open','merging','deploying',
  'done','failed','rolling_back','rolled_back','closed'));

alter table public.tickets
  add column if not exists clarification_question_ar text,
  add column if not exists clarification_answer      text,
  add column if not exists declined_by_ai            boolean not null default false,
  add column if not exists replan_count              integer not null default 0,
  add column if not exists closed_reason             text,
  add column if not exists closed_by                 uuid references auth.users(id),
  add column if not exists channel                   text not null default 'web';

alter table public.tickets drop constraint if exists tickets_channel_check;
alter table public.tickets add constraint tickets_channel_check check (channel in ('web','voice'));

insert into public.message_templates (key, subject_ar, body_ar, description_ar) values
  ('ticket_needs_clarification',
   'نحتاج توضيح بسيط لطلبك — {{ticket_number}}',
   '<p>أهلاً {{requester_name}}،</p>
<p>استلمنا طلبك، ونحتاج توضيحاً بسيطاً قبل إرساله للاعتماد:</p>
<p><strong>{{question}}</strong></p>',
   'يُرسل لصاحب الطلب عندما يحتاج طلبه توضيحاً قبل الاعتماد')
on conflict (key) do nothing;
