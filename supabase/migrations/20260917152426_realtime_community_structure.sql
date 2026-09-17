-- Community structure is control-plane data: low-volume changes that every
-- connected member should see without a page refresh. Existing SELECT RLS
-- policies continue to decide which rows each Realtime subscriber may receive.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['servers', 'server_categories', 'spaces', 'memberships']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
