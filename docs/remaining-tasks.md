# FitTap: what is left to finish

Status on 2026-12-15. The website, database, support tickets, chat and emails
are live at fit-tap.vercel.app. The scanner firmware has only run in the
simulator.

This is the **tick list**. The reasons, files and "how do I know it is done"
are in [HANDOVER.md](HANDOVER.md), section D. Codes like M1 and S4 point there.
Roadmap numbers (#) refer to [roadmap.md](roadmap.md).

Do the parts **in order**. Part A needs no hardware. Part B is the big one.
Part C must be done before a real gym pays you.

---

## Already done

- [x] Website and 16 database migrations live; 7 timers running.
- [x] `checkin`, `invite-owner`, `send-email` and `storage-cleanup` deployed.
- [x] Support tickets, chat and emails (#37, #38, #39) live.
- [x] Scanner Wi-Fi settings (#35) live on the website and server.
- [x] Resend key, notification address, GCash/Maya details and contact details saved.
- [x] Fresh backup with the support update (2026-12-15 15:41). Its restore test
      passed (67 of 67 tables), and so did the rules check on that local copy:
      `0 of 104 failed`.
- [x] Rules check on the **live** project: `0 of 104 failed` (M3, 2026-12-15).
      Repeat it after every migration.
- [x] Firmware 1.5.0 compiles: 74% of the space (M11, 2026-12-15).

## Part A: this week, no hardware

### Billing of the gyms (#33, live 2026-12-24)

- [x] Database and website live (backup, dry run, database first, then main; `check:build --live` 6 of 6).
- [ ] Rules check on live (13.6): `0 of 390 failed`.

- [ ] Deploy the new `send-email` (go-live.md step 11.1).
- [ ] On your phone: the tests in the Part B report (owner FitTap plan, Send receipt, Admin > Payments to check).
- [ ] Check "Would be paused at the next run" in Admin > Settings, then turn on **Pause automatically**.
- [ ] Later (paid domain): verify it in Resend, Send test email, then turn on **Email owners**.
- [ ] Show the gym agreement draft (one grace period, paused days not charged) to the first gym.

### Release of branch `redesign-and-notices`, in this order

Database first, website last. Reason: the branch website calls
`loaded_memberships()` and `loaded_payments()` with no fallback, so an owner
login on the preview fails until the migrations are live. The live website
(`main`) keeps working with the new database (step 3 checks it).

- [x] **1. Push the 12 database migrations**
      (`20261222000000_access_notice` to
      `20261223100000_payment_index_time_ranges`); the website stays as it
      is. Backup 2026-12-22 18:05 (1,561 KB). Dry run: exactly these 12.
      Rehearsal on a local copy of that backup: all 12 applied, rules check
      `0 of 232 failed`. **Pushed 2026-12-22 18:18**, all 12 applied without
      errors; live is up to date (28 migrations).
- [x] **2. Rules check on live**: `supabase/tests/rules_check.sql` in the
      Supabase SQL Editor: **`0 of 232 failed`** (2026-12-22).
- [x] **3. The old website still works**: signed in on fit-tap.vercel.app
      (2026-12-22): Iron Public Town shows its 2 members, Check-ins opens.
      Known until the merge: "Send reminder" on the old website shows
      "Something went wrong" (the new database needs the member's text
      consent, which only the new website can set); the SMS app still opens.
- [x] **4. Two test gyms on live** (2026-12-22 18:54), both marked as test:
      the empty "Gym" became "TEST - FitTap" (same owner account; 10 fake
      members in every state, 3 plans, walk-ins, about 45 check-ins of
      history, a repeat tap flagged and one refused) and "TEST - FitTap 2"
      (no owner, 2 members). 12 fake photos in storage. "TEST scanner (no
      device)": nobody has its token, so it can never tap; no firmware
      version, so it never raises offline alerts. Iron Public Town was
      checked before and after: unchanged.
- [ ] **5. Phone test on the live website** (https://fit-tap.vercel.app,
      live database), with `docs/FitTap-Phone-Test.pdf`: photo uploads
      (S13), card sharing protection and the Text button (S15, S16),
      FitTap's GCash/Maya QR (S17), cash closing, admin Income, CSV export
      and peak hours (S18-S21), Sentry alerts (S22), the performance fixes,
      Move a scanner, the picture viewer and Change fees. No scanner yet:
      Manual check-in instead of a tap. Use the TEST gyms only.
- [x] **6. Merge** `redesign-and-notices` into `main`: done 2026-12-23,
      together with `move-scanner`; live on fit-tap.vercel.app. Then
      `small-fixes` (Change fees C9, New ticket numbering, hardware docs).
      Migrations `20261224000000_move_scanner` and
      `20261225000000_gym_fees` pushed live (backup and dry run first).
- [ ] **6b. Rules check on live** after these migrations: must say
      `0 of 271 failed`. Remove the old preview line from Supabase
      Redirect URLs.
- [ ] **7. After the merge: live perf tests 1-3** with the test gym and a
      test scanner. The "TEST scanner (no device)" has no known token: make
      a new one in Admin > Scanners and put it straight into an environment
      variable, never printed.

### Other Part A items

- [x] **Performance fixes 0-5** (docs/perf-report.md "After the fixes"),
      live since 2026-12-23 (merged into `main`).
- [ ] **Decide the heartbeat interval before 10 gyms** (decisions.md; over
      the free quota at 17 scanners).
- [ ] **Maybe later: Renew at phone speed** (1.26 s, target 1 s): draw only
      the first 50 members in its picker, like Members.
- [ ] **Later**: build multiple branches (#25) on a new
      branch `multi-branch` from `main`. Plan: `docs/multi-branch-plan.md`
      (it ends with 3 questions for you).
- [ ] **Ask the privacy reviewer about text reminders** too (M16).
- [ ] **Sentry error alerts (S22)**: make the email alert rule in Sentry (steps in HANDOVER.md S22); the test itself is in the phone test (step 5). Ask the privacy reviewer about Sentry (USA) too (M16).

- [ ] **Copy `Documents\FitTap-backups`** to another device, and save your
      login recovery codes (M4).
- [x] **Check that a ticket email arrives** in your inbox (M7). Done 2026-12-15.
- [ ] **Publish the Google sign-in app**, then test with a Google account that
      is not a test user (M5, go-live.md step 5).
- [x] **Replace the placeholder support email** in `src/lib/config.ts` (M1),
      and add the public privacy page `/privacy`. Done 2026-12-15.
- [ ] **Phone notifications (#31)**: keys, secrets, `send-push`, webhook,
      Vercel (M6, go-live.md step 8).
- [ ] **Full test run** on the live site, also on a phone (M2, go-live.md step 7).
- [ ] **Create the Facebook page** and paste its link in Admin > Settings (S9).
- [ ] **Back up every week**, and before every migration.
- [ ] **Redesign the other screens**, one screen per commit, following
      `docs/design-spec.md`. Only Check-ins has the new look so far (commit
      `4bbfaa8`). List of screens: FitTap-Complete.md, 5.5 and task A15.

## Part B: the scanner (hardware)

Learn first with [iot-learning-guide.md](iot-learning-guide.md). The shopping
list, wiring and durability checklist are in HANDOVER.md, section D4. Test with
[hardware-test-guide.md](hardware-test-guide.md).

- [ ] **Order the parts** for one scanner and one spare (M15). Use
      [FitTap-Parts-Where-To-Buy.pdf](FitTap-Parts-Where-To-Buy.pdf): what to
      order on Shopee, what to try locally, and the exact names to search.
- [ ] **Learn the basics**: Stages 0 to 3 of the learning guide.
- [ ] **Install Arduino IDE** and press Verify on 1.4.0, 1.5.0 and 1.6.0. All three
      compile with arduino-cli (M11; 1.6.0 on its branch).
- [ ] **Test each part alone**: LED, OLED, then PN532.
- [ ] **New token**: rotate the "Front door" token, or register a new scanner.
      The old token appeared in a screenshot.
- [ ] **1.4.0 on a real board**: hardware guide Part B (M10), and the heartbeat
      test in [testing-schema.md](testing-schema.md) part 3 (#28).
- [ ] **1.5.0 on a real board**: Parts C and D, with the setup button on GPIO 4
      (M12, M14, #34, #35, #36).
- [ ] **1.6.0 on a real board** (one program for every scanner, token pasted on the
      setup page): Part F, only after 1.5.0 works. Branch `one-program-many-scanners`,
      not merged. Compiles (74%); the token rules pass 62 PC checks.
- [ ] **Watchdog and card reader check** (M13): written in 1.5.0 and it
      compiles; still to test on a board (Part C8).
- [ ] **24-hour memory test**: Part E (M12).
- [ ] **LED ring** (24 LEDs) with its own firmware version (S10). Can wait.
- [ ] **Solder, ABS box, durability tests** (D4).
- [ ] **Build the spare** (#8: 1 spare for every 5 gyms).
- [ ] **Final case**: measure the real parts, then acrylic or a 3D-printed wedge.

## Part C: before the first paying gym

- [ ] **Privacy notice (#22)** reviewed by someone who knows the Data Privacy
      Act, then remove "DRAFT" (M16).
- [ ] **Check your prices (#1)** with 2 or 3 gym owners (M17).
- [ ] **Gym agreement** (draft in `docs/drafts/`): scanner ownership, replacement fee, support targets (M18).
- [ ] **Receipts, BIR and business registration**: ask an accountant (M19;
      questions in `docs/drafts/`).
- [ ] **Buy a custom domain** before the first gym, so moving hosts later does
      not change the address owners use (M9). It also lets FitTap email owners.
- [ ] **Move off Vercel's free plan** before a gym pays: it is for
      non-commercial use only. Options and costs: HANDOVER.md M9.
- [ ] **Setup visit checklist and 1-hour training (#2)** (M20; draft in `docs/drafts/`).
- [ ] **Support promise (#5)**: your reply time (M20).
- [ ] **Owner guide (#4)**: short videos in Filipino or Bisaya (S1).
- [x] **Move scanners** between stock, gym and repair on the website (S4).
      Built and live 2026-12-23 (migration `20261224000000`). Still to do:
      phone test, then one move on a real scanner (FitTap-Complete.md 12.3
      C8, install steps 9.7).

- [x] **Change a gym's fees after the gym is made** (C9): Admin > Gyms > a
      gym > **Change fees**. Done and live 2026-12-23 (migration
      `20261225000000_gym_fees`, 11 rules checks). The monthly fee counts
      from the next payment; the setup fee can't change once paid.

## Part D: after one gym is using it

- [ ] **#21 Monthly summary** for the owner.
- [ ] **#23 Full data export**, and deleting a gym's data.
- [ ] **#24 Feedback** call with each owner, every 3 months.
- [ ] **Automated tests and a GitHub check** on every push (S2).
- [ ] **Deno checks** for the server functions (S3).
- [x] **Load only recent data**, so the website stays fast (S5). Done by performance fix 1 (2026-12-22; live since the merge on 2026-12-23).
- [ ] **Freeze rule mismatch** in `memberAccess()` (S6).
- [ ] **Update old docs**: `README.md` (done 2026-12-22) and the hardware PDF (S11).

## Part E: later

- [ ] **Supabase Pro** (US$25 a month) **before 17 scanners**. Adds daily backups.
- [ ] **#10 Offline mode** on the scanner. Worth moving up once the hardware works.
- [ ] **Firmware updates over Wi-Fi** (OTA).
- [ ] **#29** Owner "Report scanner lost or stolen".
- [x] **#33** Gyms pay their subscription in the website (live 2026-12-24; send-email deploy and switches still open, see Part A).
- [ ] **#14 phase 2**: automatic renewal SMS.
- [ ] **#20 Online payments** (blocked: needs business registration).
- [ ] **Emails to gym owners**, once there is a domain. First one: the
      "access ending soon" notice (S14).
- [ ] **Automatic access reminders** 7, 3 and 1 days before the end date (S14,
      suggested, not decided).

## Ideas, not decided

- Warn when the same GCash/Maya reference number is used twice (S12).
