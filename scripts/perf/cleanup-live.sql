-- After tests 1-3 on live: removes the test check-ins made by the TEST
-- scanner only. Replace <test-scanner-id> and run in the Supabase SQL editor
-- (or ask Claude to, after you approve). Check the count first:
--   select count(*) from public.checkin where scanner_id = '<test-scanner-id>' and scanned_at > now() - interval '1 day';
delete from public.checkin
where scanner_id = '<test-scanner-id>'
  and scanned_at > now() - interval '1 day';
