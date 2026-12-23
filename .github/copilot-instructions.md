# FitTap: instructions for GitHub Copilot

FitTap is a gym check-in and membership system for small gyms in the
Philippines. Members tap an NFC card; a scanner (ESP32 + PN532) asks the server
if they may enter. Owners and staff use a mobile-first website. The platform
admin (the project owner) runs gyms, scanners, card orders and support.

Read first: `docs/FitTap-Complete.md` (the whole project in one file; the same
text as `docs/FitTap-Complete.pdf`), or `docs/HANDOVER.md` (status, gaps,
commands). Then, when needed:
`docs/roadmap.md` (plan; "Decided" items are fixed), `docs/decisions.md` (why),
`docs/remaining-tasks.md` (to-do), `docs/schema-todo.md` (database, website and
firmware status), `docs/go-live.md` (setup), `docs/testing-schema.md` (checks),
`docs/hardware-test-guide.md` (scanner).

## Status (2026-12-22)

- Live database (Supabase): 28 migrations, the newest `20261223100000_payment_index_time_ranges.sql`. Rules check on live: 0 of 232 failed.
- Live website (fit-tap.vercel.app) = branch `main`, the older website. Branch `redesign-and-notices` is the new website; it needs the live database (done) and waits for the phone test, then the merge.
- Edge Functions live: checkin, invite-owner, send-email, storage-cleanup. `send-push` is written but not deployed.
- No scanner is built yet. Firmware 1.4.0 works in Wokwi only.
- Backups are by hand (`scripts/backup.ps1`); they miss the storage rules, the timers and the webhook (rebuild those from the migrations).

## Structure

- `src/`: React 19, Vite, TypeScript, Tailwind 4. `pages/` (gym), `pages/admin/`.
- `src/lib/data.ts`: all gym data access. `src/lib/adminData.ts`: all admin data access.
- `src/lib/live.ts`: login, loading, `save()`. `src/lib/store.ts`: in-memory store. `src/mock/`: sample data.
- `supabase/migrations/`: the database. `supabase/functions/`: checkin, invite-owner, send-email, send-push, storage-cleanup. `supabase/tests/rules_check.sql`: security checks.
- `firmware/gym_scanner/`: 1.4.0, the working fallback. **Never change it.**
- `firmware/gym_scanner_1_5/`: 1.5.0, compiles (2026-12-15) but is not hardware-tested. Firmware work goes here.
- `design/`: old design exports. Ignore.

Commands: `npm run dev`, `npm run lint`, `npm run build`, `npm run check:build`. Sample data without
touching live: `$env:VITE_USE_SAMPLE_DATA = 'true'; npm run dev`. Rebuild the
handover PDF: `node scripts/build-pdf.mjs docs/FitTap-Complete.md`.

## Fixed decisions (ask before changing)

- Login is Google only. The platform admin approves owners; owners add staff.
- Members have no login and no portal.
- The browser only reads (RLS, own gym). Every write is one database function that checks the role again.
- The server decides every tap. The scanner is online-only for now.
- Dates are compared in Asia/Manila. `end_date` is the last valid day.
- Members pay the gym directly. FitTap never holds gym money.
- Free tiers only (student budget). Say what a paid option costs and call it "later".
- Do not build roadmap "Ideas" or "Dropped" items.

## Security rules

- The GitHub repo is **public**. Never write, print or ask for real keys, tokens or passwords. Use placeholders like `<your-key>`.
- The service-role key lives only in Edge Functions: never in the website, the scanner or Git.
- Never commit `secrets.h`, `.env.local` or backups.
- Every new table: RLS on, then `revoke all ... from anon, authenticated` and grant only what is needed.
- Functions: `security definer`, `set search_path = ''`, check the caller's role, revoke execute, then grant.
- A new `scanner` column the website loads must be in the column grant, or the login breaks.
- Never edit a migration that is already live. Add a new one numbered after `20261223100000` (for example `20261224000000_<what_it_does>.sql`).
- Never log member details or passwords.
- `setInsecure()`, `TEST_SKIP_CERT_CHECK` and `SIMULATED_READER` are for the Wokwi simulator only.

## Website rules

- Screens use `data.ts` / `adminData.ts` and never call Supabase directly.
- Every action works in live mode (`save()`) and with sample data.
- Add a plain message in `src/lib/errors.ts` for every new database error word. Saves use `useAction`.
- Works at 375 px wide. Touch targets at least 44 px. A label on every field.
- Pages are lazy-loaded in `App.tsx`.
- Owner and staff actions write `gym_audit_log`; admin actions write `audit_log`.

## Firmware rules

- Classic ESP32, little memory: fixed buffers, no repeated `String` building in `loop()`. Lowest free heap stays above 40 KB during a tap.
- HTTPS always with `setCACert(CA_ROOTS)`.
- Keep the tap flow, its speed and the Bluetooth protocol (`src/lib/wifiSetup.ts`) unchanged unless asked.

## How to help me

- I am a student and new to electronics. Use plain words and short steps. Say exactly where to click and what to type (Windows, PowerShell).
- When I ask for a plan, only plan. List the files you would change before a big edit.
- Before saying "done": run lint and build. Test database changes on a local copy.
- Always run `npm run check:build` before every merge, and `npm run check:build -- --live` after every deploy (it must show "Continue with Google"). The dev server does not split files like the real build, so only check:build sees a crash in the built site.
- Ask me before `supabase db push`, `supabase functions deploy`, `git commit` or `git push`. Back up before a migration.
- Name the roadmap number (#) you work on. When finished, update `docs/roadmap.md` and `docs/remaining-tasks.md`, and put new decisions in `docs/decisions.md`.
- If you are not sure, say so. Report failures plainly.
