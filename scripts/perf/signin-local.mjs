// Perf fix 5 (LOCAL build): with no saved login the sign-in page shows
// without downloading the Supabase library or the gym screens; with a saved
// login the library loads and the gym screens open.
//   node signin-local.mjs <site-url> <session.json>
import { readFileSync } from 'node:fs'
import { launch, sleep } from './cdp.mjs'

const [site = 'http://localhost:4180', sessionFile] = process.argv.slice(2)
const session = readFileSync(sessionFile, 'utf8')
const page = await launch({ port: 9750, width: 375, height: 812 })
let fails = 0
const check = (ok, label, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  [' + extra + ']' : ''}`) }
await page.send('Network.enable')
const js = []
page.on('Network.responseReceived', (p) => { if (/\.js$/.test(new URL(p.response.url).pathname)) js.push(p.response.url) })
// The Supabase library is the file that contains its sign-in client.
const lib = async () => {
  for (const u of js) if ((await (await fetch(u)).text()).includes('GoTrueClient')) return u.split('/').pop()
  return ''
}
const text = () => page.eval('document.body.innerText')
const wait = async (re, ms = 15000) => { for (let k = 0; k < ms / 100; k++) { await sleep(100); if (re.test(await text().catch(() => ''))) return true } return false }

await page.go(site + '/login')
await page.eval('localStorage.clear()')
js.length = 0
await page.send('Page.navigate', { url: site + '/' })
check(await wait(/Continue with Google|Sign in with Google/i), 'no saved login: sign-in page shows')
await sleep(1500)
check(!(await lib()), 'no saved login: Supabase library not downloaded')
check(!js.some((u) => /\/AppShell-/.test(u)), 'no saved login: gym screens not downloaded')
const h = await page.eval(`(() => { const b = [...document.querySelectorAll('button')].find((b) => /Google/.test(b.innerText)); return b ? Math.round(b.getBoundingClientRect().height) : 0 })()`)
check(h >= 44, 'sign-in button at least 44 px tall', `${h} px`)

await page.eval(`localStorage.setItem('sb-127-auth-token', ${JSON.stringify(session)})`)
js.length = 0
await page.send('Page.navigate', { url: site + '/members' })
check(await wait(/Showing \d+ of \d+|\d+ members/, 20000), 'saved login: members list opens')
check(Boolean(await lib()), 'saved login: Supabase library loaded')
check(!/Continue with Google|Sign in with Google/.test(await text()), 'saved login: not sent to the sign-in page')
console.log(fails ? `${fails} FAILED` : 'ALL PASS')
process.exit(fails ? 1 : 0)
