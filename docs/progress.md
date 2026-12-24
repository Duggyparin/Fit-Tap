# Progress

Build history. For the current status and what to do next, read
[HANDOVER.md](HANDOVER.md) first.

## Walk-in price and receipt pictures (#43, 2026-12-23, branch `walkin-price-and-proof`)

- [x] Database: migration `20261226000000_walkin_price_and_proof.sql` + 35 rules checks (0 of 306 failed on a local copy; a deliberate break of the "only the owner opens" rule was caught by 4 checks).
- [x] Website: Walk-in price line with Change price (owner), receipt picture on Register, Renew and Walk-in (upload first, nothing saved if it fails), Picture / No picture / Picture added in Cash closing (with method filter), Member profile and today's walk-ins, CSV Picture column, privacy notice draft5, drawn sample receipts. Browser test 59 of 59 at 390 px and 1280 px (camera refused, upload failed, owner and staff); check:build 84 of 84.

## Release and small fixes (2026-12-23)

- [x] Release: `redesign-and-notices` and `move-scanner` merged into `main` (`--no-ff`) and live on fit-tap.vercel.app. Migration `20261224000000_move_scanner` pushed live after a backup and a dry run.
- [x] Move scanner Wi-Fi fix, fees at Approve > A new gym, picture viewer (branch `move-scanner`). Rules check 0 of 260, browser 75 of 75 at 390 px and 1280 px.
- [x] Branch `small-fixes`: New ticket numbering; Change fees on the gym's page (C9, migration `20261225000000_gym_fees`, rules check 0 of 271, browser 14 of 14 at both sizes); hardware docs moved to the 30-pin ESP32 expansion board; live-status lines updated.

## Card sharing protection and Text member (2026-12-22, branch `redesign-and-notices`)

- [x] Commits on the branch: `3c4af1b` (M7 docs), `dd1d99b` (S13, S14, parts PDF), `4bbfaa8` (redesign step 1: Check-ins). Pushed to the branch for a Vercel preview; merged into `main` and live 2026-12-23.
- [x] #40 card sharing protection (S15): migration `20261223000000_repeat_taps.sql` (pushed live 2026-12-22), bigger photos and repeat-tap notes on Check-ins, Allow anyway, Settings, Reports > Repeat taps. No firmware change.
- [x] #14 Text member with consent (S16): migration `20261223010000_text_reminders.sql` (pushed live 2026-12-22), consent checkbox, owner template, privacy notice draft4.
- [x] Backup `2026-12-22_1200`; restore test 67 of 67; rules check on the local copy 0 of 153 failed; browser 30 of 30 (sample data, 390 px).
- [x] Perf fix 5, sign-in page and fewer files (commits `fa07ab4`, `91dfce6`; website only): the Supabase library downloads only with a saved login (or when "Continue with Google" is tapped); preconnect to the Supabase address; the gym frame and home screen start loading together; icons in one file and small display parts in another. Lighthouse mobile: sign-in 97 (LCP 2.1 s, 155 KB), Check-ins on sample data 92-93 (LCP 2.7-2.8 s); the old build re-measured the same day scored 91 and 86-89. After-tests: tap to row 0.36 s median; page switch at phone speed 0.45-1.26 s medians (Renew still over 1 s); search at phone speed worst 476-557 ms. Sign-in check 7 of 7 (`scripts/perf/signin-local.mjs`), View as gym 12 of 12, 17 screens the same as the old build. Report: docs/perf-report.md "After the fixes".
- [x] Perf fix 4: Members list draws the first 50 matches, "Show 50 more" adds 50; a new search, filter or sort starts again at 50. Search at phone speed: worst 3.8 s -> 0.47-0.50 s (3 runs), median 0.22-0.30 s. Browser 8 of 8 on the local copy (1,000 members).
- [x] Perf fix 3: index `payment(membership_id)`; cash closing and CSV export use time ranges (migration `20261223100000`, pushed live 2026-12-22). Same rows on all 90 days; cash day 8-17 -> 4-16 ms, CSV check-ins 333-544 -> 292-314 ms. Rules check 0 of 232.
- [x] Perf fix 2, Check-ins live (Realtime; migration `20261223090000`, pushed live 2026-12-22): tap to row 12 s -> 0.34 s median (max 0.69 s); fallback with Realtime stopped 6.1 s median (max 8.6 s); RLS test passed (another gym's tap never arrives).
- [x] Perf fix 1, light loading (migration `20261223080000`, pushed live 2026-12-22): first screen at phone speed 10.1 s -> 2.8 s, 14.1 MB -> 1.6 MB. Same numbers as before on 17 screens (compared old and new build on the local copy; the old Reports lost 2 check-ins to a paging bug, fixed). Saves 15 of 15, View as gym 12 of 12, rules check 0 of 231 (11 new).
- [x] Test gyms (`gym.is_test`, migration `20261223070000`, pushed live 2026-12-22): left out of income, counts, alerts and access notices. Rules check 0 of 220, browser 15 of 15.
- [x] S22 Sentry error alerts (errors only, scrubbed reports, friendly error screen, admin "Send test error", Sentry on /privacy). Browser 14 of 14 on sample data.
- [x] Performance tests (local): `docs/perf-report.md`, scripts in `scripts/perf/`. Live tests 1-3 not run (no test gym/scanner on live).
- [x] #25 multi-branch: plan written (`docs/multi-branch-plan.md`), moved to Wave 3. Not built.
- [x] S21 peak hours heatmap (weekday x hour, 30/90 days, busiest/quietest in words; migration `20261223060000_peak_hours.sql`, pushed live 2026-12-22). Rules check 0 of 212, browser 11 of 11.
- [x] S20 / #23 CSV export: free date range, members file, confirm step, database-built files with logging (migration `20261223050000_csv_export.sql`, pushed live 2026-12-22). Rules check 0 of 205, browser 21 of 21.
- [x] S19 / #42 admin income dashboard + "Mark gym as lost" (migration `20261223040000_admin_income.sql`, pushed live 2026-12-22): totals in `admin_income_summary()`, admin-only `gym_loss`. Rules check 0 of 194, browser 21 of 21.
- [x] S18 / #41 daily cash closing (migration `20261223030000_cash_closing.sql`, pushed live 2026-12-22): report by method, type and staff worked out in the database, cash count with difference, "changed after closing". Rules check 0 of 180.
- [x] S17: scanner badge on Check-ins, Pay now + Contact support on the access banner, FitTap's own QR codes in Admin > Settings (migration `20261223020000_platform_qr.sql`, pushed live 2026-12-22). Rules check 0 of 162; browser 13 of 13.

## Photos, parts list, access notice (2026-12-22)

- [x] S13: picture uploads fixed for iPhone in all 5 places (one reader with a fallback, HEIC where the phone can open it, "Choose from photos", plain error + "Reason:"). Sample data: 18 of 18 browser checks. Not tested on a real phone yet.
- [x] `docs/FitTap-Parts-Where-To-Buy.md` + PDF, and the phone-size `docs/FitTap-Hardware-Phone.md` + PDF (`d46605c`).
- [x] S14: "Access ending soon" notice: migration `20261222000000_access_notice.sql` (pushed live 2026-12-22), admin button on the gym list and gym page, bell + home-screen banner for owners. Backup `2026-12-22_1124`; restore test 67 of 67; rules check on the local copy 0 of 118 failed; banner rule 8 of 8; browser 15 of 15. Owner email waits for a domain (M9).
- [x] `docs/design-spec.md` for the redesign.

## Handover (2026-12-15)

- [x] `docs/HANDOVER.md` (+ PDF) and `.github/copilot-instructions.md`, so the project can continue with GitHub Copilot. No app code, migration or firmware changed.
- [x] Checked on the way: the live project (read-only), the Git history (no secrets found), and a restore of the newest backup (61 of 61 tables match). Rules check on that local copy: 0 of 104 failed. Live rules check (2026-12-15): 0 of 104 failed, no test data left behind.
- [x] Found: the rules check stops on real data, because two of its test card IDs already exist there. Fixed in the test file.
- [~] M13: watchdog (60 s), TLS limit (10 s) and card reader check written in firmware 1.5.0. Not tested on a board.
- [x] M11: firmware 1.5.0 compiled for the first time, without errors: 1,462,693 bytes, 74% (esp32 4.0.0, NimBLE-Arduino 2.6.0). Details: `firmware/gym_scanner_1_5/README.md`.
- [x] M4: fresh backup `2026-12-15_1541`; restore test 67 of 67 tables; fixed rules check 0 of 104 failed on that copy.
- [x] M9 looked up (Vercel Hobby is non-commercial only); drafts for M18, M19 and M20 in `docs/drafts/`.
- [x] M1: real support email, and a public privacy policy at `/privacy` (linked from the login page and Support > Contact). The text is a draft, not reviewed by a lawyer.
- Next: the checklist in HANDOVER.md section E, with boxes in [remaining-tasks.md](remaining-tasks.md).

## Website screens, built with sample data

All parts are done.

- [x] Part 1: Members list, member profile, manual check-in (`c98f552`)
- [x] Part 2: Register member (`7ef20a1`)
- [x] Part 3: Link card (`b26a837`)
- [x] Part 4: Renew (`4a916fe`)
- [x] Part 5: Walk-in (`63f55db`)
- [x] Part 6: Dashboard (`d2559cf`)
- [x] Part 7: Reports (`44edfe1`)
- [x] Part 8: Plans, Scanners, Staff, Settings, Card orders, More, Login (`8a9cce1`)
- [x] Part 9: Final pass (`8e1eb90`)
- [x] Part 10a: Platform admin: overview, gyms, subscription, owners (`2512119`)
- [x] Part 10b: Platform admin: scanners, card orders, audit log, view as (`482938d`)
- [x] Part 11: QR codes, privacy notice, feedback, anonymize member, pricing (roadmap #27, #22, #24, #23 minimal, #3, #1) (`54749b4`)

## Database

- [x] Schema upgrade: one migration, check-in function with heartbeat, rules check (roadmap #11, server side of #28, #12, #15) (`5298167`, `ff5f0cd`)
- [x] Applied to the Fit-Tap project, rules check 30 of 30, platform admin account, first backup (`f3f9738`, 2026-11-26)

## Website on Supabase

- [x] Real login, every screen on the real database, owner invites (function + migration written), Google-only login with admin approval, suspension banner (2026-12-10, live). Setup and test steps: [go-live.md](go-live.md).

The migrations and the invite function are live. Still open: the full test run on the real project (go-live.md step 7).

## Support: tickets, email, chat (#38, #39, #37), started 2026-12-14

Decisions: roadmap.md "Support chat, repair tickets, email". Build order,
committing after each: #38 → #39 → #37. Live since 2026-12-15;
the go-live steps are listed in schema-todo.md under "Planned: support".

- [x] #38 tickets: website (Support page replacing Contact FitTap, New ticket with severity suggestion/targets and compressed photos, scanner "Report a problem" with snapshot, ticket page; admin /admin/tickets list + page), migration `20261214020000_support_tickets.sql` (tables, RLS, bucket, functions, automatic offline tickets 6 AM-10 PM, back-online event, 7-day auto-close, retention, orphan sweep), privacy notice draft2, backup script copies the new buckets. Rules check 72 of 72 on a local copy; browser test 25 of 25 on sample data.
- [x] #39 email to the admin (Resend): migration `20261214030000_support_email.sql` (email_outbox queue + log, triggers, 10-minute chat digest, retries, 90/day cap, cron `fittap-send-email`), `send-email` Edge Function (tested against a fake Resend server), Admin > Settings "Your email notifications" (address, pause, test email, log; preview on sample data). The address is in `notify_setting`, readable by the admin only.
- [x] #37 support chat: migration `20261214040000_support_chat.sql` (one conversation per gym shared by owner and staff, read state per side, 30 messages/h per gym, retention), Chat tab on Support, `/admin/support` inbox and conversation, unread badges, refresh every 10 s while a support screen is open. Usable while suspended. Browser test passed at 390 and 1440 px on sample data. Rules check 104 of 104 on a local copy (2026-12-15).
- [x] Timer secret: `20261214050000_cron_secret.sql`; `send-email` and `storage-cleanup` answer 401 without the Vault secret in `x-cron-secret` (tested locally, and on the live project 2026-12-15).
- [x] Resend key set; the first 2 ticket emails were accepted by Resend (2026-12-15). Arrival confirmed by the platform admin (2026-12-15).

## Scanner Wi-Fi setup (#34, #35, #36), built without hardware (started 2026-12-14)

Plan and decisions: roadmap.md "Scanner Wi-Fi setup". Build order for this
session (each step committed): 1 database, 2 Edge Function, 3 website, 4
firmware 1.5.0 (new folder `firmware/gym_scanner_1_5/`; 1.4.0 untouched),
then `docs/hardware-test-guide.md`. Live since 2026-12-14: migration `20261214000000` applied, `checkin` function deployed, website pushed (commits up to `886a18a`). Firmware 1.5.0 compiles since 2026-12-15.
Incident 2026-12-14: the live login broke ("Could not load FitTap") because
the new scanner columns were not granted to the website. Fix:
`20261214010000_scanner_wifi_grants.sql` + the website falls back when Wi-Fi
columns are unreadable + a rules check for it (53 of 53 on a local copy).

- [x] 1. Database: `supabase/migrations/20261214000000_scanner_wifi.sql` (networks, Vault passwords, scanner Wi-Fi status, heartbeat with `wifi_version`/`forget_local`, `scanner_wifi_config`) + 22 rules checks; 52 of 52 passed on a local copy. Applied to the live project 2026-12-14.
- [x] 2. Edge Function `checkin`: heartbeat passes the optional Wi-Fi status (malformed fields dropped), new `{"type":"wifi_config"}` request. 9 curl tests passed against a local copy (function code served with Node, since Avast blocks the local Deno runner's downloads). Reusable script: `supabase/tests/checkin_wifi_curl.sh`. Deployed 2026-12-14, after the migration (the new code calls the 3-argument `scanner_heartbeat`).
- [x] 3. Website: Settings > Scanner Wi-Fi (`src/components/wifi/ScannerWifiSettings.tsx`, owner only: list of up to 3, write-only passwords, reorder/remove, order warning, hotspot tips, per-scanner status, "Set on the scanner" + Forget); Scanners > Set up scanner Wi-Fi (`src/pages/WifiSetupPage.tsx`: browser check, Bluetooth flow, code-box fallback, FitTap-Setup steps for iPhone/Android); Bluetooth protocol + simulated scanner in `src/lib/wifiSetup.ts`. Loads without errors before the migration is applied. Browser test on sample data: 28 of 28.
- [~] 4. Firmware 1.5.0 WRITTEN in `firmware/gym_scanner_1_5/` (normal mode with networks in order + heartbeat Wi-Fi status + list fetch + Forget + GPIO 4 button + heap log; setup mode with FitTap-Setup page and NimBLE Bluetooth; Wokwi test build with `!` Serial commands). **NOT compiled at that time** (done 2026-12-15): the ESP32 board package did not fit on the disk (0.29 GB left; removed again). **NOT tested in Wokwi**: Wokwi needs your account (browser); its steps are in hardware-test-guide.md. Next: compile once ~8 GB is free (command in `firmware/gym_scanner_1_5/README.md`), fix what the compiler reports, then the guide's Part C.
- [x] 5. `docs/hardware-test-guide.md`: Parts A to G (server update, 1.4.0 first, 1.5.0, hotspot tests, 24-hour heap test, failure table, asking Copilot).

## Firmware 1.6.0: one program for every scanner (2026-12-23, branch one-program-many-scanners, merged into main 2026-12-24; built, not tested on real hardware)

- [x] `firmware/gym_scanner_1_6/` (copied from 1.5.0): token pasted on the FitTap-Setup page and kept in flash, trial with the old token kept, no-token setup mode without time limit, Finish, Wi-Fi list forgotten on a new token, screen texts of at most 10 letters, Wi-Fi test result on the OLED. 1.4.0 and 1.5.0 unchanged.
- [x] Rules in `token_rules.h`, PC test `firmware/tests/token_rules_test.cpp`: 62 of 62 (and 5 deliberate mistakes were each caught).
- [x] Compiles: 1,469,833 bytes (74%); Wokwi build 60%; no `!` test command in the real .bin.
- [x] Website: token window with the 1.6.0 steps (20 of 20 at 390 and 1280 px, sample data). No database change.
- [x] Docs: hardware-test-guide Part F (test order 1.4.0, 1.5.0, 1.6.0), firmware READMEs, FitTap-Complete 8.8 and 9.7.
- [x] 2026-12-24: a token refused later (in stock, repair, rotated, revoked) shows "Not active / Check FitTap Admin" (token kept, asks every 2 minutes) instead of "Stopped / Scanner revoked". Compiles at 74%, PC test 62/62. Merged into `main` (no database change).
- [ ] On a real board: Part F.

Decisions are in [decisions.md](decisions.md); database changes still needed are in
[schema-todo.md](schema-todo.md).

## Billing between FitTap and the gyms (#33, Part B, 2026-12-24, live)

- [x] Database: `supabase/migrations/20261227000000_gym_billing.sql` (one stop date `gym_stop_date`, grace once, reminders and pause in `billing_daily` at 8:00 AM, paused `scanner_tap`, receipts with the private bucket `fittap-receipts`, Confirm / Not received, Give it back, Give more time, Free until, switches, per-email addresses). Commit d69bdd2.
- [x] Rules check: 390 checks, 0 failed on a local copy (84 new: dates from D-30 to D+10, monthly, yearly and the 31st; first and second late, grace given back, job twice, missed day, paying early / on D / in the grace week / while paused, receipt waiting / rejected, more time, test / lost / trial gyms, switch off, taps while paused and after paying, privacy, emails). With the stop date broken on purpose, 15 checks fail.
- [x] Website: FitTap plan page, late banner, Payments to check, admin gym billing panel, Settings switches, Free until, fees ₱2,500 / ₱599; send-email footer. Commit b7fa72d. Browser test on sample data: 50 of 50 at 375, 390 and 1280 px. tsc, lint (0 errors), build, check:build 88 of 88.
- [x] Docs: roadmap #33, decisions, schema-todo, go-live step 11, remaining tasks, FitTap-Complete, gym agreement draft.
- [x] Go-live 2026-12-24: backup (2,196 KB), dry run (only `20261227000000_gym_billing.sql`), database pushed; the old website passed `check:build --live` 6 of 6 on the new database. Then merged into main (33d0668), pushed; Vercel live with the FitTap plan page; `check:build --live` 6 of 6. Both switches stay OFF.
- [ ] Rules check on live (13.6): must say `0 of 390 failed`.
- [ ] `send-email` deploy (go-live.md 11.1), then the switches (both OFF until then).
