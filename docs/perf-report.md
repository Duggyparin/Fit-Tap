# FitTap performance report

Tested 2026-12-22 on branch `redesign-and-notices` (commit `8b74b2e`, the
newest at test time). Scripts: `scripts/perf/`. No app code was changed.

**Where the tests ran**
- **Local** = a copy of the database built from all migrations plus the newest
  backup, in Docker on the project PC (Windows 10), with fake test data
  (`scripts/perf/seed-local.sql`): 1 test gym, 1,000 fake members with cards,
  3 test scanners, 90 days of history (26,700 check-ins, 3,000 payments,
  1,350 walk-ins). It includes the **new** repeat-tap check-in code
  (migration `20261223000000`, not live yet).
- **Local build** = the website built for production (`vite build`) and served
  on the PC. The Vercel preview needs a Vercel login, so Lighthouse ran here.
- **Phone speed** = the same test with the CPU slowed down 4x in Chrome (what
  Lighthouse uses for a mid-range phone). The PC is much faster than a phone.
- **Live**: nothing ran on live (see tests 1-3).

## Results

| # | Test | Where | Target | Result | Pass? |
|---|---|---|---|---|---|
| 1 | Tap -> result (50 taps) | Live | median ≤ 1.5 s, max ≤ 3 s | **Not run**: no test gym/scanner on live | - |
| 2 | Server time of `checkin` | Live | p95 ≤ 500 ms | **Not run** (same reason) | - |
| 3 | Cold start (3 times) | Live | ≤ 3 s | **Not run** (same reason) | - |
| 4 | Rush hour: 3 scanners, 30 taps in 60 s | Local (database path) | no errors, max ≤ 3 s | 0 errors; min 15 / median 19 / p95 22 / max 34 ms; all answers right | PASS |
| 5 | Tap -> row on Check-ins (10 tries) | Local + local build | ≤ 2 s | min 8.8 / median 12.0 / p95 13.8 / max 13.8 s | **FAIL** |
| 6 | Lighthouse mobile (3 runs, median) | Local build | score ≥ 80, LCP ≤ 3 s | Sign-in page: score 61, LCP 3.0 s. Check-ins (sample data): score 72, LCP 2.9 s | **FAIL** (score) |
| 7a | Page switch, PC speed | Local + local build | ≤ 1 s | medians 0.47-0.74 s; first visit up to 1.07 s; worst 1.93 s (Members) | **FAIL** (Members, Check-ins) |
| 7b | Page switch, phone speed | Local + local build | ≤ 1 s | medians 1.9-6.5 s; worst 14.3 s (Members) | **FAIL** |
| 8a | Member list query (database) | Local | ≤ 500 ms | 4-7 ms (EXPLAIN ANALYZE 3.2 ms) | PASS |
| 8b | Member search in the browser | Local + local build | ≤ 500 ms | PC: median 53 ms, max 481 ms. Phone speed: median 389 ms, max 3.8 s (search matching all 1,000) | **FAIL** (worst case at phone speed) |
| 9 | Photo shrink, 4.4 MB photo | Browser | ≤ 5 s | PC: median 0.21 s; phone speed: median 0.50 s, max 0.92 s. Upload: **61 KB** | PASS |
| 10a | Cash closing report | Local | ≤ 1 s | 12-15 ms | PASS |
| 10b | Peak hours, 90 days | Local | ≤ 1 s | 30-34 ms | PASS |
| 10c | Income dashboard | Local | ≤ 1 s | 4-6 ms | PASS |
| 10d | CSV export, 90 days | Local | ≤ 1 s each | check-ins 327-389 ms (26,700 rows); payments 77-81 ms; members 62-72 ms | PASS |
| 11 | Edge Function calls per month | Calculation | say where we pass the limit | over the free limit at **17 scanners** (table below) | see 11 |

Times in tests 4 and 10 are from 3 runs; tests 5, 7, 8, 9 from 5-10 tries.

### Notes per test

**1-3 (live) were not run.** The live project has no gym or scanner marked
as test data: it has "Iron Public Town" (trial, 2 members, one active scanner
on firmware 1.4.0, last seen Dec 10) and an empty gym "Gym". The rule was to
stop and ask before creating one. The scanner token is stored only as a
SHA-256 hash, so a token can't be read back from the database. The live
`checkin` function and database have the **old** check-in code (without the
repeat-tap changes); tests 1-3 would measure that version. The script is
ready: `scripts/perf/tap-live.mjs` (at most 100 calls, token from an
environment variable, never printed), with `scripts/perf/cleanup-live.sql` to
remove the test check-ins afterwards.

**4 (rush hour).** The local Edge Function could not start: the Docker
container could not download `@supabase/supabase-js` ("invalid peer
certificate: UnknownIssuer", which usually means antivirus or a proxy on the PC
checks HTTPS). The certificate settings were left alone. The taps went instead to
`scanner_tap` through the local REST API with the SHA-256 of the token:
exactly what the function does, minus the small Deno step and the internet.
The answers were right: 14 allowed, 5 expired, 2 frozen, 3 unknown. The 6 repeat taps
were let in (Flag mode) and added no extra rows: 30 taps, 24 rows. Add
the network time from test 1 when it runs.

**5 (tap -> row).** The website has **no Realtime**: the Check-ins screen asks
for new taps every 15 seconds (`src/lib/live.ts`, `loadRecent` every 15 s). A
tap therefore shows up 0-15 s later, plus the time to load.

**6 (Lighthouse).** Total JavaScript 803 KB (271 KB compressed) in 83 files;
the first download is 22 files, 175 KB compressed. The 3 biggest files:
`index` (React and the app frame) 294 KB / 90 KB compressed, `supabase`
102 KB / 27 KB, `data` (all gym data code) 96 KB / 31 KB. Lighthouse reports
2.7 s of JavaScript start-up on the sign-in page (mostly `index`), 16 long
tasks, and 72 KB of JavaScript the page does not use (51 KB in `index`, 21 KB
in `supabase`). The 3 runs varied (sign-in page 61, 61, 85) because the local
database was running on the same PC.

**7 and an extra finding: the website downloads all history.** After sign-in
the website loads **every row** of the gym into the browser (`loadAll`): for
this test gym about **13 MB** of data (10 MB of it check-ins; about 2 MB after
compression). It does this again every 5 minutes and after every save. Sign-in
to first screen: 4.5 s on the PC, 13.0 s at phone speed. Every screen then
works out its numbers from all those rows, which is why switching screens slows
down as history grows. A new gym with little history feels fast. One with 3
months of history doesn't.

**8 (search and indexes).** Search runs in the browser over the members
already loaded (`matchesRecord`); the slow case is drawing every matching row
(no limit). Database: the member list and check-in queries use their indexes
(`member_gym_id_member_number_key`, `checkin_gym_time`). The plans show full
table scans only because the local copy has one big gym (almost every row is
"this gym"). Missing or weak indexes:
- `payment (membership_id)`: no index. The CSV export and cash report join
  payments to memberships on it. Small now, it grows with every renewal.
- CSV export and the cash report filter on the Manila date of each row
  (`(paid_at at time zone 'Asia/Manila')::date between ...`), which an index
  can't help with. Peak hours already uses a plain time range on the
  indexed column. Fine with one gym; it matters when many gyms share the tables.
- Not needed today: a name/phone search index (`pg_trgm`). Only if search
  moves to the database.

**9 (photo).** The website's own `photoFromFile()` on a 4032x3024 JPEG of
4.4 MB: 400 px, 61 KB uploaded.

**10 (reports).** Measured as the gym owner (and as the admin for income), with
the security rules on; plans in `scripts/perf/explain-local.sql`.

**11 (Edge Function calls).** One scanner makes 720 heartbeats a day (every 2
minutes) and 300 taps a day: 30,600 calls a month (30 days). Free plan:
500,000 Edge Function calls a month (Supabase pricing page, checked
2026-12-22; Pro: 2 million, then $2 per million).

| Scanners | Calls a month | Share of the free 500,000 |
|---|---|---|
| 1 | 30,600 | 6% |
| 5 | 153,000 | 31% |
| 16 | 489,600 | 98% |
| 17 | 520,200 | **104%: over** |
| 19 | 581,400 | **116%: over** |
| 30 | 918,000 | **184%: over** |

Heartbeats are 71% of all calls. The other Edge Functions (`send-push`,
`send-email`, `invite-owner`, `storage-cleanup`) share the same quota.

## Why the FAILs happen and what could fix them (not applied)

**5. Tap -> row takes 9-14 s.** Cause: the Check-ins screen polls every 15 s.
Fix options:
- Supabase Realtime on new `checkin` rows of the gym (respects the security
  rules; the free plan includes it). The row then appears in about 1 s.
- Or poll every 3-5 s on the Check-ins screen only, loading just the last few
  minutes.

**6. Lighthouse score 61-72.** Cause: JavaScript start-up (2.7 s on a slow
phone), mostly the main file, plus long tasks. Fix options:
- Move code the first screen doesn't need out of `index` (for example the
  sign-in page doesn't need the data layer or most icons).
- Load the Supabase library only after sign-in starts.
- Add a `preconnect` to the Supabase address in `index.html`.
- Check again on the real Vercel address, which serves smaller (brotli) files.

**7 and 8b. Slow screen switches and the worst-case search.** Cause: all history
is in the browser, and long lists draw every row. Fix options:
1. Load only what the screens need: recent check-ins (for example 2 days),
   current memberships, today's payments. Reports, cash closing, peak hours,
   income and CSV already have database functions.
2. Don't reload everything every 5 minutes and after every save: reload only
   the tables that changed.
3. Members list and search: show the first 50 and a "Show more" button (or
   draw only the rows on screen).

**11. Over the free limit at 17 scanners.** Cause: the 2-minute heartbeat.
Fix options:
- Heartbeat every 5 minutes (17,640 calls a month per scanner: up to 28
  scanners) with "offline after 12 minutes". This changes a fixed decision
  ("heartbeat every 2 minutes, offline after 5"), so it is your call.
- Or skip a heartbeat when the scanner sent a tap in the last 2 minutes.
- Or, later, the Pro plan (2 million calls, about $25 a month).

**1-3. Not run.** To run them: pick or create a test gym with a fake member,
a test card and a test scanner (ask first), set the 3 environment variables
from `scripts/perf/tap-live.mjs` in PowerShell, run `taps` once and `cold`
3 times (15+ minutes apart), then remove the test check-ins
(`scripts/perf/cleanup-live.sql`). 64 calls in total.

## Scripts

| File | What |
|---|---|
| `scripts/perf/seed-local.sql` | Test gym, 1,000 fake members, 3 scanners, 90 days (LOCAL only) |
| `scripts/perf/rush-local.mjs` | Test 4 |
| `scripts/perf/login-local.mjs` | Local password login for the browser tests (LOCAL only) |
| `scripts/perf/website-local.mjs` | Tests 5 and 7 |
| `scripts/perf/first-load-local.mjs` | Sign-in to first screen (the extra finding) |
| `scripts/perf/search-local.mjs` | Test 8b |
| `scripts/perf/explain-local.sql` | Tests 8a and 10 |
| `scripts/perf/photo-shrink.mjs` | Test 9 |
| `scripts/perf/tap-live.mjs`, `cleanup-live.sql` | Tests 1-3 (not run yet) |
| `scripts/perf/cdp.mjs`, `stats.mjs` | Small helpers (headless Chrome, min/median/p95/max) |
