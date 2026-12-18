-- Madar (مدار) — 0006 membership numbers from a sequence (safe under concurrent activations)
-- Demo data uses CX-1001…CX-1197; real numbers start after the highest existing one.
select setval('public.membership_number_seq',
  greatest(2000, coalesce((select max(nullif(regexp_replace(membership_number, '\D', '', 'g'), '')::int) from public.memberships), 0)) + 1,
  false);

create or replace function public.next_membership_number() returns text
language sql volatile security definer set search_path = public, pg_temp as $$
  select 'CX-' || nextval('public.membership_number_seq')::text;
$$;
revoke all on function public.next_membership_number() from public;
grant execute on function public.next_membership_number() to service_role;
