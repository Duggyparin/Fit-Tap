// Test 4 (LOCAL copy only): rush hour. 3 test scanners send 30 taps in 60 s
// to the local checkin function: allowed, expired, frozen and unknown cards,
// plus repeat taps (same card again within seconds and within minutes).
// Needs scripts/perf/seed-local.sql loaded on the local copy.
//
// Two ways to send a tap:
//   function  POST to the local checkin Edge Function (supabase functions serve)
//   rpc       call public.scanner_tap through the local REST API with the
//             SHA-256 of the token: exactly what the function does, without
//             the Deno step (used 2026-12-23: the local function could not
//             start, see docs/perf-report.md)
//   FITTAP_LOCAL_ENV=<file from "supabase status -o env"> node rush-local.mjs rpc
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { line, post, sleep, stats } from './stats.mjs'

const MODE = process.argv[2] ?? 'rpc'
const env = Object.fromEntries(
  readFileSync(process.env.FITTAP_LOCAL_ENV, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }),
)
const API = env.API_URL
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(API)) throw new Error('rush-local.mjs runs against the LOCAL copy only')
const URL_ = `${API}/functions/v1/checkin`

async function tap(token, body) {
  if (MODE === 'function') return post(URL_, token, body)
  const fn = body.type === 'heartbeat' ? 'scanner_heartbeat' : 'scanner_tap'
  const args = { p_token_hash: createHash('sha256').update(token).digest('hex') }
  if (fn === 'scanner_tap') args.p_uid = body.uid
  else args.p_firmware = body.firmware
  const t0 = performance.now()
  const res = await fetch(`${API}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: env.SERVICE_ROLE_KEY, authorization: `Bearer ${env.SERVICE_ROLE_KEY}` },
    body: JSON.stringify(args),
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not JSON */ }
  return { ms: performance.now() - t0, status: res.status, json, text }
}
const uid = (n) => 'F0' + n.toString(16).toUpperCase().padStart(12, '0')

// 30 taps: [scanner, card, what we expect]
const plan = []
const allowed = [11, 22, 33, 44, 55, 66, 77, 88, 99, 111, 122, 133, 144, 155]
allowed.forEach((m, i) => plan.push([1 + (i % 3), uid(m), 'allowed']))
;[720, 730, 740, 750, 760].forEach((m, i) => plan.push([1 + (i % 3), uid(m), 'expired']))
;[960, 970].forEach((m, i) => plan.push([1 + (i % 3), uid(m), 'frozen']))
;['04AAAA0000BB01', '04AAAA0000BB02', '04AAAA0000BB03'].forEach((u, i) => plan.push([1 + (i % 3), u, 'unknown']))
// Repeats: 3 at once on another scanner (debounce window 10 s), 3 minutes later in the sheet order.
;[11, 22, 33].forEach((m, i) => plan.push([1 + ((i + 1) % 3), uid(m), 'repeat']))
;[44, 55, 66].forEach((m, i) => plan.push([1 + ((i + 2) % 3), uid(m), 'repeat']))

// Warm-up (not counted): the first call starts the local function.
await tap('perf-scanner-1', { type: 'heartbeat', firmware: '1.4.0' })

const results = []
const errors = []
const t0 = Date.now()
await Promise.all(plan.map(async ([scanner, card, expect], i) => {
  await sleep(i * 2000) // 30 taps over 60 s, all scanners at once
  const r = await tap(`perf-scanner-${scanner}`, { uid: card })
  results.push({ ...r, expect, scanner, card })
  if (r.status !== 200 || !r.json) errors.push(`${card}: HTTP ${r.status} ${(r.text ?? '').slice(0, 120)}`)
}))
const took = (Date.now() - t0) / 1000

const byExpect = {}
for (const r of results) (byExpect[r.expect] ??= []).push(r)
console.log(`Mode: ${MODE}`)
console.log(`Rush hour: ${results.length} taps in ${took.toFixed(0)} s on 3 scanners, ${errors.length} errors`)
console.log(line('All taps', stats(results.map((r) => r.ms))))
for (const [k, rs] of Object.entries(byExpect)) {
  const replies = [...new Set(rs.map((r) => `${r.json?.allowed}/${r.json?.reason}`))].join(', ')
  console.log(line(`  ${k}`, stats(rs.map((r) => r.ms))), ` replies: ${replies}`)
}
if (errors.length) console.log('Errors:', errors.join('; '))
