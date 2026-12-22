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

- [ ] **Test photo uploads on your phones** (S13): iPhone Safari, iPhone
      Chrome and Android Chrome. The checklist is in HANDOVER.md, S13.
- [ ] **Push the new migrations** when you are ready (all files after
      `20261214050000`; the list and the expected rules-check result are in
      HANDOVER.md, newest S item): backup first, then
      `npx supabase db push --remote`, then the rules check, then merge branch
      `redesign-and-notices`. Not live yet. On a local copy they passed.
- [ ] **Upload FitTap's GCash/Maya QR** in Admin > Settings after the push (S17).
- [ ] **Test card sharing protection and the Text button on your phones**
      (S15, S16): the checklists are in HANDOVER.md.
- [ ] **Test cash closing, the admin Income page, CSV export and peak hours
      on your phones** (S18-S21): the steps are in HANDOVER.md.
- [x] **Performance fixes 0-5** (docs/perf-report.md "After the fixes"),
      on branch `redesign-and-notices`, not live yet.
- [ ] **Decide the heartbeat interval before 10 gyms** (decisions.md; over
      the free quota at 17 scanners).
- [ ] **Maybe later: Renew at phone speed** (1.26 s, target 1 s): draw only
      the first 50 members in its picker, like Members.
- [ ] **Phone test, perf fixes 1-5**: sign out and open the site (the sign-in page shows quickly), sign in, then: Check-ins, Members (all filters, search), a member page (history, payments), Renew an expired member, Text button on an expired member ("ended on"), Walk-in, Cash closing, Reports (numbers, Repeat taps, Peak hours), Settings > Activity log (Show more), Dashboard; admin: Overview numbers, Gyms list, View as gym then another gym, Audit log (Show more).
- [ ] **After the merge: test gym + live perf tests 1-3**: push the migrations, then Claude creates "TEST - FitTap" (fake members, a test scanner; the token goes straight into an environment variable, never printed) and runs tests 1-3.
- [ ] **Later, after the merge**: build multiple branches (#25) on a new
      branch `multi-branch` from `main`. Plan: `docs/multi-branch-plan.md`
      (it ends with 3 questions for you).
- [ ] **Ask the privacy reviewer about text reminders** too (M16).
- [ ] **Sentry error alerts (S22)**: make the email alert rule in Sentry (steps in HANDOVER.md S22), then press Admin > Settings > For testing > Send test error on the Vercel preview and check the email. Ask the privacy reviewer about Sentry (USA) too (M16).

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

## Part B: the scanner (hardware)

Learn first with [iot-learning-guide.md](iot-learning-guide.md). The shopping
list, wiring and durability checklist are in HANDOVER.md, section D4. Test with
[hardware-test-guide.md](hardware-test-guide.md).

- [ ] **Order the parts** for one scanner and one spare (M15). Use
      [FitTap-Parts-Where-To-Buy.pdf](FitTap-Parts-Where-To-Buy.pdf): what to
      order on Shopee, what to try locally, and the exact names to search.
- [ ] **Learn the basics**: Stages 0 to 3 of the learning guide.
- [ ] **Install Arduino IDE** and press Verify on 1.4.0 and 1.5.0. Both already
      compile with arduino-cli (M11).
- [ ] **Test each part alone**: LED, OLED, then PN532.
- [ ] **New token**: rotate the "Front door" token, or register a new scanner.
      The old token appeared in a screenshot.
- [ ] **1.4.0 on a real board**: hardware guide Part B (M10), and the heartbeat
      test in [testing-schema.md](testing-schema.md) part 3 (#28).
- [ ] **1.5.0 on a real board**: Parts C and D, with the setup button on GPIO 4
      (M12, M14, #34, #35, #36).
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

## Part D: after one gym is using it

- [ ] **#21 Monthly summary** for the owner.
- [ ] **#23 Full data export**, and deleting a gym's data.
- [ ] **#24 Feedback** call with each owner, every 3 months.
- [ ] **Move scanners** between stock, gym and repair on the website (S4).
- [ ] **Automated tests and a GitHub check** on every push (S2).
- [ ] **Deno checks** for the server functions (S3).
- [ ] **Load only recent data**, so the website stays fast (S5).
- [ ] **Freeze rule mismatch** in `memberAccess()` (S6).
- [ ] **Update old docs**: `README.md` and the hardware PDF (S11).

## Part E: later

- [ ] **Supabase Pro** (US$25 a month) **before about 19 scanners**. Adds daily backups.
- [ ] **#10 Offline mode** on the scanner. Worth moving up once the hardware works.
- [ ] **Firmware updates over Wi-Fi** (OTA).
- [ ] **#29** Owner "Report scanner lost or stolen".
- [ ] **#33** Gyms pay their subscription in the website.
- [ ] **#14 phase 2**: automatic renewal SMS.
- [ ] **#20 Online payments** (blocked: needs business registration).
- [ ] **Emails to gym owners**, once there is a domain. First one: the
      "access ending soon" notice (S14).
- [ ] **Automatic access reminders** 7, 3 and 1 days before the end date (S14,
      suggested, not decided).

## Ideas, not decided

- Warn when the same GCash/Maya reference number is used twice (S12).
