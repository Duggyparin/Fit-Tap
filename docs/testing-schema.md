# Testing the database rules

Checks for `supabase/migrations/20261126000000_fittap_schema.sql`. Run them on a
**new test project** after applying the migration, never on a project with real
members.

## 1. Rules check (SQL editor)

Paste the whole script into **SQL Editor** and press **Run**.

- It creates test gyms, accounts and members, acts as each role, and records
  whether each rule held.
- It **always ends with an error message on purpose**. The message is the
  report (`PASS` / `FAIL` per line), and raising it undoes every change, so
  nothing is left behind.
- If the editor warns "This query creates tables without enabling Row Level
  Security", choose **Run without RLS**. The warning is about the two scratch
  tables in `fittap_test`, which are undone at the end; turning RLS on for them
  would make the checks fail for the wrong reason.
- If the editor then says a transaction is still open, run `rollback;`.
- If the first `insert into auth.users` is refused, create five users in
  **Authentication > Users** (any emails), and replace the five `b0000000-...`
  ids in the script with theirs.

What it checks:

| Rule | Check |
|---|---|
| Same hash as the check-in function | `abc` and a 48-character token hash to the same values as `hash_test.ts` |
| An owner cannot see another gym | Owner A sees 0 members of gym B |
| Staff cannot see old payments | Staff sees no payment from before today; the latest one only through `member_latest_payment` |
| The browser cannot write tables | A direct `insert into walk_in` is refused |
| A suspended gym cannot write | Owner C's walk-in is refused with `gym_suspended`, but reading still works |
| "View as gym" is read-only | The platform admin cannot record a walk-in |
| The website cannot call the scanner functions | `scanner_tap` / `scanner_heartbeat` refused for signed-in users and logged-out visitors |
| Token hash is never readable | Selecting `scanner.token_hash` is refused |
| A stock card tap is unknown (#11) | `scanner_tap` with a stock card returns `unknown` |
| Inclusive end date | A Daily pass ends the day it starts; days left counted to the last day |
| Freeze rule (#15) | A frozen membership is denied with `frozen` |
| Token round trip | A token from `admin_register_scanner` is accepted by `scanner_heartbeat` |
| Link results saved | Tapping another member's card in link mode saves `already_linked` on the request, which stays pending |
| Heartbeat reply (#28, #12) | `pending_link` is true while a link request waits |
| Wi-Fi networks, owner only (#35) | Owner A saves and reorders networks; staff and other gyms cannot change them; bad passwords, more than 3 networks and a new network without a password are refused |
| Wi-Fi passwords never reach the browser (#35) | `gym_wifi_secret` and Vault are refused for signed-in users; `scanner_wifi_config` too |
| Each scanner gets only its own gym's networks (#35) | Gym A's scanner gets its list in order with passwords; gym B's gets none; a wrong token gets `unauthorized` |
| Heartbeat Wi-Fi status (#34–#36) | The reply carries `wifi_version` and `forget_local`; the reported network, signal, local network and memory are saved; a 1.4.0 heartbeat still works |
| Vault clean-up and log (#35) | Removing a network deletes its Vault secret; the activity log has the changes and never a password |
| The website can read its scanner columns | Reads exactly the columns `src/lib/live.ts` loads, as a signed-in user (a new column without a grant breaks the login) |
| Tickets stay inside the gym (#38) | Owner B sees none of gym A's tickets or history and cannot comment on them; photos only from the gym's own folder |
| Who may close a ticket (#38) | Staff can open and comment but not close; the owner can close; a closed ticket takes no comments; the admin can reopen |
| Ticket limit (#38) | A 6th ticket within the hour is refused |
| Automatic tickets (#38) | One per outage (only 6 AM to 10 PM Manila), "back online" is added and the ticket stays open, Resolved for 7 days closes |
| Suspended gyms can still ask for help (#38, #37) | Owner C can open a ticket and write in the chat |
| Emails cannot loop (#39) | Admin messages and failed emails never add another email to the queue |
| Email queue is private (#39) | Owners cannot read the queue or the admin's notification address, or claim emails; emails never contain photo paths |
| Email limits (#39) | Chat messages are grouped into one email; a failed send is retried later; nothing is sent twice; after 90 a day only one notice goes out |
| Timer secret (#39, #30) | Made at random in Vault; only the right value is accepted; the website cannot read it or try values |
| Chat stays inside the gym (#37) | Owner B sees none of gym A's conversation; a gym cannot write as FitTap; the browser cannot write messages directly |
| Chat limit and bells (#37) | Message 31 within the hour is refused; a burst rings the bell once; messages the admin already read are not emailed |
| Support retention (#38, #37) | Photos are deleted 1 year after closing (chat: after sending), tickets and messages after 2 years |

Last run: 2026-12-15 on a local copy (`npx supabase db reset --local` in a
throwaway folder, all migrations up to `20261214050000_cron_secret.sql`):
**104 of 104 passed**. All PASS looks like this: a red error box whose first
line says `FitTap schema checks: 0 of 104 failed`, then only `PASS` lines.
Without `20261214010000_scanner_wifi_grants.sql` the scanner-columns check
fails with "permission denied for table scanner", the same error that broke
the live login on 2026-12-14. Also run on 2026-12-15 on a copy of the
real data: 0 of 104 failed, with two test card IDs swapped (command below).
Live project: not run yet. The script undoes all its test data.

The script is in [supabase/tests/rules_check.sql](../supabase/tests/rules_check.sql): copy it with this PowerShell command, then paste it into a new SQL Editor snippet. (The command swaps two test card IDs that already exist in the live data; without that, the check stops with `duplicate key`.)

```
(Get-Content supabase\tests\rules_check.sql -Raw -Encoding UTF8).Replace('04AAAAAAAAAAAA','04FA17AB0000A1').Replace('04BBBBBBBBBBBB','04FA17AB0000B2') | Set-Clipboard
```

## 2. Hash test (Deno)

If Deno is installed: `deno test supabase/functions/checkin/hash_test.ts`. It
uses the same two inputs as the first two SQL checks, so both sides agree.

## 3. End to end, after deploying the check-in function

1. In the SQL editor, make a test gym and scanner and copy the token it
   prints (the hash is stored, the token is shown once):

   ```sql
   with g as (
     insert into public.gym (gym_name, slug) values ('Curl Test Gym', 'curl-test-gym')
     returning gym_id
   ), t as (select * from public.new_scanner_token())
   insert into public.scanner (gym_id, scanner_name, token_hash, hardware_status)
   select g.gym_id, 'Curl test', t.token_hash, 'at_gym' from g, t
   returning scanner_id, (select token from t) as token_shown_once;
   ```

2. Send a heartbeat (replace the two placeholders; never paste a real token
   into a chat or commit).

   PowerShell:

   ```powershell
   Invoke-RestMethod -Method Post -Uri "https://<project-ref>.supabase.co/functions/v1/checkin" -Headers @{ "x-scanner-token" = "<token>" } -ContentType "application/json" -Body '{"type":"heartbeat","firmware":"test"}'
   ```

   Git Bash:

   ```bash
   curl -s -X POST "https://<project-ref>.supabase.co/functions/v1/checkin" \
     -H "Content-Type: application/json" -H "x-scanner-token: <token>" \
     -d '{"type":"heartbeat","firmware":"test"}'
   ```

   Expected: `ok = true, pending_link = false, name = ""`. A wrong token gives
   HTTP 401 `{"error":"unauthorized"}`.

3. Remove the test scanner and gym afterwards:

   ```sql
   delete from public.scanner where scanner_name = 'Curl test';
   delete from public.gym where slug = 'curl-test-gym';
   ```
