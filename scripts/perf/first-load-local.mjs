// Extra (LOCAL copy): how much data the website downloads after sign-in, and
// how long until the first screen shows. The website loads every row of the
// gym into the browser (live.ts loadAll), so this grows with history.
//   FITTAP_LOCAL_ENV=<env file> [CPU_SLOWDOWN=4] node first-load-local.mjs <site-url> <session.json>
import { readFileSync } from 'node:fs'
import { launch, sleep } from './cdp.mjs'

const [site = 'http://localhost:4180', sessionFile] = process.argv.slice(2)
const session = readFileSync(sessionFile, 'utf8')
const page = await launch({ port: 9721 })
if (process.env.CPU_SLOWDOWN) await page.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU_SLOWDOWN) })
await page.go(site)
await page.eval(`localStorage.setItem('sb-127-auth-token', ${JSON.stringify(session)})`)
await page.send('Page.navigate', { url: `${site}/checkins` })
const t0 = Date.now()
let ms = -1
for (let i = 0; i < 600; i++) {
  await sleep(100)
  if (await page.eval(`!!document.querySelector('main h1') && !document.querySelector('main [role=status]')`).catch(() => false)) { ms = Date.now() - t0; break }
}
await sleep(2000)
const r = await page.eval(`(() => {
  const rest = performance.getEntriesByType('resource').filter((e) => e.name.includes('/rest/v1/'))
  const by = {}
  for (const e of rest) { const t = new URL(e.name).pathname.split('/').pop(); by[t] = (by[t] ?? 0) + (e.encodedBodySize || e.transferSize) }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, b]) => t + ' ' + Math.round(b / 1024) + ' KB')
  return { requests: rest.length, kb: Math.round(rest.reduce((s, e) => s + (e.encodedBodySize || e.transferSize), 0) / 1024), top }
})()`)
console.log(`Sign-in to first screen: ${ms} ms (CPU slowdown ${process.env.CPU_SLOWDOWN ?? 1}x)`)
console.log(`Data requests: ${r.requests}, ${r.kb} KB; biggest: ${r.top.join(', ')}`)
await page.close()
