# FitTap handover

Written 2026-12-15, so you (and GitHub Copilot) can finish FitTap.
Facts were checked against the code, the docs and the live project.
Anything that could not be checked is marked **unverified**.

Short on time? Read section C (what works), section E (what to do next) and
section H (how to ask Copilot).

Numbers like #28 are roadmap items. They are explained in
[roadmap.md](roadmap.md).

---

## A. The project in one page

**What it is.** FitTap is a check-in and membership system for small gyms in
the Philippines. A member taps an NFC card at the door. The scanner asks the
server if they may enter. The gym runs members, renewals, payments and reports
on a website made for phones.

**Who uses it**

| Person | What they do |
|---|---|
| Platform admin (you) | Adds gyms, approves owners, registers scanners, handles card orders, billing and support |
| Gym owner | Runs the whole gym: members, plans, money, staff, settings |
| Gym staff | Registers members, renews, records walk-ins, checks people in. No reports or settings |
| Member | Only taps a card. No login and no app (decided) |

**How the parts connect**

```
 Card tap
    |
    v
 Scanner (ESP32 + PN532)          firmware 1.4.0 or 1.5.0
    |  HTTPS + scanner token
    v
 Edge Function "checkin"          Supabase
    |
    v
 Database (PostgreSQL)            decides, saves the check-in
    ^
    |  reads (RLS) and saves (database functions)
 Website (React)                  hosted by Vercel
```

- The **server** decides every tap. The scanner keeps no member list.
- The website only **reads** tables. Every change goes through a database function that checks the role again.
- Timers in the database (pg_cron) send emails, reminders and clean-up jobs.

**Addresses**

| What | Where |
|---|---|
| Website | https://fit-tap.vercel.app |
| Code | https://github.com/Duggyparin/Fit-Tap (**public**: anyone can read it) |
| Supabase project ref | `<project-ref>`: see Supabase > Project Settings > General (not a secret, but kept out of this public file) |
| Scanner address (CHECKIN_URL) | `https://<project-ref>.supabase.co/functions/v1/checkin` |

The whole Git history was scanned on 2026-12-15: no real keys, tokens or
passwords were found. Keep it that way, because the repo is public.

**Folders**

| Folder | What is in it |
|---|---|
| `src/pages/`, `src/pages/admin/` | One file per screen (gym / admin) |
| `src/components/`, `src/layouts/` | Shared buttons, forms, menus |
| `src/lib/data.ts` | ALL gym data access |
| `src/lib/adminData.ts` | ALL admin data access |
| `src/lib/live.ts` | Login, loading, saving, pictures |
| `src/mock/` | Sample data for trying screens safely |
| `supabase/migrations/` | The database, one file per change |
| `supabase/functions/` | The 5 server functions |
| `supabase/tests/` | `rules_check.sql` (232 security checks) |
| `firmware/gym_scanner/` | Firmware 1.4.0. The fallback. **Do not change** |
| `firmware/gym_scanner_1_5/` | Firmware 1.5.0 with Wi-Fi setup. Compiles; not tested on a board |
| `firmware/wokwi/` | Simulator files |
| `scripts/` | Backup and restore test |
| `docs/` | Plans, decisions, guides |
| `design/` | Old Figma exports. Not part of the app. Ignore |

`README.md` is still the standard Vite text. It says nothing about FitTap.

---

## B. Accounts and services

Secret **names** only. Never write the values in a file, a chat or a screenshot.

### The services

| Service | Used for | Where its settings are |
|---|---|---|
| GitHub | Stores the code. A push to `main` updates the website | github.com/Duggyparin/Fit-Tap |
| Vercel (Hobby, free) | Hosts the website | vercel.com > Fit-Tap > Settings |
| Supabase (Free) | Database, login, pictures, functions, timers | supabase.com/dashboard > Fit-Tap |
| Resend (free) | Emails to you about tickets and chat | resend.com, and FitTap Admin > Settings |
| Google Cloud | "Continue with Google" | console.cloud.google.com > Google Auth Platform |
| Push (VAPID keys) | Phone notifications. **Not set up yet** | Supabase secrets, a database webhook, Vercel |
| Wokwi | Scanner simulator | wokwi.com |
| Sentry (free, USA) | Error alerts from the website (errors only, personal details removed) | sentry.io > your project > Alerts |

### The secrets

| Name | Set where | Set now? | Back it up? |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `.env.local` and Vercel | Yes | No. Public value, in the dashboard |
| `VITE_SUPABASE_ANON_KEY` | `.env.local` and Vercel | Yes | No. Public value, in the dashboard |
| `VITE_SENTRY_DSN` | `.env.local` and Vercel (Production + Preview) | Yes | No. Copy it again from Sentry > Project settings > Client Keys |
| `VITE_VAPID_PUBLIC_KEY` | `.env.local` and Vercel | **No** | With the private key |
| `RESEND_API_KEY` | Supabase secrets | Yes | No. Make a new one if lost |
| `VAPID_PUBLIC_KEY` | Supabase secrets | **No** | **Yes** |
| `VAPID_PRIVATE_KEY` | Supabase secrets | **No** | **Yes.** If lost, every phone must turn notifications on again |
| `VAPID_SUBJECT` | Supabase secrets | **No** | No. It is `mailto:` + your email |
| `PUSH_WEBHOOK_SECRET` | Supabase secrets **and** the webhook header | **No** | **Yes**, or make a new one in both places |
| `fittap_project_url` | Supabase Vault | Yes | No. It is your project address |
| `fittap_cron_secret` | Supabase Vault | Yes | No. The database makes it by itself |
| Gym Wi-Fi passwords | Supabase Vault | When an owner adds them | No. Not in the backups; owners type them again |
| Google Client ID and Client secret | Supabase > Authentication > Providers > Google | Yes | No. Make a new secret if lost |
| Gmail app password (optional, invite emails) | Supabase > Authentication > Emails > SMTP | **unverified** | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase gives it to the functions | Yes | **Never copy it anywhere** |
| `SCANNER_TOKEN` | `secrets.h` on your PC, one per scanner | Per scanner | No. Rotate the token in Admin > Scanners |
| `WIFI_SSID`, `WIFI_PASS`, `CHECKIN_URL` | `secrets.h` | Per scanner | No |

Optional Supabase secrets, only if you want to change the default:
`EMAIL_FROM` and `SITE_URL` (used by `send-email`).

### What you must really keep safe

1. **Your logins** for Google, GitHub, Vercel, Supabase and Resend, with 2-step
   verification and its **recovery codes**. Keep the codes on paper or in a
   password manager. If you lose the Google account, you lose the admin login.
2. **The folder `Documents\FitTap-backups`.** It is only on this PC. Copy it to
   an encrypted USB drive or a private cloud folder. It holds real names and
   phone numbers, so never put it in GitHub.
3. The VAPID keys and webhook secret, once you make them.

---

## C. Current status

Meaning: **Live** = working on the real project. **Ready** = written, not
switched on. **Planned** = agreed, not built. **Dropped** = decided against.

The live project has 1 test gym (on trial), 2 members, 1 owner and 1 staff
account. No real gym uses it yet.

### Website

| Part | Status | Notes |
|---|---|---|
| Google login, admin approval, staff invites | Live | |
| Members, register with photo, profile, freeze | Live | Freeze is #15 |
| Link card (tap, recent taps, card number) | Live | Tested with the simulator only |
| Renew, walk-in, plans, dashboard, reports | Live | |
| GCash/Maya QR codes (#27) | Live | |
| Card orders with receipt | Live | |
| Renewal reminder by SMS (#14, phase 1) | Live | Opens the phone's own SMS app |
| Privacy notice (#22) | Live | Text is still a **draft** |
| Admin area: gyms, owners, scanners, billing, audit log | Live | |
| Monthly summary for owners (#21) | Planned | |
| Data export and gym deletion (#23) | Planned | Anonymizing a member is done |
| Owner "Report scanner lost" (#29) | Planned | |
| Gyms pay FitTap in the website (#33) | Planned | You record payments by hand today |
| Online payments (#20) | Planned, blocked | Needs a registered business |
| Member portal and member login (#16) | **Dropped** | |

### Database

| Part | Status | Notes |
|---|---|---|
| 28 migrations, up to `20261223100000_payment_index_time_ranges.sql` | Live | The last 12 were pushed on 2026-12-22 (after a backup, a dry run and a rehearsal on a local copy) |
| Security rules (RLS) | Live | See the two results below |
| Rules check, **local** copy | Passed | 2026-12-22: `0 of 232 failed`, on a copy of the real data with all 28 migrations |
| Rules check, **live** project | Passed | 2026-12-22: `0 of 232 failed`. No test data was left behind. Repeat after every migration (D, M3) |
| 7 timers (pg_cron) | Live | All runs of the last 7 days succeeded |
| Automatic anonymizing after 1 year | Live | |
| Moving a scanner between stock, gym and repair | Planned | No function yet |
| Offline check-in sync (#10) | Planned | |

### Edge Functions

| Function | Status | Who calls it |
|---|---|---|
| `checkin` | Live | The scanner, with its token |
| `invite-owner` | Live | The admin area |
| `storage-cleanup` | Live | A daily timer, with the Vault secret |
| `send-email` | Live | A timer every minute, when an email waits |
| `send-push` | **Ready**, not deployed | A database webhook (not created yet) |

### Notifications

| Part | Status | Notes |
|---|---|---|
| Bell in the website | Live | |
| Daily 8 AM notices (expiring, payment due) | Live | |
| Scanner offline notice after 30 minutes | Live | Firmware 1.4.0 or newer |
| Phone notifications (#31) | **Ready** | Needs keys, deploy, webhook (go-live.md step 8) |
| Emails to gym owners | Later | Needs your own domain |

### Support (#37, #38, #39)

| Part | Status | Notes |
|---|---|---|
| Tickets (#38) | Live | Owner ticket and admin reply worked on the live site |
| Automatic ticket when a scanner is offline | Live | Only from 6 AM to 10 PM |
| Emails to you (#39) | Live | Resend accepted the first 2 ticket emails on 2026-12-15 |
| Chat (#37) | Live | A first message was sent on the live site |

### Scanner Wi-Fi setup (#34, #35, #36)

| Part | Status | Notes |
|---|---|---|
| Database and `checkin` function | Live | |
| Website: Settings > Scanner Wi-Fi, and Set up scanner Wi-Fi | Live | Useful only with firmware 1.5.0 |
| Firmware side | Compiles | **Not tested on a real board** |

### Firmware

| Version | Status | Notes |
|---|---|---|
| 1.4.0 | Written. Works in the Wokwi simulator | **Not tested on real hardware.** Wi-Fi is fixed in `secrets.h` |
| 1.5.0 | Compiles (2026-12-15, 74% of the space). **Not tested on a real board** | Adds Wi-Fi setup, the setup button, memory reports, the watchdog and the card reader check |
| LED ring version | Planned | Needs new code. See section D |
| Updates over Wi-Fi (OTA) | Later | 1.5.0's memory layout leaves room for it |

### Backups

| Part | Status | Notes |
|---|---|---|
| `scripts/backup.ps1` | Works | Last backup: 2026-12-22 18:05, before the 12 new migrations were pushed. **Gap:** the dump has 0 storage rules, 0 timers (pg_cron) and 0 webhooks; after a restore, rebuild them from the migrations (14 storage policies, 7 timers) |
| `scripts/restore-test.ps1` | Works | Passed 2026-12-15 on that backup: all 67 tables match |
| Automatic backups | None | The Free plan has none. Back up by hand every week |
| Copy outside this PC | To do | See section B |

---

## D. All gaps

Each gap says what is missing, why it matters, the files, and how you know it
is done.

### D1. MUST, before the first gym

#### Software

**M1. Contact address: done 2026-12-15**
- `SUPPORT_EMAIL` in `src/lib/config.ts` is now your real Gmail. It shows on the public privacy page (`/privacy`), in the member privacy notice, in Settings and behind "Send feedback".
- `FEEDBACK_URL` is empty on purpose: "Send feedback" opens an email. Put a Messenger link there later if you want one.
- To use another address later, change that one line and raise `PRIVACY_VERSION`.

**M2. Full test on the real project**
- Missing: one complete run of every flow.
- Why: the screens were mostly tested with sample data.
- Files: go-live.md step 7.
- Done when: owner, staff and admin each finish their steps, on a phone too. Include one iPhone.

**M3. Security check on the live project: done 2026-12-15**
- Result (2026-12-22): `0 of 232 failed` on the live project, and on a local copy. **Run it again after every migration.**
- Why: it proves one gym cannot see another gym's data.
- Fixed 2026-12-15: two test card IDs in the check clashed with simulator cards in your real data (`duplicate key ... nfc_card_card_uid_key`). The test file now uses other IDs.
- How: run this in PowerShell. It copies the check to your clipboard. Then paste it into a new Supabase SQL Editor snippet and press **Run**. Supabase shows a warning: choose **Run without RLS** (the other button changes the script).

```
Get-Content supabase\tests\rules_check.sql -Raw -Encoding UTF8 | Set-Clipboard
```

- Files: `supabase/tests/rules_check.sql`, testing-schema.md.
- Done when: the red box says `0 of 232 failed`. The red box is normal.

**M4. A copy of the backup outside the PC**
- Done 2026-12-15: a fresh backup (`2026-12-15_1541`), and its restore test passed.
- Missing: a copy on another device. Then a new backup every week.
- Why: the Free plan has no automatic backups. One broken disk loses everything.
- Files: `scripts/backup.ps1`, `scripts/restore-test.ps1`.
- Done when: the newest backup folder is also on an encrypted USB drive or in a private cloud folder.

#### Go-live setup

**M5. Publish the Google sign-in app**
- Status 2026-12-15: **not published**. The live login still uses the login key (OAuth client) of another Google project, "Arte Rish Gallery". A separate "FitTap" Google project is being set up to replace it.
- People outside the test list **can** log in today: two accounts that are not on it did (2026-12-10 and 2026-12-15). Google does not apply the test-user limit to apps that only ask for name, email and profile. So this is **not urgent** for a few gyms.
- Why: owners should see a FitTap login, and it should not depend on another project's settings.
- Order: privacy page (`/privacy`, built 2026-12-15) > FitTap project: **Branding** (home page and privacy policy link) > **Audience > Publish app** > **Clients > Create client** > paste its Client ID and secret in Supabase > test. A login key cannot be moved between projects, so FitTap needs its own.
- Keep the old login key until the new login works.
- No logo for now: a logo needs Google's brand verification. Without verification, people may see the website address instead of "FitTap" on Google's screen.
- Done when: a Google account that is **not** a test user reaches "Waiting for approval".

**M6. Phone notifications (#31)**
- Missing: VAPID keys, the `send-push` deploy, the webhook, and the public key in Vercel.
- Why: without it, people only see notices while FitTap is open.
- Files: go-live.md step 8, `supabase/functions/send-push`, `src/lib/push.ts`.
- Done when: your phone shows a notification while FitTap is closed. Test Android, and an iPhone with FitTap on the Home Screen.
- Set the secrets **before** you deploy. Without the keys the function will not start.

**M7. Check that emails really arrive: done 2026-12-15**
- You confirmed that ticket emails work. Resend accepted 3, sent to the admin Gmail.
- If one seems missing, "accepted" can still mean Spam. Look in resend.com > Emails for "Delivered" or "Bounced".
- Where: Gmail, search `in:anywhere from:onboarding@resend.dev`. Admin > Settings > Latest emails.

**M8. Know the Supabase limits**
- The Free plan allows **500,000 function calls a month**. One scanner uses about 30,600 (a heartbeat every 2 minutes = 21,600, plus taps). That is about **16 scanners**; the 17th goes over.
- The project **pauses after 1 week without activity**. A running scanner keeps it awake.
- There are **no automatic backups**.
- Other limits (database size, picture storage, data transfer) exist too. **Unverified**: check supabase.com/pricing.
- Done when: you look at Supabase > Usage once a month.

**M9. Move off Vercel's free plan before a gym pays**
- Checked 2026-12-15: **Vercel Hobby is not allowed for FitTap once gyms pay.** Its terms say personal or non-commercial use only. Testing without payment looks fine, but ask Vercel if you are unsure.

| Option | Cost a month | Notes |
|---|---|---|
| **Cloudflare Workers (static site)**, suggested | Free | Unlimited visits to static files. No ban on business use found in its terms. New terms start 2027-01-15: **read them first** |
| Netlify Free | Free | Says commercial projects are allowed. 300 credits a month: one deploy = 15, 1 GB of traffic = 20. When they run out, the website **stops** until the next month |
| Vercel Pro | US$20 for one developer | Nothing to move. Includes US$20 of usage |

- **Buy a custom domain before the first gym, so moving hosts later doesn't change the address owners use.** It costs money every year: compare prices first. It also lets FitTap email owners (Resend needs a domain).
- After the domain is verified in Resend: add email to the "access ending soon" notice (S14). The queue must then also send to owners, not only to you.
- Moving needs: the two public keys, the rule that sends every address to `index.html`, the new address in Supabase and Google sign-in, and `SITE_URL` for emails. Without your own domain, your website address also changes.

**What to change when you move to your own domain**

Do the "add" steps first. Remove the old address only after the new one works.

| Where | Field | Change to |
|---|---|---|
| Website host | Domains | Add the domain, then set the DNS records the host shows |
| Supabase > Authentication > URL Configuration | Site URL | `https://<your-domain>` |
| Same page | Redirect URLs | **Add** `https://<your-domain>/**` (keep the old one for now) |
| Supabase > Edge Functions > Secrets | `SITE_URL` | `https://<your-domain>` (links inside emails) |
| Same page | `EMAIL_FROM` | `FitTap <hello@<your-domain>>`, only **after** the domain is verified in Resend |
| Google > FitTap project > Branding | Authorized domains | **Add** `<your-domain>` |
| Same page | Application home page | `https://<your-domain>` |
| Same page | Privacy policy link | `https://<your-domain>/privacy` |
| Same page | Terms of service link | Only if you filled it in |
| Google > FitTap project > Clients | Authorized JavaScript origins | Only if you filled it in |

- **Do not change:** Google's *Authorized redirect URI* (`https://<project-ref>.supabase.co/auth/v1/callback`), the Client ID and secret, the website's two public keys, and the scanner's address. They point to Supabase, not to your website.
- Also: send the old address to the new one, and update your Facebook page and the gym agreement.
- Everyone must log in once more, add the new Home Screen icon, and turn phone notifications on again. Phones tie these to the address.
- Done when: a login, an email link and a phone notification all work on the new address.

- **Not decided yet.** Choose before you charge money, and test the move before the first gym, so owners learn only one address.
- Done when: FitTap runs on a plan that allows business use.

Already done: timers, the Vault address (`fittap_project_url`), `storage-cleanup`, the Resend key, the notification email, your GCash/Maya details, your contact number and email.

#### Firmware

**M10. Test 1.4.0 on a real board**
- Missing: it has only run in the simulator. The real card reader and the real certificate check were never tested.
- Files: `firmware/gym_scanner/`, hardware-test-guide.md Parts A and B.
- Done when: every row of table B3 is filled in as expected.

**M11. Compile 1.5.0: done 2026-12-15**
- It compiles without errors: 1,462,693 of 1,966,080 bytes (**74%**; the limit we set is 85%). Built with placeholder secrets.
- One harmless warning about `NimBLEService::start()`.
- Versions and sizes: `firmware/gym_scanner_1_5/README.md`. Use the same versions if a later compile fails.
- "It compiles" does not mean "it works". Bluetooth, memory and the card reader still need a real board (M12, M13).
- Bluetooth problems on the board? Add `#define FITTAP_NO_BLE` in `secrets.h`. Setup then uses only the FitTap-Setup page, which also works on iPhones.

**M12. Memory and hotspot tests on 1.5.0**
- Missing: all real memory numbers.
- Why: a classic ESP32 has little memory. Too low means random restarts.
- Files: hardware-test-guide.md Parts C, D and E; the table in schema-todo.md.
- Done when: lowest free memory stays above **40 KB** during a tap, and the 24-hour test passes.

**M13. Watchdog timer and card reader check**
- Written 2026-12-15 in 1.5.0. It compiles, but it is **not tested on a board**. 1.4.0 does not have it.
- Watchdog: if the program hangs for **60 seconds**, the board restarts by itself. (Not 30: one request on a bad connection can take about 40 seconds, and a healthy scanner must not restart.)
- A secure connection that gets stuck now stops after 10 seconds. The library's own limit is 120.
- Card reader: checked every 30 seconds. If it stops answering, the screen shows "Reader / not found", the scanner keeps trying to start it, and it sends **no heartbeats**. So the website shows it as **offline**, and you get the offline ticket.
- Files: `firmware/gym_scanner_1_5/gym_scanner_1_5.ino`, `setup_mode.h`.
- `FITTAP_TEST_HANG` in `secrets.h` is for **testing only** and OFF by default.
- Done when: test C8 in hardware-test-guide.md passes on a real board.

**M14. Setup button (GPIO 4)**
- Missing: only the real button. The code is already in 1.5.0.
- Done when: holding it 5 seconds opens setup mode (test C6).

#### Hardware

**M15. Build one scanner and one spare.** Parts, wiring and steps are in D4.
- Done when: both pass the durability checklist in D4.

#### Business and legal

**M16. Privacy notice review (#22)**
- Missing: a review by someone who knows the Data Privacy Act (RA 10173). Also ask if you or the gyms must register with the National Privacy Commission. **Unverified.**
- Files: `src/lib/privacy.ts`. Remove "DRAFT" and raise `PRIVACY_VERSION`.
- **Also review the new "Text reminders" part** (added 2026-12-22, version `2026-12-draft4`, S16): consent to be texted, from the gym's own phone, how to stop. The public `/privacy` page got one matching sentence. Ask whether ticking a box on the member's behalf (staff ask, then tick) is enough consent.
- **Also review Sentry (USA)** (added 2026-12-22, S22): the `/privacy` page now lists Sentry as an outside service for error reports. Ask whether sending scrubbed error reports to the USA needs more words (cross-border transfer). The member notice did not change.
- Done when: the reviewed text is live.

**M17. Check your prices (#1)**
- Missing: real answers from owners. The defaults are guesses: setup ₱1,500, monthly ₱1,500, 10% off for a year.
- Files: `src/lib/platform.ts` and Admin > Gym > Billing.
- Done when: 2 or 3 owners said what they would pay.

**M18. A simple gym agreement**
- A draft exists: [drafts/gym-agreement.md](drafts/gym-agreement.md).
- Missing: a signed page. Include: who owns the scanner, the **replacement fee** if it is lost, stolen or broken, the monthly fee and due date, the support targets, and who is responsible for member data.
- Support targets in the app: Critical = same day, spare in 24 to 48 hours. High = 1 business day. Medium = 2 to 3 days. Low = within a week.
- Done when: someone with legal knowledge has read it, and the first gym signs it.

**M19. Receipts and tax (BIR)**
- Questions to bring: [drafts/accountant-questions.md](drafts/accountant-questions.md).
- FitTap's payment records are **not official BIR receipts**. The gym must still give its own.
- Before you charge gyms, ask about registering your own business (DTI and BIR). **Unverified: ask an accountant.**

**M20. Setup visit and training (#2), support promise (#5)**
- A draft exists: [drafts/setup-visit-and-support.md](drafts/setup-visit-and-support.md).
- Missing: the reply time you can keep.
- Done when: both are written down.

### D2. SHOULD, soon after

**S1. Owner guide (#4).** Short videos in Filipino or Bisaya: log in, register, link a card, renew, open a ticket. Done when an owner can do it alone.

**S2. Automated tests and a GitHub check.** There are no automatic tests for dates and membership rules, and nothing checks a push. Files: `src/lib/membership.ts`, a new `.github/workflows/` file. Done when each push runs lint and build.

**S3. Checks for the server functions.** `supabase/` is skipped by ESLint and Deno is not installed here. Install Deno, then run:
```
deno lint supabase/functions
deno check supabase/functions/checkin/index.ts
deno test supabase/functions/checkin/hash_test.ts
```
Done when all three pass. They have **never been run**.

**S4. Moving a scanner (stock, gym, repair). Moved before the first paying gym (2026-12-22); plan and traps in FitTap-Complete.md 12.3 C8.** The columns exist (`hardware_status`, `gym_id`), but no function changes them. For now, a spare is registered as a **new** scanner at the gym, then the old one is revoked. Done when the admin can move a scanner on the website.

**S5. Loading too much data. DONE (performance fix 1, 2026-12-22; database live, website after the merge).** After login, and again every 5 minutes and after each save, the website loads **all** rows. This is fine for small gyms. After a year of check-ins it will feel slow. Files: `src/lib/live.ts` (`loadAll`), `src/lib/reports.ts`. Done when only recent rows load and Reports asks for its own dates.

**S6. Small mismatch in the freeze rule.** The website says "frozen" if **any** running membership is frozen. The server only counts a frozen one that has **started**. This only matters for a frozen membership with a future start date, which the website cannot create. File: `memberAccess()` in `src/lib/membership.ts`.

**S7. Monthly summary (#21)** and **data export plus gym deletion (#23).**

**S8. Feedback (#24).** Call each owner every 3 months.

**S9. Facebook page.** Create it and paste the link in Admin > Settings. That also adds a Messenger button for owners.

**S10. LED ring.** See D4. It needs new firmware code, so do it after M10 and M11.

**S11. Update the old docs. README DONE (2026-12-22).** `README.md` now points to `docs/FitTap-Complete.md`. The hardware PDF still says two LEDs and "not compiled".

**S12. Warn about a repeated GCash/Maya reference number.** An idea, **not decided**. Decide first.

**S13. Photo uploads on iPhone: fixed 2026-12-22, test on your phones.**
- All 5 upload places (member photo, GCash/Maya QR, ticket photos, card logo, payment receipt) now use one reader in `src/lib/photo.ts`. It tries the standard method first, then a fallback that also works on older iPhones. Every picture becomes a small JPEG (a PNG stays PNG where that matters) before upload. The storage limits did not change.
- HEIC: iPhones open it themselves. Android Chrome cannot: it shows a clear message instead (no extra library, decided 2026-12-22).
- Member photo: "Choose from photos" was added next to the camera.
- Every problem shows a plain sentence plus a small **"Reason:"** line, also when the fallback method was used, so you can test without a computer.
- Tested with sample data in desktop Chrome at phone width. **Not tested on a real iPhone or Android yet.**
- Phone checklist, in each of iPhone Safari, iPhone Chrome and Android Chrome:
  1. Register member: Open camera > Take photo. Then "Choose from photos" with a normal photo.
  2. Settings > Payment QR codes > Upload: a screenshot of a QR code.
  3. Support > New ticket > Photo: pick 2 photos at once.
  4. Card orders > Order cards > Your logo: a big photo (over 2 MB), then a PNG.
  5. Card orders > Pay > Picture of the receipt: a screenshot.
  6. On the iPhone, also try a photo taken in HEIC (Settings > Camera > Formats > High Efficiency).
  7. Save each one. If something fails, write down the whole message and the "Reason:" line.

**S14. "Access ending soon" notice: built 2026-12-22, database live 2026-12-22, website live after the merge.**
- Admin > Gyms, and a gym's page: the end date (the next due date), days left, **Send access notice**, and when the last one was sent. You confirm first. One per gym per day. Trial gyms have no end date, so the button is off.
- The owner (not staff) gets it in the bell, and as a banner on the home screen. Closing the banner hides it for that day. With 7 days or fewer left, it comes back the next day. Closing is remembered on that phone only. The banner goes away when the gym pays, because the end date moves on.
- Phone notification: automatic once M6 is set up.
- **Email: not built.** Resend's test sender only delivers to your own address, and the email queue only sends to you. Add owner emails after the domain is verified in Resend (M9).
- Files: `supabase/migrations/20261222000000_access_notice.sql`, `src/components/admin/AccessNoticeButton.tsx`, `src/components/AccessBanner.tsx`, `src/lib/accessBanner.ts`.
- Tested 2026-12-22 on a local copy (fresh backup `2026-12-22_1124`, restore test 67 of 67 tables): rules check **0 of 118 failed** (14 new checks). With sample data in the browser: 15 of 15.
- To put it live: backup, `npx supabase db push --remote`, then the rules check (M3). It should then say `0 of 118 failed`. The website already works without it: the new table is optional while loading.
- Suggested, **not built or decided**: automatic reminders 7, 3 and 1 days before the end date. The 8 AM job `daily_notifications()` already sends owners "payment due soon" 3 days before. Extending it to 7, 3 and 1 days is one small change to that function, with no new timer.

**S15. Card sharing protection (#40): built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- A second tap soon after a check-in, counted from the member's last successful check-in:
  - same card within 10 seconds: the same tap (the last answer again, nothing saved);
  - under 2 minutes: "already checked in", green, nothing saved, no flag;
  - 2 minutes to the owner's window (default 30, 5 to 120): **Off** = normal, **Flag only** (default) = let in and flagged, **Block** = red on the scanner, staff get **Allow anyway** (who allowed it is saved and logged).
- Taps that never reach the server (no internet, timeout, error) are not saved, so a retry is a normal first tap. One limit in Block mode: if the server let someone in but the scanner lost the reply, a retry after more than 2 minutes shows red; staff use Allow anyway. That is why Flag only is the default.
- **No firmware change.** 1.4.0 and 1.5.0 show the new reason `repeat` as "Denied / See front desk" (red). "Already checked in" looks like a normal green "Hi Juan / 23 days left".
- Website: bigger photos on every Check-ins row, amber "Second tap in 12 min – check the face" with a large photo, red "Refused" with Allow anyway. Settings > Card sharing protection (owner). Reports > Repeat taps, last 30 days, per card (owner; admin through View as gym; staff see the flag on Check-ins but not the report).
- Files: `supabase/migrations/20261223000000_repeat_taps.sql` (changes `scanner_tap`; the Edge Function is unchanged, no deploy), `src/components/RepeatTapNote.tsx`, `RepeatTapSettingsPanel.tsx`, `RepeatTapReport.tsx`.
- Sample data: Kristine (flagged) and Bea (refused) on Check-ins. In `npm run dev` with sample data, **Simulate second tap** makes one with the current setting.
- Phone test (iPhone Safari and Android Chrome, sample data or after going live):
  1. Check-ins: the photos are bigger; Kristine's row is amber with a big photo; Bea's row is red.
  2. As Staff: tap **Allow anyway** on Bea. It says "Allowed anyway by <name>".
  3. As Owner: Settings > Card sharing protection > Block > Save. Check-ins > Simulate second tap: the newest tap is red. Switch back to Flag only.
  4. Reports > Repeat taps lists Kristine and Bea. As Staff, Reports says owner only.
  5. With a real scanner (after go-live): tap your card twice quickly (green both times, one row), again after 3 minutes (amber), and in Block mode (red "See front desk").

**S16. "Text member" with consent (#14 phase 1 update): built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- **Text** (was "Send reminder") on the Expiring soon list and the member profile opens the phone's Messages app with the number and a ready message (`sms:<number>?&body=<text>`, works on iPhone and Android). FitTap sends nothing. Each tap is saved (who, when, which member), never the text.
- Shown only for members who agreed to text reminders and have a valid mobile number (09XXXXXXXXX or +639XXXXXXXXX). Otherwise it says why ("Not agreed…", "No valid mobile number", "No membership yet").
- "May we text you reminders?" on Register member and on the member profile, **unticked by default**. Existing members have not agreed, so the button is hidden for them until staff tick it. Changes are logged with the member number only.
- Settings > Reminder text (owner): edit the message, with a preview. It must keep `<first name>`, `<gym name>` and `<date>`, up to 300 characters. FitTap writes "ends on" for today or later and "ended on" for a past date.
- Privacy notice: new "Text reminders" part, `PRIVACY_VERSION` is now `2026-12-draft4` (members keep the version they accepted). **Lawyer review: see M16.**
- Files: `supabase/migrations/20261223010000_text_reminders.sql`, `src/lib/reminders.ts`, `src/components/ReminderButton.tsx`, `TextConsentToggle.tsx`, `TextTemplateSettings.tsx`.
- **Automatic SMS (for example Semaphore) is for later**, after DTI registration: Philippine networks require a registered sender name. It costs money per text (D3).
- Phone test, on **both iPhone (Safari) and Android (Chrome)**:
  1. Member profile of Juan (sample data): tap **Text**. The Messages app opens with his number and "Hi Juan, your … membership ends on …". Do not send. Back in FitTap: "Texted just now by …".
  2. Angela: the button is hidden and says why. Tick "May we text you reminders?": the Text button appears.
  3. Settings > Reminder text: remove `<date>`: it says what is missing. Write your own text, save, and try Text again.
  4. A member whose membership has ended: the text says "ended on".
  5. Register member: the text checkbox is there and unticked.
- Tests 2026-12-22: backup `2026-12-22_1200`; restore test 67 of 67 tables; rules check on the local copy **0 of 153 failed** (35 new checks for S15 and S16); browser 30 of 30 with sample data at 390 px.
- To put S14, S15 and S16 live, in this order: backup, `npx supabase db push --remote` (pushes the 3 new migrations), the rules check (expect `0 of 153 failed`), **then** merge the branch so the website updates. The website before the merge keeps working with the new database.

**S17. Scanner badge, Pay now, FitTap QR: built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- Check-ins shows "Scanner online", "Scanner offline" or "1 of 2 scanners online" next to the date (rechecked every 10 seconds).
- The "access ending soon" banner (owners only) has **Pay now** (FitTap's GCash/Maya name, number and QR, the amount, and "send the reference number in Support > Chat") and **Contact support** (opens Support).
- Admin > Settings: upload FitTap's own GCash and Maya QR codes, with the same uploader and confirm step as a gym's QR. Files go to `payment-qr/platform/`: only you upload or delete there; owners and you can open them, staff cannot. Each change is in the audit log. The daily cleanup keeps them.
- Files: `supabase/migrations/20261223020000_platform_qr.sql`, `src/components/PayFitTapDialog.tsx`, `AccessBanner.tsx`, `QrSettings.tsx` (now reusable), `src/pages/admin/AdminSettingsPage.tsx`.
- Tests: backup `2026-12-22_1229`; rules check on a local copy 0 of 162 failed (9 new, the first storage-rule checks); browser 13 of 13.
- Phone test: Admin > Settings > upload your real GCash QR. Then as the owner of a test gym, after an access notice: Pay now shows it; "Send the reference number" opens Support > Chat.

**S18. Daily cash closing (#41): built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- More > **Cash closing**. Owner: pick any day; totals by method (Cash, GCash, Maya), by type (new members, renewals, walk-ins) and by staff member, and every payment. Staff: today only, their own payments only.
- **Count the cash** (owner or staff): enter the cash in the drawer; FitTap shows expected vs counted and the difference, and saves the day's closing with who and when. A recount replaces it. Staff close today only; the owner may close an earlier day. Every count is in the activity log (amounts only).
- Payments added after the day was closed are marked **Changed after closing**. (Payments can never be edited, so "changed" always means "added later".)
- Not in the report: card sales and "other" income. Nothing records them yet (decided 2026-12-22).
- Staff see the expected cash of the whole drawer (they count all of it). They can already read today's payments of everyone in the database; "only their own" is the screen, not a security rule.
- Totals are worked out in the database (`cash_day_report()`), not in the browser. Footer: "FitTap records are not official receipts."
- Files: `supabase/migrations/20261223030000_cash_closing.sql`, `src/pages/CashClosingPage.tsx`, `src/lib/cash.ts`, `src/mock/cashClosings.ts`.
- Tests: rules check on a local copy 0 of 180 failed (18 new); browser checks with sample data (staff own totals, closing, "Changed after closing", owner per-staff and yesterday's sample closing, 50 pesos short).
- Phone test: as Staff, More > Cash closing > type the cash > Close the day. Record a cash walk-in: the closing shows "Cash came in after closing" and the walk-in is marked. As Owner: pick yesterday.

**S19. Admin income dashboard and "Mark gym as lost" (#42): built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- Admin > **Income** (phone: More > Income). Cards: expected this month, collected this month, overdue (every missed cycle counted from the due date) and gyms lost this month. Also: gyms by status (Active, Trial, Suspended, Lost), a 6-month "collected" bar chart, gyms due in the next 14 days (each with **Send access notice**), the overdue list and the lost list.
- "Expected this month" = payments that covered a due date in this month + due dates in this month still unpaid. "Collected" = subscriptions and setup fees by the Manila day paid. Card orders are not included.
- Gym page > **Lost customer** > **Mark gym as lost**: date + reason (required, 300 characters). Admin only (table `gym_loss`, the owner never sees it); written to the audit log. **Back as a customer** undoes it. A lost gym leaves expected/overdue income and the Overview alerts; status, scanner and billing do not change.
- Totals come from one database function, `admin_income_summary()`.
- Files: `supabase/migrations/20261223040000_admin_income.sql`, `src/pages/admin/AdminIncomePage.tsx`, `src/lib/income.ts`, `src/components/admin/GymLossPanel.tsx`.
- Sample data: two more gyms, Harbor Fitness Hub (due in 6 days) and Riverside Gym (lost 12 days ago, "Gym closed for good").
- Tests: rules check on a local copy 0 of 194 failed (14 new); browser checks with sample data 21 of 21.
- Phone test: Admin > More > Income; check the cards. Open a gym > Mark gym as lost > the Income page changes > Back as a customer.

**S20. CSV export with a date range and a members file (#23): built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- Reports > **Export CSV** (owner): From / To dates (up to one year, not in the future) and three files: **Payments**, **Check-ins**, **Members (all)**. A confirm step lists what is in the file and warns that it holds personal details (keep it private, delete it when done).
- Admin: open the gym in the admin area > **Export CSV** (same files). "View as gym" is read-only, so its Reports page points there.
- The database builds every file (`export_gym_data()`) and logs it: owners in the gym's activity log, the admin in the admin audit log (file, dates, row count; no names).
- Never in a file: photos, chip UIDs (only the printed card number), removed (anonymized) members. Files start with a byte order mark so Excel shows ñ correctly; cells starting with = + - @ are made safe.
- Changed: the old check-ins export had a "Card UID" column; it now has "Card number".
- The owner of a **suspended** gym can still export their own data (decided 2026-12-22): Reports > Export CSV stays usable, the rest of Reports and every other screen stay read-only. The export is logged as usual.
- Files: `supabase/migrations/20261223050000_csv_export.sql`, `src/lib/exportCsv.ts`, `src/components/ExportPanel.tsx`.
- Tests: rules check on a local copy 0 of 205 failed (11 new); browser checks with sample data 21 of 21 (the files were read back: BOM, columns, no UID, no photo links).
- Phone test: Reports > Export CSV > Members (all) > Download CSV; open it in Google Sheets or Excel. Check the activity log entry.

**S21. Peak hours by weekday and hour: built 2026-12-22 on branch `redesign-and-notices`, database live 2026-12-22, website live after the merge.**
- Reports > **Peak hours** is now a heatmap: hours down the side (5 AM-10 PM, wider if needed), Monday to Sunday across, so it fits a phone. One blue scale, light = few, dark = many. **Last 30 days** / **Last 90 days**.
- In words: the busiest weekday + hour and the quietest hour (all days together, between the first and last hour with check-ins). Tap a square to read its number; **Show as table** gives every number as text.
- Counts only allowed entries, in Manila time. Only counts reach the browser (no names). The database counts (`peak_hours()`); owner, or the admin in View as gym.
- Files: `supabase/migrations/20261223060000_peak_hours.sql`, `src/lib/peakHours.ts`, `src/components/PeakHoursHeatmap.tsx`.
- Tests: rules check on a local copy 0 of 212 failed (7 new); browser checks at 375 px 11 of 11.
- Phone test: Reports > scroll to Peak hours > tap the darkest square; switch to Last 90 days.

**S22. Error alerts with Sentry: built 2026-12-22 on branch `redesign-and-notices`.**
- When the website crashes, a friendly screen shows ("Something went wrong", **Try again**, **Go to the start screen**) and an error report goes to Sentry. You get an email if you set an alert rule (steps below).
- On only when `VITE_SENTRY_DSN` is set (Vercel and `.env.local`). Sample data and local copies without it send nothing.
- Errors only: no performance tracing, no Session Replay, no logs, no metrics, no session counts. Sentry loads as its own small file after the page starts (31 KB compressed).
- Before a report leaves the browser, FitTap removes member, guest, staff and gym names it knows, emails, phone numbers, ids, card UIDs, tokens and long numbers from every text, address and breadcrumb; addresses lose their ?query and #part; no user, cookies, headers or console text. Tags: role, page (ids replaced by :id), app version, and an anonymous gym code (a hash, not the gym id).
- Admin > Settings > **For testing** > **Send test error** sends one test report.
- Privacy: Sentry (USA) is listed on `/privacy` (lawyer review: M16).
- Files: `src/lib/monitoring.ts`, `src/lib/sentryClient.ts`, `src/components/ErrorScreen.tsx`, `src/components/admin/TestErrorButton.tsx`, `src/main.tsx`.
- Tests: browser checks with sample data 14 of 14 (scrubbing, tags, error screen, test button off without a DSN).
- **Email alert rule (once):** sentry.io > **Alerts** > **Create Alert** > **Issues** > when "A new issue is created" > action "Send a notification to Member: you" > name it "FitTap new error" > **Save**. Also check User settings > **Notifications** > **Issue alerts** is on. Then on the Vercel preview: Admin > Settings > For testing > **Send test error**, and wait for the email (a minute or two).

**Sign-in page and fewer files (performance fix 5, 2026-12-22): built on branch `redesign-and-notices`, website only.** The sign-in page no longer downloads the Supabase library (it loads when there is a saved login or when "Continue with Google" is tapped). Lighthouse mobile: sign-in 97, Check-ins 92-93 (target 80). Before/after of all tests: `docs/perf-report.md` "After the fixes". Phone test: sign out, open the site (sign-in page at once), sign in with Google, the gym screens open.

**Check-ins live (performance fix 2, 2026-12-22): built on branch `redesign-and-notices`, migration `20261223090000_checkin_realtime.sql` live 2026-12-22 (website after the merge).** New taps show on Check-ins in about 0.3 s (Supabase Realtime, own gym only, RLS checked); every 10 s from the database if Realtime is down. Free plan limits and the gym estimate: decisions.md. Phone test: keep Check-ins open, tap a card, the row appears at once; turn Wi-Fi off and on, the missed taps appear.

**Light loading (performance fix 1, 2026-12-22): built on branch `redesign-and-notices`, migration `20261223080000_light_loading.sql` live 2026-12-22 (website after the merge).** The website no longer downloads every row. Test gym with 1,000 members and 90 days: sign-in to first screen at phone speed 10.1 s -> 2.8 s, data 14.1 MB -> 1.6 MB; a renewal reloads 19 KB instead of everything. Loads on demand: Reports totals (database), a member's full history, Activity log (50 + Show more), admin Audit log (50 + Show more), Repeat taps, admin gym numbers. Phone test list: see the commit message / progress.md.

**Test gyms (2026-12-22): built on branch `redesign-and-notices`, migration `20261223070000_test_gyms.sql` live 2026-12-22 (website after the merge).** Admin > gym > **Test gym** > **Mark as test gym**. A test gym counts nowhere (income, gym counts, due soon, overdue, alerts, access notices); a "Test gym" label shows on the gym and in the gyms list. Rules check 0 of 220 (7 new); browser 15 of 15. After the merge: create "TEST - FitTap" with fake members and a test scanner, then run perf tests 1-3.

**Performance tests (2026-12-22): `docs/perf-report.md` (+ PDF).** Local copy and local builds only; nothing ran on live. Pass: rush hour (database path), database reports and exports, photo shrink, member query. Fail: a new tap shows on Check-ins after about 12 s (15-second polling, no Realtime); Lighthouse mobile score 61-72; screen switches slow down with history (the website downloads all rows, about 13 MB for 90 days of a 1,000-member gym); over the free Edge Function quota at 17 scanners (2-minute heartbeat). Fixes 0-5 were applied afterwards (see "After the fixes" at the top of the report). Live tests 1-3 wait for a test gym and scanner.

**Multi-branch (#25): plan only (2026-12-22).** See `docs/multi-branch-plan.md`. Build it later on a new branch `multi-branch` from `main`, after `redesign-and-notices` is merged.

### D3. LATER

| Item | Notes |
|---|---|
| Offline mode (#10) | Members could enter when the internet is down. Worth moving up once the hardware works |
| Updates over Wi-Fi (OTA) | Today every update needs a USB cable. Needed at about 20 scanners |
| Token outside the code | Today each scanner is built with its own `secrets.h` |
| Report scanner lost (#29) | Also remind the owner to change the Wi-Fi password |
| Gyms pay in the website (#33) | Like card orders, with a receipt picture |
| Automatic SMS (#14, phase 2) | Costs money per text. Only after DTI registration: PH networks require a registered sender name (for example with Semaphore) |
| Online payments (#20) | Needs a registered business |
| **Supabase Pro**, US$25 a month | Move **before 17 scanners**. Adds daily backups. Check the price first |

### D4. The scanner: parts, wiring, building, testing

#### Two LEDs first, the ring second

Firmware 1.4.0 and 1.5.0 both drive **two LEDs** (GPIO 25 and 26). They cannot
drive a WS2812 ring. So:

1. Test on the breadboard with two LEDs.
2. Later, add the 24-LED ring and write new code for it.

The ring replacing the LEDs is your decision from 2026-12-15. No code for it
exists yet.

#### Shopping list

Where to buy each part, with price estimates and search names:
[FitTap-Parts-Where-To-Buy.pdf](FitTap-Parts-Where-To-Buy.pdf).

"Each" is for one scanner. "Buy" is for one scanner, one spare and a few extras.

| Part | Each | Buy | Notes |
|---|---|---|---|
| ESP32 DevKit V1, **30-pin**, ESP32-WROOM-32 | 1 | 3 | The classic ESP32, not S2, S3 or C3. Beginners break boards |
| PN532 NFC module **V3** (red) | 1 | 2 | Has two small switches: set them to **SPI**. Not an RC522 |
| OLED 0.96", SSD1306, **I2C**, 4 pins | 1 | 2 | Address 0x3C |
| Green LED and red LED, 5 mm | 1 + 1 | 5 + 5 | For the breadboard tests |
| Resistor 220 Ω | 2 | 10 | One for each LED |
| WS2812 ring, **24 LEDs**, 5 V | 1 | 2 | Measure its outer size before drawing the case |
| Resistor 330 to 470 Ω | 1 | 5 | On the ring's data wire |
| Capacitor 1000 µF, 10 V or more | 1 | 3 | Across the ring's 5 V and GND. Mind + and − |
| Level shifter 74AHCT125 | 1 | 2 | Makes the 3.3 V data signal 5 V. Some rings work without it; it is safer with it |
| Active buzzer **module** (3 pins) | 1 | 2 | "Active" means it beeps by itself |
| Push button, momentary, panel-mount | 1 | 2 | Setup button, GPIO 4 to GND |
| Panel-mount **USB-C** socket | 1 | 2 | Choose one with 5.1 kΩ CC resistors, or some USB-C chargers give no power |
| 5 V **2 A** adapter and USB-C cable | 1 | 2 | The ring needs the extra current |
| USB **data** cable for the ESP32 | 1 | 1 | To upload firmware. Not a charge-only cable |
| Breadboard, half size or larger | - | 1 | For the first build |
| Jumper wires, M-M and M-F | - | 1 set each | For the breadboard |
| Perfboard about 5 × 7 cm, pin headers | 1 | 3 | For the soldered version |
| Wire: thin for signals, 22 AWG for 5 V and GND | - | 1 set | Several colors. Red = 5 V, black = GND |
| Heat-shrink tube | - | 1 set | |
| M2 and M3 standoffs, screws, nuts | 1 set | 1 kit | Plastic ones near the antenna |
| Rubber feet, rubber bumpers | 4 | 1 pack | Protects the box and the wall |
| ABS project box | 1 | 1 | For the first version. Larger is easier |
| NFC cards **NTAG215**, 13.56 MHz | - | 10 to 20 | Not 125 kHz cards |
| Cable clips, mounting tape or wall screws | 1 set | 1 set | |

Tools: soldering iron with stand, solder, flush cutter, wire stripper, small
screwdrivers, **multimeter** (important), safety glasses, hot glue. A
desoldering pump helps with mistakes.

Rough cost: the hardware PDF estimates ₱1,300 to ₱2,600 for one basic scanner.
The ring, USB-C socket and button add to that. Prices are **unverified**.

#### Wiring (matches the code)

| From | To | Note |
|---|---|---|
| PN532 VCC, GND | 3V3, GND | **3.3 V, never 5 V** |
| PN532 SCK | GPIO 18 | |
| PN532 MISO | GPIO 19 | |
| PN532 MOSI | GPIO 23 | |
| PN532 SS | GPIO 5 | |
| OLED VCC, GND | 3V3, GND | |
| OLED SDA, SCL | GPIO 21, GPIO 22 | |
| Green LED, long leg | GPIO 25 through 220 Ω | Short leg to GND |
| Red LED, long leg | GPIO 26 through 220 Ω | Short leg to GND |
| Buzzer signal | GPIO 27 | Module: VCC to 3V3, GND to GND |
| Setup button | GPIO 4 and GND | 1.5.0 only. No resistor needed |

**Later, with the ring (proposal, not in any code yet):**

| From | To | Note |
|---|---|---|
| Ring 5V, GND | 5 V supply, GND | **Not** from the 3V3 pin |
| Ring DIN | GPIO 25 → level shifter → resistor → DIN | GPIO 26 becomes free |
| 5 V supply | ESP32 pin **VIN / 5V** and the ring | Two separate wire pairs |

- Connect **all GND** together.
- 24 LEDs at full white can draw about 1.4 A. Limit the brightness in the code.
- Do not connect the PC's USB **and** the 5 V adapter at the same time.

#### Order of building

1. Learn the basics: iot-learning-guide.md, Stages 0 to 3.
2. Test each part alone on the breadboard: LED, then OLED, then PN532.
3. Put everything on the breadboard. Upload **1.4.0**. Pass Part B.
4. Add the button. Compile and upload **1.5.0**. Pass Parts C, D and E.
5. Add the ring and its new code. Test again.
6. Solder it on perfboard. Check each joint with the multimeter's beep **before** power.
7. Put it in the ABS box. Test the card range through the lid.
8. Run the durability tests.
9. Build the spare the same way.

#### Durability checklist

- [ ] Every joint is soldered and shiny. No breadboard or loose jumper wires.
- [ ] No short between 5 V and GND, or 3.3 V and GND (multimeter).
- [ ] The USB cable is held by a knot, clamp or panel socket. Pulling it does not move the board.
- [ ] Boards sit on standoffs. Nothing rattles.
- [ ] The watchdog works (M13).
- [ ] **Soak test:** on for 72 hours with no restart (`uptime_s` keeps growing).
- [ ] **Tap test:** 500 taps in a row, none missed, at 1 to 3 cm.
- [ ] **Power-cut test:** pull the plug 20 times. It returns to "Ready" each time.
- [ ] **Wi-Fi test:** router off for 1, 5 and 30 minutes. It reconnects alone.
- [ ] **Heat test:** after 4 hours closed in its box, it is warm, not hot.

The numbers of hours and taps are suggestions. Change them if you like.

#### The case

1. **First version: a ready ABS box.** No drill needed: cut a small notch for the cable with a hobby knife, and read cards through the closed lid. Good enough to test.
2. **Final version:** laser-cut acrylic, or a 3D-printed wedge that tilts the screen to the member.

Measure the **real parts** first. Online sizes are often wrong. Write down:

- PN532 board, its holes, and where the antenna is
- OLED board, its holes, and the **visible** screen area
- Ring, outer and inner diameter
- ESP32 length, width and height with its pins
- USB-C socket and setup button hole sizes
- Lid thickness that still reads a card

The drawing needs holes for the screen, ring, USB-C, buzzer sound and the
**setup button**. Keep metal and the ESP32 a few centimeters from the antenna.
Make the button hard to press by accident (recessed).

---

## E. Recommended order, from today to the first gym

Times are rough guesses for evenings and weekends. Tick as you go.

**This week, no hardware**

1. [ ] Copy `FitTap-backups` to another device. Save your recovery codes. (30 min)
2. [x] Make a fresh backup and run the restore test. (Done 2026-12-15; repeat weekly)
3. [x] Run the rules check on the live project. (Done 2026-12-15: 0 of 104 failed)
4. [x] Confirm a ticket email arrives. Done 2026-12-15.
5. [ ] Publish the Google app and test with a new account. (20 min)
6. [x] Replace the placeholder addresses (M1). Done 2026-12-15.
7. [ ] Set up phone notifications (go-live.md step 8). (1 to 2 hours)
8. [ ] Do the full test run on the live site (go-live.md step 7). (2 hours)
9. [ ] Order the parts. (1 hour, then about 1 to 2 weeks of waiting)

**While waiting for the parts**

10. [ ] Learning guide, Stages 0 to 3. (8 to 11 evenings)
11. [ ] Install Arduino IDE, then press Verify on **1.4.0** and **1.5.0**. Both already compile with arduino-cli. (1 evening)
12. [ ] Talk to 2 or 3 gym owners about prices. (1 week)
13. [ ] Privacy review, gym agreement, tax questions. (1 to 3 weeks of waiting)

**With the parts**

14. [ ] Test each part alone. (2 to 4 evenings)
15. [ ] 1.4.0 on the breadboard, Part B. (1 to 2 evenings)
16. [ ] 1.5.0: Parts C and D. (3 to 5 evenings)
17. [ ] Watchdog and reader test, Part C8. (1 evening)
18. [ ] 24-hour memory test, Part E. (1 day, mostly waiting)
19. [ ] Optional now: LED ring and its code. (2 to 3 evenings)
20. [ ] Solder, box, durability tests. (1 to 2 weeks)
21. [ ] Build the spare. (2 to 3 evenings)

**First gym**

22. [ ] Buy a custom domain, move to a host that allows business use (M9), then back up.
23. [ ] **Rotate or register** the real scanner's token. An old "Front door" token once appeared in a screenshot.
24. [ ] Install it, train the staff for 1 hour, stay for the first busy hour. (1 day)
25. [ ] Watch tickets, emails and Scanners every day for 2 weeks.

Roughly 6 to 10 weeks in total, if the parts arrive on time.

---

## F. Command cheat sheet (Windows)

Open VS Code > **Terminal > New Terminal**. The line must end with `Fit-Tap>`.
Run these in **PowerShell**, not in the Supabase SQL Editor.

### Website

| Want to | Type |
|---|---|
| Install packages (new PC or after a pull) | `npm install` |
| Start the website | `npm run dev` (stop with Ctrl+C) |
| Check the code style | `npm run lint` |
| Check types and build | `npm run build` |

**Careful:** with the keys in `.env.local`, `npm run dev` uses the **live**
database. For safe practice, add `VITE_USE_SAMPLE_DATA=true` to `.env.local`
and restart. Remove it to go back.

### Backup and restore test (Docker Desktop must be running)

```
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1
```

Back up every week and **before every migration**.

### Database

```
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

The first line only shows what would change. The second line does it. Always
write `--remote`. Without it, the command goes to a local test database.

Test migrations on a local copy first:

```
powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1 -KeepRunning
docker cp supabase\tests\rules_check.sql supabase_db_fittap-restore-test:/tmp/rules_check.sql
docker exec supabase_db_fittap-restore-test psql -q -U postgres -d postgres -f /tmp/rules_check.sql
npx supabase stop --no-backup --workdir "$env:TEMP\fittap-restore-test"
```

Good result: `0 of 232 failed`, near the end, in a red error. The red error is
normal. These commands were run on 2026-12-15 and worked.

### Deploy the functions

| Function | Command |
|---|---|
| checkin | `npx supabase functions deploy checkin --no-verify-jwt` |
| send-email | `npx supabase functions deploy send-email --no-verify-jwt` |
| storage-cleanup | `npx supabase functions deploy storage-cleanup --no-verify-jwt` |
| invite-owner | `npx supabase functions deploy invite-owner --no-verify-jwt` |
| send-push | `npx supabase functions deploy send-push --no-verify-jwt` (after its secrets are set) |

**All five need `--no-verify-jwt`**, because each one checks its caller itself.
Without the flag, the scanner and the timers are refused. Push the database
**first**, then deploy. If Avast causes a certificate error, add `--use-api`.

### Secrets

```
npx supabase secrets list
npx supabase secrets set NAME=value
```

No spaces around `=`. The list shows only a fingerprint.

### Git

```
git status
git pull
git add -A
git commit -m "Say what changed"
git push
```

- Read `git status` before `git add -A`. You must never see `secrets.h`, `.env.local` or a backup there.
- A push to `main` updates the live website in about 1 to 2 minutes.
- To undo a bad commit that is already pushed: `git revert <commit>` and push. Do not use `git push --force`.
- Website broken after a push? Vercel > Deployments > the last good one > **Promote** (or Instant Rollback).

### Docker and WSL

1. Quit Docker Desktop (right-click the whale near the clock).
2. In PowerShell: `wsl --shutdown` (prints nothing: that is normal).
3. Open Docker Desktop and wait for **Engine running**.
4. Check with `docker info`.

Last resort, if the engine still will not start: `wsl --unregister docker-desktop`,
then open Docker again. This **deletes Docker's own system files**, and it
downloads what it needs again. Your FitTap code, live data and backups are not
inside Docker.

### Disk space

```
Get-PSDrive C
docker system df
```

Keep at least 5 GB free for a backup, and about 8 GB for the Arduino ESP32
package.

### A new PC

1. Install Node.js LTS, Git, VS Code and Docker Desktop.
2. `git clone https://github.com/Duggyparin/Fit-Tap.git`
3. In the folder: `npm install`
4. Copy `.env.example` to `.env.local` and fill in the two public values.
5. `npx supabase login`, then `npx supabase link --project-ref <project-ref>`

### If the live project is ever lost

Follow "Real restore" in [schema-todo.md](schema-todo.md). You need
the newest backup folder for it, so keep a copy outside this PC.

---

## G. Troubleshooting: problems we already had

| What you see | Why | Fix |
|---|---|---|
| `npm is not recognized` | Node.js is not installed, or the terminal is old | Install Node.js LTS, then close and reopen VS Code |
| `ENOSPC` or "not enough space on the disk" | C: is full | `Get-PSDrive C`, empty the Recycle Bin, Disk Cleanup. Docker Desktop > Troubleshoot > Clean / Purge data |
| `failed to connect to the docker API` | Docker's engine is stopped | Open Docker Desktop and wait for **Engine running**. Else the WSL steps in F |
| `Get-Process: A positional parameter cannot be found` | You pasted the `PS C:\...>` part too | Paste only the command after `>` |
| SQL error in PowerShell, or a command error in SQL Editor | Wrong window | `npx`, `git`, `docker` go in **PowerShell**. `select`, `insert` go in the **SQL Editor** |
| `db push` says up to date, but live did not change | It went to the local database | Add `--remote` |
| `Invalid secret pair` | A space after `=`, or an empty value | Type `NAME=value` with no spaces |
| "Confirmation required ... Nothing was changed" | A tool ran the command, so nobody could press Y | Run it yourself, or let Copilot add `--yes` **after** you approve |
| Certificate error on deploy | Avast checks the connection | Add `--use-api` |
| "Could not load FitTap" after a migration | A new `scanner` column was not granted to the website (2026-12-14) | Grant the column in a new migration. See `20261214010000_scanner_wifi_grants.sql` |
| Email "Not sent: no notify_email set" | No address was saved | Admin > Settings > Your email notifications > **Save email settings**. Old ones are not sent later |
| Email "Failed ... 403" | The address is not your Resend account's address | Use the same address, or verify a domain in Resend |
| Rules check: `duplicate key ... nfc_card_card_uid_key` | An old copy of the check: its test card IDs clashed with your data | Copy the file again with the command in D, M3 |
| Rules check ends in a red error | It is made that way, to undo its test data | Read the first line: `0 of 232 failed` is good |
| Owner cannot log in with Google | The Google app may still be in Testing, or the website address is missing in Supabase > Redirect URLs | Publish it (M5); check the Redirect URLs (table in M9) |
| Project is paused | 1 week without activity on Free | Supabase dashboard > **Restore project** |
| Wokwi: "HTTPS failed" | The simulator's certificate check is unreliable | Use `TEST_SKIP_CERT_CHECK` in Wokwi **only**, never on a real scanner |
| "Stopped / Scanner revoked" | The token is wrong, rotated or revoked | Rotate it in Admin > Scanners, update `secrets.h`, upload |

For scanner problems, use the bigger table in
[hardware-test-guide.md](hardware-test-guide.md), Part F.

---

## H. Working with Copilot on this repo

### Setup

- Open the **Fit-Tap folder** in VS Code and sign in to GitHub Copilot.
- Copilot Chat reads `.github/copilot-instructions.md` by itself. If it ignores a rule, attach the file.
- Copilot's free plan has monthly limits. Students can apply for GitHub Education benefits. **Unverified**: check what it includes now.
- Use **Ask** mode for questions, and **Agent** or **Edit** mode for changes.
- Commit before each task. Then one bad answer is easy to undo.

### Which files to attach

Use **Add Context**, or type `#` and the file name.

| Task | Attach |
|---|---|
| Any task | `docs/HANDOVER.md` |
| A gym screen | The page, `src/lib/data.ts`, `src/types.ts` |
| An admin screen | The page, `src/lib/adminData.ts`, `src/types.ts` |
| Database | The newest migrations, `supabase/tests/rules_check.sql`, `docs/testing-schema.md` |
| Login or loading | `src/lib/live.ts`, `src/lib/store.ts`, `src/lib/errors.ts` |
| Firmware 1.5.0 | All `.ino` and `.h` files in `firmware/gym_scanner_1_5/` **except `secrets.h`**, its README, `docs/hardware-test-guide.md` |
| Planning | `docs/roadmap.md`, `docs/decisions.md` |

### Rules Copilot must follow

1. Never show, ask for or write a real key, token or password.
2. Never change `firmware/gym_scanner/` (1.4.0).
3. Never edit a migration that is already live. Make a **new** file with a later number than `20261223100000`.
4. Every new table: RLS on, then the revoke and grant lines.
5. A new `scanner` column the website reads must be **granted**, or the login breaks.
6. Screens use `data.ts` or `adminData.ts`. They never call Supabase directly.
7. Both modes must work: live and sample data.
8. Run lint and build before saying "done".
9. Ask before `db push`, `functions deploy` or `git push`.

### How to check its work

- Read the list of changed files. Ask about any file you did not expect.
- Run `npm run lint` and `npm run build`.
- Try it with sample data, at phone width (F12 > phone icon > 375 px).
- For the database: local copy first, then a backup, then live.

### Ready prompts

**1. Change the support email or add a Messenger link (M1)**
> Read docs/HANDOVER.md, gap M1. In src/lib/config.ts, set SUPPORT_EMAIL to
> `<my public support email>` and FEEDBACK_URL to `<my Messenger link>`. List
> every screen that shows them. Change nothing else. Run lint and build.

**2. Fix a compile error in 1.5.0**
> I'm compiling firmware/gym_scanner_1_5 for "ESP32 Dev Module" with partition
> scheme "Minimal SPIFFS". My esp32 core version is `<version>` and
> NimBLE-Arduino is `<version>`. It compiled with the versions in its README. Here is the full error text: `<paste>`.
> Explain each error in plain words, then fix only what is needed. Keep the tap
> flow and the Bluetooth protocol in src/lib/wifiSetup.ts the same. Don't touch
> firmware/gym_scanner.

**3. Hardware test, Part B (M10)**
> Guide me through docs/hardware-test-guide.md Part B, one step at a time. I'm
> a beginner in electronics. After each step, tell me what I should see and wait
> for my answer. I will paste Serial Monitor lines. Never ask for my secrets.h.

**4. Test the watchdog and reader check (M13)**
> Read gap M13 in docs/HANDOVER.md and Part C8 in docs/hardware-test-guide.md.
> Guide me through C8 one step at a time on my real board. I will paste the
> Serial Monitor lines. If a test fails, explain why before you change code, and
> change only firmware/gym_scanner_1_5.

**5. LED ring (S10)**
> Plan first, don't write code yet. I want to replace the green and red LEDs
> with a 24-LED WS2812 ring on GPIO 25, in a new firmware version based on
> 1.5.0. Green = allowed, red = denied, a soft color = ready. Limit the
> brightness for a 5 V 2 A supply. Check memory use and tap speed. Show me the
> plan and the wiring.

**6. Add something to the website**
> Read docs/HANDOVER.md section H and docs/decisions.md. I want `<feature>` on
> `<page>`. First list the files you would change and any database change. Wait
> for my OK. Then build it for sample data and live mode, with labels and
> buttons at least 44 px high. Run lint and build.

**7. A safe database change**
> I need `<change>` in the database. Write a new migration with a number after
> 20261223100000. Follow the style of the newest ones: security definer,
> search_path = '', role check, audit log, RLS, revoke and grant. Add checks to
> supabase/tests/rules_check.sql. Show me how to test it on a local copy. Do not
> run db push.

**8. Move a scanner (S4)**
> Read gap S4. Plan a way for the platform admin to move a scanner between
> stock, a gym and repair. List the database function, the audit log entry, the
> effect on the default scanner and open tickets, and the screen. Plan only.

### When you are stuck

Give Copilot four things: the step you are on, the **exact** error text, what
you expected, and the file. Remove any key, token or password first.

---

## Keeping this file useful

When you finish a gap, tick it in [remaining-tasks.md](remaining-tasks.md) and
change its status in section C. The PDF of this file is a snapshot. The whole
project is also in `docs/FitTap-Complete.md`; after changing that file, rebuild
its PDF with `node scripts/build-pdf.mjs docs/FitTap-Complete.md` (needs Chrome
or Edge). The same script can print this file too:
`node scripts/build-pdf.mjs docs/HANDOVER.md`.
