-- =====================================================================
-- Check-ins live (performance fix 2, docs/perf-report.md): new check-in
-- rows are pushed to the website by Supabase Realtime instead of waiting
-- for the 15-second refresh. The website listens only to its own gym
-- (filter gym_id=eq.<gym>); Realtime checks Row Level Security for every
-- listener, so nobody gets another gym's taps.
--
-- Free plan (read 2026-12-22 on supabase.com/pricing and
-- docs/guides/realtime/limits): 200 concurrent connections, 2 million
-- messages a month, 100 messages a second. One new check-in = one message
-- per open website that listens. See docs/decisions.md.
-- =====================================================================

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'checkin'
  ) then
    alter publication supabase_realtime add table public.checkin;
  end if;
end
$$;
