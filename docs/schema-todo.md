# Schema to-do

The full database is now one migration:
`supabase/migrations/20261126000000_fittap_schema.sql`, with the check-in
function in `supabase/functions/checkin/index.ts`. Both were **applied and
deployed** to the Fit-Tap project on 2026-11-26, and the rules check passed
(30 of 30). The old scanner prototype
`supabase/schema.sql` (build guide v1.3) was deleted; it is still in Git
history and in the build guide PDF.

Status words: **written** = in the migration (now applied); **open** = not done.

## Next steps

- [x] Applied the migration (`npx supabase db push`) and ran the rules check in [testing-schema.md](testing-schema.md): 30 of 30 passed (2026-11-26).
- [x] Deployed the check-in function (`npx supabase functions deploy checkin --no-verify-jwt`).
- [ ] Run the end-to-end heartbeat test (part 3 of testing-schema.md).
- [x] pg_cron 1.6.4 is available on the project. The migration enables it (`create extension if not exists pg_cron`) and schedules the nightly anonymizing job `fittap-anonymize-expired` (2:30 AM Manila).
- [x] The job exists (`select jobname, schedule from cron.job;`).
- [ ] Run `deno test supabase/functions/checkin/hash_test.ts` (Deno is not installed on this PC yet).
- [x] Deleted `supabase/schema.sql`.
- [x] Made the platform admin account (`app_user`, role `platform_admin`).
- [x] First manual backup (2026-11-26), with Docker Desktop installed for `db dump`.

## Written in the migration

### Tables
- [x] New: `app_user`, `plan`, `payment` (with gym_id, so RLS is simple), `card_batch`, `gym_payment`, `audit_log`, `gym_audit_log`.
- [x] `gym`: slug, branding, timezone, status (trial | active | suspended), city, billing (monthly fee, next due date, billing cycle, annual discount, setup fee and when it was paid), privacy contact, walk-in default price, expiring days, payment QR file paths, member number counter.
- [x] `scanner`: gym optional (spares and repairs), firmware version, hardware status, one default per gym, token hash optional and never readable from the browser.
- [x] `member`: phone (09XX XXX XXXX), email, photo path, consent time and **consent version**, member number per gym, archived status, anonymized time. Phone and photo required until anonymized.
- [x] `nfc_card`: batch, assigned time, new cards start as **stock**, printed number unique per gym, one active card per member.
- [x] `membership`: gym and plan, freeze fields (when, why, who). Status active | frozen | cancelled; **expired is derived** from end_date. end_date must not be before start_date.
- [x] `checkin`: card optional for manual check-ins, synced time, `frozen` result; manual check-ins have no scanner or card.
- [x] `link_request`: who asked, **result** (linked | already_linked | other_gym | blocked) and tapped card saved for the website; one pending request per scanner.
- [x] `walk_in`: who recorded it. GCash and Maya payments need a reference number.
- [x] #43 (2026-12-23, `20261226000000`): `payment` and `walk_in` get `proof_path` and `proof_deleted_at`; GCash/Maya need a reference number **or** a receipt picture. Bucket `member-payment-proofs` (owner opens, owner and staff upload), `set_walk_in_price`, picture flags in `cash_day_report` and the CSV export, 90-day job `fittap-payment-proofs-90-days`, anonymize deletes the pictures. Rules check 0 of 306 on a local copy.
- [x] Audit logs are append only (no update, delete or truncate).
- [x] Composite foreign keys keep each member, membership, payment, card and link request inside one gym.
- [x] Indexes for check-in feeds, reports and audit logs.

### Rules
- [x] **#11** A stock card, or any card not linked to a member, is **unknown** at the scanner, so it appears in "recent unknown taps".
- [x] **#28** `scanner_heartbeat` updates `last_seen_at` and the firmware version, and replies whether a link request is pending (**#12**, best effort).
- [x] **#15** Entry is denied only if the membership covering today is frozen. A frozen membership counts from its start date whatever its end date, because unfreezing moves the end date forward by the days frozen (and any queued renewals with it). Freezing needs a reason; the reason is not written to the log (it may be about health).
- [x] **end_date inclusive**: register and renew use `start + duration_days - 1`; renewals start the day after the latest active or frozen membership that has not ended.
- [x] Link mode never turns a lost or disabled card back on (`blocked`), and a membership bought in advance no longer lets someone in before its start date.
- [x] Every write is a database function in one transaction: register (member + membership + payment), renew, manual check-in (the server checks the membership), link card (by UID or printed number, "other gym" without showing that gym's card), mark card lost, walk-in, freeze and unfreeze, plans, settings, default scanner, payment QR codes, anonymize.
- [x] Admin functions write the audit log in the same transaction: add gym, record gym payment (subscription or setup fee), billing cycle, suspend (from the stop date, since 2026-12-24) and reactivate, register scanner, rotate token, revoke scanner, default scanner, card batch status, register batch.
- [x] Scanner tokens are created and rotated **on the server** (`new_scanner_token`): 24 random bytes as 48 hex characters, stored only as SHA-256 lowercase hex, the same format `index.ts` computes.
- [x] Anonymizing (owner only): name becomes "Former member #N", phone, email and photo path cleared, cards disabled, link requests cancelled, gym audit log written. Payment reference numbers are kept.
- [x] `anonymize_expired()` for the nightly job: 1 year after the last membership ends (or registration if there was none).

### Security
- [x] RLS: the browser can only **read**, and only its own gym; the platform admin reads everything. All writes go through the functions above.
- [x] Money: the owner reads all payments and walk-ins; **staff only today's** (Manila), plus `member_latest_payment` for the member they open. Gym bills and the gym activity log: owner and admin. Admin audit log: admin only.
- [x] Suspended gym: owner and staff can read but every write function refuses (`gym_suspended`). Since 2026-12-24 (#33) the scanner refuses taps with reason `paused`.
- [x] "View as gym" is read-only in the database: the admin has no gym, so every gym write function refuses (`not_allowed`).
- [x] Inactive accounts (`is_active = false`) get nothing.
- [x] Every SECURITY DEFINER function sets `search_path = ''` and checks the caller itself. EXECUTE is revoked from everyone, then granted only where needed: website functions to `authenticated`; `scanner_tap` and `scanner_heartbeat` **only** to `service_role`; internal helpers to no one.
- [x] Logged-out visitors (`anon`) have no table access.
- [x] Storage: private buckets `member-photos` (200 KB, JPEG/PNG) and `payment-qr` (1 MB), one folder per gym. Owner and staff upload photos; only the owner uploads or deletes QR codes or deletes photos. No update policies: each upload gets a new file name, and `set_qr_code` logs each change.

## Open: server side

- [x] **Owner invites** (written, not deployed): Edge Function `supabase/functions/invite-owner` (invite and resend, platform admin only) plus migration `20261210000000_owner_invites_and_view_as.sql` (`admin_add_owner`, `admin_note_invite_resent`, `admin_log_view_as`, `accept_invite`). Setup steps: [go-live.md](go-live.md).
- [x] **Sign in with Google with admin approval** (live): migration `20261210010000_google_access_requests.sql` (`access_request`, `request_access`, `admin_approve_access`, `admin_reject_access`) and the admin page **Access requests**. Approval makes the person owner or staff of one gym. Google setup: [go-live.md](go-live.md) step 5.
- [x] **Staff accounts** (live): migration `20261210020000_staff_invites.sql`. The owner adds staff by name and Google email on the Staff page; the person gets a staff account on their first Google sign-in, with no platform admin approval. The owner can remove an unused invite and turn staff off and on. All logged in the gym activity log.
- [x] **Photo cleanup** (#30, 2026-12-10): `storage_cleanup` list + daily `fittap-storage-cleanup` job + `storage-cleanup` Edge Function; covers all four picture buckets, not only member photos.
- [ ] Moving scanners between stock, gym and repair (`hardware_status`, `gym_id`) has no function yet.
- [ ] Offline check-ins (Wave 3, #10): a `scanner_sync` function that accepts queued check-ins with their own `checkin_id` and ignores ones already saved.
- [ ] Supabase grants new tables to `anon` and `authenticated` by default: every later migration must repeat the revoke/grant pattern at the end of this one.
- [ ] Update the build guide's test data (Step 6.3): use `current_date + 29` for a 30-day plan.

## Website on Supabase (2026-12-10, not yet tested on the real project)

- [x] LIVE mode when `.env.local` has the URL and publishable key (`src/lib/supabase.ts`); `VITE_USE_SAMPLE_DATA=true` switches back to sample data.
- [x] Login with Google only ("Continue with Google"), and logout. An email invite link logs the owner in once and marks the invite accepted; after that they use Google with the same email. Every screen waits behind a login (`AuthGate`); a login without an active `app_user` sees "no FitTap account".
- [x] After login, every readable table is loaded into the existing store (`src/lib/live.ts`); recent check-ins, scanners and link requests refresh every 15 s, everything else every 5 minutes and after each save. Link mode reads its request every 2 s.
- [x] Every save in `data.ts` and `adminData.ts` calls its database function; error words become plain messages (`src/lib/errors.ts`), shown next to the button.
- [x] Photos and QR codes upload to the private buckets with new file names and are shown through signed links. Replaced QR files and an anonymized member's photo are removed afterwards (the database change first, so a failed removal only leaves a file for the cleanup job).
- [x] Suspended gym: banner and read-only screens (the Members list and FitTap plan stay usable; the scanner refuses taps since 2026-12-24).
- [x] Link card: `blocked` result ("lost or disabled"); a card number from another gym is "not found".
- [x] Gym activity log knows `membership_frozen` and `membership_unfrozen`.
- [x] Simulate buttons (tap, link tap, 5 cards) and the "Testing as" switch only exist with sample data.

## Notifications (2026-12-10, live)

- [x] Bell in the top bar (and a slim header on phones) with unread count; clicking opens the page and marks it read. Migration `20261210030000_notifications.sql`.
- [x] Right away: new access request (admins), approval (the person), staff joined (owners), gym suspended or active again (owners and staff).
- [x] Daily 8:00 AM Manila (pg_cron): memberships ending within 7 days (owners and staff), FitTap payment due within 3 days (owners), gym overdue (admins). Read notifications older than 60 days are deleted.
- [x] Scanner offline alerts (live): every 10 minutes, scanners on firmware 1.4.0+ silent for 30 minutes notify the owner and admins, once per outage.
- [x] Phone push notifications (database part live; `send-push` not deployed and the webhook not made yet: HANDOVER M6): service worker `public/sw.js`, app manifest and icons, the switch in the bell panel, `push_subscription` table, `send-push` Edge Function called by a database webhook. Setup: go-live.md step 8. Not yet tested on a phone.
- [ ] Optional emails for the same events: only if an email service is set up (go-live.md step 6).
- [x] "Access ending soon" notice (2026-12-22, migration `20261222000000_access_notice.sql`, **live since 2026-12-22**): table `gym_access_notice` (RLS: admin all, owners their own gym; no direct writes), `admin_send_access_notice()` (admin only, one per gym per Manila day, refuses trial gyms, writes `audit_log`), bell for owners only, home-screen banner. Email to owners waits for a domain (M9).
- [ ] Suggested, not decided: automatic access reminders 7, 3 and 1 days before the end date, by extending `daily_notifications()`.

- [x] Peak hours (2026-12-22, migration `20261223060000_peak_hours.sql`, **live since 2026-12-22**): `peak_hours(days, gym)`.
- [x] CSV export #23 (2026-12-22, migration `20261223050000_csv_export.sql`, **live since 2026-12-22**): `export_gym_data(kind, from, to, gym)`, logged.
- [x] Admin income #42 (2026-12-22, migration `20261223040000_admin_income.sql`, **live since 2026-12-22**): table `gym_loss` (admin only), `admin_mark_gym_lost`, `admin_unmark_gym_lost`, `admin_income_summary()`.
- [x] Daily cash closing #41 (2026-12-22, migration `20261223030000_cash_closing.sql`, **live since 2026-12-22**): table `cash_closing` (RLS: owner/admin all, staff today's), `cash_day_report(day, gym)`, `close_cash_day(day, counted, note)`.
- [x] Card sharing protection #40 (2026-12-22, migration `20261223000000_repeat_taps.sql`, **live since 2026-12-22**): `gym.repeat_tap_mode` / `repeat_tap_minutes`, `checkin.repeat_minutes` / `allowed_by` / `override_of`, result `repeat`, `scanner_tap` replaced, `allow_repeat_tap()`, `save_repeat_tap_settings()`.
- [x] Text reminders consent #14 (2026-12-22, migration `20261223010000_text_reminders.sql`, **live since 2026-12-22**): `member.text_consent_at` (cleared when anonymized), `gym.text_template`, `register_member(..., p_text_consent)`, `set_text_consent()`, `save_text_template()`, `record_reminder` refuses without consent.

## Open: website

- [x] Picture uploads (2026-12-22): one reader for all 5 places (standard method, then a fallback), HEIC accepted where the phone can open it, "Choose from photos" for the member photo, plain error + "Reason:" line. Not tested on a real phone yet (HANDOVER S13).

- [ ] **Test everything on the real project** (go-live.md step 7).
- [x] Staff screens: Reports, Settings and Staff are owner only (hidden from the menus; opening them shows "owner only"). On a member profile, staff see only the latest payment (`member_latest_payment`). The dashboard's monthly income was already owner only; the Walk-in page keeps today's total for the cash drawer.
- [x] Freeze and unfreeze buttons (#15, 2026-12-10).
- [ ] Match the freeze rule in `memberAccess()` (`src/lib/membership.ts`): today it denies when *any* running membership is frozen; the server uses "a frozen membership that has started". (Only matters for a frozen membership that starts in the future, which the website cannot create.)
- [x] Link card: shows the `blocked` result ("Card is lost or disabled"); link by card number returns `not_found` for another gym's number (numbers are only unique within a gym).
- [ ] Loading: every row is loaded after login. Fine for the first gyms; with years of check-ins, Reports should ask the database for one date range instead.
- [x] Live updates: Check-ins use Supabase Realtime (perf fix 2, 2026-12-22; fallback every 10 s). Other screens still poll (15 s, link mode 2 s).
- [x] The website bundle was about 600 KB: each screen now loads when opened (#32), first download about 495 KB.

## Firmware 1.4.0 (written, not yet tested on hardware)

- [x] Send a heartbeat every **2 minutes**: `POST {"type":"heartbeat","firmware":"1.4.0"}` with the `x-scanner-token` header, outside the card-reading path so taps are never delayed.
- [x] When the heartbeat reply has `"pending_link": true`, show "Tap card to link" (and the member's first name) until the next heartbeat or tap. Best effort: with a 2-minute heartbeat the message may appear late or not at all; linking still works by tapping within the 60 seconds.
- [x] Show "Membership frozen" for `reason: "frozen"`.
- [x] Show "Card is lost or disabled" for link-mode `reason: "blocked"`.
- [x] Never fall back to "Other gym's card" for an unexpected reason: show "See front desk" instead.
- [x] On HTTP 401 show "Scanner revoked / See front desk" (token wrong, rotated or revoked).
- [x] Raise the firmware version to 1.4.0.
- [x] Replace `setInsecure()` with `setCACert()` (`ca_roots.h`: 11 public root certificates, so a change of certificate authority at Supabase does not break scanners).
- [ ] Compile and test on a real scanner (Arduino IDE; see firmware/README.md).

## Planned: scanner Wi-Fi setup (#34, #35, #36, firmware 1.5.0): NOT BUILT

Full plan and decisions (made 2026-12-14): roadmap.md "Scanner Wi-Fi setup".
Wave 1, build order: **(a)** 1.4.0 on a real board (section above) →
**(b)** setup mode + #36 FitTap-Setup page → **(c)** #35 networks from the
website → **(d)** #34 Bluetooth. Do not start (b) until (a) works.

Measured heap (fill in from the real board; Serial log `free / min / largest block`):

| Moment | Free | Min free | Largest block | Date, firmware |
|---|---|---|---|---|
| Normal, after boot (Bluetooth released) | | | | |
| Normal, Wi-Fi connected | | | | |
| Normal, during an HTTPS tap | | | | |
| Normal, after 24 h (`heap_min` from heartbeat) | | | | |
| Setup, FitTap-Setup page only | | | | |
| Setup, Bluetooth only | | | | |
| Setup, Bluetooth + page together | | | | |

Rule: run Bluetooth and the page together only if "Setup, together" stays
above **40 KB** min free; otherwise one at a time (short button press
switches). Normal mode must stay above 40 KB min free and 30 KB largest
block during a tap.

Database (one migration, repeat the revoke/grant pattern at the end):
Written in `20261214000000_scanner_wifi.sql` (2026-12-14), tested on a local copy, **applied to the live project 2026-12-14**:
- [x] `gym_wifi_network` (gym_id, position 1 to 3, ssid, has_password; own gym reads) + `gym_wifi_secret` (network_id → Vault secret id; no grants at all).
- [x] `gym.wifi_version`; `scanner.wifi_version_applied`, `wifi_ssid`, `wifi_rssi`, `heap_min`, `uptime_s`, `local_ssid`, `forget_local`.
- [x] `owner_forget_local_network(scanner_id)`: owner only, own gym; logs 'wifi_local_forgotten'.
- [x] `owner_save_wifi_networks(jsonb)`: owner only, ≤ 3, SSID 1 to 32 bytes, no duplicates, password "" (open) or 8 to 63 chars, null = keep; Vault write/delete; bump version; 'wifi_networks_changed' (names only). Error words: bad_networks, too_many_networks, bad_ssid, duplicate_ssid, bad_wifi_password, network_not_found, password_required.
- [x] `scanner_wifi_config(token_hash)`: service role only, own gym only, returns `{version, networks:[{ssid,password}]}`.
- [x] `scanner_heartbeat(token_hash, firmware, status jsonb default '{}')` replaces the 2-argument version: stores the status, returns `wifi_version` and `forget_local`; 1.4.0 heartbeats unchanged.
- [x] Rules check: 22 Wi-Fi checks added; 52 of 52 passed (testing-schema.md).

Edge Function `checkin`:
- [x] Heartbeat: pass `wifi_version`, `wifi_ssid`, `wifi_rssi`, `heap_min`, `uptime`, `local_ssid` (well-formed values only); reply `wifi_version`, `forget_local` (2026-12-14, curl-tested locally, not deployed).
- [x] New `{"type":"wifi_config"}` request.
- [x] Deploy order on the live project: migration `20261214000000` FIRST, then `npx supabase functions deploy checkin --no-verify-jwt`. Done 2026-12-14 (both succeeded).

Firmware 1.5.0 (written 2026-12-14 in `firmware/gym_scanner_1_5/`; compiles since 2026-12-15; [ ] below = still to verify on a board):
- [x] Compile: partition scheme "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)": 1,462,693 bytes, 74% (2026-12-15, limit 85%).
- [x] Written: release Bluetooth memory at the start of normal mode; NimBLE only in setup mode.
- [x] Written: `Preferences` (wifi_store.h): mode flag, n0..n2, local network, ver.
- [x] Written: connect in order (local, website list, optional WIFI_SSID), 15 s each, back-off 5 s to 30 s, forever; country PH.
- [x] Written: setup button GPIO 4 to GND, internal pull-up, active low, debounce; hold 5 s = setup mode; short press in setup = switch Bluetooth/page (only when they cannot run together).
- [x] Written: setup mode entry rules (no network / 2 min without Wi-Fi after start / button 5 s), 8-digit WPA2 code for FitTap-Setup on the OLED (new each time), 5-minute timeout, early exit when a saved network reappears and nobody is connected, restart after save.
- [x] Written: FitTap-Setup access point + captive page (SSIDs HTML-escaped): network list, password, test before saving; saves as the "local" network.
- [x] Written: on `forget_local`, delete the local network only while connected through another one.
- [x] Written: BLE service (NimBLE, protocol = `src/lib/wifiSetup.ts`): credentials need WRITE_ENC + WRITE_AUTHEN (passkey pairing with the OLED code), checked again in the callback; code characteristic = fallback check only.
- [x] Written: heap log `[heap] label free min largest`, `heap_min`/`uptime` in the heartbeat; `char` buffers instead of `String` in the tap path.
- [x] Written: Wokwi test build (`wokwi/`: no Bluetooth, `!nets !add !local !forget !clear !setup !heap` Serial commands, setup button on GPIO 4).
- [x] Written 2026-12-15: 60 s watchdog, 10 s TLS limit, card reader check every 30 s (no heartbeats while the reader does not answer, so the website shows it offline).
- [ ] hardware-test-guide.md Part C (with C8) on a real board (Wokwi cannot test Bluetooth or the access point; it can test the connect order with `!add`/`!local`, heartbeats, OLED messages and the button).

Website:
- [x] Settings > Scanner Wi-Fi (owner): list editor, write-only passwords, order warning, hotspot tips, per-scanner status, "Set on the scanner: <name>" with Forget (2026-12-14, sample data tested).
- [x] Scanners > Set up scanner Wi-Fi: Web Bluetooth check, Bluetooth flow (`src/lib/wifiSetup.ts`, page lazy-loaded), code-box fallback (never sends a password without the encrypted link), FitTap-Setup steps; simulated scanner in sample mode (code 123456, password "wrongpass" = wrong).
- [ ] #29 lost/stolen flow: tell the owner to change their Wi-Fi/hotspot password (passwords are stored unencrypted on the scanner).

Firmware 1.6.0 (branch `one-program-many-scanners`, `firmware/gym_scanner_1_6/`, 2026-12-23; not merged, no database change):
- [x] Token in flash (Preferences "fittap": tok, tok_old, tok_trial), pasted on the FitTap-Setup page; SCANNER_TOKEN optional; never shown or printed; not over Bluetooth.
- [x] Trial (new first, then old; accepted one stays; both refused = both kept, every 2 min), power-cut-safe write order, Wi-Fi list version 0 on a new token.
- [x] No token = setup mode with no time limit and no early exit; token and Wi-Fi saved separately; Finish; Wi-Fi test result on the OLED.
- [x] PC test `firmware/tests/token_rules_test.cpp`: 62 of 62. Compile: 1,469,833 bytes, 74%; `!` test commands only in the Wokwi build (checked in the .bin).
- [x] Website token window: 1.6.0 steps + the secrets.h line for older versions (20 of 20 at 390 and 1280 px, sample data).
- [ ] hardware-test-guide.md Part F on a real board (after Parts B to E).

Hardware tests (roadmap plan, part 7): heap during taps, 24-hour heap test, Android and iPhone hotspots off/on, both setup paths, tap speed unchanged.

## Planned: support chat, repair tickets, email (#37, #38, #39): LIVE since 2026-12-15

Plan and decisions (2026-12-14): roadmap.md "Support chat, repair tickets, email".

#38 tickets: built 2026-12-14, live 2026-12-15:
- [x] Website: Support page (`/support`, tabs Tickets / Contact; replaces Contact FitTap, `/contact` forwards), `/support/tickets/new` (category → suggested severity with targets, compressed photos, scanner snapshot from "Report a problem"), `/support/tickets/:id` (timeline, comments, owner "Solved, thanks"), `/admin/tickets` (open first, severity, oldest; filters; past-target mark) and `/admin/tickets/:id` (status incl. reopen, severity, reply, spare sent).
- [x] Migration `20261214020000_support_tickets.sql`: support_ticket, ticket_event, RLS, bucket `support-attachments`, functions (gym: create/comment/close, usable while suspended; admin: comment/status/severity/spare), bell notifications both ways, rate limits (5 tickets/h per gym, 10 comments/h per ticket), automatic offline tickets (cron `fittap-support-tickets` every 10 min: 6 AM-10 PM Manila, one per outage, back-online event, resolved 7 days → closed), retention (cron `fittap-support-retention`: photos 1 year, tickets 2 years after closing), `queue_orphan_files()` covers the new bucket.
- [x] Rules check: 19 ticket checks; 72 of 72 on a local copy.
- [x] Privacy notice draft2 ("Support messages"); backup script copies `payment-proofs` and `support-attachments`.

#39 email: built 2026-12-14:
- [x] Migration `20261214030000_support_email.sql`: `email_outbox` (queue + log), `notify_setting` (admin only), 10-minute chat digest, skip when already read, retries 1/5/15/60 min then failed (bell), 90/day cap, cron `fittap-send-email` every minute via pg_net.
- [x] Edge Function `send-email` (Resend; secret `RESEND_API_KEY`; header `x-cron-secret` from Vault, migration `20261214050000_cron_secret.sql`, also for `storage-cleanup`), Admin > Settings "Your email notifications".

#37 chat: built 2026-12-14:
- [x] Migration `20261214040000_support_chat.sql`: support_conversation, support_message, functions, limits, retention and orphan sweep for chat photos.
- [x] Website: Chat tab, `/admin/support` inbox and conversation, unread badges, 10 s refresh.

Go live (steps in go-live.md, 2 and 10):
- [x] 2026-12-15: migrations pushed, `send-email` and `storage-cleanup` deployed (401 without the secret), timers active, `git push`.
- [x] Rules check on a local copy of the real data (2026-12-15): 0 of 104 failed.
- [x] Rules check in the live SQL Editor (2026-12-15): 0 of 104 failed. Repeat after every migration (HANDOVER.md, M3).
- [x] Changed two test card IDs in `supabase/tests/rules_check.sql` (2026-12-15): the old ones clashed with simulator cards in the live data.
- [x] Resend key and notification address set; one Critical ticket and the admin reply worked end to end (2026-12-15).
- [x] Email arrival confirmed by the platform admin (2026-12-15).

## Billing between FitTap and the gyms (#33, built 2026-12-24)

- [x] Migration `20261227000000_gym_billing.sql`: `gym_stop_date`, `grace_used_for`, Free until, Give more time, paused days, `billing_notice`, `gym_receipt`, bucket `fittap-receipts`, `billing_daily` (8:00 AM), paused `scanner_tap`, receipts Confirm / Not received, switches, per-email addresses in `claim_due_emails`.
- [x] Rules check: 84 new checks (390 in all), dates played from D-30 to D+10 (monthly, yearly, the 31st).
- [x] Website: FitTap plan page, late banner, Payments to check, admin gym billing panel, Settings switches, Free until in Add gym / Approve.
- [ ] Deploy the new `send-email` (owner footer) before turning on Email owners; verify the domain in Resend first.
- [ ] Turn on Pause automatically when you are ready (check the list next to it first).

## Heartbeat cost

Assumptions: every Edge Function call counts as one invocation; a heartbeat
every 2 minutes is 720 calls a day; a busy small gym's scanner adds about 150
taps a day (check-ins, denied and unknown taps). That is about **870 calls a
day, or 26,100 a month, per scanner**.

| Scanners | Calls a month (2-min heartbeat) | Calls a month (1-min heartbeat) |
|---|---|---|
| 10 | about 261,000 | about 477,000 |
| 30 | about 783,000 | about 1,431,000 |
| 50 | about 1,305,000 | about 2,385,000 |

- Confirmed on supabase.com/pricing (Nov 2026): Free = **500,000** Edge Function calls a month; Pro ($25 a month) = **2 million**, then $2 per extra million.
- With a 2-minute heartbeat, Free covers about **19 scanners**: **move to Pro before reaching ~19 scanners.** 30 or 50 scanners fit in Pro. A 1-minute heartbeat would nearly use up Free at 10 scanners.
- Decision: heartbeat every **2 minutes**; the website shows a scanner as offline after **5 minutes** (`SCANNER_ONLINE_MINUTES`); the admin "scanner offline" alert stays at 30 minutes.
- If costs grow: send heartbeats only during opening hours, or count a tap as a heartbeat (skip the next one after a tap).

## Backups (roadmap #9)

Free has **no automatic backups**, and a free project pauses after 1 week
without activity. Until FitTap moves to Pro (daily backups included), back up
by hand at least once a week and before every migration. **Docker Desktop
must be running** (`db dump` runs `pg_dump` inside Docker). One command does
everything:

```
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
```

It saves `Documents\FitTap-backups\<date_time>\` with `roles.sql`,
`schema.sql`, `data.sql` (all rows, as COPY) and `storage\` (the
`member-photos`, `payment-qr` and `card-designs` pictures, which are not in
the database dump).

**Restore test** (proves a backup can be brought back; never touches the
live project): `powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1`.
It starts a throwaway Supabase on this PC, builds the tables from
`supabase/migrations`, loads the newest backup's `data.sql`, compares the
row count of every table, and deletes the throwaway database. Run it after
every migration and about once a month.

**Real restore** (if the live project is lost), the same path as the test:
1. Create a new Supabase project, `npx supabase link` to it, and
   `npx supabase db push` (builds the tables from the migrations).
2. Load `data.sql` with triggers off (Database > SQL Editor is too small;
   use `psql` with the new project's connection string):
   `set session_replication_role = replica;` then the file.
3. Upload the `storage\` folders into the buckets of the same names.
4. Redo what is set in the dashboard, not in migrations: Google sign-in
   (Auth > Providers and the URL configuration), Edge Functions and their
   secrets (`checkin`, `invite-owner`, `send-email`, `storage-cleanup`,
   `send-push`; `RESEND_API_KEY` and the VAPID keys), the `send-push`
   database webhook, `fittap_project_url` in Vault (go-live.md step 2; the
   timer secret is made again by itself), and the Vercel environment variables (new URL and key).
5. Scanners keep their tokens (they are in the data), but each scanner's
   `CHECKIN_URL` must point to the new project: reflash them.
6. Gym Wi-Fi passwords are in Vault, not in the backup: owners type them again.

(`schema.sql` is kept as a record of the live schema, for example to spot
changes made in the dashboard that are not in a migration.)
- The data file holds names, phone numbers and payments: **never put it in
  the repo** (or any folder inside it). Keep it in a private, encrypted
  place outside the project, for example an encrypted drive or a private
  cloud folder only the owner of FitTap can open, and keep the last few weeks.
- [x] Test a restore (Wave 1, #9): `scripts/restore-test.ps1` on 2026-12-10 loaded the backup into a database built from the migrations; all 57 tables matched. Again on 2026-12-15 with a fresh backup and the support migrations: all 67 matched.

## Tooling

- [ ] `supabase/` is excluded from ESLint (Deno code). Add `deno lint` and `deno check supabase/functions/checkin/index.ts`.
- [x] The migration and the test SQL were checked for syntax with the PostgreSQL parser (libpg-query 17), including every function body. Names and types are only checked when the migration runs on a real database.
