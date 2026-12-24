# FitTap: the complete handover

For an AI assistant (or a person) who continues FitTap and has **only this PDF**. It explains the whole project: what is live, how it works, the rules, the open tasks and how to do them.

**Written 2026-12-22 against commit `0faf663` (branch `redesign-and-notices`).** PDF built {{BUILD_DATE}} from commit `{{BUILD_COMMIT}}` (branch `{{BUILD_BRANCH}}`).

**If your AI can open .md files, use `docs/FitTap-Complete.md`. It has the same content.**

How to read it: section 1, then section 2 (the rules), then whatever your task needs. Facts were taken from the code, the migrations and the live project (read-only). Anything that could not be checked says **unverified**. The repository is public, so this PDF contains no keys, tokens, passwords, personal email addresses, member names, phone numbers or backup content. Secrets appear only by name, with where they are kept.

## 1. Start here

### 1.1 What FitTap is

FitTap is a check-in and membership system for small gyms in the Philippines. A member taps an NFC card at the door. A small scanner (ESP32 board + PN532 card reader + small screen) asks the server whether the member may enter, and shows the answer. Gym owners and staff run members, renewals, payments and reports on a website made for phones. The platform admin (the project owner) adds gyms, approves owners, registers scanners, handles card orders, billing and support.

FitTap is a student project. Everything runs on free plans: Supabase Free (database, login, files, server functions, timers) and Vercel Hobby (website hosting). There is no paid domain yet: the website is `https://fit-tap.vercel.app`. One exception is already decided (section 11, "Before the first gym"): buy a custom domain before the first paying gym, because Vercel Hobby is for non-commercial use only. Until then, nothing is paid.

### 1.2 Who uses it

| Person | What they do in FitTap |
|---|---|
| Platform admin (the project owner) | Adds gyms, approves owners, registers scanners, card orders, billing, support chat and tickets, audit log. Separate admin area at `/admin`. |
| Gym owner | Runs one gym: members, plans, money, reports, staff, settings, QR codes, card orders. |
| Gym staff | Registers members, renews, records walk-ins, checks people in, cash closing for today. No reports, staff or settings. |
| Member | Only taps a card. No login, no app, no member portal (dropped). |

### 1.3 Status today (2026-12-23)

- **Live website** = branch `main` on Vercel at `https://fit-tap.vercel.app`. Since 2026-12-23 it is the **new website**: everything from `redesign-and-notices` (S13-S22 features, performance fixes, **redesign step 1 only**: the Check-ins screen plus shared badges, buttons, initials and the navy phone top bar; the other screens keep their old layout, 5.5), Move a scanner (C8), the picture viewer, the fees at Approve, and from `small-fixes`: Change fees on the gym's page (C9) and the New ticket numbering. The branches `redesign-and-notices`, `move-scanner` and `small-fixes` are merged into `main` (with `--no-ff`) and kept.
- **Live database** (Supabase project "Fit-Tap", production): **32 migrations, the newest `20261227000000_gym_billing.sql`** (#33 billing, pushed 2026-12-24 after a backup and a dry run). `20261224000000_move_scanner.sql`, the fees migration and #43 were also each pushed after a backup and a dry run. The rules check has 390 checks (0 of 390 failed on a local copy); run it on live after every migration (13.6).
- **Phone test:** not done yet. Everything above was tested on sample data in the browser (390 px and a computer) and on local copies of the database.
- **Next migration number:** later than `20261227000000`, for example `20261228000000_<what_it_does>.sql` (format `YYYYMMDDHHMMSS`). Never edit a migration that is already live.
- **Edge Functions on live:** `checkin` (v3), `invite-owner` (v2), `send-email` (v2), `storage-cleanup` (v3). `send-push` is written but **not deployed**.
- **Gyms on live:** no real gym uses FitTap yet. "Iron Public Town" is the owner's own trial gym (2 members): **never change anything there**. "TEST - FitTap" (10 fake members, a test scanner record without a device) and "TEST - FitTap 2" (2 fake members, no owner) were made on 2026-12-22 for testing. Both are marked as test gyms, so they count nowhere.
- **Firmware:** 1.4.0 works in the Wokwi simulator only. 1.5.0 (Wi-Fi setup) compiles (74% of the space) but was never on a real board. **No scanner has been built yet**; the parts are not bought.
- **Backups:** by hand with `scripts/backup.ps1` (newest 2026-12-22 18:05). The Free plan has no automatic backups. A copy outside the PC is still missing.

### 1.4 The next 5 tasks

1. **Phone test** (release step 5): the owner follows `docs/FitTap-Phone-Test.pdf` on iPhone Safari and Android Chrome against the live database, using the TEST gyms and Manual check-in (no scanner yet), on the live address https://fit-tap.vercel.app.
2. **Rules check on live** (13.6): it must say `0 of 390 failed`. Remove the old preview line from Supabase Redirect URLs.
3. **Live performance tests 1-3** with the TEST gym and a new test scanner token (section 12, A3).
4. **Backups:** copy `Documents\FitTap-backups` to another device, back up weekly, and make the restore complete (the backup lacks storage rules, timers and the webhook: section 14).
5. **Hardware:** order the parts (section 9.1), build on the 30-pin ESP32 expansion board (9.2), then test firmware 1.4.0 on the real board (HANDOVER M10).

## 2. How to work with the project owner

### 2.1 Who they are

- A student and the project owner; also the platform admin of FitTap.
- Good with databases and SQL. A beginner in hardware and electronics (learning with `docs/iot-learning-guide.md`).
- Works on **Windows 10**, in **VS Code** with **PowerShell**. Git Bash exists but the owner types PowerShell.
- Budget: **free plans only**. A paid option may be named with its price, marked "later". The only decided paid item is a custom domain before the first paying gym (Part C of section 12); nothing is bought yet.

### 2.2 How to talk and work

- Plain language, simple words, short steps. Say exactly where to click and what to type. Explain why in one sentence.
- **Plan first when asked for a plan; build only when the owner says so.**
- Follow `docs/roadmap.md`: name the item numbers (#) you work on, mark them done there and in `docs/schema-todo.md`, and add new decisions to `docs/decisions.md` (one line, with the reason). Do not build items under "Ideas" or "Dropped".
- **Commit only when asked. The owner pushes** (push only when they ask for it). Never commit to `main` directly; merging is the owner's decision. Commit messages end with a `Co-Authored-By:` line for the AI.
- When unsure, say so and test instead of guessing. Report failures plainly, with the output.
- Before saying "done": `npx tsc -b`, `npm run lint`, `npm run build`, and test the flow (sample data in the browser; SQL on a local copy for migrations; the rules check for database changes).
- Always run `npm run check:build` before every merge, and `npm run check:build -- --live` after every deploy (it must show "Continue with Google"). `npm run dev` does not split files like the real build, so only check:build sees a crash in the built site (the blank live page of 2026-12-23).
- Stop only programs you started. The owner's own dev server may be running.
- Check free disk space before big jobs (`Get-PSDrive C`); stop below 2 GB free.

### 2.3 Security rules (all of them)

1. Never ask for, print or write a real secret (keys, tokens, passwords, the Sentry DSN). Use placeholders like `<project-ref>`, `<token>`. Never open or print `.env.local` or `secrets.h`.
2. The **service-role key** lives only in Edge Functions (Supabase gives it to them). Never in the website, the scanner or Git.
3. **Scanner tokens** are made on the server, shown once, and stored only as SHA-256 hashes (`scanner.token_hash`). The browser can never read the hash column.
4. **Wi-Fi passwords** go to Supabase Vault and are write-only (`gym_wifi_secret`). Nobody reads them back.
5. The **database is the gatekeeper**: the browser only reads (RLS: own gym only). Every write is **one database function per action, in one transaction**, which checks the role again. Functions are `security definer` with `set search_path = ''`.
6. Every new table: RLS on, then the revoke/grant lines at the end of the migration (Supabase grants new tables to `anon` and `authenticated` by default).
7. `public.scanner` is readable **column by column**: a new scanner column the website loads must be added to the column grant, or the whole website fails to load (happened 2026-12-14). The rules check reads the website's column list to catch this.
8. Owner/staff actions write `gym_audit_log`; admin actions write `audit_log`. Never log personal details of a removed member, or any password.
9. Firmware: HTTPS always with `setCACert(CA_ROOTS)`. `setInsecure()`, `TEST_SKIP_CERT_CHECK` and `SIMULATED_READER` are for Wokwi test mode only. The real `secrets.h` is never committed; a Wokwi project with a token is never saved.
10. The repository is **public**. No keys, tokens, passwords, Sentry DSN, personal email addresses, member names, phone numbers or backup content in any file, commit message or screenshot.
11. Backups contain real personal data: keep them only in `Documents\FitTap-backups` and on an encrypted copy. Never in Git, never in a chat.
12. Never put the owner's personal details into requests to outside services.

### 2.4 What needs the owner's OK first

- Anything that changes **live**: `npx supabase db push --remote`, `npx supabase functions deploy`, SQL that writes on live, storage uploads or deletes, secrets.
- `git push`, merging into `main`, deleting branches.
- Changing a "Decided" roadmap item or a fixed decision (2.5).
- Any paid service, new account or new outside service.
- Deleting files or data, `git reset --hard`, force pushes.
- On live: back up first; **stop at the first error and report it; never repair live data on your own.** Never touch real gyms or members. Never change anything in "Iron Public Town".

### 2.5 What must never change

- `firmware/gym_scanner/` (firmware **1.4.0**): the working fallback. Never edit it.
- Migrations that are already live (all 28 up to `20261223100000`). Make a new file with a later number instead.
- Tap speed and the check-in flow, when adding firmware features.
- The `other_gym` and `already_linked` checks when linking cards.
- The fixed decisions: Google-only login (anyone can sign in; only the admin approves owners; owners add their own staff); online-only scanner (the server decides every tap; offline mode #10 is Wave 3); heartbeat every 2 minutes, offline after 5; dates compared in Asia/Manila; photo required at registration; consent with a versioned privacy notice; automatic anonymizing 1 year after the last membership (photo file deleted too); no member logins; cards identified by factory UID (13.56 MHz, e.g. NTAG215), UIDs unique everywhere, printed numbers unique per gym; members pay the gym directly (FitTap never holds gym money); gyms pay FitTap by GCash/Maya with a reference number and a receipt picture; free plans only.
- Making a platform admin is a manual database step (never a website feature).

## 3. How it works

### 3.1 The parts

```
 Member taps an NFC card
        |
        v
 Scanner: ESP32 + PN532 + OLED      firmware 1.4.0 (or 1.5.0)
        |  HTTPS POST, header x-scanner-token
        v
 Edge Function "checkin"            Supabase, Deno; hashes the token
        |  service-role key, calls scanner_tap()
        v
 PostgreSQL database                 decides, saves the check-in (RLS, functions)
   ^        |  Realtime: new check-in rows
   |        v
 Website (React, on Vercel)         reads with RLS, saves through database functions
   ^
 pg_cron timers -> notifications, emails (send-email -> Resend), picture cleanup, anonymizing
```

- The **server decides every tap**. The scanner keeps no member list.
- The website only **reads** tables (its own gym's rows). Every change goes through one database function that checks the role again.
- Timers (pg_cron) inside the database send notices and emails and clean up.

### 3.2 The trip of one card tap

1. **Read.** The member holds an NFC card (13.56 MHz) at the PN532. The ESP32 reads its factory UID (hex, 8, 14 or 20 characters). The same card is ignored for 3 seconds. The screen shows "Checking...".
2. **Send.** The ESP32 sends `POST https://<project-ref>.supabase.co/functions/v1/checkin` with the header `x-scanner-token: <token>` and the body `{"uid":"04A1B2C3D4E5F6"}`. The connection is HTTPS, checked against the root certificates in `ca_roots.h`.
3. **Edge Function `checkin`** (`supabase/functions/checkin/index.ts`): it decides nothing. It hashes the token with SHA-256 (`hash.ts`) and calls the database function `scanner_tap(token_hash, uid)` with the service-role key.
4. **Database `scanner_tap`** (one transaction): finds the scanner by its token hash (unknown or revoked: the function answers 401). It updates `last_seen_at`. If an owner started "link a card by tapping" for this gym, it links the card (refusing `other_gym`, `already_linked`, `blocked` cards). Otherwise it finds the card, the member and the membership, and decides with Manila dates: allowed, `expired`, `frozen`, `unknown` (not a member card, also stock cards), `disabled` (lost card) or `repeat` (card sharing protection, #40). It saves a `checkin` row and answers with the first name and the days left.
5. **Repeat taps (#40):** counted from the member's last successful check-in: same card within 10 seconds = the same answer again (nothing saved); under 2 minutes = "already checked in" (green, nothing saved); from 2 minutes to the gym's window (default 30, 5 to 120): Off = normal, Flag only (default) = let in and flagged, Block = refused, and staff can press **Allow anyway**.
6. **Answer on the scanner** (firmware): allowed = "Hi <name>" / "N days left" (or "Last day today"), green LED, 1 beep. Denied = "Denied" / "Membership expired", "Membership frozen", "Unknown card", "Card lost/disabled" or "See front desk" (for `repeat` and anything unexpected), red LED, 2 beeps. HTTP 401 = "Stopped / Scanner revoked": the token is wrong, rotated or revoked. The scanner does **not** stop for good: in 1.4.0 and 1.5.0 it keeps sending a heartbeat every 2 minutes and shows "Ready" again after the first good answer (for example after the token was fixed). Other HTTP error = "Error / See front desk". No answer = "Offline / See front desk". Then "Ready / Tap your card".
7. **Website:** the new `checkin` row reaches the Check-ins screen of the same gym through Supabase Realtime (RLS applies) in about 0.3 seconds. If Realtime is down, the screen reloads today's check-ins every 10 seconds.

**Heartbeat.** Every 2 minutes (not within 3 seconds after a tap) the scanner sends `{"type":"heartbeat", "firmware":"1.4.0"}`. `scanner_heartbeat` updates `last_seen_at` and answers whether a link request waits (then the screen shows "Link card / Tap card for <name>"). The website shows a scanner as online when it was seen in the last 5 minutes. After 30 minutes of silence, the timer `check_scanners_offline` notifies the owner and the admin (only scanners at a gym with firmware 1.4 or newer), and `support_ticket_jobs` opens an automatic repair ticket (6 AM to 10 PM). Firmware 1.5.0 adds Wi-Fi status fields to the heartbeat and can fetch its Wi-Fi list (`{"type":"wifi_config"}`).

### 3.3 How the website reads and writes

1. **Sign-in:** "Continue with Google" (Supabase Auth). A new Google account first creates an `access_request`; the admin approves it (owner) or the owner has invited it (staff, `staff_invite`). The `app_user` row says the role and the gym.
2. **Loading** (`src/lib/live.ts`): after sign-in the website loads only what the screens need (own gym, RLS): members, memberships that have not ended plus each member's latest (`loaded_memberships()`), their payments (`loaded_payments()`), check-ins of today and yesterday, today's walk-ins, plans, scanners, settings. Reports, history and logs load on demand.
3. **Screens** use hooks and actions in `src/lib/data.ts` (gym) and `src/lib/adminData.ts` (admin). Screens never call Supabase directly.
4. **Saving:** an action calls `save()` in `live.ts`, which calls one database function and then reloads only the parts that changed. Database error words (for example `not_allowed`, `gym_suspended`, `test_gym`) become plain sentences in `src/lib/errors.ts`. Screens use `useAction` (busy + error).
5. **Sample data mode** (`VITE_USE_SAMPLE_DATA=true`): the same screens run on the data in `src/mock/` and the in-memory store `src/lib/store.ts`. Nothing reaches Supabase.

### 3.4 Money

- Members pay the **gym** directly (cash, or the gym's own GCash/Maya QR code shown at payment). FitTap only records it. "FitTap records are not official receipts."
- Members who pay the gym by GCash/Maya: staff take a picture of the receipt or type the reference number (#43); only the owner can open the picture, and it is deleted after 90 days.
- Gyms pay **FitTap** (setup fee, monthly or yearly fee, card orders) by GCash/Maya with a reference number and a receipt picture. Today the admin records gym payments by hand (Admin > gym > Billing); paying inside the website is #33 (Wave 3).
- Default prices (guesses, not checked with owners, #1): setup ₱1,500, monthly ₱1,500, 10% off for a year.

## 4. Accounts and services

### 4.1 The services

| Service | What it does for FitTap | Where its settings are | Plan |
|---|---|---|---|
| GitHub | Stores the code (`Duggyparin/Fit-Tap`, **public**). A push to `main` updates the website | github.com > the repo > Settings | Free |
| Vercel | Hosts the website; every branch push makes a private preview | vercel.com > project `fit-tap` > Settings (Environment Variables, Deployment Protection) | Hobby (free, non-commercial only) |
| Supabase | Database, Google login, picture storage, Edge Functions, timers, Vault, Realtime | supabase.com/dashboard > project "Fit-Tap" | Free |
| Google Cloud | The "Continue with Google" login key (OAuth client) | console.cloud.google.com > Google Auth Platform | Free |
| Resend | Sends the admin's notification emails (tickets, chat) | resend.com, and FitTap Admin > Settings | Free |
| Sentry | Error reports from the website (errors only, scrubbed) | sentry.io > the project > Alerts, Client Keys | Free (USA) |
| Web push (VAPID keys) | Phone notifications. **Not set up yet** (M6) | Supabase secrets, a Database Webhook, Vercel | - |
| Wokwi | ESP32 simulator in the browser | wokwi.com | Free |
| Docker Desktop | Local copies of the database (backups, restore tests, rehearsals) | the PC | Free |

**Accounts.** The owner has four Google accounts in FitTap: the platform admin, the owner of Iron Public Town, a staff account in Iron Public Town, and the owner of TEST - FitTap. Their addresses are in Supabase > Authentication > Users; they are not written here. Login problems: the Google app is **not published** and still uses the OAuth client of another Google project of the owner (M5); logins work anyway.

### 4.2 The secrets (names only)

| Name | What it is | Where it is kept | How to make a new one |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Project address (public) | `.env.local`, Vercel env | Supabase > Project Settings > API |
| `VITE_SUPABASE_ANON_KEY` | Public "anon" key (safe in the browser because of RLS) | `.env.local`, Vercel env | Supabase > Project Settings > API keys |
| `VITE_SENTRY_DSN` | Where error reports go | `.env.local`, Vercel (Production + Preview) | Sentry > Project settings > Client Keys |
| `VITE_VAPID_PUBLIC_KEY` | Public push key (not set yet) | `.env.local`, Vercel | `npx web-push generate-vapid-keys` |
| `VITE_USE_SAMPLE_DATA` | `true` = sample data | `.env.local` or a PowerShell variable | - |
| `SUPABASE_SERVICE_ROLE_KEY` | Full database access | Given to Edge Functions by Supabase | Never copy it anywhere |
| `RESEND_API_KEY` | Sends email | Supabase > Edge Functions > Secrets | resend.com > API Keys |
| `EMAIL_FROM`, `SITE_URL` | Optional email sender and link address | Supabase secrets | defaults in `send-email` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Push keys (not set yet) | Supabase secrets | `npx web-push generate-vapid-keys`; keep the private key backed up |
| `PUSH_WEBHOOK_SECRET` | Header `x-push-secret` of the webhook (not set yet) | Supabase secrets **and** the webhook | Any long random text, in both places |
| `fittap_project_url`, `fittap_cron_secret` | Address and shared secret for timer calls (`x-cron-secret`) | Supabase Vault | The secret is made by the database (migration `20261214050000`) |
| Gym Wi-Fi passwords | Scanner networks | Supabase Vault (write-only) | Owners type them again |
| Google Client ID and secret | Login key | Supabase > Authentication > Providers > Google | Google Auth Platform > Clients |
| `SCANNER_TOKEN` | One per scanner | `secrets.h` on the PC, never in Git | Admin > Scanners > Register or Rotate token |
| `WIFI_SSID`, `WIFI_PASS`, `CHECKIN_URL` | Scanner Wi-Fi (1.4.0) and address | `secrets.h` | Edit `secrets.h` |
| Supabase CLI login | Lets `npx supabase` reach the project | The PC (`npx supabase login`) | `npx supabase login` again |

Copy `.env.example` to `.env.local` to start; it lists the variable names with comments.

## 5. Website

### 5.1 Technology and files

React 19.3, Vite, TypeScript, Tailwind CSS 4.3, React Router 7.18, `@supabase/supabase-js` 2.49, `@sentry/react` 11.29, `lucide-react` icons (versions from `package.json`). Every page is lazy-loaded in `src/App.tsx`; the admin area is a separate download. The sign-in page does not download the Supabase library until it is needed.

| Path | What it does |
|---|---|
| `src/App.tsx` | All routes (addresses) and who may open them (`AuthGate`, `RequireAdmin`, `RequireGym`, `RequireOwner`) |
| `src/pages/`, `src/pages/admin/` | One file per screen: 26 gym files, 15 admin files |
| `src/components/`, `src/layouts/` | Shared parts (Button, Field, Modal, ...); `AppShell` (gym frame), `AdminShell` (admin frame); `src/components/nav/navItems.ts` = menus |
| `src/lib/data.ts` | **All** gym data access: hooks (`useMembers`, ...) and actions (`registerMember`, ...), for live and sample mode |
| `src/lib/adminData.ts` | **All** admin data access |
| `src/lib/live.ts` | Supabase: login, loading, `save()`, pictures. `src/lib/supabase.ts` decides LIVE or sample |
| `src/lib/store.ts` | In-memory store (sample data or loaded rows) |
| `src/types.ts` | The TypeScript shape of every row the website uses (add a new column here) |
| `src/lib/errors.ts` | Database error word -> plain message. Add one for every new error word |
| `src/lib/privacy.ts` | Privacy notice text; `PRIVACY_VERSION = '2026-12-draft4'` (still a draft) |
| `src/lib/config.ts` | Public contact settings (`SUPPORT_EMAIL`, `FEEDBACK_URL`) |
| `src/lib/monitoring.ts`, `sentryClient.ts` | Error reports (only when `VITE_SENTRY_DSN` is set), scrubbed of names, phones, ids, tokens |
| `src/lib/photo.ts` | One picture reader for all 5 upload places (iPhone fallback, HEIC where possible, shrinks to JPEG) |
| `src/mock/` | Sample data |
| `public/sw.js` | Service worker for phone notifications |

### 5.2 Every screen

Phone bottom bar: Check-ins, Members, Renew, Walk-in, More. The More screen lists Cash closing, Reports, Plans, Scanners, Cards, Staff, Settings, Support and Log out. Staff do not see Reports, Staff and Settings. The admin can open any gym read-only with **View as gym (read-only)** on the admin gym page. On a phone, `/` shows Check-ins; on a computer it shows the Dashboard (`src/pages/HomePage.tsx` picks `DashboardPage.tsx` or `CheckinsPage.tsx`). `simulateTap`, `simulateRepeatTap` and `clearCheckins` work only in sample mode (`npm run dev`).

Counts (2026-12-22): **41 addresses** in `src/App.tsx` (40 open a page, `/contact` redirects to Support); **41 page files** (26 in `src/pages/`, 15 in `src/pages/admin/`). `DashboardPage` and `CheckinsPage` have no address of their own (`/` picks one), and `NotFoundPage` serves every unknown address in both areas.

| Address | File | Who can open it | Data functions (data.ts; admin = adminData.ts) |
|---|---|---|---|
| `/login` | `src/pages/LoginPage.tsx` | anyone (no login) | useSession |
| `/logout` | `src/pages/LogoutPage.tsx` | anyone (no login) | - |
| `/privacy` | `src/pages/PrivacyPage.tsx` | anyone (no login) | - |
| `/admin` | `src/pages/admin/AdminOverviewPage.tsx` | platform admin | useOverview (admin), useSupportCounts (admin) |
| `/admin/income` | `src/pages/admin/AdminIncomePage.tsx` | platform admin | sendAccessNotice (admin), useAdminGyms (admin), useIncome (admin) |
| `/admin/gyms` | `src/pages/admin/AdminGymsPage.tsx` | platform admin | addGym (admin), emailTaken (admin), sendAccessNotice (admin), useAdminGyms (admin) |
| `/admin/gyms/:id` | `src/pages/admin/AdminGymPage.tsx` | platform admin | exportGymData, useViewingGym, markGymLost (admin), reactivateGym (admin), recordGymPayment (admin), sendAccessNotice (admin), setBilling (admin), setFees (admin), setGymTest (admin), startViewAs (admin), suspendGym (admin), unmarkGymLost (admin), useAdminGym (admin) |
| `/admin/owners` | `src/pages/admin/AdminOwnersPage.tsx` | platform admin | emailTaken (admin), inviteOwner (admin), resendInvite (admin), useAdminGyms (admin), useOwners (admin) |
| `/admin/access` | `src/pages/admin/AdminAccessPage.tsx` | platform admin | approveAccess (admin), approveOwnerWithNewGym (admin), rejectAccess (admin), useAccessRequests (admin), useAdminGyms (admin) |
| `/admin/scanners` | `src/pages/admin/AdminScannersPage.tsx` | platform admin | moveScanner (admin), registerScanner (admin), revokeScanner (admin), rotateToken (admin), setGymDefaultScanner (admin), useAdminGyms (admin), useAdminScanners (admin) |
| `/admin/card-orders` | `src/pages/admin/AdminCardOrdersPage.tsx` | platform admin | useBatchCards, useBatchEvents, quoteCardOrder (admin), registerBatch (admin), setBatchStatus (admin), useAdminBatches (admin), useAdminGyms (admin), useUsedCards (admin) |
| `/admin/audit` | `src/pages/admin/AdminAuditPage.tsx` | platform admin | useAdminGyms (admin), useAuditLog (admin) |
| `/admin/support` | `src/pages/admin/AdminSupportPage.tsx` | platform admin | useSupportRefresh, useAdminGyms (admin), useConversations (admin) |
| `/admin/support/:gymId` | `src/pages/admin/AdminChatPage.tsx` | platform admin | useSupportRefresh, useViewingGym, adminMarkSupportRead (admin), adminSendSupportMessage (admin), useAdminChat (admin) |
| `/admin/tickets` | `src/pages/admin/AdminTicketsPage.tsx` | platform admin | useSupportRefresh, useAdminTickets (admin) |
| `/admin/tickets/:id` | `src/pages/admin/AdminTicketPage.tsx` | platform admin | useSupportRefresh, useViewingGym, adminCommentTicket (admin), adminMarkSpareSent (admin), adminSetTicketSeverity (admin), adminSetTicketStatus (admin), useAdminTicket (admin) |
| `/admin/settings` | `src/pages/admin/AdminSettingsPage.tsx` | platform admin | setQrCode, usePlatformContact, usePlatformPayment, useSettings, sendTestEmail (admin), setContactDetails (admin), setNotifyEmail (admin), setPaymentDetails (admin), setPlatformQr (admin), useEmailNotifications (admin) |
| `/admin/more` | `src/pages/admin/AdminMorePage.tsx` | platform admin | useSupportCounts (admin) |
| `/admin/*` | `src/pages/NotFoundPage.tsx` | platform admin | useViewingGym |
| `/` | `src/pages/HomePage.tsx` | owner, staff (admin: View as gym, read-only) | - |
| `/checkins` | `src/pages/CheckinsPage.tsx` | owner, staff (admin: View as gym, read-only) | addManualCheckin, allowRepeatTap, clearCheckins, simulateRepeatTap, simulateTap, useCheckinSummary, useGettingStarted, useGym, useIsOwner, useMember, useMembers, useScanners, useTodayCheckins, useViewingGym |
| `/members` | `src/pages/MembersPage.tsx` | owner, staff (admin: View as gym, read-only) | useMembers, useViewingGym |
| `/members/new` | `src/pages/RegisterMemberPage.tsx` | owner, staff (admin: View as gym, read-only) | registerMember, useGym, useIsOwner, useMembers, usePlans, usePrivacyContact, useSettings, useViewingGym |
| `/members/:id` | `src/pages/MemberProfilePage.tsx` | owner, staff (admin: View as gym, read-only) | addManualCheckin, anonymizeMember, freezableMembership, freezeMembership, recordReminder, setTextConsent, unfreezeMembership, useGym, useIsOwner, useLastReminder, useLatestPayment, useMember, useMembers, useTodayCheckins, useViewingGym |
| `/members/:id/link-card` | `src/pages/LinkCardPage.tsx` | owner, staff (admin: View as gym, read-only) | endLinkRequest, linkCardByNumber, linkCardByUid, markCardsLost, simulateLinkTap, startLinkRequest, useLinkRequest, useMember, useRecentUnknownTaps, useScanners, useViewingGym |
| `/renew` | `src/pages/RenewPage.tsx` | owner, staff (admin: View as gym, read-only) | renewMembership, useIsOwner, useMember, useMembers, usePlans, useSettings, useViewingGym |
| `/walk-in` | `src/pages/WalkInPage.tsx` | owner, staff (admin: View as gym, read-only) | addWalkIn, setWalkInPrice, useIsRealOwner, useSettings, useTodayWalkIns, useUserName; price line with Change price (owner); receipt picture (ReceiptCapture) and Picture marks (ProofButton) |
| `/closing` | `src/pages/CashClosingPage.tsx` | owner, staff (admin: View as gym, read-only) | closeCashDay, useCashDay, useIsOwner, useViewingGym; Every payment has a method filter and Picture / No picture marks |
| `/plans` | `src/pages/PlansPage.tsx` | owner, staff (admin: View as gym, read-only) | savePlan, setPlanActive, useIsOwner, usePlans |
| `/scanners` | `src/pages/ScannersPage.tsx` | owner, staff (admin: View as gym, read-only) | setDefaultScanner, useIsOwner, useOpenScannerTickets, useScanners, useViewingGym |
| `/scanners/wifi-setup` | `src/pages/WifiSetupPage.tsx` | owner, staff (admin: View as gym, read-only) | - |
| `/more` | `src/pages/MorePage.tsx` | owner, staff (admin: View as gym, read-only) | useCurrentUser, useGym, useIsOwner, useSupportChat, useTickets |
| `/card-orders` | `src/pages/CardOrdersPage.tsx` | owner, staff (admin: View as gym, read-only) | LOW_CARD_STOCK, cancelCardOrder, markCardsReceived, requestCards, sendCardPayment, useBatchCards, useBatchEvents, useCardBatches, useCardStock, useIsOwner, usePlatformPayment, useViewingGym |
| `/support` | `src/pages/SupportPage.tsx` | owner, staff (admin: View as gym, read-only) | markSupportRead, sendSupportMessage, usePlatformContact, useSupportChat, useSupportRefresh, useTickets, useViewingGym |
| `/support/tickets/new` | `src/pages/NewTicketPage.tsx` | owner, staff (admin: View as gym, read-only) | createTicket, scannerSnapshot, useScanners |
| `/support/tickets/:id` | `src/pages/TicketPage.tsx` | owner, staff (admin: View as gym, read-only) | commentTicket, ownerCloseTicket, useIsOwner, useSupportRefresh, useTicket, useViewingGym |
| `/contact` | `(redirect)` | owner, staff (admin: View as gym, read-only) | goes to /support?tab=contact |
| `/reports` | `src/pages/ReportsPage.tsx` | owner (admin: View as gym, read-only) | exportGymData, recordReminder, useGym, useIsOwner, useLastReminder, useMembers, usePeakHours, useRepeatTapReport, useReport, useViewingGym |
| `/staff` | `src/pages/StaffPage.tsx` | owner (admin: View as gym, read-only) | addStaff, cancelStaffInvite, setStaffActive, useIsOwner, useStaff, useStaffInvites, useViewingGym |
| `/settings` | `src/pages/SettingsPage.tsx` | owner (admin: View as gym, read-only) | MAX_WIFI_NETWORKS, forgetLocalNetwork, repeatTapSettings, saveRepeatTapSettings, saveSettings, saveTextTemplate, saveWifiNetworks, setQrCode, useGym, useGymActivity, useIsOwner, usePrivacyContact, useScanners, useSettings, useViewingGym, useWifiNetworks, wifiNetworkProblem |
| `/*` | `src/pages/NotFoundPage.tsx` | owner, staff (admin: View as gym, read-only) | useViewingGym |

### 5.3 Running the website without touching live data

With the keys in `.env.local`, `npm run dev` uses the **live** database. For safe work use sample data:

- One window only (nothing to undo): in PowerShell, in the project folder: `$env:VITE_USE_SAMPLE_DATA = 'true'; npm run dev`, then open the address it prints. Close that window when done.
- Or add the line `VITE_USE_SAMPLE_DATA=true` to `.env.local` and restart `npm run dev`; remove it to go back.
- Check: the sign-in page says "Demo version: opens the sample gym." (live says "New accounts wait for FitTap to approve them..."). In sample mode, "Continue with Google" opens the sample gym "Iron Republic Gym, CDO", and a bar at the top ("Testing as": Gym owner / Staff / Platform admin) switches roles.
- For database work, use a **local copy** (section 13.5), never live.

### 5.4 Website rules

- Data access only through `data.ts` and `adminData.ts`. Every action works in both modes: LIVE (through `save()`) and sample data (changes the store).
- Mobile first: many owners only have a phone, often an iPhone. Touch targets at least 44 px, a label on every field, works at 375 px wide.
- Pages are lazy-loaded in `App.tsx`.
- New error words get a message in `errors.ts`; saves use `useAction`.

### 5.5 The design (docs/design-spec.md) and how far the redesign is

Rule: a redesign changes how things look, **never what they do** (same addresses, buttons, data and wording). The look comes from `design/fittap-redesign/fittap-redesign-preview.html` (copy the look only, never its code or sample names). Summary of `docs/design-spec.md`:

- **Colors** are tokens in the `@theme` block of `src/index.css` (never a hex value in a component): `navy` #14213D (top bar, sidebar, headings), `primary` #2563EB (main buttons, active tab, links), `page` #F7F8FA, `card` white, `line` #E5E7EB, `ink` / `ink-muted`, and soft/text pairs for success (green), danger (red), warning (amber) and neutral.
- **Status badge:** always a color, a word and an icon (color is never the only signal); fully rounded, 12 px semibold. Words and icons stay in `src/lib/status.ts`; `Badge` only draws them.
- **Card:** white, 1 px `border-line`, 12 px corners; a list row is a card (44 px photo or initials, name and one grey line, the badge on the right); lists are separate cards 8-10 px apart.
- **Buttons:** at least 44 px high, 12 px corners; one primary per screen part; full width (48 px) for the last action of a phone form; busy = spinner.
- **Inputs:** 44 px+, a label above every field; filter chips, segmented choice (Cash / GCash / Maya), choice cards for plans. **Banner** for notices (icon, bold title, 1-2 lines).
- **Phone (below `lg`, designed at 390 px):** navy top bar (gym name, bell), page title 24 px bold navy, bottom tab bar with 5 tabs (Check-ins, Members, Renew, Walk-in, More). **Desktop:** navy sidebar 220-256 px, white top bar, lists may become tables.
- Spacing 4/8/12/16/24/32 px; text 14 px body, 24 px page titles; system font; contrast at least 4.5:1; works at 375 px.

**How far it is (2026-12-22):** step 1 only (commit `4bbfaa8`): the spec, the `Badge` and `Card` components, the **Check-ins** screen (each tap is a card with the result on the right) and the shared changes (badges, buttons, initials, navy phone top bar). Cash closing was built later with the new `Card` but was not checked against the spec. **Still in the old look:** Dashboard (desktop), Members, Member profile, Register member, Renew, Walk-in, Link card, More, Plans, Reports, Cash closing (check), Scanners, Set up scanner Wi-Fi, Card orders, Staff, Settings, Support (chat, contact, tickets), New ticket, Ticket, Login, Privacy, Not found, and the 15 admin screens. Task A15 in 12.1 applies the design one screen at a time.

## 6. Database

### 6.0 How the database protects the data

- **RLS on every table.** Policies let a signed-in owner or staff member read only their own gym's rows (`my_gym_id()`), and the admin everything (`is_platform_admin()`). Logged-out visitors (`anon`) can read nothing.
- **No direct writes from the browser.** The website has `select` only. Every change is a function: `security definer`, `set search_path = ''`, a role check at the start (`require_admin()`, `require_gym_writer(array['owner'])`, `require_gym_writer(array['owner','staff'])`; writers are refused while the gym is suspended, `require_gym_reader` also works then), then the change and an audit log row, all in one transaction. Each function ends with `revoke all ... from public, anon` and `grant execute ... to authenticated` (or only `service_role` for internal ones).
- **Grants pattern.** At the end of a migration with a new table: `alter table ... enable row level security;` then `revoke all on public.<table> from anon, authenticated;` then `grant select on public.<table> to authenticated;` if the website reads it. `public.scanner` has column grants only, so `token_hash` stays hidden.
- **Dates** are compared in Asia/Manila (`public.manila_today()`).
- **Vault** holds the timer secret, the project address and the gym Wi-Fi passwords.
- **The rules check** `supabase/tests/rules_check.sql` (390 checks) proves the rules: one gym cannot see another gym's data, roles are refused where they must be, the website's column list is granted. It ends in a red error on purpose (that undoes its test data); the first line must say `0 of 390 failed`. Run it on a local copy and on live after every migration (section 13.6).

### 6.0.1 How to add a column safely (step by step)

1. **New migration file** in `supabase/migrations/`, numbered after the newest live one (`20261223100000`), for example `20261224000000_member_birthday.sql`. Never edit an old migration.
2. In it: `alter table public.member add column if not exists birthday date;` (with a `check` if values are limited). For `public.scanner` also add `grant select (new_column) on public.scanner to authenticated;` **or the website stops loading**.
3. If the website saves the column: change the database function that writes it (`create or replace function ...` with the same security lines, the role check and the audit log), then the `revoke`/`grant` lines for it. Never let the browser write the table.
4. Website: add the column to `src/types.ts`, to the select list in `src/lib/live.ts`, to the action in `src/lib/data.ts` (live and sample), to the sample data in `src/mock/`, and a message in `src/lib/errors.ts` for any new error word.
5. Add checks to `supabase/tests/rules_check.sql` (who may read and write it). Each check is one `insert into fittap_test.results values ('<what it proves>', <true or false>, ...)`; copy a check near the end of the file. The total is counted by the file itself (the last block prints `X of Y failed`), so there is no number to update in the file; update the total in the docs (today 232).
6. Test on a **local copy**: fresh backup, `restore-test.ps1 -KeepRunning`, apply the migration there, run the rules check there (section 13.5). Run `npx tsc -b`, `npm run lint`, `npm run build`.
7. With the owner's OK: backup, `npx supabase db push --remote --dry-run` (must list only your file), `npx supabase db push --remote`, then the rules check on live.
8. Deploy the website after the database (merge to `main`). The live website must keep working with the new database in between.
9. If a pushed migration is wrong: there are no "down" migrations. Do not edit or delete the file. Write a **new** migration that reverses it (for example `alter table ... drop column if exists ...`), test it on a local copy the same way, and push it with the owner's OK. Restoring a backup is the last resort: it loses everything since the backup, and the backup lacks the storage rules, timers and webhook (section 14).

### 6.1 Tables

35 tables in `public`, all with RLS on. Notation: `col type`, **PK** = primary key, → = refers to that table, ? = may be empty, (since …) = added by a later migration. "Values" lists the allowed words of a column. "Website" says what the browser may do directly (everything else goes through functions).

**access_request**: A Google sign-in waiting for the admin to approve it (and for which gym). _(20261210010000)_

- Columns: `user_id uuid` **PK** → auth.users, `email text`, `display_name text`, `status text`, `requested_at timestamptz`, `decided_at timestamptz`?, `decided_by uuid` → app_user?.
- Values: status = pending / approved / rejected.
- Website: select. Policies: access_request_read (select).

**app_user**: One row per login: role (platform_admin, owner, staff), gym, name, active. Making a platform admin is a manual database step. _(20261126000000)_

- Columns: `user_id uuid` **PK** → auth.users, `gym_id uuid` → gym?, `role text`, `display_name text`, `email text`, `is_active boolean`, `invited_at timestamptz`?, `accepted_at timestamptz`?.
- Values: role = owner / staff / platform_admin.
- Website: select. Policies: app_user_read (select).

**audit_log**: Admin actions. Append only (a trigger refuses changes). _(20261126000000)_

- Columns: `audit_id uuid` **PK**, `actor_user_id uuid`?, `action text`, `gym_id uuid` → gym?, `detail text`, `created_at timestamptz`.
- Website: select. Policies: audit_log_read (select).

**card_batch**: A card order of a gym, or a batch of stock cards: status, quote, payment, logo. _(20261126000000)_

- Columns: `batch_id uuid` **PK**, `gym_id uuid` → gym, `quantity integer`, `chip_type text`, `design_url text`?, `price_centavos integer`, `status text`, `ordered_at timestamptz`, `kind text` (since 20261210050000), `notes text`, `logo_path text`?, `requested_by uuid` → app_user?, `quote_note text`, `payment_method text`?, `payment_reference text`?, `payment_sent_at timestamptz`?, `payment_proof_path text`? (since 20261210060000).
- Values: kind = plain / branded; payment_method = cash / gcash / maya / other; status = requested / quoted / payment_sent / paid / ordered / printing / shipped / received / cancelled.
- Unique: batch_id+gym_id.
- Website: select. Policies: card_batch_read (select).

**card_batch_event**: The timeline of a card order. _(20261210050000)_

- Columns: `event_id uuid` **PK**, `batch_id uuid` → card_batch, `gym_id uuid` → gym, `status text`, `note text`, `actor uuid` → app_user?, `created_at timestamptz`.
- Website: select. Policies: card_batch_event_read (select).

**cash_closing**: One cash count per gym per Manila day (a recount replaces it). _(20261223030000)_

- Columns: `closing_id uuid` **PK**, `gym_id uuid` → gym, `day date`, `expected_cash_centavos integer`, `counted_cash_centavos integer`, `note text`, `closed_by uuid` → app_user?, `closed_at timestamptz`.
- Unique: gym_id+day.
- Website: select. Policies: cash_closing_read (select).

**checkin**: Every card tap and manual check-in: result, source (online/manual), repeat-tap details. _(20261126000000)_

- Columns: `checkin_id uuid` **PK**, `gym_id uuid` → gym, `member_id uuid`?, `scanner_id uuid` → scanner?, `card_uid text`?, `result text`, `source text`, `scanned_at timestamptz`, `synced_at timestamptz`, `repeat_minutes integer`? (since 20261223000000), `allowed_by uuid` → app_user?, `override_of uuid` → checkin?.
- Values: result = allowed / expired / frozen / unknown / disabled / repeat; source = online / offline / manual.
- Website: select. Policies: checkin_read (select).

**email_outbox**: Emails waiting for send-email (always to the admin). _(20261214030000)_

- Columns: `email_id bigint` **PK**, `kind text`, `gym_id uuid` → gym?, `ticket_id uuid` → support_ticket?, `message_count integer`, `last_event_at timestamptz`, `subject text`, `body_text text`, `link text`, `send_after timestamptz`, `status text`, `attempts integer`, `last_error text`?, `provider_id text`?, `created_at timestamptz`, `sent_at timestamptz`?.
- Values: kind = ticket_new / ticket_owner_update / chat_digest / cap_notice / test; status = pending / sending / sent / failed / skipped.
- Website: select. Policies: email_outbox_admin_read (select).

**gym**: One row per gym: name, slug, status (trial/active/suspended), billing and due date, settings, test flag. _(20261126000000)_

- Columns: `gym_id uuid` **PK**, `gym_name text`, `slug text`, `logo_url text`?, `brand_color text`?, `timezone text`, `status text`, `city text`, `monthly_fee_centavos integer`, `next_due_date date`?, `billing_cycle text`, `annual_discount_percent integer`, `setup_fee_centavos integer`, `setup_fee_paid_at timestamptz`?, `privacy_contact_name text`?, `privacy_contact_detail text`?, `walk_in_default_centavos integer` (owner: Settings or Walk-in > Change price), `expiring_days integer`, `qr_gcash_path text`?, `qr_maya_path text`?, `next_member_number integer`, `created_at timestamptz`, `wifi_version integer` (since 20261214000000), `repeat_tap_mode text` (since 20261223000000), `repeat_tap_minutes integer`, `text_template text`? (since 20261223010000), `is_test boolean` (since 20261223070000).
- Values: billing_cycle = monthly / annual; repeat_tap_mode = off / flag / block; status = trial / active / suspended.
- Unique: slug.
- Website: select. Policies: gym_read (select).

**gym_access_notice**: "Access ending soon" notices the admin sent. _(20261222000000)_

- Columns: `notice_id uuid` **PK**, `gym_id uuid` → gym, `end_date date`, `days_left integer`, `title text`, `body text`, `sent_day date`, `sent_by uuid` → app_user?, `sent_at timestamptz`.
- Unique: gym_id+sent_day.
- Website: select. Policies: gym_access_notice_read (select).

**gym_audit_log**: Owner and staff actions per gym. Append only. Never personal details of a removed member. _(20261126000000)_

- Columns: `gym_audit_id uuid` **PK**, `gym_id uuid` → gym, `actor_user_id uuid`?, `action text`, `detail text`, `created_at timestamptz`.
- Website: select. Policies: gym_audit_log_read (select).

**gym_loss**: Admin-only record of a gym that stopped using FitTap. _(20261223040000)_

- Columns: `gym_id uuid` **PK** → gym, `left_on date`, `reason text`, `marked_by uuid` → app_user?, `marked_at timestamptz`.
- Website: select. Policies: gym_loss_read (select).

**gym_payment**: What gyms pay FitTap (subscription, setup fee). _(20261126000000)_

- Columns: `gym_payment_id uuid` **PK**, `gym_id uuid` → gym, `kind text`, `amount_centavos integer`, `method text`, `reference_no text`?, `paid_at timestamptz`, `covers_due_date date`?, `recorded_by uuid` → app_user?.
- Values: kind = subscription / setup; method = cash / gcash / maya / other.
- Website: select. Policies: gym_payment_read (select).

**gym_wifi_network**: The scanner Wi-Fi networks of a gym (name and order, max 3), with a version number. _(20261214000000)_

- Columns: `network_id uuid` **PK**, `gym_id uuid` → gym, `position smallint`, `ssid text`, `has_password boolean`, `updated_at timestamptz`, `updated_by uuid` → app_user?.
- Unique: gym_id+position; gym_id+ssid.
- Website: select. Policies: gym_wifi_network_read (select).

**gym_wifi_secret**: Links a Wi-Fi network to its password in Vault. Write-only: nobody can read the password back. _(20261214000000)_

- Columns: `network_id uuid` **PK** → gym_wifi_network, `secret_id uuid`.
- Website: nothing. Policies: none (only functions use it).

**link_request**: A "tap a card to link it" request waiting for the next tap. _(20261126000000)_

- Columns: `request_id uuid` **PK**, `gym_id uuid`, `scanner_id uuid` → scanner, `member_id uuid`, `requested_by uuid` → app_user?, `status text`, `result text`?, `card_uid text`?, `expires_at timestamptz`, `created_at timestamptz`.
- Values: result = linked / already_linked / other_gym / blocked; status = pending / done / expired / cancelled.
- Website: select. Policies: link_request_read (select).

**member**: Gym members: number, name, phone, email, photo, privacy consent, text consent. _(20261126000000)_

- Columns: `member_id uuid` **PK**, `gym_id uuid` → gym, `member_number integer`, `full_name text`, `phone text`?, `email text`?, `photo_url text`?, `consent_at timestamptz`, `consent_version text`, `status text`, `anonymized_at timestamptz`?, `created_at timestamptz`, `text_consent_at timestamptz`? (since 20261223010000).
- Values: status = active / archived.
- Unique: member_id+gym_id; gym_id+member_number.
- Website: select. Policies: member_read (select).

**membership**: One paid period of a member: plan, start and end date, status (active/frozen/cancelled), freeze details. _(20261126000000)_

- Columns: `membership_id uuid` **PK**, `gym_id uuid`, `member_id uuid`, `plan_id uuid`, `start_date date`, `end_date date`, `status text`, `frozen_on date`?, `frozen_at timestamptz`?, `frozen_reason text`?, `frozen_by uuid` → app_user?, `created_by uuid` → app_user?, `created_at timestamptz`.
- Values: status = active / frozen / cancelled.
- Unique: membership_id+gym_id.
- Website: select. Policies: membership_read (select).

**nfc_card**: Cards: factory UID (unique everywhere), printed number (unique per gym), member, status. _(20261126000000)_

- Columns: `card_id uuid` **PK**, `gym_id uuid` → gym, `member_id uuid`?, `batch_id uuid`?, `card_uid text`, `card_number text`?, `status text`, `assigned_at timestamptz`?.
- Values: status = stock / active / lost / disabled.
- Unique: card_uid; gym_id+card_number.
- Website: select. Policies: nfc_card_read (select).

**notification**: The bell: one row per notice per login. _(20261210030000)_

- Columns: `notification_id uuid` **PK**, `user_id uuid` → auth.users, `kind text`, `title text`, `body text`, `link text`?, `created_at timestamptz`, `read_at timestamptz`?, `dedupe_key text`?.
- Website: select. Policies: notification_read (select).

**notify_setting**: The admin's email settings. _(20261214030000)_

- Columns: `id boolean` **PK**, `notify_email text`, `notify_paused boolean`, `updated_at timestamptz`.
- Website: select. Policies: notify_setting_admin_read (select).

**payment**: Payments for memberships: amount, method, reference number, who recorded it. _(20261126000000)_

- Columns: `payment_id uuid` **PK**, `gym_id uuid`, `membership_id uuid`, `amount_centavos integer`, `method text`, `reference_no text`?, `proof_path text`? (receipt picture, since 20261226000000), `proof_deleted_at timestamptz`?, `paid_at timestamptz`, `recorded_by uuid` → app_user?.
- Rule (since 20261226000000): GCash/Maya need a reference number or a receipt picture (or a picture deleted after 90 days).
- Values: method = cash / gcash / maya / other.
- Website: select. Policies: payment_read (select).

**plan**: A gym's membership plans: name, days, price, active. _(20261126000000)_

- Columns: `plan_id uuid` **PK**, `gym_id uuid` → gym, `plan_name text`, `duration_days integer`, `price_centavos integer`, `is_active boolean`, `created_at timestamptz`.
- Unique: plan_id+gym_id.
- Website: select. Policies: plan_read (select).

**platform_setting**: FitTap's own settings: GCash/Maya details and QR codes, contact details. _(20261210060000)_

- Columns: `id boolean` **PK**, `gcash_name text`, `gcash_number text`, `maya_name text`, `maya_number text`, `updated_at timestamptz`, `updated_by uuid` → app_user?, `contact_phone text` (since 20261210080000), `contact_email text`, `facebook_url text`, `instagram_url text`, `tiktok_url text`, `qr_gcash_path text`? (since 20261223020000), `qr_maya_path text`?.
- Website: select. Policies: platform_setting_read (select).

**push_subscription**: Phone notification subscriptions (one per device). _(20261210040000)_

- Columns: `subscription_id uuid` **PK**, `user_id uuid` → auth.users, `endpoint text`, `p256dh text`, `auth text`, `user_agent text`, `created_at timestamptz`.
- Unique: endpoint.
- Website: select of 5 columns only (column grant; the token hash stays hidden). Policies: push_subscription_read (select).

**renewal_reminder**: Each "Text" tap: who texted which member, when. The text itself is never saved. _(20261210040000)_

- Columns: `reminder_id uuid` **PK**, `gym_id uuid` → gym, `member_id uuid`, `membership_end date`?, `sent_by uuid` → app_user?, `sent_at timestamptz`.
- Website: select. Policies: renewal_reminder_read (select).

**scanner**: Scanners: gym, name, token hash, firmware, last seen, Wi-Fi status, memory, default flag. _(20261126000000)_

- Columns: `scanner_id uuid` **PK**, `gym_id uuid` → gym?, `scanner_name text`, `token_hash text`?, `firmware_version text`?, `last_seen_at timestamptz`?, `status text`, `hardware_status text`, `is_default boolean`, `created_at timestamptz`, `wifi_version_applied integer`? (since 20261214000000), `wifi_ssid text`?, `wifi_rssi integer`?, `local_ssid text`?, `forget_local boolean`, `heap_min integer`?, `uptime_s bigint`?.
- Values: hardware_status = in_stock / at_gym / in_repair; status = active / disabled.
- Unique: token_hash.
- Website: select of 16 columns only (column grant; the token hash stays hidden). Policies: scanner_read (select).

**scanner_alert**: Internal: which scanner silences already raised an alert. _(20261210040000)_

- Columns: `scanner_id uuid` **PK** → scanner, `last_seen_at timestamptz` **PK**, `created_at timestamptz`.
- Website: nothing. Policies: none (only functions use it).

**staff_invite**: The owner's pending staff invites (name and Google email). _(20261210020000)_

- Columns: `invite_id uuid` **PK**, `gym_id uuid` → gym, `email text`, `display_name text`, `invited_by uuid` → app_user?, `created_at timestamptz`, `used_at timestamptz`?, `used_by uuid` → auth.users?.
- Website: select. Policies: staff_invite_read (select).

**storage_cleanup**: Internal: picture files waiting to be deleted by storage-cleanup. _(20261210070000)_

- Columns: `cleanup_id bigint` **PK**, `bucket text`, `path text`, `reason text`, `attempts integer`, `last_error text`?, `created_at timestamptz`.
- Unique: bucket+path.
- Website: nothing. Policies: none (only functions use it).

**support_conversation**: One support chat per gym, with unread markers. _(20261214040000)_

- Columns: `gym_id uuid` **PK** → gym, `created_at timestamptz`, `last_message_at timestamptz`, `last_message_preview text`, `gym_read_at timestamptz`?, `admin_read_at timestamptz`?.
- Website: select. Policies: support_conversation_read (select).

**support_message**: Chat messages, with optional photos. _(20261214040000)_

- Columns: `message_id uuid` **PK**, `gym_id uuid` → support_conversation, `sender_id uuid` → app_user?, `sender_role text`, `body text`, `attachment_paths text[]`, `created_at timestamptz`.
- Values: sender_role = gym / admin.
- Website: select. Policies: support_message_read (select).

**support_ticket**: Repair tickets: number, category, severity, status, scanner snapshot. _(20261214020000)_

- Columns: `ticket_id uuid` **PK**, `ticket_number integer`, `gym_id uuid` → gym, `created_by uuid` → app_user?, `category text`, `severity text`, `title text`, `description text`, `status text`, `scanner_id uuid` → scanner?, `scanner_snapshot jsonb`?, `attachment_paths text[]`, `spare_sent_at timestamptz`?, `outage_since timestamptz`?, `back_online_at timestamptz`?, `resolved_at timestamptz`?, `created_at timestamptz`, `updated_at timestamptz`, `closed_at timestamptz`?.
- Values: category = scanner_not_working / scanner_offline / card_linking / website / billing / other; severity = critical / high / medium / low; status = open / in_progress / waiting_owner / resolved / closed.
- Unique: ticket_number+gym_id.
- Website: select. Policies: support_ticket_read (select).

**ticket_event**: The timeline of a ticket. _(20261214020000)_

- Columns: `event_id uuid` **PK**, `ticket_id uuid` → support_ticket, `gym_id uuid` → gym, `actor_id uuid` → app_user?, `actor_role text`, `kind text`, `from_value text`?, `to_value text`?, `body text`, `attachment_paths text[]`, `created_at timestamptz`.
- Values: actor_role = gym / admin / system; kind = created / comment / status / severity / spare_sent / back_online.
- Website: select. Policies: ticket_event_read (select).

**walk_in**: Day passes: guest name, amount, method. _(20261126000000)_

- Columns: `walkin_id uuid` **PK**, `gym_id uuid` → gym, `guest_name text`?, `amount_centavos integer`, `method text`, `reference_no text`?, `proof_path text`?, `proof_deleted_at timestamptz`? (both since 20261226000000, same rule as payment), `visited_at timestamptz`, `recorded_by uuid` → app_user?.
- Values: method = cash / gcash / maya / other.
- Website: select. Policies: walk_in_read (select).

### 6.2 Database functions

146 functions in `public` (127 are `security definer` with `search_path = ''`; 90 may be called by signed-in users, the others only by the server). "Who" comes from the role check inside the function (`require_admin()`, `require_gym_writer(...)`, `require_gym_reader(...)`) and from the EXECUTE grants. Owner/staff writes are refused while the gym is suspended unless it says "also when suspended". "What" is the comment above the function in its newest migration.

| Function (inputs) | Who may call it | What it does | Newest migration |
|---|---|---|---|
| `accept_invite()` | any signed-in user (checks inside) | Called by the website after an invited user sets their password. | 20261210 000000 |
| `add_support_message(gym_id uuid, sender uuid, role text, body text, paths text[])` | internal only (other functions, timers, Edge Functions) | Saves a message. Returns true when the other side had nothing unread before it (= ring their bell). | 20261214 040000 |
| `add_ticket_event(ticket support_ticket, actor uuid, role text, kind text, from text, to text, body text, paths text[])` | internal only (other functions, timers, Edge Functions) | Internal: adds one event (comment, status or severity change, photos) to a ticket timeline. | 20261214 020000 |
| `admin_add_gym(name text, city text, monthly_centavos integer, setup_centavos integer, billing_cycle text, discount_percent integer)` | admin | Adds a gym (name, city, monthly fee, setup fee, billing cycle, discount). Audit log. | 20261126 000000 |
| `admin_add_owner(user_id uuid, gym_id uuid, name text, email text)` | admin | Saves an invited owner's account row and logs the invite (platform admin only). | 20261210 000000 |
| `admin_approve_access(user_id uuid, gym_id uuid, role text, name text)` | admin | Approves a request: the person becomes owner or staff of one gym. | 20261210 010000 |
| `admin_comment_ticket(ticket_id uuid, body text, attachment_paths text[])` | admin | Admin comment on a ticket, optional photos. | 20261214 020000 |
| `admin_income_summary()` | admin | All numbers of Admin > Income (expected, collected, overdue, lost, by status, 6 months). Test gyms left out. | 20261223 070000 |
| `admin_log_view_as(gym_id uuid)` | admin | "View as gym" is read-only, but every opening is logged (platform admin only). | 20261210 000000 |
| `admin_mark_gym_lost(gym_id uuid, left_on date, reason text)` | admin | Marks a gym as lost (date + reason, admin-only table gym_loss). Audit log. | 20261223 040000 |
| `admin_mark_spare_sent(ticket_id uuid, note text)` | admin | Records that a spare scanner was sent for a ticket. | 20261214 020000 |
| `admin_mark_support_read(gym_id uuid)` | admin | Marks a gym's chat as read by the admin. | 20261214 040000 |
| `admin_move_scanner(scanner_id uuid, gym_id uuid, hardware_status text)` | admin | Returns {"gym_id", "hardware_status", "is_default"} after the move. | 20261224 000000 |
| `admin_note_invite_resent(user_id uuid)` | admin | Records that an invite was sent again (platform admin only). | 20261210 000000 |
| `admin_quote_card_order(batch_id uuid, price_centavos integer, note text)` | admin | Sets the price quote of a card order. | 20261210 050000 |
| `admin_reactivate_gym(gym_id uuid)` | admin | Lifts a suspension: the gym is active again. Audit log. | 20261126 000000 |
| `admin_record_gym_payment(gym_id uuid, kind text, amount_centavos integer, method text, reference_no text)` | admin | A subscription payment moves the due date one billing cycle on; a trial gym's first one starts its subscription today. The setup fee changes neither. Paying never lifts a suspension. | 20261126 000000 |
| `admin_register_batch(gym_id uuid, batch_id uuid, cards jsonb)` | admin | Saves cards as stock for a gym, into an existing order (p_batch_id) or a new one. p_cards: [{"uid": "04A1B2C3D4E5F6", "number": "IR-0101"}, ...]. All or nothing: one bad or duplicate card stops the whole batch. | 20261126 000000 |
| `admin_register_scanner(gym_id uuid, name text)` | admin | Returns {"scanner_id", "token"}. The token is shown once and never stored. | 20261224 000000 |
| `admin_reject_access(user_id uuid)` | admin | Declines a request. The person keeps seeing "not approved". | 20261210 010000 |
| `admin_revoke_scanner(scanner_id uuid)` | admin | Disables a scanner and drops its token. If it was the default, another working scanner of the gym takes over. | 20261126 000000 |
| `admin_rotate_token(scanner_id uuid)` | admin | The old token stops working at once. Returns the new token, shown once. | 20261126 000000 |
| `admin_send_access_notice(gym_id uuid)` | admin (checked inside) | Sends the "access ending soon" notice to the owners (once per gym per Manila day). Refuses test gyms (test_gym) and gyms without an end date. | 20261223 070000 |
| `admin_send_support_message(gym_id uuid, body text, attachment_paths text[])` | admin | Admin chat message to a gym. | 20261214 040000 |
| `admin_send_test_email()` | admin | Queues a test email to the admin's own address. | 20261214 030000 |
| `admin_set_batch_status(batch_id uuid, status text)` | admin | Replaces the version in 20261126000000: more statuses, the timeline and a notification for the gym. | 20261210 050000 |
| `admin_set_billing(gym_id uuid, cycle text, discount_percent integer)` | admin | The new cycle and discount apply to the next payment; the due date stays. | 20261126 000000 |
| `admin_set_contact_details(phone text, email text, facebook text, instagram text, tiktok text)` | admin | Empty = not shown. Links must be https:// pages of that network. | 20261210 080000 |
| `admin_set_default_scanner(scanner_id uuid)` | admin | Sets a gym's default scanner. | 20261126 000000 |
| `admin_set_fees(gym_id uuid, monthly_centavos integer, setup_centavos integer)` | admin | The admin changes a gym's monthly fee (from the next payment) and its setup fee (only until it is paid). Both above zero; audit log. | 20261225 000000 |
| `admin_set_gym_test(gym_id uuid, is_test boolean)` | admin | Marks or unmarks a test gym (counted nowhere). Audit log. | 20261223 070000 |
| `admin_set_notify_email(email text, paused boolean)` | admin | Saves the admin's notification email address and choices. | 20261214 030000 |
| `admin_set_payment_details(gcash_name text, gcash_number text, maya_name text, maya_number text)` | admin | Same as 20261210060000, but it also creates the settings row if it is missing (for example after restoring a backup made before that migration), instead of saving nothing. | 20261210 080000 |
| `admin_set_platform_qr(method text, path text)` | admin | Same rules as set_qr_code() for gyms: GCash or Maya, a path in the right folder (null = remove), every change logged. | 20261223 020000 |
| `admin_set_ticket_severity(ticket_id uuid, severity text)` | admin | Changes a ticket's severity. | 20261214 020000 |
| `admin_set_ticket_status(ticket_id uuid, status text, note text)` | admin | Any status; reopening a closed ticket is allowed. | 20261214 020000 |
| `admin_suspend_gym(gym_id uuid)` | admin | Pause by hand, only from the stop date on (`gym_stop_date`). The scanner then refuses taps (reason `paused`); owner and staff can read but not write. | 20261227 000000 |
| `admin_ticket(ticket_id uuid)` | internal only (other functions, timers, Edge Functions) | Internal: loads and locks one ticket (ticket_not_found). | 20261214 020000 |
| `admin_unmark_gym_lost(gym_id uuid)` | admin | "Back as a customer": removes the gym_loss row. Audit log. | 20261223 040000 |
| `allow_repeat_tap(checkin_id uuid)` | owner, staff | Checks the member in after a tap was refused in Block mode, and records who allowed it. Only today's refused taps, once each, and only while the membership is still valid. | 20261223 000000 |
| `anonymize_expired()` | internal only (other functions, timers, Edge Functions) | Scheduled (pg_cron): personal details are removed 1 year after the last membership ends (or after registration, if there was no membership). | 20261126 000000 |
| `anonymize_member(member_id uuid)` | owner | Owner removes a member's personal details: the name becomes "Former member #N", the photo file is queued for deletion; payments and check-ins stay. | 20261126 000000 |
| `anonymize_member_row(member_id uuid, actor uuid, note text)` | internal only (other functions, timers, Edge Functions) | Same as 20261126000000, plus: the photo file goes on the cleanup list. | 20261210 070000 |
| `can_write_gym_files(folder text, roles text[])` | any signed-in user (checks inside) | For storage policies: may the caller write files in this gym's folder? | 20261126 000000 |
| `cancel_link_request(request_id uuid)` | owner, staff | Cancels a waiting "tap a card to link" request. | 20261126 000000 |
| `card_batch_step(batch card_batch, status text, note text, actor uuid)` | internal only (other functions, timers, Edge Functions) | Internal: moves a card order to a new status and writes its timeline. | 20261210 050000 |
| `card_status_label(status text)` | internal only (other functions, timers, Edge Functions) | Internal: the display word of a card-order status. | 20261210 050000 |
| `cash_day_report(day date, gym_id uuid)` | any signed-in user (checks inside) | Cash closing numbers for one Manila day: by method, type and staff, expected cash, payments added after closing. Staff: today and their own payments. Each item says has_proof / proof_deleted; only the gym's own owner gets proof_path. | 20261226 000000 |
| `cash_report_scope(day date, gym_id uuid)` | internal only (other functions, timers, Edge Functions) | Returns the gym to report on and whether the caller sees everything (owner/admin) or only their own payments today (staff). | 20261223 030000 |
| `check_cron_secret(secret text)` | internal only (other functions, timers, Edge Functions) | For the Edge Functions (service role only). Compares hashes, so the time it takes says nothing about the secret. | 20261214 050000 |
| `check_scanners_offline()` | internal only (other functions, timers, Edge Functions) | Timer: notifies when a scanner at a gym (firmware 1.4 or newer) has been silent for over 30 minutes, once per silence. | 20261210 040000 |
| `check_support_paths(gym_id uuid, paths text[])` | internal only (other functions, timers, Edge Functions) | Photo paths must be in the gym's folder, at most 3. | 20261214 020000 |
| `claim_due_emails(limit integer)` | internal only (other functions, timers, Edge Functions) | Takes up to p_limit due emails (marked "sending") with the address to use. | 20261214 030000 |
| `clear_text_consent()` | trigger only | Anonymizing a member also removes the consent (the number is gone anyway). | 20261223 010000 |
| `close_cash_day(day date, counted_centavos integer, note text)` | owner, staff | Staff close today only; the owner may also close an earlier day. The expected cash is worked out here, never sent by the browser. | 20261223 100000 |
| `comment_ticket(ticket_id uuid, body text, attachment_paths text[])` | owner, staff (also when suspended) | A gym comment. Answering a ticket that waits for the gym, or one marked resolved, opens it again. | 20261214 020000 |
| `create_ticket(category text, severity text, title text, description text, scanner_id uuid, attachment_paths text[])` | owner, staff (also when suspended) | Owner or staff opens a repair ticket (category, text, photos, scanner snapshot). Queues an email to the admin. | 20261214 020000 |
| `cron_secret()` | internal only (other functions, timers, Edge Functions) | The secret; made the first time (also after restoring into a new project, because backups do not include Vault). | 20261214 050000 |
| `daily_notifications()` | internal only (other functions, timers, Edge Functions) | Timer, 8 AM Manila: bell notices for memberships ending soon and FitTap payments due soon. | 20261210 030000 |
| `days_left_text(days integer)` | internal only (other functions, timers, Edge Functions) | "8 days left", "1 day left", "ends today", "ended 3 days ago" (the same words as daysLeftText() in src/lib/platform.ts) | 20261222 000000 |
| `delete_push_subscription(endpoint text)` | any signed-in user (checks inside) | Turns notifications off for this browser. | 20261210 040000 |
| `email_gym_line(gym_id uuid)` | internal only (other functions, timers, Edge Functions) | Internal: the "Gym: ... / Owner: ..." line in emails. | 20261214 030000 |
| `email_on_ticket()` | trigger only | New ticket: email at once. | 20261214 030000 |
| `email_on_ticket_event()` | trigger only | A gym reply, or the owner closing: email at once. (Admin and automatic events never email.) | 20261214 030000 |
| `export_gym_data(kind text, from date, to date, gym_id uuid)` | owner (also when suspended) | One CSV export (payments, check-ins or members) for a date range. Logged. Never photos, chip UIDs or anonymized members. | 20261223 100000 |
| `finish_email(email_id bigint, ok boolean, provider_id text, error text, retry boolean)` | internal only (other functions, timers, Edge Functions) | The Edge Function reports each result. Retries after 1, 5, 15, 60 minutes. | 20261214 030000 |
| `freeze_membership(membership_id uuid, reason text)` | owner, staff | Freezing pauses a running membership (roadmap #15). | 20261126 000000 |
| `gym_cycle_price(gym gym)` | internal only (other functions, timers, Edge Functions) | The price of one billing cycle (same as cyclePrice() in the website). | 20261223 040000 |
| `gym_missed_cycles(gym gym, today date)` | internal only (other functions, timers, Edge Functions) | How many billing cycles are unpaid: the due date and every cycle after it that has started before today (a gym due today is not late yet). | 20261223 040000 |
| `gym_report(from date, to date, gym_id uuid)` | owner (also when suspended) | Reports totals for a date range (income by method and type, check-ins), worked out in the database. | 20261223 080000 |
| `gym_stats()` | any signed-in user (checks inside) | Admin numbers per gym: members, active members, check-ins today, last check-in. | 20261223 080000 |
| `insert_ticket(gym_id uuid, created_by uuid, category text, severity text, title text, description text, scanner scanner, paths text[], outage_since timestamptz)` | internal only (other functions, timers, Edge Functions) | Creates a ticket (gym or automatic) and tells the admin (bell). | 20261214 020000 |
| `is_platform_admin()` | admin (checked inside) | True when the caller is an active platform admin. Used in RLS policies. | 20261126 000000 |
| `is_today_manila(at timestamptz)` | any signed-in user (checks inside) | Internal: is this moment today in Manila? | 20261126 000000 |
| `link_card(member_id uuid, card_uid text, card_number text)` | owner, staff | Links a card by its UID (from "recent unknown taps") or by its printed number. Returns: linked, already_linked, other_gym, blocked, not_found. Another gym's card is reported without showing its details. | 20261126 000000 |
| `loaded_memberships(gym_id uuid)` | any signed-in user (checks inside) | What the website loads at sign-in: every membership that has not ended, plus each member's latest. | 20261223 080000 |
| `loaded_payments(gym_id uuid)` | any signed-in user (checks inside) | The payments of those memberships. | 20261223 080000 |
| `log_admin(action text, gym_id uuid, detail text)` | internal only (other functions, timers, Edge Functions) | Internal: writes one audit_log row. | 20261126 000000 |
| `log_gym(gym_id uuid, actor uuid, action text, detail text)` | internal only (other functions, timers, Edge Functions) | Internal: writes one gym_audit_log row. | 20261126 000000 |
| `manila_today()` | any signed-in user (checks inside) | Today's date in the Philippines. | 20261126 000000 |
| `manual_checkin(member_id uuid)` | owner, staff | A member let in by staff. The server checks the membership itself. | 20261126 000000 |
| `mark_card_lost(member_id uuid)` | owner, staff | "Replace card": the old card stops working at once. | 20261126 000000 |
| `mark_notifications_read(ids uuid[])` | any signed-in user (checks inside) | Marks some (p_ids) or all (null) of the caller's notifications as read. | 20261210 030000 |
| `mark_support_read()` | owner, staff (also when suspended) | Owner or staff mark the gym's chat as read. | 20261214 040000 |
| `member_access(member_id uuid, today date)` | internal only (other functions, timers, Edge Functions) | Can this member enter today? - 'frozen' if a frozen membership has started (whatever its end date: the end date moves forward when it is unfrozen). Frozen wins over any other membership covering today. - 'allowed' if an active membership covers today. - otherwise 'expired'. (shortened; full text in the migration) | 20261126 000000 |
| `member_latest_payment(member_id uuid)` | owner, staff (also when suspended) | Staff cannot read old payments, but may see a member's latest one. | 20261126 000000 |
| `my_gym_id()` | own gym | The caller's gym, if they are an active owner or staff member. | 20261126 000000 |
| `my_role()` | any signed-in user (checks inside) | The caller's role (platform_admin, owner, staff), or empty. | 20261126 000000 |
| `new_scanner_token()` | internal only (other functions, timers, Edge Functions) | Internal: a new random token and its hash. The hash is exactly what the check-in function computes: SHA-256 of the token text, lowercase hex. | 20261126 000000 |
| `notify(user uuid, kind text, title text, body text, link text, key text)` | internal only (other functions, timers, Edge Functions) | Internal: adds one bell notification (a key stops duplicates). | 20261210 030000 |
| `notify_admins(kind text, title text, body text, link text, key text)` | internal only (other functions, timers, Edge Functions) | Internal: one notification for every active platform admin. | 20261210 030000 |
| `notify_gym(gym_id uuid, staff_too boolean, kind text, title text, body text, link text, key text)` | internal only (other functions, timers, Edge Functions) | p_staff_too: also the gym's active staff. | 20261210 030000 |
| `on_access_request_change()` | trigger only | Trigger: tells the admin about a sign-in that waits for approval. | 20261210 030000 |
| `on_gym_status_change()` | trigger only | Trigger: tells the owners when the gym's status changes. | 20261210 030000 |
| `on_staff_added()` | trigger only | Trigger: tells the owner when a staff account is added. | 20261210 030000 |
| `owner_add_staff(name text, email text)` | owner | The owner adds a staff member by name and Google email. | 20261210 020000 |
| `owner_cancel_card_order(batch_id uuid)` | owner | Owner cancels a card order. | 20261210 050000 |
| `owner_cancel_staff_invite(invite_id uuid)` | owner | The owner removes an invite that was not used yet. | 20261210 020000 |
| `owner_card_batch(user app_user, batch_id uuid)` | internal only (other functions, timers, Edge Functions) | The owner's order, locked for a change. | 20261210 050000 |
| `owner_close_ticket(ticket_id uuid)` | owner (also when suspended) | "Solved, thanks": the owner closes their own ticket (staff cannot). | 20261214 020000 |
| `owner_forget_local_network(scanner_id uuid)` | owner | Owner asks a scanner to forget the Wi-Fi saved on the scanner itself. | 20261214 000000 |
| `owner_mark_cards_received(batch_id uuid)` | owner | Owner confirms the cards arrived; they become the gym's stock. | 20261210 050000 |
| `owner_request_cards(quantity integer, kind text, logo_path text, notes text)` | owner | Owner orders cards (quantity, logo). | 20261210 050000 |
| `owner_save_wifi_networks(networks jsonb)` | owner | p_networks: [{"network_id": uuid or null, "ssid": "...", "password": "..." or null}] in priority order (first = tried first). password null = keep the saved password (existing networks only) password "" = open network (no password) otherwise 8 to 63 characters (WPA2). | 20261214 000000 |
| `owner_send_card_payment(batch_id uuid, method text, reference text, proof_path text)` | owner | Owner sends the card-order payment: reference number and receipt picture. | 20261210 060000 |
| `owner_set_staff_active(user_id uuid, active boolean)` | owner | The owner turns a staff account off (no access at all) or on again. | 20261210 020000 |
| `peak_hours(days integer, gym_id uuid)` | owner (also when suspended) | Check-ins by weekday and hour, last 30 or 90 days (allowed entries only, Manila time). | 20261223 060000 |
| `peso_text(centavos integer)` | internal only (other functions, timers, Edge Functions) | "PHP 1,500.00" for log entries. | 20261126 000000 |
| `phone_text(phone text)` | internal only (other functions, timers, Edge Functions) | "09XX XXX XXXX" -> "09XX XXX XXXX" (other text stays as it is) | 20261222 000000 |
| `queue_chat_digest(gym_id uuid, preview text)` | internal only (other functions, timers, Edge Functions) | Chat (#37): one email per conversation at most every 10 minutes; messages arriving meanwhile are counted into the waiting email. | 20261214 030000 |
| `queue_file_removal(bucket text, path text, reason text)` | internal only (other functions, timers, Edge Functions) | Internal: puts a picture file on the delete list (storage_cleanup). | 20261210 070000 |
| `queue_orphan_files()` | internal only (other functions, timers, Edge Functions) | Same as 20261214040000, plus platform_setting's two paths and member-payment-proofs (pictures no payment or walk-in points to). | 20261226 000000 |
| `record_reminder(member_id uuid)` | owner, staff | Records that a reminder was sent to a member (owner or staff). | 20261223 010000 |
| `record_walk_in(guest_name text, amount_centavos integer, method text, reference_no text, proof_path text default null)` | owner, staff | The time is always filled in by the server. GCash/Maya: reference number or receipt picture (proof_or_reference_required); a picture of another gym or never uploaded is refused (bad_proof_path). | 20261226 000000 |
| `refuse_change()` | trigger only | Logs can only grow. | 20261126 000000 |
| `register_member(full_name text, phone text, email text, photo_path text, consent_version text, plan_id uuid, method text, reference_no text, text_consent boolean, proof_path text default null)` | owner, staff | Saves the member (with consent), their first membership starting today and the payment, together. The photo is uploaded first to member-photos/<gym_id>/, the receipt picture to member-payment-proofs/<gym_id>/. | 20261226 000000 |
| `renew_membership(member_id uuid, plan_id uuid, amount_centavos integer, method text, reference_no text, proof_path text default null)` | owner, staff | Saves a renewal and its payment. The start date follows the renewal rule. Same picture rule as record_walk_in. | 20261226 000000 |
| `set_walk_in_price(centavos integer)` | owner | Walk-in > Change price: only the walk-in price, above zero (bad_price), gym activity log `walk_in_price_changed`. | 20261226 000000 |
| `delete_old_payment_proofs()` | internal only (timer) | Daily: receipt pictures 90 days after the payment go on the cleanup list; the payment keeps `proof_deleted_at`. | 20261226 000000 |
| `can_open_payment_proofs(folder text)` | storage policy | True only for the active owner of that gym (not staff, not the admin). | 20261226 000000 |
| `renewal_start(member_id uuid, today date)` | internal only (other functions, timers, Edge Functions) | Where a renewal starts: the day after the latest active or frozen membership that has not ended (no lost days), otherwise today. | 20261126 000000 |
| `request_access()` | any signed-in user (checks inside) | Replaces the version in 20261210010000: a staff invite from the owner now gives an account straight away. | 20261210 020000 |
| `require_admin()` | internal only (other functions, timers, Edge Functions) | Internal: stops with not_allowed unless the caller is an active platform admin. | 20261126 000000 |
| `require_gym_reader(roles text[])` | internal only (other functions, timers, Edge Functions) | Internal: like require_gym_writer, but reading is allowed while suspended. | 20261126 000000 |
| `require_gym_writer(roles text[])` | internal only (other functions, timers, Edge Functions) | Internal: the caller as an active owner or staff member of a gym that is not suspended. The platform admin has no gym, so "View as gym" can never write. | 20261126 000000 |
| `rls_auto_enable()` | internal only (other functions, timers, Edge Functions) | Not in the migrations: Supabase added it on live (it turns RLS on for new tables). Leave it alone. | ? |
| `run_email_queue()` | internal only (other functions, timers, Edge Functions) | Same as 20261214030000, plus the secret header. | 20261214 050000 |
| `run_storage_cleanup()` | internal only (other functions, timers, Edge Functions) | Same as 20261210070000, plus the secret header. | 20261214 050000 |
| `save_plan(plan_id uuid, name text, duration_days integer, price_centavos integer)` | owner | Adds a plan (p_plan_id null) or edits one. Existing memberships keep their dates. | 20261126 000000 |
| `save_push_subscription(endpoint text, p256dh text, auth text, user_agent text)` | any signed-in user (checks inside) | Saves this browser's subscription for the signed-in person. | 20261210 040000 |
| `save_repeat_tap_settings(mode text, minutes integer)` | owner | Owner saves card sharing protection: Off, Flag only or Block, 5 to 120 minutes. | 20261223 000000 |
| `save_settings(gym_name text, walk_in_centavos integer, contact_name text, contact_detail text)` | owner | Owner saves the gym's settings. | 20261126 000000 |
| `save_text_template(template text)` | owner | Empty = the default text. Must keep <first name>, <gym name> and <date>. | 20261223 010000 |
| `scanner_heartbeat(token_hash text, firmware text, status jsonb)` | internal only (other functions, timers, Edge Functions) | Roadmap #28: the scanner says "I'm alive" every 2 minutes. The reply also says whether a link request is waiting (roadmap #12, best effort). | 20261214 000000 |
| `scanner_snapshot(scanner scanner)` | internal only (other functions, timers, Edge Functions) | What FitTap knows about a scanner now (taken by the server, so it cannot be faked). | 20261214 020000 |
| `scanner_tap(token_hash text, uid text)` | internal only (other functions, timers, Edge Functions) | One card tap, in one transaction. Returns the reply for the scanner: link mode: {"mode":"link","linked":bool,"reason":"ok\|already_linked\|other_gym\|blocked","name"} check-in: {"mode":"checkin","allowed":bool,"reason":"ok\|expired\|frozen\|unknown\|disabled", "name","days_left"} problems. (shortened; full text in the migration) | 20261223 000000 |
| `scanner_wifi_config(token_hash text)` | internal only (other functions, timers, Edge Functions) | The scanner's own gym's networks, with passwords, in order. | 20261214 000000 |
| `send_support_message(body text, attachment_paths text[])` | owner, staff (also when suspended) | Owner or staff chat message to FitTap, optional photos. | 20261214 040000 |
| `set_default_scanner(scanner_id uuid)` | owner | Sets the scanner used for linking cards. | 20261126 000000 |
| `set_plan_active(plan_id uuid, active boolean)` | owner | Plans are retired, never deleted. One plan must stay on sale. | 20261126 000000 |
| `set_qr_code(method text, path text)` | owner | Points the gym at a newly uploaded QR picture (null = remove). Every change is logged: a swapped QR code would send members' money to someone else. | 20261126 000000 |
| `set_text_consent(member_id uuid, agree boolean)` | owner, staff | Ticks or clears "May we text you reminders?" for a member. Logged with the member number only. | 20261223 010000 |
| `skip_read_chat_digests()` | internal only (other functions, timers, Edge Functions) | Replaces the empty version of 20261214030000: a digest whose messages the admin already read on the website is not emailed. | 20261214 040000 |
| `start_link_request(member_id uuid, scanner_id uuid)` | owner, staff | Starts link mode on a scanner for 60 seconds. Only one pending request per scanner: the same member's earlier one is replaced; someone else's means busy. | 20261126 000000 |
| `support_retention()` | internal only (other functions, timers, Edge Functions) | Daily: retention (decided 2026-12-14). Photos 1 year after closing go on the #30 cleanup list; tickets 2 years after closing are deleted. | 20261214 040000 |
| `support_ticket_jobs()` | internal only (other functions, timers, Edge Functions) | Every 10 minutes: automatic tickets for scanners offline > 30 minutes (6 AM to 10 PM Manila, one per outage), "back online" events, and closing tickets resolved 7 days ago. | 20261224 000000 |
| `ticket_severity_label(severity text)` | internal only (other functions, timers, Edge Functions) | Internal: the display word of a severity. | 20261214 020000 |
| `unfreeze_membership(membership_id uuid)` | owner, staff | Unfreezing moves the end date forward by the days frozen, and moves any renewals queued after it by the same number of days. | 20261126 000000 |
| `use_staff_invite(user_id uuid, email text)` | internal only (other functions, timers, Edge Functions) | Turns an open staff invite into an account. Used when the person signs in. | 20261210 020000 |

### 6.3 Triggers

- `access_request`: `access_request_notify` runs `on_access_request_change()`.
- `app_user`: `app_user_staff_notify` runs `on_staff_added()`.
- `audit_log`: `audit_log_append_only` runs `refuse_change()`.
- `audit_log`: `audit_log_no_truncate` runs `refuse_change()`.
- `gym`: `gym_status_notify` runs `on_gym_status_change()`.
- `gym_audit_log`: `gym_audit_log_append_only` runs `refuse_change()`.
- `gym_audit_log`: `gym_audit_log_no_truncate` runs `refuse_change()`.
- `member`: `member_clear_text_consent` runs `clear_text_consent()`.
- `support_ticket`: `email_on_ticket` runs `email_on_ticket()`.
- `ticket_event`: `email_on_ticket_event` runs `email_on_ticket_event()`.

### 6.4 Timers (pg_cron)

Times are UTC in the database; Manila is UTC+8. Jobs that call an Edge Function read the project address and a shared secret from Vault (`fittap_project_url`, `fittap_cron_secret`).

| Job | Schedule (UTC) | Manila time | Runs | Migration |
|---|---|---|---|---|
| `fittap-anonymize-expired` | `30 18 * * *` | daily 02:30 | `anonymize_expired()` | 20261126000000 |
| `fittap-daily-notifications` | `0 0 * * *` | daily 08:00 | `daily_notifications()` | 20261210030000 |
| `fittap-scanner-offline` | `*/10 * * * *` | every 10 minutes | `check_scanners_offline()` | 20261210040000 |
| `fittap-payment-proofs-90-days` | `45 18 * * *` | daily 02:45 | `delete_old_payment_proofs()` | 20261226000000 |
| `fittap-storage-cleanup` | `0 19 * * *` | daily 03:00 | `run_storage_cleanup()` | 20261210070000 |
| `fittap-support-tickets` | `*/10 * * * *` | every 10 minutes | `support_ticket_jobs()` | 20261214020000 |
| `fittap-support-retention` | `30 19 * * *` | daily 03:30 | `support_retention()` | 20261214020000 |
| `fittap-send-email` | `* * * * *` | every minute | `run_email_queue()` | 20261214030000 |
| `fittap-billing-daily` | `0 0 * * *` | daily 08:00 | `billing_daily()`: reminders, grace, "stops tomorrow", automatic pause | 20261227000000 |

### 6.5 Storage (pictures)

All buckets are private: the website gets short-lived signed links. Files are named `<gym_id>/<file>`; the policies compare the first folder with the user's gym.

| Bucket | Max size | Types | What is in it |
|---|---|---|---|
| `card-designs` | 2048 KB | image/png, image/jpeg | gym logos for printed card orders |
| `member-photos` | 200 KB | image/jpeg, image/png | member photos (`<gym>/<member>.jpg`) |
| `member-payment-proofs` | 500 KB | image/jpeg, image/png | receipt pictures of members' GCash/Maya payments (owner and staff upload, only the owner opens; deleted after 90 days) |
| `payment-proofs` | 2048 KB | image/png, image/jpeg | receipt pictures of card-order payments |
| `payment-qr` | 1024 KB | image/png, image/jpeg | gym GCash/Maya QR codes; FitTap's own in `platform/` |
| `support-attachments` | 2048 KB | image/png, image/jpeg | ticket photos |

Storage policies (16, from the migrations): "Member payment proofs: owner and staff upload" (insert, 20261226000000); "Member payment proofs: only the owner opens" (select, 20261226000000); "FitTap files: read own gym" (select, 20261126000000); "Member photos: owner and staff upload" (insert, 20261126000000); "Member photos: owner deletes" (delete, 20261126000000); "Payment QR: owner uploads" (insert, 20261126000000); "Payment QR: owner deletes" (delete, 20261126000000); "Card designs: read own gym" (select, 20261210050000); "Card designs: owner uploads" (insert, 20261210050000); "Payment proofs: read own gym" (select, 20261210060000); "Payment proofs: owner uploads" (insert, 20261210060000); "Support photos: read own gym" (select, 20261214020000); "Support photos: gym uploads" (insert, 20261214020000); "Payment QR: owners read FitTap's codes" (select, 20261223020000); "Payment QR: admin uploads FitTap's codes" (insert, 20261223020000); "Payment QR: admin deletes FitTap's codes" (delete, 20261223020000).

Realtime: `public.checkin` (Check-ins updates live; RLS applies). Extensions: pg_cron 1.6.4, pg_net 0.20.4, pg_stat_statements 1.11, pgcrypto 1.3, plpgsql 1.0, supabase_vault 0.3.2, uuid-ossp 1.1.

### 6.6 The migrations, in order

A migration name starts with a number in the form YYYYMMDDHHMMSS; the numbers only need to grow. They are not always the real date: the 202612230... migrations (and the dates in their comments and in `src/lib/privacy.ts`) say 2026-12-23, but git shows all of that work was committed on 2026-12-22. The docs use the git dates. Never rename or edit a live migration to fix this.

| # | File | What it does |
|---|---|---|
| 1 | `20261126000000_fittap_schema.sql` | FitTap: full database schema (replaces the scanner prototype schema.sql) |
| 2 | `20261210000000_owner_invites_and_view_as.sql` | FitTap: owner invites, accepting an invite, and logging "View as gym". Adds four functions to 20261126000000_fittap_schema.sql. No new tables. |
| 3 | `20261210010000_google_access_requests.sql` | FitTap: "Sign in with Google" with approval by the platform admin. |
| 4 | `20261210020000_staff_invites.sql` | FitTap: the owner adds staff. |
| 5 | `20261210030000_notifications.sql` | FitTap: in-app notifications (the bell in the website). |
| 6 | `20261210040000_reminders_push_scanner_alerts.sql` | FitTap: renewal reminders, phone notifications, scanner-offline alerts. |
| 7 | `20261210050000_card_order_requests.sql` | FitTap: card orders that the gym owner starts. |
| 8 | `20261210060000_payment_details_and_proof.sql` | FitTap: where gyms pay FitTap, and proof of payment for card orders. |
| 9 | `20261210070000_storage_cleanup.sql` | FitTap: delete picture files that are no longer used (Data Privacy Act). |
| 10 | `20261210080000_fittap_contact_details.sql` | FitTap: how gyms reach FitTap. The platform admin sets a contact number, email and social pages in Admin > Settings; owners and staff see them on the "Contact FitTap" page. All optional. Stored on the single platform_setting row (readable by every signed-in user). |
| 11 | `20261214000000_scanner_wifi.sql` | FitTap: scanner Wi-Fi networks from the website (roadmap #35), and the status a scanner reports for Wi-Fi setup (#34, #36). Plan and decisions: docs/roadmap.md "Scanner Wi-Fi setup". |
| 12 | `20261214010000_scanner_wifi_grants.sql` | Fix for 20261214000000_scanner_wifi.sql: the website reads the scanner table column by column (the token hash must stay unreadable, see 20261126000000 "The token hash is never readable from the browser"), so new columns are NOT readable until granted. (shortened; full text in the migration) |
| 13 | `20261214020000_support_tickets.sql` | FitTap: scanner repair tickets (#38). Plan and decisions: docs/roadmap.md "Support chat, repair tickets, email". |
| 14 | `20261214030000_support_email.sql` | FitTap: email notifications to the platform admin (#39). Plan and decisions: docs/roadmap.md "Support chat, repair tickets, email". |
| 15 | `20261214040000_support_chat.sql` | FitTap: support chat between a gym and the platform admin (#37). Plan and decisions: docs/roadmap.md "Support chat, repair tickets, email". |
| 16 | `20261214050000_cron_secret.sql` | FitTap: a shared secret for the Edge Functions that pg_cron calls (send-email #39, storage-cleanup #30). They are deployed without JWT checks because the timer has no login, so this secret proves that a call comes from this database. |
| 17 | `20261222000000_access_notice.sql` | FitTap: "Access ending soon" notice (HANDOVER S14, decided 2026-12-22). |
| 18 | `20261223000000_repeat_taps.sql` | FitTap: card sharing protection (roadmap #40, 2026-12-23). |
| 19 | `20261223010000_text_reminders.sql` | FitTap: "Text member" with consent (roadmap #14 phase 1 update, 2026-12-23). |
| 20 | `20261223020000_platform_qr.sql` | FitTap: FitTap's own GCash/Maya QR codes (2026-12-23). |
| 21 | `20261223030000_cash_closing.sql` | FitTap: daily cash closing report (roadmap #41, 2026-12-23). |
| 22 | `20261223040000_admin_income.sql` | FitTap: admin income dashboard and "Mark gym as lost" (#42, decided 2026-12-23). |
| 23 | `20261223050000_csv_export.sql` | FitTap: CSV export (#23, extended 2026-12-23). |
| 24 | `20261223060000_peak_hours.sql` | FitTap: peak hours by weekday and hour (Reports, decided 2026-12-23). |
| 25 | `20261223070000_test_gyms.sql` | Test gyms (decided 2026-12-22): a gym the platform admin marks as a test or demo gym (for example "TEST - FitTap" for the live performance tests). A test gym works like any other gym (members, scanner, check-ins), but it counts nowhere. (shortened; full text in the migration) |
| 26 | `20261223080000_light_loading.sql` | Light loading (performance fix 1, docs/perf-report.md): the website no longer downloads every row of the gym at sign-in. It loads only what the screens need; older history comes from these functions when a screen asks for it. Dates are Manila days, compared as time ranges on the raw columns so the indexes are used. |
| 27 | `20261223090000_checkin_realtime.sql` | Check-ins live (performance fix 2, docs/perf-report.md): new check-in rows are pushed to the website by Supabase Realtime instead of waiting for the 15-second refresh. (shortened; full text in the migration) |
| 28 | `20261223100000_payment_index_time_ranges.sql` | Performance fix 3 (docs/perf-report.md): 1. An index on payment(membership_id): used by loaded_payments(), the member history and the cash report ("new" or "renewal"). 2. (shortened; full text in the migration) |
| 29 | `20261224000000_move_scanner.sql` | FitTap: move a scanner between stock, a gym and repair (HANDOVER S4, FitTap-Complete.md 12.3 C8; built 2026-12-23). |
| 30 | `20261225000000_gym_fees.sql` | FitTap: the platform admin changes a gym's fees after the gym is made (FitTap-Complete.md 12.3 C9; built 2026-12-23). |
| 31 | `20261226000000_walkin_price_and_proof.sql` | FitTap: walk-in price button and receipt pictures for member GCash/Maya payments (#43, built 2026-12-23). |
| 32 | `20261227000000_gym_billing.sql` | FitTap: billing between FitTap and the gyms (Part B, 2026-12-24): one stop date, grace once, reminders, pause, receipts, owner emails. |

## 7. Edge Functions

Five functions in `supabase/functions/` (Deno, TypeScript); four are live, `send-push` is not deployed yet. Every one is (or will be) deployed with `--no-verify-jwt`, because each checks its caller itself. Supabase gives every function `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Deploy with `npx supabase functions deploy <name> --no-verify-jwt` (add `--use-api` if an antivirus such as Avast breaks the certificate). Push the database first, then deploy. Not done yet: `deno lint`, `deno check` and `deno test` (`checkin/hash_test.ts`) have never been run (Deno is not installed on the PC).

| Function | Called by | Receives | Answers | Needs | Live |
|---|---|---|---|---|---|
| `checkin` | The scanner | POST, header `x-scanner-token: <token>`. Tap: `{"uid":"04A1..."}` (`"type":"tap"` optional). Heartbeat: `{"type":"heartbeat", "firmware":"1.5.0"}` plus optional `wifi_version`, `wifi_ssid`, `wifi_rssi`, `local_ssid`, `heap_min`, `uptime`. Wi-Fi list: `{"type":"wifi_config"}` | Check-in: `{"mode":"checkin", "allowed":true, "reason":"ok \| expired \| frozen \| unknown \| disabled \| repeat", "name":"...", "days_left":23}`. Link: `{"mode":"link", "linked":true, "reason":"ok \| already_linked \| other_gym \| blocked", "name":"..."}`. Heartbeat: `{"ok":true, "pending_link":false, "name":"...", "wifi_version":3, "forget_local":false}`. Wi-Fi: `{"version":3, "networks":[{"ssid":"...", "password":"..."}]}`. Errors: 401 wrong or revoked token, 400, 405, 500 | Database functions `scanner_tap`, `scanner_heartbeat`, `scanner_wifi_config` | v3 |
| `invite-owner` | Admin area | POST, `Authorization: Bearer <admin's login token>`. `{"action":"invite", "gym_id":"...", "name":"...", "email":"..."}` or `{"action":"resend", "user_id":"..."}` | `{"ok":true}` or `{"error":"<word>"}` with 400/401/403/409/500 | `SUPABASE_ANON_KEY`; calls `admin_add_owner`, `admin_note_invite_resent` as the admin | v2 |
| `send-email` | Timer `run_email_queue()` every minute, when an email waits | POST with `x-cron-secret` (from Vault) | Sends queued `email_outbox` rows to the admin's own address through Resend; reports each with `finish_email`. 401 without the secret | `RESEND_API_KEY`; optional `EMAIL_FROM` (default the Resend test sender), `SITE_URL` (default `https://fit-tap.vercel.app`), `RESEND_API_URL` (tests) | v2 |
| `storage-cleanup` | Timer `run_storage_cleanup()` daily 03:00 Manila | POST with `x-cron-secret` | Deletes the files listed in `storage_cleanup`, then removes them from the list. 401 without the secret | - | v3 |
| `send-push` | A Database Webhook on new `notification` rows (not made yet) | POST with `x-push-secret` | Sends a phone notification to the person's subscriptions | `PUSH_WEBHOOK_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (set before deploying, or it will not start) | **not deployed** |

## 8. Firmware 1.4.0, 1.5.0 and 1.6.0

### 8.1 The versions

1.6.0 (`firmware/gym_scanner_1_6/`, branch `one-program-many-scanners`, not on main yet) is 1.5.0 plus **one program for every scanner**: see 8.8.

| | 1.4.0 | 1.5.0 |
|---|---|---|
| Folder | `firmware/gym_scanner/` (**never change**) | `firmware/gym_scanner_1_5/` (**never change**: the fallback for 1.6.0) |
| Status | Runs in Wokwi; never on a real board | Compiles (2026-12-15): 1,462,693 bytes, 74% (limit we set 85%), RAM 65,260 bytes (19%); never on a real board |
| Wi-Fi | Fixed in `secrets.h` (`WIFI_SSID`, `WIFI_PASS`) | Set up by Bluetooth from the website (#34), the "FitTap-Setup" Wi-Fi page on the scanner (#36, works on iPhone), or up to 3 networks from the website (#35) |
| Extra | - | Setup button (GPIO 4), memory reports, 60 s watchdog, 10 s TLS limit, card reader check every 30 s |
| Files | `gym_scanner.ino`, `ca_roots.h`, `secrets.example.h` | `gym_scanner_1_5.ino`, `setup_mode.h`, `wifi_store.h`, `ca_roots.h`, `secrets.example.h`, `README.md` |
| Simulator | `firmware/wokwi/` | `firmware/gym_scanner_1_5/wokwi/` (built with `FITTAP_NO_BLE`) |

### 8.2 Pins (from the code)

The main build (2026-12-23) is a 30-pin ESP32 expansion board: the signal goes to pin **S** of that GPIO number, power to **V**, ground to **G** (9.2). The GPIO numbers did not change.

| Part | ESP32 pin | Expansion board | Note |
|---|---|---|---|
| PN532 SCK, MISO, MOSI | GPIO 18, 19, 23 | S of 18, 19, 23 | SPI. Set the PN532's two switches to SPI |
| PN532 SS (chip select) | GPIO 5 | S of 5 | `PN532_SS 5` |
| PN532 VCC, GND | 3V3, GND | V, G | **3.3 V, never 5 V** (jumper on 3.3 V) |
| OLED SDA, SCL | GPIO 21, 22 | S of 21, 22 | I2C, SSD1306 128x64, address 0x3C |
| OLED VCC, GND | 3V3, GND | V, G of 21 | |
| Green LED | GPIO 25 | S of 25 -> 220 Ω -> long leg; short leg -> G | |
| Red LED | GPIO 26 | S of 26 -> 220 Ω -> long leg; short leg -> G | |
| Buzzer SFM-20B | GPIO 27 | red -> S of 27, black -> G of 27 | Sounds while GPIO 27 is HIGH, which is what the code does (no change) |
| Setup button (1.5.0) | GPIO 4 to GND | S of 4, G of 4 | internal pull-up, pressed = LOW, hold 5 s = setup mode |

### 8.3 Libraries and versions

Board package **esp32 by Espressif Systems 4.0.0**. Libraries: Adafruit PN532 1.3.4, Adafruit SSD1306 2.5.18, Adafruit GFX Library 2.0.1, Adafruit BusIO 1.17.4, ArduinoJson 7.4.3, and for 1.5.0 **NimBLE-Arduino 2.6.0**. Built in: WiFi, WiFiClientSecure, HTTPClient, SPI, Wire (both), mbedtls (1.4.0), Preferences, WebServer, DNSServer (1.5.0). These are the versions 1.5.0 compiled with; 1.4.0 also compiles with them.

### 8.4 Timings (from the code)

Heartbeat every 2 minutes; no heartbeat in the 3 seconds after a tap; the same card is ignored for 3 seconds; Wi-Fi retry every 10 seconds. 1.5.0 also: card reader check every 30 seconds (3 missed answers = fault, then retry every 5 seconds, no heartbeats while it fails, so the website shows the scanner offline), hold the button 5 seconds for setup mode, setup mode ends after 5 minutes, no Wi-Fi for 2 minutes after start = setup mode, 15 seconds per network, watchdog restart after 60 seconds of hanging.

### 8.5 Screen messages (from the code)

| Screen (line 1 / line 2) | When |
|---|---|
| Starting / FitTap 1.x.x | At power on |
| Wi-Fi... | Connecting |
| Ready / Tap your card | Waiting |
| Checking... | A card was read |
| Hi <name> / N days left (or "1 day left", "Last day today") | Allowed (green, 1 beep) |
| Denied / Membership expired, Membership frozen, Unknown card, Card lost/disabled, See front desk | Refused (red, 2 beeps). `repeat` shows "See front desk" |
| Link card / Tap card for <name> | An owner started linking a card |
| Linked / <name>, Not linked / Card already in use, Other gym's card, Card lost/disabled | Link result |
| Offline / See front desk | No answer from the server |
| Error / See front desk | The server answered with an error |
| Stopped / Scanner revoked | 401: wrong, rotated or revoked token. Taps are refused, but heartbeats go on every 2 minutes; after the first good answer it shows "Ready" again (1.4.0 and 1.5.0) |
| Reader / not found | The PN532 does not answer |
| Wi-Fi setup / Restarting... | 1.5.0 setup mode |

1.6.0 changes (a big line fits 10 letters): "Checking" (no dots) and "Setup mode" instead of "Wi-Fi setup". New: "Setup mode / FitTap-Setup-XXXX / Wi-Fi code / No token yet", "Wi-Fi test", "Wi-Fi OK / Saved", "Wi-Fi / Wrong password / Nothing saved", "Token / Saved", "Token / Wrong token / The old token is back in use" (1 minute), "Not active / Check FitTap Admin / Trying every 2 min / Hold button 5 s" (also when a token that worked before is refused: in stock, in repair, rotated or revoked; the token is kept and it keeps asking every 2 minutes). 1.6.0 never shows "Stopped / Scanner revoked".

### 8.6 secrets.h

Copy `secrets.example.h` to `secrets.h` in the same folder (never commit it). 1.4.0: `WIFI_SSID`, `WIFI_PASS`, `CHECKIN_URL` (`https://<project-ref>.supabase.co/functions/v1/checkin`), `SCANNER_TOKEN`. 1.5.0: `CHECKIN_URL`, `SCANNER_TOKEN`, optional `WIFI_SSID`/`WIFI_PASS` (first network), `FITTAP_NO_BLE` (no Bluetooth; setup only by the FitTap-Setup page), `FITTAP_TEST_HANG` (tests the watchdog: testing only). `TEST_SKIP_CERT_CHECK` and `SIMULATED_READER` are for Wokwi only. Get a token: Admin > Scanners > **Register scanner** (shown once) or **Rotate token**.

### 8.7 Compile and upload

1. Install **Arduino IDE 2**. File > Preferences > Additional boards manager URLs: `https://espressif.github.io/arduino-esp32/package_esp32_index.json`.
2. Tools > Board > Boards Manager: **esp32 by Espressif Systems** (4.0.0). Library Manager: the libraries in 8.3.
3. Open the `.ino` file. Tools > Board: **ESP32 Dev Module**. For 1.5.0: Tools > Partition Scheme: **Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)**. 1.4.0: Default.
4. Plug in the ESP32 with a **data** USB cable; Tools > Port: pick the COM port.
5. Upload. If it hangs at "Connecting...", hold the **BOOT** button until "Writing" appears.
6. Serial Monitor at 115200 baud: "Found PN532 ...", "Wi-Fi OK", "Heartbeat: ok". Admin > Scanners shows the scanner Online with its firmware.
7. Command line (used on 2026-12-15): `arduino-cli compile --fqbn esp32:esp32:esp32:PartitionScheme=min_spiffs firmware/gym_scanner_1_5`.
8. If Bluetooth causes trouble on the board: `#define FITTAP_NO_BLE` in `secrets.h`.

### 8.8 Firmware 1.6.0: one program for every scanner

Branch `one-program-many-scanners` (pushed, **not merged, not live**). Compiles (2026-12-23): 1,469,833 bytes, 74%, RAM 65,372 bytes (19%). **Never on a real board** (test guide Part F, after 1.4.0 and 1.5.0).

- **The token** is pasted on the FitTap-Setup page (part 1 "Scanner token"; part 2 is the Wi-Fi; part 3 **Finish**) and kept in flash (Preferences "fittap": `tok`, `tok_old`, `tok_trial`). Never over Bluetooth, never shown or printed. `secrets.h` needs only `CHECKIN_URL`; `SCANNER_TOKEN` is an optional fallback.
- **The box** removes spaces, line breaks and invisible spaces, makes capitals small, then needs exactly 48 characters 0-9/a-f (what the server makes: 24 random bytes as hex) or says why not.
- **No token:** setup mode, page only, no 5-minute limit, no early exit (no restart loop; the FitTap-Setup code stays the same). Screen "No token yet".
- **Saved separately:** a wrong Wi-Fi password never loses the token; a new token does not need the Wi-Fi password again (Finish). After the Wi-Fi is saved, it restarts only if there is a token.
- **Trial:** a new token and the old one are both kept until the server accepts one (200). New first, then right away the old one; the accepted one stays, the other is deleted. Both 401: both kept, "Not active / Check FitTap Admin", again every 2 minutes (an in-stock scanner is refused until it is moved to a gym). No answer or 500: nothing changes. The write order makes every power cut safe.
- **New gym:** a newly accepted token forgets the website's Wi-Fi list (version 0), because list numbers count per gym; the network set on the scanner stays.
- **Wi-Fi test result** also shows on the small screen (the phone can lose FitTap-Setup at that moment).
- **Files:** `gym_scanner_1_6.ino`, `setup_mode.h`, `wifi_store.h`, `token_rules.h` (the rules, plain C++), `token_store.h` (flash), `ca_roots.h`, `secrets.example.h`, `README.md`, `wokwi/`. PC test: `firmware/tests/token_rules_test.cpp` (62 checks pass: cleaning, every answer, a power cut between every saving step, two scanners with different tokens, setup-mode rules).
- **Test commands** (`!token <token>`, `!tokeninfo`, `!tokenclear`) exist only in the Wokwi build (`SIMULATED_READER`); the real .bin has none (checked).
- **Website:** the token window (Admin > Scanners, shown once) has the 1.6.0 steps (copy, join FitTap-Setup, paste, choose the Wi-Fi) and the secrets.h line for older versions. No database change.

## 9. Hardware

Nothing is built yet. **The main build (owner's decision 2026-12-23) is a 30-pin ESP32 expansion board**, not a breadboard or a perfboard: the ESP32 plugs into it and every part goes onto its pins with female-female wires. The soldered perfboard (9.3) stays an option for later. Parts, wiring and steps: `docs/FitTap-Parts-Where-To-Buy.md`, `docs/FitTap-Hardware-Phone.md` and `docs/hardware-test-guide.md`. The owner also has a 25-minute build video, "FitTap Scanner Build Lesson.mp4" (not in the repo; it shows the older breadboard/perfboard plan).

### 9.1 Parts for one scanner

"Buy" is for one scanner, one spare and a few extras. Prices are estimates (**unverified**): Shopee parts about ₱1,900 to ₱3,700, local parts about ₱900 to ₱2,300, tools ₱1,200 to ₱3,500.

| Part | Each | Buy | Notes |
|---|---|---|---|
| ESP32 DevKit V1, **30-pin**, ESP32-WROOM-32, **USB-C** | 1 | 3 | The classic ESP32 (not S2, S3 or C3) |
| **ESP32 expansion board, 30-pin**, G, V and S pins, 3.3 V / 5 V jumper | 1 | 2 | Jumper on **3.3 V, never 5 V** |
| PN532 NFC module **V3** (red) | 1 | 2 | Its pins must be **soldered on**. Switches on **SPI**. Not an RC522 |
| OLED 0.96", SSD1306, **128x64, I2C**, 4 pins | 1 | 2 | Address 0x3C. **Some boards swap GND and VCC: read the printed names** |
| Buzzer **SFM-20B** (2 wires, continuous tone) | 1 | 2 | Red = +, black = −. Sounds while its signal is HIGH |
| Push button **PBS-33B**, 12 mm, momentary | 1 | 2 | Setup button, GPIO 4 to GND |
| LED 5 mm green + red, resistor 220 Ω | 1 + 1, 2 | 5 + 5, 10 | One resistor per LED |
| Jumper wires **female-female**, 20 cm | about 20 | 1 pack of 40 | |
| 5 V **2 A** adapter + USB-C **data** cable | 1 | 2 | Into the ESP32's USB-C port |
| Plastic project box about **158 × 90 × 60 mm** | 1 | 2 | |
| Heat-shrink, M3 screws, plastic standoffs, foam tape | - | 1 set | |
| NFC cards **NTAG215**, 13.56 MHz | - | 10 to 20 | Not 125 kHz cards |
| Later: perfboard parts (9.3), light ring parts (9.6) | - | - | Not for the first scanner |

Tools: soldering iron with stand (the PN532's pins, the button and the buzzer wires), solder, flush cutter, wire stripper, small screwdrivers, **multimeter** (DC volts and beep), drill with 5 mm and 12 mm bits, safety glasses, hot glue.

### 9.2 Expansion board wiring (the main build)

- The ESP32 plugs into the expansion board with its `3V3` pin on the board's `3V3`. Every GPIO has three pins: **S** = signal, **V** = power, **G** = ground. All V pins are joined, and all G pins.
- **Set the jumper to 3.3 V, never 5 V** (the reader and the screen take 3.3 V only), and check with the multimeter: V to G about 3.3 V. **Set the reader's switches to SPI.**
- The GPIO numbers are the same as in the code (8.2). Signal to **S** of that number, power to **V**, ground to **G**:

| Part | Wires |
|---|---|
| PN532 | SCK -> S of 18, MISO -> S of 19, MOSI -> S of 23, SS -> S of 5, VCC -> V, GND -> G |
| OLED | SDA -> S of 21, SCL -> S of 22, VCC -> V of 21, GND -> G of 21 |
| Green LED | S of 25 -> 220 Ω -> long leg; short leg -> G of 25 |
| Red LED | S of 26 -> 220 Ω -> long leg; short leg -> G of 26 |
| Buzzer SFM-20B | red -> S of 27, black -> G of 27 (no code change: it sounds while GPIO 27 is HIGH) |
| Setup button PBS-33B | one lug -> S of 4, the other -> G of 4 |

- Power: only the ESP32's USB-C (the PC while testing, the 5 V 2 A adapter at the gym). The expansion board's own power socket stays empty. Unplug before changing any wire.
- The buzzer is quieter at 3.3 V than at its 12 V maximum: check it is loud enough at the door (unverified).

### 9.3 Perfboard layout (later option; from the owner; checked against the pins, not built)

- Board 5 × 7 cm: columns 1 to 24, rows A to R. The ESP32's antenna points to the **left** edge, its USB port to the **right**.
- Two female 15-pin sockets: row **E**, columns 2-16 (ESP32 pins D23 to 3V3) and row **O**, columns 2-16 (EN to VIN).
- Headers: screen B1-B4 (GND, VCC, SCL, SDA); reader B6-B11 (SCK, MISO, MOSI, SS, VCC, GND); button B13-B14 (GPIO 4, GND); LEDs R4-R7 (green +, green -, red +, red -); buzzer R10-R12 (VCC, I/O, GND).
- 220 Ω resistors: P4-P9 (green), Q6-Q10 (red). Power terminal: Q19 = GND, Q21 = 5 V. Columns 19-24, rows A-H stay empty for the light ring.

Socket pins by column (standard 30-pin DevKit V1 order; check your board's printed labels):

| Column | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Row E | D23 | D22 | TX0 | RX0 | D21 | D19 | D18 | D5 | TX2 | RX2 | D4 | D2 | D15 | GND | 3V3 |
| Row O | EN | VP | VN | D34 | D35 | D32 | D33 | D25 | D26 | D27 | D14 | D12 | D13 | GND | VIN |

The 24 wires:

| Group | Wires | Check against the firmware |
|---|---|---|
| 5 V | Q21-O16 | terminal 5 V to VIN |
| GND (8) | Q19-O15, O15-E15, E15-B14, B14-B11, B11-B1, O15-R12, R12-R7, R7-R5 | all grounds joined |
| 3V3 (3) | E16-B10, B10-B2, E16-R10 | reader, screen and buzzer on 3.3 V |
| Reader (4) | SCK E8-B6, MISO E7-B7, MOSI E2-B8, SS E9-B9 | GPIO 18, 19, 23, 5 |
| Screen (2) | SDA E6-B4, SCL E3-B3 | GPIO 21, 22 |
| Button (1) | E12-B13 | GPIO 4 |
| Green LED (2) | O9-P9, P4-R4 | GPIO 25 through the P4-P9 resistor |
| Red LED (2) | O10-Q10, Q6-R6 | GPIO 26 through the Q6-Q10 resistor |
| Buzzer (1) | O11-R11 | GPIO 27 |

### 9.4 Order of building

1. Learn the basics: `docs/iot-learning-guide.md`, stages 0 to 3.
2. Jumper on **3.3 V**, ESP32 in the expansion board, USB in: measure V to G (about 3.3 V).
3. Test one part at a time: the green LED (blink on GPIO 25), then the OLED.
4. Solder the PN532's pins, switches on SPI, connect it; add the red LED and the buzzer; upload **1.4.0**; pass Part B of the test guide.
5. Add the setup button; compile and upload **1.5.0**; pass Parts C, D and E.
6. Put it in the box (158 × 90 × 60 mm): the PN532 right under the lid, holes for the screen, the LEDs (5 mm), the button (12 mm) and the USB-C cable. Test that cards read through the closed lid.
7. Durability tests (9.5), then build the spare the same way.
8. Later options: the soldered perfboard (9.3), the LED ring with new firmware code (9.6).

### 9.5 Tests

`docs/hardware-test-guide.md`: Part A prepare (Arduino IDE, libraries, a test scanner "Bench test" and its token), Part B firmware 1.4.0, Part C firmware 1.5.0 (C0 compile, C1 upload, C2 memory numbers, C3 FitTap-Setup page, C4 networks from the website, C5 Bluetooth, C6 setup mode rules, C7 tap speed, C8 watchdog and reader check), Part D phone hotspot tests, Part E 24-hour memory test, Part F firmware 1.6.0 (no-token setup mode, the token box, rotate, wrong token, both refused, power cuts, two scanners), Part G failure table. Test order on the board: 1.4.0, 1.5.0, 1.6.0.

Part B card tests (1.4.0):

| Test | Expected |
|---|---|
| Card of a member with time left | green LED, 1 beep, "Hi <name> / N days left" |
| Unknown card | red, 2 beeps, "Denied / Unknown card" |
| Expired membership | "Denied / Membership expired" |
| Frozen member | "Denied / Membership frozen" |
| Link card (website > member > Link card), tap a stock card | "Linked / <name>" |
| Router or hotspot off for 1 minute | "Offline / See front desk", then "Ready" again by itself |

Memory rule: the lowest free memory (`ESP.getMinFreeHeap()`) must stay above **40 KB** during an HTTPS tap. Durability: every joint soldered, no shorts, cable strain relief, boards on standoffs, watchdog works, 72-hour soak test, 500 taps without a miss, 20 power cuts, router off for 1/5/30 minutes, 4 hours closed in the box (warm, not hot).

### 9.6 The light ring (later)

Firmware 1.4.0 and 1.5.0 drive two LEDs (GPIO 25 and 26). The ring needs new code (owner's decision 2026-12-15). Proposal, not in any code: ring 5 V and GND from the 5 V supply (not 3V3), DIN from GPIO 25 through the level shifter and a resistor, 1000 µF across 5 V and GND; GPIO 26 becomes free. 24 LEDs at full white draw about 1.4 A: limit the brightness in code.

### 9.7 Installing a scanner at a gym (from "yes" to the first green light)

There is no `docs/gym-install-steps.md`; these steps come from the code (the website screens, firmware 1.5.0 and `secrets.example.h`). **No scanner was ever installed.** Everything on the scanner side is **unverified** on real hardware, including the setup mode, the FitTap-Setup page, Bluetooth and the hotspot tips. The website steps were tested on sample data and on live with test gyms.

Words used below. **Laptop** = the platform admin's PC with Arduino IDE and the repository. **Admin phone** = the platform admin signed in at `https://fit-tap.vercel.app` (Admin area). **Owner phone** = the gym owner's own phone and Google account. Use firmware **1.5.0** (it has the Wi-Fi setup). 1.4.0 only works with Wi-Fi typed into `secrets.h`.

#### What to pack

- The scanner (tested at home, 9.5), its 5 V 2 A adapter and USB-C cable, the spare scanner if you have one.
- 10 to 20 blank NTAG215 cards (13.56 MHz).
- Laptop, its charger, a **data** USB cable (version A only).
- Your phone, charged, with mobile data (to make a hotspot if the gym Wi-Fi fails).
- A printout or screenshot of these steps. Never a printout of a token.

#### The steps (shared by both versions)

| # | Device and account | What to do (exact names) | What you should see | If it fails |
|---|---|---|---|---|
| 1 | Owner phone, owner's Google account | Open `https://fit-tap.vercel.app`, tap **Continue with Google** | "Waiting for approval" | Wrong Google account: Log out and try again. The page says "Demo version": the website is in sample mode (5.3) |
| 2 | Admin phone or laptop, admin account | The main way to add a gym (after step 1): Admin > **Access requests** > the owner's request > **Approve**: Role = **Gym owner**, Their gym = **A new gym (type its name)**, Gym name (brand), City or town, **Monthly fee** and **One-time setup fee** (the defaults are filled in; check them now: they cannot be changed after the gym is made), then **Add the gym and approve** | The gym is in Admin > Gyms (trial), and the owner's phone opens the gym by itself within about 30 s | An error word appears: read the message. "Was added, but the approval failed": approve again as in step 3 |
| 3 | Admin, admin account | Not needed after step 2. Only for a gym that is already in FitTap (for example made with Admin > **Gyms** > **Add gym**): **Approve** with Role = **Gym owner**, Their gym = **A gym already in FitTap**, Gym = that gym | The owner's phone opens the gym by itself within about 30 s | The owner sees "Waiting for approval" longer: pull to refresh, or Log out and sign in again |
| 4 | Admin, admin account | Admin > **Scanners** > **Register scanner**: Gym, Scanner name (for example "Front door") | A "Scanner token" box: **Copy token**, then **I have saved it** | The token is shown only once. Lost it: **Rotate token** on that scanner (the old one stops working) |
| 5 | Laptop | Put the token into `firmware/gym_scanner_1_5/secrets.h` as `SCANNER_TOKEN` (and `CHECKIN_URL` with `<project-ref>`). Leave `WIFI_SSID` / `WIFI_PASS` out, so the owner picks the Wi-Fi at the gym. Never commit or screenshot this file | - | - |
| 6 | Laptop, Arduino IDE | Upload 1.5.0 as in 8.7 (ESP32 Dev Module, **Minimal SPIFFS**, the COM port, Upload; hold **BOOT** at "Connecting...") | The OLED shows "Starting 1.5.0", then "Wi-Fi setup" (no network saved yet) | Upload fails: other USB cable (data, not charge-only), other port, hold BOOT. Blank OLED: check its 4 wires and the GND/VCC order |
| 7 | At the gym: scanner + owner phone | Plug the scanner into its adapter near the door. It opens setup mode by itself (no Wi-Fi saved, or none works for 2 minutes), or hold the **setup button 5 seconds** | OLED: "Wi-Fi setup", `FitTap-Setup-XXXX`, "Wi-Fi code" and 8 digits, a "BT" passkey and the time left (5 minutes) | Nothing after 2 minutes: hold the button 5 s. Time ran out: hold it again |
| 8 | Owner phone | The website: **Scanners** > **Set up scanner Wi-Fi** shows these steps too. On the phone: Settings > Wi-Fi > join **FitTap-Setup-XXXX** (the name on the OLED); password = the **8-digit code** | The phone joins the scanner's network. Android may say "No internet": choose **Stay connected** | Wrong code: read it again from the OLED (it is new every time setup mode starts) |
| 9 | Owner phone | The setup page opens by itself. If not: open the browser and go to `http://192.168.4.1` (http, not https) | A list of the Wi-Fi networks the scanner sees, strongest first | No page: switch the phone's mobile data off for a moment and type the address again |
| 10 | Owner phone | Pick the gym's Wi-Fi, type its password, press **Connect** | "Connected" (the scanner tests it before saving), then it restarts. "Wrong password" = nothing saved | Network missing from the list: it must be **2.4 GHz** and WPA2 (not WPA3 only); move the scanner closer |
| 11 | Owner phone | Leave FitTap-Setup (iPhone: Settings > Wi-Fi, forget it), rejoin the normal Wi-Fi | Scanner OLED: "Wi-Fi..." then **Ready / Tap your card**. Within about 1 minute: Scanners shows it Online, firmware 1.5.0 | "Offline / See front desk": the internet behind that Wi-Fi is down. "Stopped / Scanner revoked": the token in `secrets.h` is wrong, rotated or revoked: **Rotate token**, put the new one into `secrets.h` and upload again (step 6) |
| 12 | Owner phone, owner account | More > **Plans** > **Add plan**: Plan name (for example "1 month"), Duration in days, Price | The plan is in the list | Only the owner can add plans (staff cannot) |
| 13 | Owner phone | **Members** > **Add member**: photo (required), Full name, Phone number, the privacy notice and consent, a plan, the payment, then **Save and link card** | The **Link card** page for that member | The photo does not save: take it again (the website shrinks it to JPEG; iPhone photos were never tested on a real phone, S13) |
| 14 | Owner phone + scanner | On the Link card page (from step 13, or the member's profile > **Link card**): **Tap on scanner** (60 seconds), the member taps a blank card | Scanner: "Link card" / "Tap card for <name>", then **"Linked / <name>"**; the website shows it too | "Already linked" or "Other gym": use another blank card. Too slow: start Tap on scanner again |
| 15 | Scanner | The member taps the same card again (wait 3 seconds: the scanner ignores the same card for 3 s) | **Green light, 1 beep, "Hi <name>" / "N days left"**: done | Red light: read the second line ("Unknown card" = not linked; "Membership expired" = no running plan) |
| 16 | Owner phone, owner account | Optional: Settings > **Scanner Wi-Fi**: add the hotspot of the front-desk phone as a backup network | The scanner gets the list at its next heartbeat | - |

**With firmware 1.6.0** (in `main` since 2026-12-24, built but not tested on real hardware): the same program goes on every scanner, so steps 5 and 6 are done once at home, and the token is pasted at the gym:

| # | Device and account | What to do | What you should see |
|---|---|---|---|
| 5 | Laptop | `firmware/gym_scanner_1_6/secrets.h`: only `CHECKIN_URL` (no token, no Wi-Fi). The same file for every scanner | - |
| 6 | Laptop | Upload 1.6.0 as in 8.7 (Minimal SPIFFS) | OLED "Setup mode", `FitTap-Setup-XXXX`, "Wi-Fi code", **"No token yet"**. It waits there with no time limit |
| 4 | Admin phone, at the gym | Register scanner as in step 4, then **Copy token** on this phone | The token window with the 1.6.0 steps |
| 7-9 | Admin phone | Join `FitTap-Setup-XXXX` with the code; the page opens (or `http://192.168.4.1`) | Parts 1 Scanner token, 2 Wi-Fi, 3 Finish |
| 10a | Admin phone | Part 1: paste, **Save token** | "Token saved", OLED "Token / Saved" |
| 10b | Admin phone; the owner types the password | Part 2: the gym Wi-Fi, its password, **Connect** | OLED "Wi-Fi OK / Saved / Restarting...", then "Ready"; Admin > Scanners: Online, 1.6.0 |
| 11 | - | "Not active / Check FitTap Admin": the scanner is still in stock or its token was rotated: move it to the gym, or rotate and paste again (hold the button 5 s). "Token / Wrong token": the pasted token is not this scanner's | - |

**Wi-Fi with only an iPhone** (the owner has no router, or as a backup):
- Settings > Personal Hotspot: **Maximize Compatibility on** (this makes it 2.4 GHz), **Allow Others to Join on**. Keep the phone charging at the front desk.
- The hotspot's name is the phone's name, often with a curly apostrophe ("Juan's iPhone"). Pick it from the list on the setup page instead of typing it.
- If the hotspot is on **this same iPhone**: turn the hotspot on first and note its password, then join FitTap-Setup-XXXX, then pick the hotspot on the setup page.
- Android hotspot: AP band **2.4 GHz**, security **WPA2**, and switch off "Turn off hotspot automatically".
- iPhones cannot use Bluetooth from a website (any browser), so on an iPhone always use the FitTap-Setup page (steps 8-10). Android Chrome can also use the **Bluetooth** tab of Set up scanner Wi-Fi (the phone asks for the 6-digit BT passkey on the OLED).

#### Version A: one visit, with the laptop

Do steps 1 to 16 at the gym in that order. Steps 4 to 6 need the laptop at the gym (about 10 minutes for the upload). Plan about 1 hour plus the 1-hour staff training (#2).

#### Version B: two visits, laptop work at home

- **Visit 1 (owner says yes, no laptop):** step 1 (owner signs in), step 2 (add the gym and approve), step 12 (first plan), and training on the website with Manual check-in.
- **At home, between the visits:** step 4 (register the scanner for that gym), steps 5 and 6 (token and upload). Bench test on your own Wi-Fi: steps 7 to 11 with your home network, check "Ready" and Online on Admin > Scanners, tap a blank card (expected: red, "Denied / Unknown card"). The scanner keeps one network "set on the scanner"; at the gym your home network is not found, so after 2 minutes it opens setup mode by itself (step 7), and the owner's network replaces yours in step 10. **Unverified** on a real board.
- **Visit 2 (with the scanner, no laptop):** steps 7 to 11 (Wi-Fi with the owner's phone), 13 to 16.
- **With Move (C8, live since 2026-12-23):** at home, Admin > Scanners > Register scanner > Gym **"No gym yet (in stock)"**, then the token and the upload (steps 5 and 6). An in-stock scanner shows "Scanner revoked" (1.6.0: "Not active"); to bench test at home, **Move** it to TEST - FitTap. At the gym (no laptop): **Move** > At a gym > the gym, then the Wi-Fi steps the website shows (hold the button 5 s, join FitTap-Setup-XXXX with the 8-digit code, choose the gym's Wi-Fi, wait for "Ready"). The token stays the same.
- Until Move has worked once on a real scanner, Version A (laptop at the gym) stays the main way. Without Move, the scanner must be registered **for that gym** before its token is loaded (step 4).

## 10. Honest status table

| Part | Live | Only on the branch | Never tested for real |
|---|---|---|---|
| Website (`main`, since 2026-12-23): members, renew, walk-ins, plans, reports, card orders, QR codes, support, admin area, S13-S22 features, performance fixes 1, 2, 4, 5, redesign **step 1 only** (Check-ins screen + shared badges, buttons, initials, phone top bar; the other screens keep the old look, 5.5) | Yes | | Phone test pending; tested on sample data and local copies |
| Database: 30 migrations, the newest `20261225000000_gym_fees.sql` | Yes (rules check 0 of 271 on a local copy) | | Run the rules check on live (13.6) |
| Edge Functions `checkin`, `invite-owner`, `send-email`, `storage-cleanup` | Yes | | `deno` checks never run |
| `send-push` and phone notifications (#31) | | Written | Never deployed or tested |
| Emails to the admin (tickets, chat) | Yes (arrived 2026-12-15) | | |
| Move a scanner (C8): migration `20261224000000`, Admin > Scanners Move button | Yes (2026-12-23) | | Phone test pending; never on a real scanner |
| Picture viewer, fees at Approve > A new gym, Change fees on the gym's page (C9), New ticket numbering (2026-12-23) | Yes | | Phone test pending |
| Emails to gym owners | | | Not built (needs a domain) |
| Picture uploads on real iPhones and Android phones (S13) | Yes (new version) | | Never on a real phone |
| Sentry error reports (S22) | Yes | | The alert email rule is not made |
| Google sign-in | Works | | The Google app is not published (M5) |
| Scanner Wi-Fi setup (#34-#36): database and website | Yes | | Firmware side never on a board |
| Firmware 1.4.0 | | | Wokwi only, never on hardware |
| Firmware 1.5.0 | | | Compiles, never on hardware |
| Scanner hardware | | | Not built, parts not bought |
| Backups | By hand, work | | A complete real restore was never done (storage rules, timers and the webhook are not in the backup) |
| Privacy notice | Draft | | Not reviewed by a lawyer (M16) |
| Live performance tests 1-3 | | | Not run |
| LED ring, offline mode (#10), updates over Wi-Fi | | | Not built |

## 11. Decisions and dropped ideas

The fixed decisions are in 2.5. Below: every line of `docs/decisions.md` (why things are built the way they are), then the roadmap items, then the ideas and the dropped items. Where the roadmap says "done (mock)", the feature was first built on sample data; per HANDOVER section C these went live with the Supabase website on 2026-12-10.

### 11.1 Why things are built this way (all of docs/decisions.md)

One line per decision, grouped by part.

#### Part 1: Members, profile, manual check-in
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

#### Part 2: Register member
- Photos are cropped to a centered square (up to 400x400 JPEG, quality lowered until under 80 KB).
- The back camera opens first; "Switch camera" changes it. The file input with `capture` appears only if the live camera is unavailable or refused.
- A phone number already used by someone shows a warning but does not block saving.
- "+63 9..." typed in the phone field is turned into "09...".
- The default plan is the first active 30-day plan; the amount is always the plan price.
- Consent wording covers name, contact details, photo and check-in history, and deletion on request.
- Pressing Enter in the form means "Save and link card".
- Errors appear after the first save attempt, and the screen jumps to the first one.

#### Part 3: Link card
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

#### Part 4: Renew
- The chosen member is kept in the address (`/renew?member=:id`).
- The member's current plan is preselected if still active, else a 30-day plan.
- A renewal continues from the latest-ending running membership, so renewing twice stacks correctly.
- The amount can be edited; picking another plan resets it to that plan's price.
- Renewing a frozen member is allowed, with a note that they stay frozen until unfrozen.
- Date ranges show the first year only when it differs from the last day's year.

#### Part 5: Walk-in
- After saving, the form resets for the next guest and shows a confirmation line.
- The shown time updates live; the saved time is taken at the moment of saving.
- The default price is a gym setting held in memory (starts at ₱100).

#### Part 6: Dashboard
- Income (dashboard and reports) is shown to owners only, as the plan says staff see limited reports.
- "Check-ins by hour" counts allowed taps, 5 AM to 10 PM (wider if needed).
- Charts use one navy color, a readout on hover or tap, and a "Show as table" view.
- "This month's income" is from the 1st to today, by payment date plus walk-ins.
- Mock only: 30 days of generated past check-ins and walk-ins.

#### Part 7: Reports
- "This week" starts on Monday; week and month end today. The default range is "This month".
- "Members checked in per day" counts unique members; "Peak hours" counts allowed taps.
- The payments CSV includes walk-ins, with a Type column; amounts are plain pesos with two decimals.
- CSV cells starting with = + - @ get a leading apostrophe so spreadsheets do not run them as formulas.
- The expiring list always shows the next 7 days, whatever range is picked.

#### Part 8: Plans, Scanners, Staff, Settings, Card orders, More, Login
- Only the owner can change plans, settings and the default scanner; staff see them read-only.
- Plans are retired, never deleted; the last active plan cannot be retired.
- Plan names must be unique; editing a plan does not change existing memberships.
- Settings: gym name and walk-in price are editable (in memory); "expiring soon" days are read-only.
- The Scanners page keeps a fixed row order; elsewhere the default scanner is listed first.
- Card batch counts come from card rows ("Register batch" moved to the admin area in Part 10b).
- "Log out" is at the bottom of the sidebar and of the More screen.
- Login only checks that an email and password are filled in; nothing is stored and pages are not protected yet.
- A second mock batch (printing) shows another order status.

#### Part 9: Final pass
- The top-bar search opens Members with the search filled in; the search is kept in the address.
- Member search matches name, phone or card number everywhere (one rule for Members, Renew and manual check-in).
- Moving to another page scrolls back to the top.
- The browser tab title is "FitTap".

#### Card batches (decided by the user, built in Part 10b)
- "Register batch" and card batch management are for the platform admin only. Gym owners see their orders' status and counts.

#### Part 10a: Platform admin (overview, gyms, owners, subscription)
- A dev-only "Testing as" bar switches between gym owner and platform admin; it is remembered for the browser tab. Production builds have no switch.
- Non-admins get "Page not found" on /admin; admins are sent to /admin from gym screens. These guards only hide screens.
- Admin data lives in `src/lib/adminData.ts`; the shared in-memory store moved to `src/lib/store.ts`.
- Gym screens only see one gym's rows (the owner's, or the one being viewed).
- Subscription state (updated 2026-12-24): trial, paid, grace (late, before the stop date), overdue (on or after the stop date), suspended (paused). The stop date comes from the database (`gym.stop_date`).
- "Suspend" (pause) is offered from the stop date. Paying ends a pause by itself when the gym is no longer late; "Reactivate" still works by hand.
- A payment moves the due date one cycle on, keeping the day of the month (Jan 31, Feb 28, Mar 31), plus the paused days; a trial gym's first payment counts from "Free until" (paying early keeps the free days).
- See "Billing between FitTap and the gyms" below for the whole timeline.
- "Stuck in onboarding" = on trial for 7 days or more with checklist steps left.
- Offline-scanner counts and scanner/quiet alerts ignore suspended gyms. "Overdue gyms" includes suspended ones that still owe.
- Card batch status "requested" is renamed "ordered".
- An email can belong to only one account.

#### Billing between FitTap and the gyms (Part B, built 2026-12-24, migration 20261227000000)
D = the due date (Manila); for a trial gym with "Free until", that date.

| Day | Owner (bell; email if "Email owners" is on) | Admin | Scanner |
|---|---|---|---|
| D-30 | Yearly plans only: reminder | | works |
| D-7, D-3, D-1, D | Reminder. Grace already used: D-3, D-1 and D say "Your grace period is used. If this isn't paid on D, the scanner stops on D+1 at 8:00 AM." | Grace used: "stops tomorrow" on D | works |
| D+1 | First time late: grace used for D; "Payment is late. This is your only grace period. The scanner stops on D+8." | | grace used before: paused at 8:00 AM |
| D+4 | Same late message | | works |
| D+7 | "Last day" | "<gym> stops tomorrow. Already paid? Record it." | works |
| D+8 | "Your scanner is paused" | "<gym> is paused" | paused at 8:00 AM |

- One database function gives the stop date (`gym_stop_date`, kept in `gym.stop_date`); the job, banner, Suspend and `admin_suspend_gym` use it. Each message is recorded in `billing_notice` (sent once; a missed day sends the latest message on the next run).
- Paused (status `suspended`): taps are refused with reason `paused` (no check-in, no card linking, scanner not revoked, heartbeat works). Members list and More > FitTap plan stay usable; other saves are refused.
- Owner: More > FitTap plan (plan, price, due date, status, Pay now, Send receipt with a picture or a reference number, receipts, past payments). A late banner on every owner screen; staff never see billing.
- Admin: Payments to check (Confirm = payment + due date + pause ends; Not received = reason to the owner, and a pause at once after the stop date). Gym page: stop date, "Grace period: not used yet / used on <date>", Give it back (reason), Give more time (up to 30 days, reason), Free until.
- A receipt sent on or before D counts as on time. A waiting receipt holds the pause up to 3 days. Paused days are added to the next due date.
- Never paused automatically: test gyms, lost gyms, trials without "Free until".
- Switches in Admin > Settings, both OFF at go-live: **Pause automatically** (with the list of gyms that would be paused at the next run) and **Email owners** (with Send test email; turn on only after the sending domain is verified in Resend).
- Suggested fees for new gyms: setup ₱2,500, monthly ₱599, Free until today + 30 days. Existing gyms keep their fees.
- Privacy: the bill, receipts and their pictures (bucket `fittap-receipts`) are only for that gym's owner and the admin.

#### Part 10b: Scanners, card orders, audit log, view as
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

#### Later (platform admin ideas, not built and not on the roadmap)
- Announcements to gym owners.
- Usage stats per gym (photo storage).
- Per-gym data export and deletion for the Data Privacy Act is roadmap #23.

#### Other
- Dates are converted with one reused formatter, because building one per check-in made Reports slow.

#### Part 11: QR codes, privacy, feedback, anonymize, pricing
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

#### Card orders (2026-12-10)
- Owners order cards themselves: requested, quoted (admin price), payment sent (owner, with reference), paid (admin confirms), printing, shipped, received (owner), or cancelled before payment. Every step is in a timeline and notifies the other side.
- The owner page is now "Cards": cards ready to link, in use and lost, with a warning under 10 in stock.
- FitTap's GCash and Maya number and account name are set by the admin in Admin > Settings (one `platform_setting` row; numbers 09XXXXXXXXX). A wallet left empty is not offered. (Replaces the FITTAP_PAYMENT_INFO placeholder.)
- Paying a card order needs GCash or Maya (no cash), the reference number AND a picture of the receipt; the website and the database both refuse it otherwise. Receipts go to the private `payment-proofs` bucket (gym folder; owner uploads, own gym and admin read) and show on the order for the admin to check before "Confirm payment".
- Revoked scanners, and scanners taken back for repair or stock, are hidden from the gym; the admin still sees them.

#### Support: tickets, email, chat (2026-12-14)
- Plan and decisions: roadmap.md "Support chat, repair tickets, email" (#37, #38, #39).
- Support is a page (`/support`), not a pop-up: full-screen on a phone, and bell notifications and links can open a ticket directly.
- Suspended gyms can still use Support (they may need it for billing).
- The admin's notification address is in its own table `notify_setting` (admin reads only), not in `platform_setting` as first decided: every signed-in user can read `platform_setting`, so the admin's private email would have been visible to them. The field is in Admin > Settings as decided.
- Emails are queued only by the database and only for what gyms do (new ticket, reply, closing, chat) or a test; admin and automatic events on a ticket never email, so emails cannot loop.
- Chat read state is per side (gym / FitTap), not per person, and the website asks for new messages every 10 seconds only while a support screen is open (no Realtime connections to pay for or keep alive).
- `send-email` and `storage-cleanup` run without a login (the timer has none) but require a shared secret in the header `x-cron-secret`; without it they answer 401 and do nothing. The database makes the secret itself (Vault, `fittap_cron_secret`) and the functions ask the database whether it matches, so nobody ever has to copy it.

#### Scanner Wi-Fi setup (2026-12-14)
- Plan, decisions and status: roadmap.md "Scanner Wi-Fi setup" (#34, #35, #36).
- Wi-Fi passwords live in Supabase Vault (`gym_wifi_secret` maps networks to secrets, no grants); the website reads names only. Backups (`data.sql`) do not include Vault: after restoring into a new project, re-enter the passwords.
- The website loads the scanner's Wi-Fi columns but falls back to the old columns if they are missing or not granted, so a database step can never block the login again.
- Lesson: the first push of the Wi-Fi migration broke the live login ("Could not load FitTap") because new `scanner` columns were not in the scanner column grant. Fixed by `20261214010000_scanner_wifi_grants.sql`; the rules check now reads the website's exact column list.

#### Contact FitTap (2026-12-10)
- The admin sets FitTap's contact number, email and Facebook/Instagram/TikTok in Admin > Settings (same `platform_setting` row as the payment details; all optional, links must be https pages of that network).
- Owners and staff open "Contact FitTap" from the sidebar (replaces "Send feedback", which moved onto that page) or More on a phone: call, SMS, email, Messenger (from a simple Facebook page name) and the social pages.
- Saving payment or contact details creates the settings row if it is missing (e.g. after restoring an older backup) instead of saving nothing.

#### Picture cleanup and loading screens on demand (2026-12-10)
- Picture files are deleted by the server, never left behind: anonymizing a member (by hand or the daily job) lists the photo, and a daily sweep lists every picture nothing points to that is older than 1 day. The `storage-cleanup` Edge Function deletes the list through the Storage API (Supabase does not allow deleting storage files from SQL), called by pg_cron through pg_net with the project URL kept in Vault.
- The cleanup function can only delete files the database listed (the website cannot read or write the list). Since 2026-12-15 it also requires the timer's secret (see Support).
- Each screen's code downloads when first opened; the login, gym frame and dashboard are in the first download, the admin area is separate. A page left open across a new deploy reloads once to get the new version.

#### Scanner, reminders, checklist, phone notifications (2026-12-10)
- Firmware 1.4.0: heartbeat every 2 minutes (a tap also counts), clear messages for every answer, "See front desk" for anything unexpected, HTTPS checked against several public root certificates instead of setInsecure().
- Scanner-offline alerts only for scanners on 1.4.0+, once per outage, after 30 minutes of silence.
- Renewal reminders open the phone's SMS app (the gym's own load); FitTap records who sent one and when, and the button then says "Remind again". On a computer, "Copy text".
- "Getting started" shows for owners only, ticks itself off, and can be hidden per device.
- Phone notifications are opt-in per device (bell panel). The server sends a push for every new bell notification through a database webhook with a shared secret; dead subscriptions are removed.

#### Notifications (2026-12-10)
- In-app only (the bell); no email needed while everyone logs in with Google and the admin approves owners. Notifications are made by the database (triggers and a daily job), so they cannot be skipped by the website, and each person reads only their own.

#### Email (2026-12-10)
- No domain for now: emails go through a separate FitTap Gmail account using an app password, set in Supabase's SMTP settings (never in the website). Moving to Brevo or Resend with a domain later only changes those settings. (Later, 2026-12-14: the admin's notification emails go through Resend with the `send-email` function, #39. Login is Google only, so Supabase's own login emails are not needed; whether the Gmail SMTP setting was ever made is unverified.)

#### Loading states (2026-12-10)
- Save buttons show a spinner while saving; a thin bar along the top of the screen shows whenever a save is running (after 200 ms, so quick saves do not flash it); the login loading and logout screens show a spinner.

#### Sign in with Google (2026-12-10)
- Anyone may sign in with Google, but that only creates a login: without an `app_user` row the database shows nothing. The website records an access request, and the platform admin approves it (as owner or staff of one gym) or declines it; both go to the audit log.
- New-user sign-ups stay on in Supabase, because Google needs them. Requests made outside Google can only add requests that the admin declines.
- Approval cannot make someone a platform admin; that stays a manual database step.
- Staff need no platform admin approval: the owner adds them by Google email and is responsible for them (decided 2026-12-10). Owners are still approved by the platform admin. A staff member turned off loses access at once.
- The "Waiting for approval" screen checks every 30 s and opens the app by itself once approved.
- Google is the only way to log in: no passwords to forget or leak. Email invites still work, but only as a one-time login link; owners then use Google with the same address.
- The admin's own Gmail stays the admin account; Supabase links the Google sign-in to it by email.

#### Website on Supabase (2026-12-10)
- The screens did not change their data calls: after login, the website loads every table the user may read into the same in-memory store, and each save calls one database function and reloads. Simple and fast for the first gyms; Reports can move to date-range queries later.
- Freshness by polling: recent check-ins, scanners and link requests every 15 s, the rest every 5 minutes; link mode every 2 s. Only while the tab is visible.
- With the keys in `.env.local` the website is LIVE; `VITE_USE_SAMPLE_DATA=true` (or no keys) gives sample data, and then the real project is not contacted at all.
- Owner invites go through the `invite-owner` Edge Function (it holds the service-role key); the account row and audit entry are written by database functions called as the admin, so the database checks the role again.
- "View as gym" is logged in the database before the gym opens; if logging fails, the gym does not open.
- A suspended gym's screens are read-only with a banner, like "View as gym".
- Adding a gym and inviting its owner are two steps: if the invite email fails, the gym is kept and the admin is told to invite from the Owners page.
- Files: the database change comes first, then the old file is removed, so a failure can only leave an unused file (for the cleanup job), never a broken picture.

#### Schema upgrade (migration 20261126000000, applied 2026-11-26)
- One clean migration replaces `supabase/schema.sql` (now deleted); no baseline, since nothing ran on a real project yet.
- Stay on Free with a 2-minute heartbeat; move to Pro before about 19 scanners (corrected 2026-12-22: 17 scanners, because one scanner uses about 30,600 calls a month with its taps). On Free, back up by hand with `supabase db dump` (no automatic backups).
- The browser only reads (RLS); every write is one database function per action, run in one transaction.
- Suspended gym: owner and staff can only read; the website shows a banner. (Changed 2026-12-24: the scanner now refuses taps with reason `paused`.)
- Staff see only today's payments and walk-ins, plus a member's latest payment through `member_latest_payment`. The owner sees everything.
- Link mode adds the result `blocked` ("Card is lost or disabled"); it never re-enables a card.
- Freeze: a frozen membership that has started denies entry whatever its end date; unfreezing moves the end date (and queued renewals) forward by the days frozen.
- Scanner tokens are made on the server: 24 random bytes as hex, stored only as SHA-256 lowercase hex (same as `index.ts`).
- Heartbeat every 2 minutes; offline after 5 minutes; the pending-link hint (#12) is best effort.
- Owner invites and photo cleanup come later (see schema-todo.md).

#### Scanner light ring and handover (2026-12-15)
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

### 11.2 Roadmap items (docs/roadmap.md)

Wave 1 = before the first real gym, Wave 2 = once one gym uses it, Wave 3 = later. "Decided" details (for #1, #14, #15, #22-#24, #27, #29, #34-#43) are in `docs/roadmap.md` under "Details for decided features": treat them as fixed and ask before changing. Numbers in the status column are from the time each item was built: rules-check totals such as 52, 72, 153, 180 or 194 were the totals then (today 232), and "all 57 tables matched" in #9 counts every table of the restored copy, including Supabase's own `auth` and `storage` tables (FitTap's own: 35 in `public`).

| # | Item | Wave | Status in roadmap.md |
|---|---|---|---|
| 11 | Treat stock cards as unknown, not disabled | Wave 1 | done (schema applied, tested) |
| 22 | Privacy notice at registration | Wave 1 | done (mock), text is a draft |
| 9 | Daily backups and a tested restore | Wave 1 | done: `scripts/backup.ps1` (database + pictures) and `scripts/restore-test.ps1`; restore tested 2026-12-10, all 57 tables matched. Keep backing up weekly and before migrations |
| 27 | GCash/Maya QR code shown at payment | Wave 1 | done (mock) |
| 3 | Onboarding checklist per gym | Wave 1 | done (mock) |
| 7 | Health alerts: scanner offline, gym inactive 3+ days, overdue | Wave 1 | done (mock) |
| 1 | Hybrid pricing: setup fee + monthly subscription + annual prepay | Wave 1 | done (mock), prices not validated |
| 2 | On-site setup and 1-hour staff training | Wave 1 |  |
| 5 | Support via Messenger with a promised reply time | Wave 1 |  |
| 24 | Owner feedback: quarterly call and a feedback button | Wave 1 | done (mock), link is a placeholder |
| 28 | Scanner heartbeat | Wave 1 | server side done (schema applied, tested); firmware 1.4.0 heartbeat and check-in tested in the Wokwi simulator (2026-12-10, certificate check skipped there), not yet tested on hardware |
| 30 | Delete picture files that are no longer needed | Wave 1 | done (written, tested on a local copy 2026-12-10); live after `db push`, deploying `storage-cleanup` and the Vault URL (go-live.md step 2) |
| 31 | Phone notifications live | Wave 1 | open (setup only) |
| 36 | "FitTap-Setup" Wi-Fi page on the scanner, plus setup mode | Wave 1 | built without hardware (2026-12-14): website page + firmware 1.5.0 setup mode written; firmware compiles (2026-12-15), not hardware-tested |
| 35 | Add, reorder, remove the scanner's Wi-Fi networks from the website (while online) | Wave 1 | built without hardware (2026-12-14): migration (52/52 rules checks, local copy), check-in function (curl-tested locally), Settings > Scanner Wi-Fi, firmware 1.5.0 written. Migration applied, function deployed and website pushed 2026-12-14; firmware compiles (2026-12-15), not hardware-tested |
| 34 | Scanner Wi-Fi setup over Bluetooth from the website | Wave 1 | built without hardware (2026-12-14): website Bluetooth flow (simulated scanner on sample data) + firmware NimBLE code written; firmware compiles (2026-12-15), not hardware-tested |
| 23 (minimal) | Anonymize member | Wave 1 | done (mock) |
| 43 | Walk-in price + receipt pictures for member payments | Wave 1 | built 2026-12-23 on branch `walkin-price-and-proof` (0 of 306 rules checks on a local copy, browser 59/59); live 2026-12-23 |
| 42 | Admin income dashboard + "Mark gym as lost" | Wave 1 | built 2026-12-22 on branch `redesign-and-notices` (0 of 194 rules checks failed on a local copy); database live 2026-12-22, website live after the merge |
| 41 | Daily cash closing report | Wave 1 | built 2026-12-22 on branch `redesign-and-notices` (0 of 180 rules checks failed on a local copy); database live 2026-12-22, website live after the merge |
| 40 | Card sharing protection | Wave 1 | built 2026-12-22 on branch `redesign-and-notices` (0 of 153 rules checks failed on a local copy, browser 30/30); database live 2026-12-22, website live after the merge |
| 15 | Freeze membership (injury, travel) | Wave 2 | done: server side (schema applied, tested); website Freeze/Unfreeze on the member profile (2026-12-10, tested on sample data) |
| 14 | Renewal reminders by SMS | Wave 2 | phase 1 live (2026-12-10): Send reminder on the dashboard's Expiring list and the member profile, recorded so it is not sent twice. Update 2026-12-22 (branch `redesign-and-notices`, not live): renamed **Text**, only with the member's consent, owner-editable template |
| 23 | Full data export per member and per gym, and per-gym deletion | Wave 2 | part done 2026-12-22 (branch `redesign-and-notices`): gym CSV export of payments, check-ins and members with a date range, confirm step and logging. Per-member export and per-gym deletion still open |
| 21 | Monthly summary for the owner (income, check-ins, expiring) | Wave 2 |  |
| 12 | Scanner shows "Tap card to link" while a link request waits | Wave 2 | server side done; firmware 1.4.0 shows "Link card / Tap card for <name>" (best effort, up to 2 minutes), not yet tested on hardware |
| 6 | Read-only "View as gym" for support | Wave 2 | done (mock) |
| 13 | Rotate or revoke a scanner token | Wave 2 | done (mock) |
| 4 | Owner guide in Filipino and Bisaya with short videos | Wave 2 |  |
| 8 | Spare scanner swap within 24 to 48 hours | Wave 2 |  |
| 32 | Load each screen only when it is opened | Wave 2 | done (2026-12-10) |
| 10 | Offline mode on the scanner (cached list, queued check-ins) | Wave 3 |  |
| 20 | Online payments through a GCash/Maya provider | Wave 3 |  |
| 33 | Gyms pay their FitTap subscription in the website | Wave 3 |  |
| 25 | Multiple branches per owner | Wave 3 | plan written; build on a new branch `multi-branch` from `main` after `redesign-and-notices` is merged |
| 29 | Owner "Report scanner lost or stolen" | Wave 3 |  |
| 37 | Support chat (owner ↔ platform admin) | Reserved | Wave 1. Built 2026-12-14 (migration 20261214040000, Support > Chat, Admin > Support chat); live 2026-12-15 |
| 38 | Scanner repair tickets | Reserved | Wave 1. Built 2026-12-14 (website + migration 20261214020000, 72/72 rules checks and 25/25 browser checks); live 2026-12-15 |
| 39 | Email notifications to the platform admin | Reserved | Wave 1. Built 2026-12-14 (migration 20261214030000, `send-email` function, Admin > Settings); live 2026-12-15, Resend key still to set |

### 11.3 Ideas (not planned) and dropped

- Idea #17: bulk card registration from the supplier's CSV of chip UIDs (pasting "UID, number" lines already works).
- Idea #18: photo-printed cards as a premium option.
- Idea #19: printable payment receipt (not an official BIR receipt).
- Idea #26: door lock or turnstile control, only after the scanner is proven reliable.
- Idea S12: warn when the same GCash/Maya reference number is used twice (not decided).
- Suggested, not decided: automatic access reminders 7, 3 and 1 days before a gym's end date (one change in `daily_notifications()`).
- **Dropped #16:** member portal and member logins. Too much work for little benefit; members ask the front desk or read the days left on the scanner.

## 12. Open tasks, in order

Codes: M = must before the first gym, S = should, # = roadmap item (details in `docs/HANDOVER.md` section D and `docs/remaining-tasks.md`).

### 12.1 Part A: now, no hardware

| # | Task | Done when |
|---|---|---|
| A1 | Phone test, release step 5 (`docs/FitTap-Phone-Test.pdf`) | Every box is ticked on iPhone Safari and Android Chrome (pictures also on iPhone Chrome); problems are fixed or written down. If a step fails: note the section number and what the screen showed, fix it on `redesign-and-notices`, test it on sample data, let Vercel rebuild the preview, then redo that section. Merge only when every section passes |
| A2 | Merge `redesign-and-notices` into `main` (step 6; the owner pushes) | Vercel's production deploy is green, fit-tap.vercel.app shows the new screens, an owner sign-in and a "Text" work; the preview line is removed from Redirect URLs |
| A3 | Live performance tests 1-3 (step 7) with `scripts/perf/tap-live.mjs` | Test 1 (50 taps: median ≤ 1.5 s, max ≤ 3 s), test 2 (server time p95 ≤ 500 ms) and test 3 (cold start ≤ 3 s) are in `docs/perf-report.md`. Use a new token for "TEST scanner (no device)" (Admin > Scanners > Rotate token), put it straight into an environment variable, never print it; clean up with `cleanup-live.sql`; revoke the token right after (offline alerts only watch active scanners) |
| A4 | Copy `Documents\FitTap-backups` off the PC; save the login recovery codes (M4) | The newest backup folder is on an encrypted USB drive or in a private cloud folder |
| A5 | Make the restore complete (found 2026-12-22) | A written restore step re-creates the 14 storage policies and 7 timers from the migrations and the `send-push` webhook, and a restore test checks them |
| A6 | Back up every week and before every migration | Ongoing |
| A7 | Decide the heartbeat interval before 10 gyms | The choice is in `decisions.md` (options: 5 minutes with offline after 12, about 28 scanners; skip after a tap; or Pro) |
| A8 | Publish the Google sign-in app with FitTap's own OAuth client (M5) | A Google account that is not a test user reaches "Waiting for approval" |
| A9 | Phone notifications (#31, M6, `docs/go-live.md` step 8) | A phone shows a notification while FitTap is closed (Android, and an iPhone with FitTap on the Home Screen) |
| A10 | Full test run on the live site (M2) | Owner, staff and admin each finish `docs/go-live.md` step 7 on a phone, including an iPhone |
| A11 | Sentry alert rule (S22) | The email from Admin > Settings > For testing > Send test error arrives |
| A12 | Facebook page (S9) | Its link is in Admin > Settings |
| A13 | Maybe: faster Renew (draw 50 members in its picker) | Renew opens in under 1 s at phone speed |
| A14 | After the merge: multiple branches (#25), plan in `docs/multi-branch-plan.md` | The owner answered its 3 questions; build later on a new branch `multi-branch` from `main` |
| A15 | Redesign the other screens, **one screen per commit**, following `docs/design-spec.md` (5.5): Members, Member profile, Register member, Renew, Walk-in, Link card, More, Plans, Reports, Cash closing (check), Scanners, Set up scanner Wi-Fi, Card orders, Staff, Settings, Support, New ticket, Ticket, Dashboard (desktop), Login; then the 15 admin screens | Each screen matches the spec at 375 px and on a computer, nothing it does changed (same buttons, data and wording), lint and build pass, and it was checked on sample data |

### 12.2 Part B: the scanner

| # | Task | Done when |
|---|---|---|
| B1 | Order the parts (M15), including the 5 added in 9.1 | Every part of 9.1 is bought and checked |
| B2 | Learn the basics (learning guide stages 0-3) | Each stage's exercise works |
| B3 | Install Arduino IDE; Verify 1.4.0 and 1.5.0 | Both compile in the IDE |
| B4 | Test each part alone | The LED blinks, the OLED shows text, the PN532 reports its firmware |
| B5 | New token: rotate the old "Front door" token or register a new scanner (it once appeared in a screenshot; whether it was already rotated is **unverified**, so treat it as exposed) | The old token is rotated (Admin > Scanners > Rotate token) or the scanner is revoked |
| B6 | 1.4.0 on a real board (M10, Part B; heartbeat test in `docs/testing-schema.md` part 3, #28) | Every row of the Part B table matches |
| B7 | 1.5.0 on a real board (M12, M14, #34-#36; Parts C and D) | C1-C7 and Part D pass; holding the button 5 s opens setup mode |
| B8 | Watchdog and card reader check (M13, C8) | C8 passes |
| B9 | 24-hour memory test (Part E) | No restart in 24 h and the lowest free memory stays above 40 KB |
| B10 | Solder, box, durability tests | Every durability item in 9.5 is ticked |
| B11 | Build the spare (#8: 1 spare per 5 gyms) | The spare passes the same tests |
| B12 | LED ring (S10), a new firmware version based on 1.5.0 | The ring shows allowed/denied/ready and the tap tests still pass |
| B13 | Final case (acrylic or 3D-printed wedge) | Real parts measured; cards read through the lid |

### 12.3 Part C: before the first paying gym

| # | Task | Done when |
|---|---|---|
| C1 | Privacy notice review (#22, M16), also the text-reminder part and Sentry (USA) | The reviewed text is live with a new `PRIVACY_VERSION` and without "DRAFT" |
| C2 | Check prices with owners (#1, M17) | 2 or 3 owners said what they would pay |
| C3 | Gym agreement (M18; draft in `docs/drafts/`) | Reviewed by someone with legal knowledge and signed by the first gym |
| C4 | Receipts, BIR and business registration (M19) | An accountant answered `docs/drafts/accountant-questions.md` |
| C5 | Buy a domain and move to a host that allows business use (M9) | Login, an email link and a phone notification work on the new address |
| C6 | Setup visit, 1-hour training (#2), support promise (#5) (M20) | Both are written down |
| C7 | Owner guide with short videos in Filipino or Bisaya (#4, S1) | An owner can do the main tasks alone |
| C9 | **Change a gym's fees after the gym is made**. **Done 2026-12-23** (migration `20261225000000_gym_fees.sql`, live): Admin > Gyms > a gym > **Change fees**. The monthly fee counts from the next payment (payments already made keep their amount); the setup fee can't change once it is paid; admin only, both fees above zero, audit log; 11 rules checks | The admin can change the monthly fee and the setup fee on the gym's page, with an audit log line |
| C8 | **Move a scanner (S4)**, moved here from Part D on 2026-12-22. **Built 2026-12-23, live since 2026-12-23** | The admin registers a scanner **without a gym** (in stock), loads its token at home, and later picks the gym on the phone (Admin > Scanners); the scanner then gets the new gym's Wi-Fi list and keeps a network just set at the new gym; rules checks cover it |

**C8 as built (migration `20261224000000_move_scanner.sql`, Admin > Scanners):**
- `admin_register_scanner` takes no gym: the scanner is `in_stock`, not a default. New `admin_move_scanner(scanner, gym, hardware status)`: admin only, working scanners only, one transaction, audit log for both gyms. In stock and in repair mean no gym. The token and the scanner ID never change; no firmware change.
- Default: the old gym's next working scanner takes over; at the new gym it is the default only if the gym has none.
- Wi-Fi traps solved: on every move (also to stock or repair) the scanner's `wifi_version_applied` becomes the higher of its own value and the old gym's `wifi_version` (it may hold the old gym's newest list without having reported it), and the new gym's `wifi_version` goes above both, so the scanner always fetches the new list; `wifi_ssid`, `wifi_rssi`, `local_ssid` are cleared and `forget_local` is set to false (an old "Forget" cannot delete the new Wi-Fi).
- `last_seen_at` is cleared (no false "offline" notice or ticket for the new gym); a waiting card link on the scanner is cancelled; the back-online job only closes a ticket while the scanner is still at the ticket's gym. Old check-ins and tickets stay with the old gym.
- A scanner without a gym answers "unauthorized" (screen: "Scanner revoked", 1.6.0: "Not active"); the website says so on in-stock and in-repair scanners.
- Tested: rules check 0 of 260 on a local copy (28 Move checks, including the Wi-Fi list number after gym A to B and gym A to stock to B, including no false offline notice or ticket after a move), sample data in the browser at 390 px. Live since 2026-12-23. Not yet: the phone test, a real scanner.

### 12.4 Part D: after one gym uses it, and Part E: later

- #21 monthly summary for owners; #23 full data export and deleting a gym's data; #24 feedback call every 3 months.
- S2 automated tests and a GitHub check (done when each push runs lint and build); S3 Deno checks (done when `deno lint`, `deno check` and `deno test` pass); S6 freeze rule mismatch in `memberAccess()` (`src/lib/membership.ts`).
- Later: Supabase Pro (about US$25 a month) before about 17 scanners; #10 offline mode; updates over Wi-Fi (OTA); #29 owner "Report scanner lost"; #33 gyms pay in the website; #14 phase 2 automatic SMS (costs per text, needs a DTI-registered sender name); #20 online payments (needs a registered business); emails to owners once there is a domain (first: the access notice).
- Already done by the branch (live after the merge): S5 "load only recent data" (performance fix 1). Done 2026-12-22: S11 (`README.md` now points to these docs).

## 13. Commands (PowerShell, in the project folder)

Open VS Code > Terminal > New Terminal; the prompt must end with `Fit-Tap>`. `npx`, `git`, `docker` go in PowerShell; `select`/`insert` go in the Supabase SQL Editor.

### 13.1 Run and build the website

| Want to | Type |
|---|---|
| Install packages (new PC or after a pull) | `npm install` |
| Start the website (live database if `.env.local` has the keys) | `npm run dev` (stop: Ctrl+C) |
| Start it with sample data only | `$env:VITE_USE_SAMPLE_DATA = 'true'; npm run dev` |
| Type check | `npx tsc -b` |
| Code style | `npm run lint` |
| Type check + production build | `npm run build` |
| Serve the build | `npm run preview` |
| Open the built site in headless Chrome, every address (before every merge) | `npm run check:build` |
| Check the live site after every deploy (must show "Continue with Google") | `npm run check:build -- --live` |

### 13.2 Back up and test the restore (Docker Desktop running)

```
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1
```

The backup goes to `Documents\FitTap-backups\<date_time>` (roles, schema, data, pictures). The restore test loads it into a local Docker copy and compares every table. Back up weekly and before every migration.

### 13.3 Push a migration to live (with the owner's OK)

```
npx supabase migration list --remote
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

Always write `--remote`; without it the command goes to a local database. A tool (not a person) running a live change gets "Confirmation required ... Nothing was changed": add `--yes` only after the owner approved that exact change.

### 13.4 Read-only questions to live

```
npx supabase db query --remote --read-only "select count(*) from public.gym"
```

The read-only role cannot call some functions (for example `manila_today()`): write `(now() at time zone 'Asia/Manila')::date` instead.

### 13.5 Test a migration on a local copy

```
powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1 -KeepRunning
docker cp supabase\tests\rules_check.sql supabase_db_fittap-restore-test:/tmp/rules_check.sql
docker exec supabase_db_fittap-restore-test psql -q -U postgres -d postgres -f /tmp/rules_check.sql
npx supabase stop --no-backup --workdir "$env:TEMP\fittap-restore-test"
```

Apply the new migration to the copy (`docker cp` it, then `psql -v ON_ERROR_STOP=1 --single-transaction -f`) before the rules check. Stop the copy afterwards: it holds real data.

### 13.6 Rules check on live

```
Get-Content supabase\tests\rules_check.sql -Raw -Encoding UTF8 | Set-Clipboard
```

Paste into a new Supabase SQL Editor snippet, press **Run**, and choose **Run without RLS** when asked. Good: the first line of the red box says `0 of 271 failed` (since 2026-12-23).

### 13.7 Deploy

- Edge Function: `npx supabase functions deploy <name> --no-verify-jwt` (database first).
- Secrets: `npx supabase secrets list`; `npx supabase secrets set NAME=value` (no spaces around `=`).
- Website: merging or pushing to `main` deploys production on Vercel in 1-2 minutes; any other branch gets a private preview. A bad deploy: Vercel > Deployments > the last good one > **Promote** (Instant Rollback).

### 13.8 Git

`git status` (never `secrets.h`, `.env.local` or a backup in the list), `git add <files>`, `git commit`, `git push`. Undo a pushed commit with `git revert <commit>`; never `git push --force`.

### 13.9 Google sign-in on a Vercel preview

Supabase > Authentication > URL Configuration > Redirect URLs > Add URL: `https://fit-tap-git-<branch>-duggyparins-projects.vercel.app/**` (for this branch: `https://fit-tap-git-redesign-and-notices-duggyparins-projects.vercel.app/**`). The website sends Google back to `<its own address>/`. The Site URL stays `https://fit-tap.vercel.app`. Previews need a Vercel login first (Deployment Protection).

### 13.10 Rebuild this PDF

```
node scripts/build-pdf.mjs docs/FitTap-Complete.md
```

It needs Node.js and Google Chrome or Microsoft Edge (no packages). It writes `docs/FitTap-Complete.pdf` and prints the page count. `--phone` makes a phone-size PDF (for example `node scripts/build-pdf.mjs docs/FitTap-Phone-Test.md --phone`); `--out <file>` writes elsewhere. The Markdown file is the source: edit it, then rebuild. The screens table (5.2) and the database tables (6.1-6.6) were generated from the code and migrations on 2026-12-22 (the generator was a one-time helper, not in the repo). After a new migration or screen, add its rows to those tables by hand and fix the counts at the top of each.

### 13.11 A new PC

Install Node.js LTS, Git, VS Code, Docker Desktop. `git clone https://github.com/Duggyparin/Fit-Tap.git`, `npm install`, copy `.env.example` to `.env.local` and fill in the two public values, `npx supabase login`, `npx supabase link --project-ref <project-ref>`.

## 14. Problems we already had

| What you see | Why | Fix |
|---|---|---|
| "Could not load FitTap" after a migration (2026-12-14) | A new `scanner` column was not granted to the website | Grant the column in a new migration (`20261214010000_scanner_wifi_grants.sql`); the rules check now catches it |
| Rules check on a local copy fails permission checks (10 of 232, 2026-12-22) | Loading a backup into a fresh local Supabase adds Supabase's default grants | Before loading data: revoke all on the public tables, sequences and functions from `anon`, `authenticated`, `service_role`, then replay the backup's own GRANT/REVOKE lines. Then 0 of 232 |
| The backup has no storage policies, timers or webhook (found 2026-12-22) | `supabase db dump` leaves out the storage schema's policies, `cron.job` rows and the webhook | After a real restore, re-run the storage-policy and `cron.schedule` parts of the migrations and re-create the webhook (task A5) |
| "Confirmation required ... Nothing was changed" | The CLI asks before live changes, and a tool cannot press Y | Run it yourself, or add `--yes` after the owner approved |
| `permission denied for function manila_today` in a read-only query | The read-only role may not call it | Use `(now() at time zone 'Asia/Manila')::date` |
| Git Bash changes `/tmp/...` paths for `docker cp` | MSYS path conversion | Use PowerShell, or `MSYS_NO_PATHCONV=1`; copy files from a normal folder |
| `supabase storage cp` fails with a `C:\` source path | The CLI misreads Windows paths | Run it from inside the folder with a relative path |
| The old loader lost 2 of 4,377 rows | Paging without a unique sort key | Fixed in performance fix 1 (sort by a unique key too) |
| `db push` says up to date, but live did not change | It went to the local database | Add `--remote` |
| Rules check: `duplicate key ... nfc_card_card_uid_key` | Old test card IDs clashed with real data | Use the current `rules_check.sql` |
| Rules check ends in a red error | On purpose: it undoes its test data | Read the first line: `0 of 271 failed` |
| `Invalid secret pair` | A space after `=` | `NAME=value` |
| Certificate error on deploy | Avast checks the connection | Add `--use-api` |
| Email "Not sent: no notify_email set" / "Failed ... 403" | No address saved / not the Resend account's address | Admin > Settings > Save email settings; use the same address or verify a domain |
| Owner cannot log in with Google | App in testing, or the address is missing in Redirect URLs | Publish (M5); check Redirect URLs (13.9) |
| Project paused | 1 week without activity on Free | Supabase dashboard > Restore project |
| Wokwi: "HTTPS failed" | The simulator's certificate check is unreliable | `TEST_SKIP_CERT_CHECK` in Wokwi only, never on a real scanner |
| "Stopped / Scanner revoked" | Wrong, rotated or revoked token | Rotate in Admin > Scanners, update `secrets.h`, upload |
| `npm is not recognized`, `ENOSPC`, Docker API not reachable | No Node.js; disk full; Docker engine stopped | Install Node LTS; free space (`Get-PSDrive C`); open Docker Desktop and wait for "Engine running" (else `wsl --shutdown`) |

More scanner problems: `docs/hardware-test-guide.md` Part G.

## 15. Limits and costs

| Service | Free limit or rule | What it means for FitTap |
|---|---|---|
| Supabase Edge Functions | 500,000 calls a month (Pro: 2 million, then US$2 per million; checked 2026-12-22) | One scanner: 720 heartbeats + about 300 taps a day = about 30,600 calls a month. **Over the limit at 17 scanners** (16 = 98%). Heartbeats are 71%. Decide the interval before 10 gyms (task A7) |
| Supabase project | Pauses after 1 week without activity; no automatic backups | A running scanner keeps it awake. Back up by hand |
| Supabase database, storage, transfer | Limits exist (**unverified**: check supabase.com/pricing) | Look at Supabase > Usage once a month |
| Supabase Realtime | 200 connections, 2 million messages a month, 100 a second (from `decisions.md`) | Enough for the Check-ins screens of many gyms |
| Supabase Pro | About US$25 a month (check the price first) | Move before about 17 scanners; adds daily backups |
| Vercel Hobby | **Personal, non-commercial use only** | Move before a gym pays: Cloudflare Workers static site (free; read its terms starting 2027-01-15), Netlify Free (300 credits a month; the site stops when they run out), or Vercel Pro (US$20 a month) |
| Domain | None (`fit-tap.vercel.app`) | Buy one before the first gym (yearly cost, **unverified**), so the address never changes; Resend needs it to email owners |
| Resend free | The test sender only delivers to the account's own address | Emails go to the admin only until a domain is verified |
| Sentry free | Errors only (no tracing, replay, logs) | Enough |
| SMS | Not built | Automatic SMS (for example Semaphore) costs per text and needs a DTI-registered sender name |
| Hardware | About ₱1,300-2,600 per basic scanner (**unverified**) | Keep 1 spare per 5 gyms |

## 16. Ready prompts for the next tasks

Give the AI this PDF first. Each prompt says what to read, what not to touch and when it is done.

**1. Help with the phone test**
> Read sections 1, 2 and 12 (A1) of FitTap-Complete.pdf. I'm doing the phone test in docs/FitTap-Phone-Test.pdf on the Vercel preview. I'll tell you the section and what I see. If something is wrong, explain the likely cause in plain words, find the file in the repo, and propose a fix on branch redesign-and-notices. Don't change live data. Don't push.

**2. Merge the branch**
> Read sections 1.3, 2.4 and 13.7. The phone test passed. Give me the exact steps to merge redesign-and-notices into main and push, what to check on fit-tap.vercel.app afterwards, and how to roll back with Vercel if it breaks. Also remind me to remove the preview line from Supabase Redirect URLs.

**3. Live performance tests 1-3**
> Read section 12 task A3 and docs/perf-report.md. Plan the live tests 1-3 with scripts/perf/tap-live.mjs on the TEST - FitTap gym. The token must go straight into an environment variable and never be printed. Show me every command first and wait for my OK. After the run, update docs/perf-report.md and revoke the token.

**4. Complete backups and restore**
> Read sections 13.2 and 14 (the backup gap). Plan how scripts/backup.ps1 and scripts/restore-test.ps1 can also cover the 14 storage policies, the 7 pg_cron jobs and the send-push webhook (for example by re-running those parts of the migrations after a restore), and how the restore test checks them. Plan only. Never print backup content.

**5. Decide the heartbeat interval**
> Read sections 3.2, 8.4 and 15. Compare the heartbeat options for the 500,000 free Edge Function calls (5 minutes with offline after 12; skip the heartbeat after a tap; Pro). Show the numbers for 5, 10, 20 and 30 scanners, and what changes in firmware 1.5.0, scanner_heartbeat and the website. Firmware 1.4.0 must not change. Wait for my decision before any code.

**6. Publish the Google sign-in app (M5)**
> Guide me step by step, with exact clicks, to make FitTap's own Google Auth Platform project: branding with the /privacy link, publish the app, create a web client, put its Client ID and secret into Supabase > Authentication > Providers > Google, and test with an account that is not a test user. Never ask me for the secret itself.

**7. Phone notifications (M6, #31)**
> Read sections 4.2 and 7 (send-push) and docs/go-live.md step 8. Guide me through making the VAPID keys, setting the Supabase secrets, deploying send-push with --no-verify-jwt, making the Database Webhook with the x-push-secret header, and adding VITE_VAPID_PUBLIC_KEY in Vercel. Use placeholders for every secret. Test on Android and on an iPhone with FitTap on the Home Screen.

**8. Order the parts and build on the expansion board**
> Read section 9. I'm a beginner in electronics. Make my shopping checklist for one scanner and one spare, then guide me through the 30-pin ESP32 expansion board: jumper on 3.3 V, then each part alone: LED, OLED, PN532. One step at a time; tell me what I should see and wait for my answer.

**9. Firmware 1.4.0 on the real board (M10)**
> Read sections 8 and 9.5. Guide me through docs/hardware-test-guide.md Part B one step at a time. I'll paste Serial Monitor lines, but never my secrets.h. Don't change firmware/gym_scanner. If a test fails, explain why before suggesting anything.

**10. Firmware 1.5.0 tests (M12-M14)**
> Read sections 8 and 9. Guide me through Parts C, D and E of docs/hardware-test-guide.md on my board, including the watchdog test C8 and the memory numbers (minimum free heap above 40 KB during an HTTPS tap). Change only firmware/gym_scanner_1_5 if a fix is needed, keep the tap speed and the Bluetooth protocol in src/lib/wifiSetup.ts the same, and log ESP.getFreeHeap() and getMinFreeHeap() when memory use changes.

**11. Redesign one more screen (A15)**
> Read sections 2, 5.4 and 5.5 of FitTap-Complete.pdf, then docs/design-spec.md and the Check-ins screen (src/pages/CheckinsPage.tsx, src/components/CheckinItem.tsx, Badge.tsx, Card.tsx) as the example. Redesign only <screen name> (task A15) on branch redesign-and-notices. Change only how it looks: same address, buttons, data, actions and wording; no change in src/lib/data.ts, adminData.ts or the database. Use the color tokens, Card and Badge, 44 px tap targets, labels on every field, and check it at 375 px wide and on a computer with sample data ($env:VITE_USE_SAMPLE_DATA = 'true'; npm run dev). Run npx tsc -b, npm run lint and npm run build. Show me before and after, then wait for my OK before the commit. One screen per commit.

**12. Install the first gym (9.7)**
> Read sections 2, 8 and 9.7. I'm installing a scanner at <gym>. Tell me which version (one visit or two) fits, make my packing list, then guide me one step at a time; wait for what I see after each step. Never ask for the token or secrets.h content.

## 17. Word list

| Word | Meaning |
|---|---|
| A1, B5, M10, S13, D4 ... | Item codes. A-E (with a number) are the tasks in section 12 of this PDF. M1-M20 (MUST before the first gym, HANDOVER section D1) and S1-S22 (SHOULD soon after, D2) come from `docs/HANDOVER.md`; D3 (later) and D4 (the scanner build) are sections of that file. The items that still matter are copied into section 12 |
| Admin (platform admin) | The project owner's role: sees all gyms in `/admin` |
| Anon key | Public Supabase key in the website; safe because of RLS |
| Anonymize | Remove a member's personal details but keep the money and visit records |
| Branch / merge | A separate line of commits / joining it into `main` (which is live) |
| Expansion board / perfboard | Board the ESP32 plugs into, with G, V and S pins for every GPIO (the main build) / board with holes for soldering (later option) |
| Card UID | The factory number inside an NFC card (hex) |
| Edge Function | A small server program on Supabase (Deno) |
| ESP32 | The scanner's small computer with Wi-Fi and Bluetooth |
| Firmware | The program on the ESP32 (1.4.0, 1.5.0) |
| GPIO | A numbered signal pin of the ESP32 |
| Heartbeat | The scanner's "still here" message every 2 minutes |
| Heap | The ESP32's free memory; must stay above 40 KB |
| I2C / SPI | Two ways chips talk: the screen uses I2C, the card reader SPI |
| Migration | One SQL file that changes the database; applied once, in order |
| NTAG215 | The NFC card type FitTap uses (13.56 MHz) |
| OLED | The small screen on the scanner |
| pg_cron | Timers inside the database |
| PN532 | The NFC card reader board |
| Preview | Vercel's private copy of a branch's website |
| Realtime | Supabase pushing new rows to the website at once |
| Redirect URL | An address Google sign-in may return to |
| Repeat tap | A second tap soon after a check-in (card sharing protection, #40) |
| RLS | Row Level Security: database rules about who sees which rows |
| Rules check | `supabase/tests/rules_check.sql`, 271 security checks |
| Sample data | Built-in fake data; nothing reaches Supabase |
| `search_path = ''` | Makes a function use full names only (safer) |
| Security definer | A function that runs with its owner's rights, after its own role check |
| Service-role key | The all-powerful key; only in Edge Functions |
| Test gym | A gym marked `is_test`; counted nowhere |
| Token / token hash | A scanner's password / its SHA-256 fingerprint stored in the database |
| Vault | Supabase's encrypted secret store |
| View as gym | The admin opening a gym's screens read-only |
| Walk-in | A one-day visit paid at the door |
| Wokwi | Online ESP32 simulator |
