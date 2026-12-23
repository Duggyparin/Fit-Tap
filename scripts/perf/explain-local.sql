-- Tests 8 and 10 (LOCAL copy, after seed-local.sql): query plans and times,
-- run as the perf owner with row-level security on, like the website.
-- auto_explain prints the plans of the statements inside each function.
-- Run as the local superuser: psql -U supabase_admin -d postgres -f explain-local.sql
\timing on
load 'auto_explain';
set auto_explain.log_min_duration = 0;
set auto_explain.log_analyze = on;
set auto_explain.log_nested_statements = on;
set auto_explain.log_format = 'text';
set client_min_messages = log;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

\echo '=== 8. Members load (what the website runs: all members, newest first, 1,000 per page) ==='
explain (analyze, buffers) select * from public.member order by created_at desc limit 1000 offset 0;
\echo '=== 8b. A database-side name or phone search (not used today; for later) ==='
explain (analyze, buffers) select member_id, full_name from public.member
where full_name ilike '%santos%' or phone like '%0917 900%' limit 50;
\echo '=== Check-ins load (all rows of the gym, newest first, first page) ==='
explain (analyze, buffers) select * from public.checkin order by scanned_at desc limit 1000 offset 0;

\echo '=== 10a. Cash closing: cash_day_report(yesterday) ==='
select length(public.cash_day_report(public.manila_today() - 1)::text) as reply_chars;
\echo '=== 10b. Peak hours: peak_hours(90) ==='
select length(public.peak_hours(90)::text) as reply_chars;
\echo '=== 10d. CSV export: check-ins, 90 days ==='
select jsonb_array_length(public.export_gym_data('checkins', public.manila_today() - 89, public.manila_today()) -> 'rows') as rows;
\echo '=== 10d. CSV export: payments, 90 days ==='
select jsonb_array_length(public.export_gym_data('payments', public.manila_today() - 89, public.manila_today()) -> 'rows') as rows;
\echo '=== 10d. CSV export: members ==='
select jsonb_array_length(public.export_gym_data('members') -> 'rows') as rows;
rollback;

-- The platform admin of the restored copy (looked up before switching role).
select user_id as admin_id from public.app_user where role = 'platform_admin' and is_active limit 1 \gset
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'admin_id', 'role', 'authenticated')::text, true);
\echo '=== 10c. Income dashboard: admin_income_summary() ==='
select length(public.admin_income_summary()::text) as reply_chars;
rollback;
