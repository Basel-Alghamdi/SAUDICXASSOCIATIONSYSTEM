-- Member photos for the «قالب المنتسب» card page (/app/settings/certificate/member-card).
-- Additive only: a private bucket; one object per member at "<member or organization id>/photo".
-- No storage policies: only server code (service role, after an admin check) reads or writes it.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('member-photos', 'member-photos', false)
      on conflict (id) do nothing;
  end if;
end $$;
