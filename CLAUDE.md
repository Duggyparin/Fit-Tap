# FitTap

Gym check-in and membership system for small gyms in the Philippines.
Members tap an NFC card at the door; a scanner (ESP32 + PN532) asks the
server whether they may enter. Gym owners and staff run members, renewals,
payments and reports in a mobile-first website. The platform admin (the
project owner) onboards gyms, scanners, card orders and billing.

Status (2026-12-14): website and database live (fit-tap.vercel.app,
Supabase); scanner firmware 1.4.0 works in the Wokwi simulator, not yet on
real hardware.

## Read these first

- `docs/roadmap.md`: the agreed plan, numbered items (#), waves, decided
  feature details. Treat "Decided" items as fixed; ask before changing them.
- `docs/decisions.md`: why things are built the way they are (one line each).
- `docs/schema-todo.md`: what is done and still open (database, website,
  firmware), backups, heartbeat costs.
- `docs/remaining-tasks.md`: everything left, in order, with checkboxes.
- `docs/progress.md`: build history with commits.
- `docs/go-live.md`: setup steps for Supabase, Google sign-in, Vercel,
  functions, phone notifications.
- `docs/hardware-test-guide.md`: testing the scanner on real hardware
  (1.4.0 first, then 1.5.0), hotspot and 24-hour memory tests, failure table.

## Repository

```
src/                 website: React 19 + Vite + TypeScript + Tailwind 4
  pages/, pages/admin/   one file per screen (gym screens / admin area)
  components/        shared UI (Button, Field, Modal, ...)
  layouts/           AppShell (gym), AdminShell (admin)
  lib/data.ts        ALL gym data access (hooks + async actions)
  lib/adminData.ts   ALL admin data access
  lib/live.ts        Supabase: login, loading, save(), storage
  lib/store.ts       in-memory store (sample data or loaded rows)
  mock/              sample data (VITE_USE_SAMPLE_DATA=true)
supabase/migrations/ the database: tables, RLS, functions, cron jobs
supabase/functions/  Edge Functions: checkin (scanner), invite-owner,
                     send-push, storage-cleanup, send-email
supabase/tests/      rules_check.sql (security rules check)
firmware/gym_scanner/  scanner firmware 1.4.0 (the working fallback; do not change)
firmware/gym_scanner_1_5/  firmware 1.5.0 with Wi-Fi setup (#34-#36); compiles (2026-12-15), not hardware-tested
firmware/wokwi/      simulator files for 1.4.0 (1.5.0 has its own wokwi/ folder)
scripts/             backup.ps1, restore-test.ps1
docs/                plans, decisions, guides (Markdown + PDFs)
```

Commands: `npm run dev`, `npm run build` (type-check + build), `npm run lint`,
`npm run check:build` (opens the built site in headless Chrome).
Database: `npx supabase db push --remote` (from the project folder; without
`--remote` it targets a local stack). Backup: `scripts/backup.ps1` (Docker
Desktop running); prove a restore with `scripts/restore-test.ps1`.

## Fixed decisions (summary)

- **Login**: Google only. Anyone can sign in, but only the platform admin
  approves owners; owners add their own staff (no admin approval). Making a
  platform admin is a manual database step.
- **Database is the gatekeeper**: the browser only reads (RLS, own gym
  only); every write is one database function per action in one
  transaction, which checks the role again. Owner-only: plans, settings,
  staff, reports/income, QR codes, card orders, anonymizing.
- **Secrets**: the service-role key lives only in Edge Functions; never in
  the website, the scanner or Git. Scanner tokens are made on the server and
  stored only as SHA-256 hashes. Wi-Fi passwords (planned #35) go to
  Supabase Vault and are write-only.
- **Scanner is online-only**: the server decides every tap (#10 offline mode
  is Wave 3). Heartbeat every 2 minutes; offline after 5 minutes.
- **Dates** are compared in Asia/Manila.
- **Members**: photo required at registration; consent with a versioned
  privacy notice; anonymized automatically 1 year after the last membership
  (photo file deleted too). No member logins or member portal (dropped).
- **Cards**: identified by factory UID (13.56 MHz, e.g. NTAG215); UIDs unique
  everywhere, printed numbers unique per gym. Keep the `other_gym` and
  `already_linked` checks when linking.
- **Money**: members pay the gym directly (GCash/Maya QR of the gym); FitTap
  never holds gym money. Gyms pay FitTap for cards by GCash/Maya with a
  reference number and a receipt picture.
- **Budget**: the project owner is a student: free tiers only (Supabase Free,
  Vercel Hobby, no paid domain). Paid options are "later".

## Website rules

- Data access only through `src/lib/data.ts` (gym) and `src/lib/adminData.ts`
  (admin). Screens never call Supabase directly.
- Every action works in both modes: LIVE (Supabase, via `save()` in
  `live.ts`, which reloads after saving) and sample data (changes the store).
- Database error words map to plain messages in `src/lib/errors.ts`; add a
  message for every new error word. Saves use `useAction` (busy + error).
- Mobile-first: owners often only have a phone, many use iPhone. Touch
  targets at least 44 px, labels on every field, works at 375 px wide.
- Pages are lazy-loaded in `App.tsx`; the admin area is a separate download.
- Every new table: RLS on, then repeat the revoke/grant pattern at the end of
  the migration (Supabase grants new tables to anon/authenticated).
- `public.scanner` is readable column by column (the token hash must stay
  hidden): a new scanner column the website loads MUST be added to the
  column grant, or the whole website fails to load (happened 2026-12-14).
  The rules check reads the website's exact column list to catch this.
- Owner/staff actions write `gym_audit_log`; admin actions write `audit_log`.
  Never log personal details of a removed member or any password.
- Before saying something is done: `npx tsc -b`, `npm run lint`, `npm run build`,
  and test the flow (sample data in the browser; SQL on a local copy for
  migrations).
- Always run `npm run check:build` before every merge, and `npm run check:build -- --live` after every deploy (it must show "Continue with Google"). `npm run dev` does
  not split files like the real build, so a crash in the built site (the
  blank live page of 2026-12-23) is only seen by check:build.

## Firmware rules

- Classic ESP32 (about 320 KB RAM): keep heap steady (fixed buffers, no
  repeated `String` building in `loop()`); minimum free heap above 40 KB
  during an HTTPS tap. Log `ESP.getFreeHeap()`/`getMinFreeHeap()` when
  changing memory use.
- HTTPS always with `setCACert(CA_ROOTS)`. `setInsecure()` and
  `SIMULATED_READER` are for Wokwi test mode only.
- Real `secrets.h` is never committed; Wokwi projects with a token are never
  saved.
- Keep tap speed and the check-in flow unchanged when adding features.

## How to help me

- I am learning: explain in plain language, step by step, and say exactly
  where to click or what to type. I have no electronics background yet (see
  `docs/iot-learning-guide.md`).
- Follow `docs/roadmap.md`: name the item numbers you work on, mark them done
  there (and in `docs/schema-todo.md`) when finished, and record new
  decisions in `docs/decisions.md`. Do not build "Ideas" or "Dropped" items.
- Plan first when I ask for a plan; build only when I say so.
- Commit only when I ask; I push myself. Commit messages end with the
  Co-Authored-By line.
- Never ask for or print real secrets (keys, tokens, passwords); use
  placeholders like `<project-ref>`.
- Prefer free options; say what a paid option would cost and keep it "later".
- When unsure, say so and test rather than guess; report failures plainly.
