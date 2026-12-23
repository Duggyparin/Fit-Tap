// Tests 5 and 7 (LOCAL copy): the real website (production build pointed at
// the local copy, see docs/perf-report.md), signed in as the perf test owner.
//  5. Tap -> row on Check-ins: send a tap like a scanner (scanner_tap through
//     the local REST API) and time until the new row shows on the screen.
//  7. Page switch: Check-ins, Members, Renew, Reports, from a click until the
//     new screen has its content (not "Loading…").
//   FITTAP_LOCAL_ENV=<env file> node website-local.mjs <site-url> <session.json>
// Options: CPU_SLOWDOWN=4 (phone-like CPU, as Lighthouse), ONLY_PAGES=1 (skip test 5).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { launch, sleep } from './cdp.mjs'
import { line, stats } from './stats.mjs'

const [site = 'http://localhost:4180', sessionFile] = process.argv.slice(2)
const env = Object.fromEntries(
  readFileSync(process.env.FITTAP_LOCAL_ENV, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }),
)
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(env.API_URL)) throw new Error('local only')
const session = readFileSync(sessionFile, 'utf8')

const page = await launch({ port: 9711 })
if (process.env.CPU_SLOWDOWN) await page.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU_SLOWDOWN) })
await page.go(site)
await page.eval(`localStorage.setItem('sb-127-auth-token', ${JSON.stringify(session)})`)
await page.go(`${site}/checkins`)
for (let i = 0; i < 60; i++) {
  if (await page.eval(`!!document.querySelector('main h1') && !document.querySelector('main [role=status]')`)) break
  await sleep(250)
}
const title = await page.eval(`document.querySelector('main h1')?.innerText ?? document.body.innerText.slice(0, 80)`)
console.log('Signed in, first screen:', title)

// ---------- 7. Page switches ----------
// Click the link if it is on screen (tab bar), otherwise the same router change.
const switchTo = (path) => page.eval(`new Promise((done) => {
  const before = document.querySelector('main h1')?.innerText
  const t0 = performance.now()
  const link = [...document.querySelectorAll('a[href="${path}"]')].find((a) => a.offsetParent)
  if (link) link.click(); else { history.pushState({}, '', '${path}'); dispatchEvent(new PopStateEvent('popstate')) }
  const ready = () => location.pathname === '${path}' && document.querySelector('main h1') && document.querySelector('main h1').innerText !== before && !document.querySelector('main [role=status]')
  const tick = () => ready() ? done(performance.now() - t0) : (performance.now() - t0 > 10000 ? done(-1) : requestAnimationFrame(tick))
  requestAnimationFrame(tick)
})`)
const pages = ['/members', '/renew', '/reports', '/checkins']
const cold = {}
const warm = {}
for (let round = 0; round < 6; round++) {
  for (const p of pages) {
    const ms = await switchTo(p)
    if (round === 0) cold[p] = ms
    else (warm[p] ??= []).push(ms)
    await sleep(300)
  }
}
console.log('7. Page switch (first visit downloads the screen code; then 5 more visits):')
for (const p of pages) console.log(`  ${p}: first ${Math.round(cold[p])} ms; ${line('again', stats(warm[p]))}`)

if (process.env.ONLY_PAGES) { await page.close(); process.exit(0) }

// ---------- 5. Tap -> row on Check-ins ----------
await switchTo('/checkins')
const hash = createHash('sha256').update('perf-scanner-1').digest('hex')
const uid = (n) => 'F0' + n.toString(16).toUpperCase().padStart(12, '0')
const delays = []
for (let i = 0; i < 10; i++) {
  // Allowed members, a new one each try (no repeat tap). TAP_START moves the
  // range for a second run on the same day.
  const member = Number(process.env.TAP_START ?? 400) + i * 13
  const name = await (await fetch(`${env.API_URL}/rest/v1/member?select=full_name&member_number=eq.${member}&gym_id=eq.f0000000-0000-4000-8000-000000000001`, {
    headers: { apikey: env.SERVICE_ROLE_KEY, authorization: `Bearer ${env.SERVICE_ROLE_KEY}` },
  })).json()
  const full = name[0].full_name
  // The name must not be on screen before the tap (whole name, not "Juan Cruz 30" in "... 300").
  // (Test names are letters, spaces and digits only, so no regex escaping is needed.)
  const shown = `(new RegExp(${JSON.stringify(full + '(?!\\d)')}).test(document.querySelector('main').innerText))`
  if (await page.eval(shown)) { console.log(`  try ${i + 1}: skipped, ${full} already on screen`); continue }
  const watch = page.eval(`new Promise((done) => {
    const t0 = performance.now()
    const tick = () => ${shown}
      ? done(performance.now() - t0) : (performance.now() - t0 > 40000 ? done(-1) : setTimeout(tick, 100))
    tick()
  })`)
  await sleep(50)
  await fetch(`${env.API_URL}/rest/v1/rpc/scanner_tap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: env.SERVICE_ROLE_KEY, authorization: `Bearer ${env.SERVICE_ROLE_KEY}` },
    body: JSON.stringify({ p_token_hash: hash, p_uid: uid(member) }),
  })
  const ms = await watch
  delays.push(ms)
  console.log(`  try ${i + 1}: ${ms < 0 ? 'not shown within 40 s' : Math.round(ms) + ' ms'}`)
  await sleep(1000 + Math.random() * 4000) // taps do not line up with the refresh timer
}
console.log('5. ' + line('Tap -> row on Check-ins', stats(delays.filter((d) => d >= 0))))
await page.close()
