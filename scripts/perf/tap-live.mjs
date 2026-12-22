// Tests 1-3 on the LIVE checkin function, with a TEST scanner and a TEST card
// only. Not run yet (2026-12-23): there is no test gym/scanner on live.
// Safety: at most 100 function calls per run, the token is read from an
// environment variable and never printed, and every tap is on the test card.
//
// Set in the same PowerShell window (see docs/perf-report.md):
//   $env:FITTAP_FUNCTION_URL = 'https://<project-ref>.supabase.co/functions/v1/checkin'
//   $env:FITTAP_TEST_TOKEN   = <the test scanner's token>
//   $env:FITTAP_TEST_UID     = <the test card's UID, e.g. 04A1B2C3D4E5F6>
// Then:
//   node scripts/perf/tap-live.mjs taps    test 1 + 2: 50 taps 2 s apart, 10 pings
//   node scripts/perf/tap-live.mjs cold    test 3: one tap after 15+ minutes idle
//                                          (run 3 times, 15+ minutes apart)
import { line, ping, post, sleep, stats } from './stats.mjs'

const url = process.env.FITTAP_FUNCTION_URL
const token = process.env.FITTAP_TEST_TOKEN
const uid = process.env.FITTAP_TEST_UID
if (!url || !token || !uid) throw new Error('Set FITTAP_FUNCTION_URL, FITTAP_TEST_TOKEN and FITTAP_TEST_UID first.')
const MAX_CALLS = 100
let calls = 0
const count = () => { if (++calls > MAX_CALLS) throw new Error('stopped: more than 100 calls') }

const mode = process.argv[2]
if (mode === 'cold') {
  count()
  const r = await post(url, token, { uid })
  console.log(`Cold tap: ${Math.round(r.ms)} ms, HTTP ${r.status}, reply ${r.json?.allowed}/${r.json?.reason} (${new Date().toISOString()})`)
} else if (mode === 'taps') {
  // Warm-up tap, not counted, so test 1 measures a warm function.
  count(); await post(url, token, { uid })
  const taps = []
  const pings = []
  for (let i = 0; i < 50; i++) {
    await sleep(2000)
    count()
    const r = await post(url, token, { uid })
    taps.push(r.ms)
    if (r.status !== 200) console.log(`  tap ${i + 1}: HTTP ${r.status}`)
    // Every 5th tap: a GET that the function refuses at once (405, no database).
    if (i % 5 === 4) { count(); pings.push((await ping(url)).ms) }
  }
  const t = stats(taps)
  const p = stats(pings)
  console.log('1. ' + line('Tap -> reply (50 taps, 2 s apart)', t))
  console.log('   ' + line('GET 405 (network + function only)', p))
  // Server time = tap minus the no-database round trip, per percentile.
  console.log(`2. Server time (tap - GET 405): median ${Math.round(t.median - p.median)} ms, p95 ${Math.round(t.p95 - p.median)} ms`)
  console.log(`Calls used: ${calls} of ${MAX_CALLS}. Remove the test check-ins with scripts/perf/cleanup-live.sql.`)
} else {
  console.log('Usage: node tap-live.mjs taps | cold')
}
