    # Decisions made while building the frontend

One line per decision, grouped by part.

## Part 1: Members, profile, manual check-in
- "Active" filter = can enter today (includes expiring); "Expiring" is a subset.
- Cancelled members show a "Cancelled" badge, appear under "Expired" and are refused at manual check-in.
- Early renewal: show the plan covering today, but the latest end date for end date and days left.
- Days-left wording: "23 days left", "1 day left", "Last day today", "Expired 6 days ago", "Frozen", "Cancelled".
- Only an `active` card counts as a linked card; a card with no printed number shows "Plain card".
- A second manual check-in the same day is allowed (with a note) and counted once.
- Refused manual check-ins are not saved; the reason and a "Renew" button are shown.
- Manual check-in ends on a success step with "Done" and "Check in another".
- Profile history uses the same three tabs on phone and desktop.
- From 1024 to 1279 px, phone and plan sit under the name in the member table.
- Offline: members can still be looked up; only the "Check in" button is disabled.
- A cancelled member keeps showing the cancelled membership's end date.

## Part 2: Register member
- Photos are cropped to a centered square (up to 400x400 JPEG, quality lowered until under 80 KB).
- The back camera opens first; "Switch camera" changes it. The file input with `capture` appears only if the live camera is unavailable or refused.
- A phone number already used by someone shows a warning but does not block saving.
- "+63 9..." typed in the phone field is turned into "09...".
- The default plan is the first active 30-day plan; the amount is always the plan price.
- Consent wording covers name, contact details, photo and check-in history, and deletion on request.
- Pressing Enter in the form means "Save and link card".
- Errors appear after the first save attempt, and the screen jumps to the first one.

## Part 3: Link card
- A pending request for the SAME member on that scanner is cancelled and replaced; another member's pending request shows "scanner is busy".
- Leaving the page cancels a waiting request.
- With one scanner that is online, waiting starts at once; with several scanners (or an offline one) a confirm screen with the picker comes first.
- An offline scanner shows the warning and still allows "Start anyway".
- "Replace card" asks for confirmation as soon as the page opens; "Keep the old card" returns to the profile.
- Success returns to the profile after 2.5 seconds, with a "Back to profile" button.
- A simulated "linked" tap uses the first stock card, so the profile shows a card number.
- Recent taps show one row per card, with the last 4 characters of its UID; stock cards still count as unknown.
- Card numbers are matched ignoring upper/lower case.
- Mock only: scanners that start online keep a pretend heartbeat.

## Part 4: Renew
- The chosen member is kept in the address (`/renew?member=:id`).
- The member's current plan is preselected if still active, else a 30-day plan.
- A renewal continues from the latest-ending running membership, so renewing twice stacks correctly.
- The amount can be edited; picking another plan resets it to that plan's price.
- Renewing a frozen member is allowed, with a note that they stay frozen until unfrozen.
- Date ranges show the first year only when it differs from the last day's year.

## Part 5: Walk-in
- After saving, the form resets for the next guest and shows a confirmation line.
- The shown time updates live; the saved time is taken at the moment of saving.
- The default price is a gym setting held in memory (starts at ₱100).

## Part 6: Dashboard
- Income (dashboard and reports) is shown to owners only, as the plan says staff see limited reports.
- "Check-ins by hour" counts allowed taps, 5 AM to 10 PM (wider if needed).
- Charts use one navy color, a readout on hover or tap, and a "Show as table" view.
- "This month's income" is from the 1st to today, by payment date plus walk-ins.
- Mock only: 30 days of generated past check-ins and walk-ins.

## Part 7: Reports
- "This week" starts on Monday; week and month end today. The default range is "This month".
- "Members checked in per day" counts unique members; "Peak hours" counts allowed taps.
- The payments CSV includes walk-ins, with a Type column; amounts are plain pesos with two decimals.
- CSV cells starting with = + - @ get a leading apostrophe so spreadsheets do not run them as formulas.
- The expiring list always shows the next 7 days, whatever range is picked.

## Part 8: Plans, Scanners, Staff, Settings, Card orders, More, Login
- Only the owner can change plans, settings and the default scanner; staff see them read-only.
- Plans are retired, never deleted; the last active plan cannot be retired.
- Plan names must be unique; editing a plan does not change existing memberships.
- Settings: gym name and walk-in price are editable (in memory); "expiring soon" days are read-only.
- The Scanners page keeps a fixed row order; elsewhere the default scanner is listed first.
- Card batch counts come from card rows ("Register batch" moved to the admin area in Part 10b).
- "Log out" is at the bottom of the sidebar and of the More screen.
- Login only checks that an email and password are filled in; nothing is stored and pages are not protected yet.
- A second mock batch (printing) shows another order status.

## Part 9: Final pass
- The top-bar search opens Members with the search filled in; the search is kept in the address.
- Member search matches name, phone or card number everywhere (one rule for Members, Renew and manual check-in).
- Moving to another page scrolls back to the top.
- The browser tab title is "FitTap".

## Card batches (decided by the user, built in Part 10b)
- "Register batch" and card batch management are for the platform admin only. Gym owners see their orders' status and counts.

## Part 10a: Platform admin (overview, gyms, owners, subscription)
- A dev-only "Testing as" bar switches between gym owner and platform admin; it is remembered for the browser tab. Production builds have no switch.
- Non-admins get "Page not found" on /admin; admins are sent to /admin from gym screens. These guards only hide screens.
- Admin data lives in `src/lib/adminData.ts`; the shared in-memory store moved to `src/lib/store.ts`.
- Gym screens only see one gym's rows (the owner's, or the one being viewed).
- Subscription state comes from the due date: paid, grace (1-7 days late), overdue (more than 7).
- "Suspend" is offered only after the grace period. Paying does not lift a suspension; "Reactivate" does.
- A payment moves the due date one month on; a trial gym's first payment starts its subscription that day and makes it active.
- "Stuck in onboarding" = on trial for 7 days or more with checklist steps left.
- Offline-scanner counts and scanner/quiet alerts ignore suspended gyms. "Overdue gyms" includes suspended ones that still owe.
- Card batch status "requested" is renamed "ordered".
- An email can belong to only one account.

## Part 10b: Scanners, card orders, audit log, view as
- Tokens are mock (`mock_...`), shown once with a copy button; only a mock hash is kept, never in the audit log or browser storage.
- "Register scanner" creates a new scanner at a gym; the first usable one becomes the default.
- Revoking the default scanner moves the default to another working scanner of that gym, if any.
- Hardware status is displayed only; moving scanners between stock, gym and repair is not built.
- A batch can fill an open order or become a new batch (marked received, no price). Registering does not change an existing order's status.
- UIDs must be new across all gyms; printed numbers must be new within the gym.
- Owners see their orders' status, counts and price, with no admin controls.
- "View as gym" disables every button and field on the gym screens, including filters, tabs and CSV export; links and menus still work. It shows what the owner sees, including income.
- The view ends on "Exit" or on returning to any admin page; a reload also ends it.
- Opening "View as gym" is written to the audit log.

## Later (platform admin ideas, not built and not on the roadmap)
- Announcements to gym owners.
- Usage stats per gym (photo storage).
- Per-gym data export and deletion for the Data Privacy Act is roadmap #23.

## Other
- Dates are converted with one reused formatter, because building one per check-in made Reports slow.

## Part 11: QR codes, privacy, feedback, anonymize, pricing
- Each QR upload, replacement or removal asks for confirmation with a preview; only the real owner can change it (not staff, not "View as gym").
- QR pictures are kept up to 900 px (PNG, or JPEG if large) so they stay scannable.
- The gym activity log records QR changes and anonymizations, never a removed person's details. It is shown to the owner on Settings.
- The privacy contact defaults to the owner's name and email until changed in Settings.
- The consent tick says the notice was read; the notice opens from a link under it.
- "Former member #N" uses the last digits of the record ID until members have real numbers.
- Anonymizing also disables the member's card and cancels pending link requests; it is allowed on a running membership, with a warning.
- Anonymized members leave the list and search; their profile still shows history, with no actions.
- Payment reference numbers, card UIDs and dates are kept.
- Automatic anonymizing runs when the app loads (mock only); the clock starts at the last membership's end date, or at registration if there is none.
- "Send feedback" is in the sidebar and on More, for gym users only.
- Placeholder prices: setup fee ₱1,500, annual discount 10% (0 to 50 allowed). Changing the billing cycle keeps the due date; the setup fee changes neither due date nor trial status.

## Card orders (2026-12-10)
- Owners order cards themselves: requested, quoted (admin price), payment sent (owner, with reference), paid (admin confirms), printing, shipped, received (owner), or cancelled before payment. Every step is in a timeline and notifies the other side.
- The owner page is now "Cards": cards ready to link, in use and lost, with a warning under 10 in stock.
- FitTap's GCash and Maya number and account name are set by the admin in Admin > Settings (one `platform_setting` row; numbers 09XXXXXXXXX). A wallet left empty is not offered. (Replaces the FITTAP_PAYMENT_INFO placeholder.)
- Paying a card order needs GCash or Maya (no cash), the reference number AND a picture of the receipt; the website and the database both refuse it otherwise. Receipts go to the private `payment-proofs` bucket (gym folder; owner uploads, own gym and admin read) and show on the order for the admin to check before "Confirm payment".
- Revoked scanners, and scanners taken back for repair or stock, are hidden from the gym; the admin still sees them.

## Support: tickets, email, chat (2026-12-14)
- Plan and decisions: roadmap.md "Support chat, repair tickets, email" (#37, #38, #39).
- Support is a page (`/support`), not a pop-up: full-screen on a phone, and bell notifications and links can open a ticket directly.
- Suspended gyms can still use Support (they may need it for billing).
- The admin's notification address is in its own table `notify_setting` (admin reads only), not in `platform_setting` as first decided: every signed-in user can read `platform_setting`, so the admin's private email would have been visible to them. The field is in Admin > Settings as decided.
- Emails are queued only by the database and only for what gyms do (new ticket, reply, closing, chat) or a test; admin and automatic events on a ticket never email, so emails cannot loop.
- Chat read state is per side (gym / FitTap), not per person, and the website asks for new messages every 10 seconds only while a support screen is open (no Realtime connections to pay for or keep alive).
- `send-email` and `storage-cleanup` run without a login (the timer has none) but require a shared secret in the header `x-cron-secret`; without it they answer 401 and do nothing. The database makes the secret itself (Vault, `fittap_cron_secret`) and the functions ask the database whether it matches, so nobody ever has to copy it.

## Scanner Wi-Fi setup (2026-12-14)
- Plan, decisions and status: roadmap.md "Scanner Wi-Fi setup" (#34, #35, #36).
- Wi-Fi passwords live in Supabase Vault (`gym_wifi_secret` maps networks to secrets, no grants); the website reads names only. Backups (`data.sql`) do not include Vault: after restoring into a new project, re-enter the passwords.
- The website loads the scanner's Wi-Fi columns but falls back to the old columns if they are missing or not granted, so a database step can never block the login again.
- Lesson: the first push of the Wi-Fi migration broke the live login ("Could not load FitTap") because new `scanner` columns were not in the scanner column grant. Fixed by `20261214010000_scanner_wifi_grants.sql`; the rules check now reads the website's exact column list.

## Contact FitTap (2026-12-10)
- The admin sets FitTap's contact number, email and Facebook/Instagram/TikTok in Admin > Settings (same `platform_setting` row as the payment details; all optional, links must be https pages of that network).
- Owners and staff open "Contact FitTap" from the sidebar (replaces "Send feedback", which moved onto that page) or More on a phone: call, SMS, email, Messenger (from a simple Facebook page name) and the social pages.
- Saving payment or contact details creates the settings row if it is missing (e.g. after restoring an older backup) instead of saving nothing.

## Picture cleanup and loading screens on demand (2026-12-10)
- Picture files are deleted by the server, never left behind: anonymizing a member (by hand or the daily job) lists the photo, and a daily sweep lists every picture nothing points to that is older than 1 day. The `storage-cleanup` Edge Function deletes the list through the Storage API (Supabase does not allow deleting storage files from SQL), called by pg_cron through pg_net with the project URL kept in Vault.
- The cleanup function can only delete files the database listed (the website cannot read or write the list). Since 2026-12-15 it also requires the timer's secret (see Support).
- Each screen's code downloads when first opened; the login, gym frame and dashboard are in the first download, the admin area is separate. A page left open across a new deploy reloads once to get the new version.

## Scanner, reminders, checklist, phone notifications (2026-12-10)
- Firmware 1.4.0: heartbeat every 2 minutes (a tap also counts), clear messages for every answer, "See front desk" for anything unexpected, HTTPS checked against several public root certificates instead of setInsecure().
- Scanner-offline alerts only for scanners on 1.4.0+, once per outage, after 30 minutes of silence.
- Renewal reminders open the phone's SMS app (the gym's own load); FitTap records who sent one and when, and the button then says "Remind again". On a computer, "Copy text".
- "Getting started" shows for owners only, ticks itself off, and can be hidden per device.
- Phone notifications are opt-in per device (bell panel). The server sends a push for every new bell notification through a database webhook with a shared secret; dead subscriptions are removed.

## Notifications (2026-12-10)
- In-app only (the bell); no email needed while everyone logs in with Google and the admin approves owners. Notifications are made by the database (triggers and a daily job), so they cannot be skipped by the website, and each person reads only their own.

## Email (2026-12-10)
- No domain for now: emails go through a separate FitTap Gmail account using an app password, set in Supabase's SMTP settings (never in the website). Moving to Brevo or Resend with a domain later only changes those settings. (Later, 2026-12-14: the admin's notification emails go through Resend with the `send-email` function, #39. Login is Google only, so Supabase's own login emails are not needed; whether the Gmail SMTP setting was ever made is unverified.)

## Loading states (2026-12-10)
- Save buttons show a spinner while saving; a thin bar along the top of the screen shows whenever a save is running (after 200 ms, so quick saves do not flash it); the login loading and logout screens show a spinner.

## Sign in with Google (2026-12-10)
- Anyone may sign in with Google, but that only creates a login: without an `app_user` row the database shows nothing. The website records an access request, and the platform admin approves it (as owner or staff of one gym) or declines it; both go to the audit log.
- New-user sign-ups stay on in Supabase, because Google needs them. Requests made outside Google can only add requests that the admin declines.
- Approval cannot make someone a platform admin; that stays a manual database step.
- Staff need no platform admin approval: the owner adds them by Google email and is responsible for them (decided 2026-12-10). Owners are still approved by the platform admin. A staff member turned off loses access at once.
- The "Waiting for approval" screen checks every 30 s and opens the app by itself once approved.
- Google is the only way to log in: no passwords to forget or leak. Email invites still work, but only as a one-time login link; owners then use Google with the same address.
- The admin's own Gmail stays the admin account; Supabase links the Google sign-in to it by email.

## Website on Supabase (2026-12-10)
- The screens did not change their data calls: after login, the website loads every table the user may read into the same in-memory store, and each save calls one database function and reloads. Simple and fast for the first gyms; Reports can move to date-range queries later.
- Freshness by polling: recent check-ins, scanners and link requests every 15 s, the rest every 5 minutes; link mode every 2 s. Only while the tab is visible.
- With the keys in `.env.local` the website is LIVE; `VITE_USE_SAMPLE_DATA=true` (or no keys) gives sample data, and then the real project is not contacted at all.
- Owner invites go through the `invite-owner` Edge Function (it holds the service-role key); the account row and audit entry are written by database functions called as the admin, so the database checks the role again.
- "View as gym" is logged in the database before the gym opens; if logging fails, the gym does not open.
- A suspended gym's screens are read-only with a banner, like "View as gym".
- Adding a gym and inviting its owner are two steps: if the invite email fails, the gym is kept and the admin is told to invite from the Owners page.
- Files: the database change comes first, then the old file is removed, so a failure can only leave an unused file (for the cleanup job), never a broken picture.

## Schema upgrade (migration 20261126000000, applied 2026-11-26)
- One clean migration replaces `supabase/schema.sql` (now deleted); no baseline, since nothing ran on a real project yet.
- Stay on Free with a 2-minute heartbeat; move to Pro before about 19 scanners (corrected 2026-12-22: 17 scanners, because one scanner uses about 30,600 calls a month with its taps). On Free, back up by hand with `supabase db dump` (no automatic backups).
- The browser only reads (RLS); every write is one database function per action, run in one transaction.
- Suspended gym: the scanner keeps working; owner and staff can only read; the website shows a banner.
- Staff see only today's payments and walk-ins, plus a member's latest payment through `member_latest_payment`. The owner sees everything.
- Link mode adds the result `blocked` ("Card is lost or disabled"); it never re-enables a card.
- Freeze: a frozen membership that has started denies entry whatever its end date; unfreezing moves the end date (and queued renewals) forward by the days frozen.
- Scanner tokens are made on the server: 24 random bytes as hex, stored only as SHA-256 lowercase hex (same as `index.ts`).
- Heartbeat every 2 minutes; offline after 5 minutes; the pending-link hint (#12) is best effort.
- Owner invites and photo cleanup come later (see schema-todo.md).

## Scanner light ring and handover (2026-12-15)
- A 24-LED WS2812 ring will replace the green and red LEDs. Not in any firmware yet: 1.4.0 and 1.5.0 still drive two LEDs, so the first breadboard tests use LEDs and the ring gets its own later version. The data pin is not decided (proposal: GPIO 25).
- The first case is a ready ABS box; laser-cut acrylic or a 3D-printed wedge comes after the real parts are measured.
- `docs/HANDOVER.md` is the starting point for continuing with GitHub Copilot.
- Firmware 1.5.0 restarts after hanging for 60 s (not 30: one request on a bad connection can take about 40 s). While the card reader does not answer, it sends no heartbeats, so "Online" on the website means "can read cards".
- Buy a custom domain before the first gym, so moving hosts later does not change the address owners use. (Changes the earlier "no paid domain" budget rule; Vercel's free plan is for non-commercial use only. The new host is not chosen yet.)
- The support address is the platform admin's own Gmail for now, and the public privacy policy is at `/privacy`. A separate FitTap Gmail can replace it later in `src/lib/config.ts`.
- Picture uploads: one reader for all 5 upload places (standard method, then an <img> fallback); everything becomes JPEG or PNG before upload, bucket rules unchanged. HEIC on Android gets a clear message, no converter library for now (2026-12-22).
- Upload problems show a plain sentence plus a "Reason:" line (also when the fallback reader was used), so phones can be tested without a computer (2026-12-22).
- Card sharing protection (#40): the server decides, no firmware change. Same card within 10 s = the same tap; under 2 minutes = "already checked in"; 2 minutes to the owner's window (default 30) = flag (default), block or off. Failed taps are never saved; "Allow anyway" is a manual check-in that records who allowed it (2026-12-22).
- Card sharing report: per card, last 30 days, on the owner-only Reports page. Staff can still see each flag on Check-ins (they already see every tap), so the report is hidden from them, not secret (2026-12-22).
- Multi-branch (#25): moved from Ideas to Wave 3; plan only (`docs/multi-branch-plan.md`). The owner's current branch stays in `app_user.gym_id` and `switch_branch()` changes it, so the 29 row rules and 46 role checks stay unchanged. Build on branch `multi-branch` after the merge (2026-12-22).
- Members list: draws 50 matches at a time ("Show 50 more"); the search still looks at every member and the count says "N of M members" (perf fix 4, 2026-12-22).
- Manila days in SQL are time ranges on the raw column (`col >= day 00:00 Manila and col < next day 00:00 Manila`), never `(col at time zone ...)::date = day`, so the (gym_id, time) indexes are used; cash closing and CSV export changed (perf fix 3, 2026-12-22).
- Check-ins live (perf fix 2): Supabase Realtime pushes new `checkin` rows of the open gym (filter on gym_id; Realtime checks RLS, tested: another gym's tap never arrives). While Realtime is down, check-ins are fetched every 10 s; after a reconnect or when the phone wakes up, once. Local test: tap visible in 0.34 s median (was 12 s); fallback 6.1 s median, max 8.6 s. Free plan limits, read 2026-12-22 on supabase.com/pricing and docs/guides/realtime/limits: 200 concurrent connections, 2 million messages a month, 100 messages a second; one new check-in = 1 message per open website listening. Estimate: 300 taps a day with 2 open screens = about 18,000 messages a month per gym, so about 110 gyms fit in 2 million; 200 connections = about 100 gyms with 2 open screens at the same time. Over the limit on Free: a warning email and a grace period, then possible restrictions (no bill). Pro (later): 500 connections, 5 million messages (2026-12-22).
- Heartbeat interval: **to decide before 10 gyms** (perf report, test 11, "option 6"). Today every 2 minutes, offline after 5 (fixed decision, unchanged). The free Edge Function quota runs out at about 17 scanners. Options: every 5 minutes with offline after 12 (up to about 28 scanners); skip the heartbeat when a tap was sent in the last 2 minutes; or the Pro plan later (about US$25 a month). Firmware unchanged until decided (2026-12-22).
- Light loading (perf fix 1): at sign-in the website loads only the open gym's members, every membership that has not ended plus each member's latest (so expired members still show, filter, renew and text), their payments, check-ins of today and yesterday, today's walk-ins, reminders of 120 days, and the small tables. Reports, member history, Activity log, Repeat taps and the admin numbers come from the database when opened. A save reloads only what it changed (one member after a renewal). Changing the open gym (View as gym) empties the old gym's rows first. Manila days throughout (2026-12-22).
- Paging always sorts by a unique key too (time, then id): the old loader lost 2 of 4,377 check-ins at a page edge (2026-12-22).
- Test gyms: `gym.is_test`, set by the admin on the gym page (audit log). A test gym works normally but counts nowhere: admin income, gym counts, due soon, overdue, Overview alerts, access notices. The live test gym "TEST - FitTap" for perf tests 1-3 is made only after the merge (2026-12-22).
- Error alerts (S22): Sentry, errors only (no tracing, replay, logs, metrics or session counts), loaded as its own file only when `VITE_SENTRY_DSN` is set. Reports are scrubbed in the browser (names, emails, phones, ids, card UIDs, tokens, queries) and tagged only with role, page, app version and a hashed gym code (2026-12-22).
- Peak hours: counted in the database per Manila weekday and hour (allowed entries only, 30 or 90 days), shown as hours x weekdays so it fits a phone; one sequential blue scale (2026-12-22).
- A suspended gym's owner may still export their own data (it is their data; reading is allowed while suspended), logged as usual (2026-12-22).
- CSV export (#23): the database builds the rows and logs every export; owner only, and the admin from the gym's admin page (View as gym stays read-only). No photos, no chip UIDs, no anonymized members; at most one year per file (2026-12-22).
- Lost gyms (#42): a separate admin-only table (`gym_loss`), not a gym status, so the reason never reaches the owner and suspend/reactivate keep working. Lost gyms leave expected/overdue income and the Overview alerts (2026-12-22).
- Admin income (#42): "overdue" counts every billing cycle that started before today and is unpaid, not only the first one (2026-12-22).
- Cash closing (#41): one closing per gym per Manila day, a recount replaces it; the expected cash is worked out by the database. Staff close today only, the owner any day. Card sales and "other" are not in the report until they are recorded (2026-12-22).
- Text reminders (#14): only for members who ticked "May we text you reminders?" (unticked by default, also for existing members). FitTap fills in the owner's template and picks "ends on" or "ended on"; it logs who tapped Text, never the message. Automatic SMS waits for DTI registration (registered sender name) (2026-12-22).
- "Access ending soon" notice: the admin sends it by hand, at most once per gym per Manila day, to owners only (bell + home-screen banner). The banner returns the next day after closing while 7 or fewer days are left; closing is remembered per phone. Owner email waits for a verified domain (2026-12-22).
- Sign-in page (perf fix 5): the Supabase library loads only when there is a saved login (or Google sends the user back); a visitor with no login gets just the sign-in page (about 140 KB). The gym screens, home page and the dev role switch are separate downloads; the page preconnects to the Supabase address (origin only). Icons are one file and small display parts (no data code) another, so a gym screen needs about 29 files instead of 55; parts that use data code are left out of that file so the sign-in page stays without the data code (2026-12-22).
- Release order for `redesign-and-notices`: the database goes live first (the 12 migrations `20261222000000` to `20261223100000`, backup and dry run first, plus a rehearsal on a local copy of that backup), then the rules check on live, then a check that the live website (`main`) still works, then the phone test on the Vercel preview against the live database, and only then the merge. Reason: the branch website calls `loaded_memberships()` and `loaded_payments()` with no fallback, so an owner login on the preview fails until the migrations are live. Accepted until the merge: "Send reminder" on the old website shows an error, because the new database requires the member's text consent (#14) and only the new website can record it; the SMS app still opens (2026-12-22).
- Test gyms on live (2026-12-22): the owner's empty "Gym" became "TEST - FitTap" (same owner account) and "TEST - FitTap 2" was added with no owner; both are marked as test gyms, so they count nowhere. All test names start with TEST, phone numbers are 0900 000 00NN, emails end in @example.com, and the photos are drawn (initials), never real people. The test scanner record has a random token that was never stored or shown, so no device can use it, and no firmware version, so it raises no offline alerts or tickets. The data was added as one database block with checks that undo everything if Iron Public Town changes. Reason: the phone test needs every member state on the live database without touching a real gym.
- Move a scanner (S4) moved from "after one gym" to "before the first paying gym" (2026-12-22): without it, a scanner must be registered for a gym before its token is loaded, so every new gym needs the laptop at the gym. Plan: register without a gym, load the token at home, pick the gym later on the phone; watch the per-gym `wifi_version` and `forget_local` traps (FitTap-Complete.md 12.3 C8).
- Move a scanner built (C8/S4, 2026-12-23, migration `20261224000000`): until Move has worked once on a real scanner, the laptop at the gym (9.7 Version A) stays the main way to install; after that, Move (Version B) is.
- Move a scanner, Wi-Fi list (2026-12-23): on every move (also to stock or repair) the scanner's `wifi_version_applied` becomes the higher of its own value and the old gym's `wifi_version`, and the new gym's number goes above that: the scanner may hold the old gym's newest list without having reported it.
- Fees for a new owner's new gym (2026-12-23): Access requests > Approve > A new gym asks for the Monthly fee and the One-time setup fee (defaults filled in) (since C9 they can also be changed later on the gym's page).
- Picture viewer (2026-12-23): one shared part (`PictureViewer`) opens member photos and payment QR codes big and whole (QR codes on white with the name and amount). It works on read-only screens: the small picture is a span with role="button" and the big view sits outside the disabled fieldset. Only real photos open; lists where a row opens the member keep their one tap target.
- Scanner hardware, main build (2026-12-23): a 30-pin ESP32 expansion board with G, V and S pins (female-female wires, almost no soldering), not a breadboard or a perfboard; the perfboard stays a later option. Jumper on 3.3 V, never 5 V; the GPIO numbers and the code stay the same; the SFM-20B buzzer (red to S of 27, black to G of 27) sounds while GPIO 27 is HIGH.
- Gym fees after the gym is made (2026-12-23, C9): admin only through admin_set_fees; the monthly fee counts from the next payment (payments keep their own amount); the setup fee can't change once it is paid; both fees above zero, like Approve.
- Build check (2026-12-23): no hand-made file groups in vite.config.ts besides "icons" (the "parts" group made files import each other in a circle and the live site was blank); `npm run check:build` before every merge and `npm run check:build -- --live` after every deploy, because `npm run dev` does not split files like the real build.
- One program for every scanner (2026-12-23, firmware 1.6.0, branch one-program-many-scanners): the token is pasted on the FitTap-Setup page and kept in flash; never over Bluetooth, never shown or printed; `SCANNER_TOKEN` in secrets.h is an optional fallback, `CHECKIN_URL` stays there. No database change.
- 1.6.0 token trial (2026-12-23): the new and the old token are both kept until the server accepts one (200); the new one is tried first, then right away the old one; the accepted one stays, the other is deleted; both 401 = both kept, "Not active / Check FitTap Admin", again every 2 minutes; no answer or 500 changes nothing; flash writes ordered so a power cut never loses a token.
- 1.6.0 no token (2026-12-23): setup mode with the page only, no 5-minute limit, no early exit (else a restart loop with a new FitTap-Setup code each time). Token and Wi-Fi are saved separately; after the Wi-Fi is saved the scanner restarts only if it has a token; "Finish" restarts it.
- 1.6.0 new token accepted (2026-12-23): forget the website Wi-Fi list (version 0) before marking it accepted, because list versions count per gym; the network set on the scanner stays.
- 1.6.0 token box (2026-12-23): remove spaces, line breaks and invisible spaces, make capitals small, then exactly 48 characters 0-9/a-f (the server makes 24 random bytes as hex). Big OLED lines at most 10 letters ("Setup mode", "Checking"); the Wi-Fi test result shows on the OLED too.
- Receipt pictures of member payments (#43, 2026-12-23): a separate private bucket `member-payment-proofs`, not `payment-proofs` (that one is readable by staff and the admin, and its cleanup would delete unused files after a day). Only the gym's own owner can open a picture; staff can add one but never open it, and the admin cannot open them even in View as gym, because receipts show members' names and wallet details.
- Member GCash/Maya payments need a reference number OR a receipt picture (#43, 2026-12-23); the database rule also accepts a picture that was deleted after 90 days, so the payment row stays valid. FitTap's own billing still needs the reference number.
- Receipt pictures are deleted 90 days after the payment (daily job 02:45 Manila, before the 03:00 storage cleanup), and with the member's data when anonymized (#43, 2026-12-23).
- Walk-in price (#43, 2026-12-23): its own small database function (`set_walk_in_price`, owner only) so the Walk-in screen does not have to send all settings; logged in the gym activity log.
- 1.6.0 refused later (2026-12-24): a 401 for a token that worked before (in stock, in repair, rotated, revoked) shows "Not active / Check FitTap Admin", in the heartbeat and after a tap, instead of "Stopped / Scanner revoked". The token is never erased and the scanner keeps asking every 2 minutes, so a scanner moved back to a gym works again by itself. 1.4.0 and 1.5.0 are unchanged.
- Billing between FitTap and the gyms (Part B, 2026-12-24): ONE database function gives the stop date (`gym_stop_date`, kept in `gym.stop_date` by a trigger): D+8 the first time a gym is late, D+1 once the grace is used (`gym.grace_used_for` = the due date it was used for), or a later date from "Give more time" (at most 30 days, for that due date only). The pause, reminders, banner, Suspend button and `admin_suspend_gym` all read it; the fixed 7 days are gone.
- The pause is status `suspended`, not a revoked scanner: `scanner_tap` answers allowed=false, reason `paused` (every firmware shows "See front desk"), saves no check-in and links no card; heartbeats keep working, so paying turns it back on without touching the scanner (2026-12-24).
- "Free trial" that is never paused = a trial without "Free until". A trial with "Free until" is billed like any due date after that day (same reminders, grace and pause), because the end date "works as the first due date" (2026-12-24).
- Paused days are counted per calendar day with a pause (the pause day and the day it ends both count) and added to the next due date at the next payment; a manual Reactivate keeps them for that payment (2026-12-24).
- Receipts for FitTap's fee go to a new private bucket `fittap-receipts` (owner of that gym and the admin only); not `payment-proofs`, which staff can read (2026-12-24).
- "Not received" after the stop date pauses at once only while "Pause automatically" is on; with the switch off nothing is paused automatically (2026-12-24).
- Billing reminders and the late banner run even while both switches are off; only the pause and owner emails wait for their switch. Reminders are skipped while a receipt is waiting (2026-12-24).
- Owner emails go to the gym's first active owner (by invite date); an empty or paused admin address only holds the admin's own emails. The daily limit of 90 counts all emails (2026-12-24).
- The website may play another day only in sample data (`fittap-dev-due-days`); the database lets only a direct `postgres` session set `fittap.today` (the rules check), never the website or scanners (2026-12-24).
- While paused, the Members list and More > FitTap plan are not locked (front desk lookups, paying); saves are still refused by the database (2026-12-24).
