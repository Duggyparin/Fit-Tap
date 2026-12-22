// Test 8 (LOCAL copy, 1,000 members): member search. The website filters the
// members it already loaded (src/lib/members.ts matchesRecord), so this times
// a search from the address change (/members?q=...) to the filtered list.
//   FITTAP_LOCAL_ENV=<env file> [CPU_SLOWDOWN=4] node search-local.mjs <site-url> <session.json>
import { readFileSync } from 'node:fs'
import { launch, sleep } from './cdp.mjs'
import { line, stats } from './stats.mjs'

const [site = 'http://localhost:4180', sessionFile] = process.argv.slice(2)
const page = await launch({ port: 9731 })
if (process.env.CPU_SLOWDOWN) await page.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU_SLOWDOWN) })
await page.go(site)
await page.eval(`localStorage.setItem('sb-127-auth-token', ${JSON.stringify(readFileSync(sessionFile, 'utf8'))})`)
await page.go(`${site}/members`)
for (let i = 0; i < 300; i++) {
  if (await page.eval(`document.querySelectorAll('main a[href^="/members/"]').length > 50`).catch(() => false)) break
  await sleep(200)
}
const all = await page.eval(`document.querySelectorAll('main a[href^="/members/"]').length`)
console.log(`Members list shows ${all} rows`)
const queries = ['Santos', 'Juan', 'Maria Reyes', '0917 900 0', '42', 'zzz', 'Bea', 'Cruz 7', 'Ella', 'Torres']
const times = []
for (const q of queries) {
  const ms = await page.eval(`new Promise((done) => {
    const before = document.querySelector('main').innerText
    const t0 = performance.now()
    history.pushState({}, '', '/members?q=' + encodeURIComponent(${JSON.stringify(q)}))
    dispatchEvent(new PopStateEvent('popstate'))
    const tick = () => document.querySelector('main').innerText !== before ? done(performance.now() - t0)
      : performance.now() - t0 > 15000 ? done(-1) : requestAnimationFrame(tick)
    requestAnimationFrame(tick)
  })`)
  const n = await page.eval(`document.querySelectorAll('main a[href^="/members/"]').length`)
  times.push(ms)
  console.log(`  "${q}": ${Math.round(ms)} ms, ${n} rows`)
  await sleep(300)
}
console.log(line(`Search (CPU slowdown ${process.env.CPU_SLOWDOWN ?? 1}x)`, stats(times)))
await page.close()
