// Opens the BUILT website in headless Chrome and fails when a page crashes.
//
//   npm run check:build            build with sample data, check every address
//   npm run check:build -- --live  check the live site (/, /login, /privacy), read only
//   npm run check:build -- --quick a few addresses at 390 px only (fast)
//
// Why: "npm run dev" does not split the code into files like a real build,
// so a crash that only happens in the built files (2026-12-23: a blank page
// on every address, "r is not a function") is never seen while testing with
// the dev server. Run it before every merge, and with --live after every
// deploy.
//
// Local check:
// 1. Production build with VITE_USE_SAMPLE_DATA=true into a temporary folder:
//    every gym address as the owner, at 390 px and 1280 px.
// 2. A development build (NODE_ENV=development, --mode development), so the
//    "Testing as" bar is there: the admin addresses as the platform admin.
// Links found on the pages are followed too (member profiles, tickets, ...).
// A page fails on: an uncaught error, a file that does not load, "Something
// went wrong", or a page that shows nothing or only the loading text.
//
// Nothing is printed from the environment: no keys, tokens or DSN.
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { launch, sleep } from './perf/cdp.mjs'

const LIVE = process.argv.includes('--live')
// --quick: only a few addresses at 390 px, no links followed (a fast first look).
const QUICK = process.argv.includes('--quick')
const LIVE_URL = 'https://fit-tap.vercel.app'
const LOADING_TEXT = 'Loading FitTap'
const SIZES = [
  [390, 844],
  [1280, 800],
]

// Gym and public addresses (the owner); admin addresses (dev build).
const GYM_PATHS = [
  '/', '/login', '/privacy', '/checkins', '/members', '/members/new', '/renew', '/walk-in',
  '/closing', '/plans', '/scanners', '/scanners/wifi-setup', '/more', '/card-orders',
  '/support', '/support?tab=chat', '/support?tab=contact', '/support/tickets/new',
  '/reports', '/staff', '/settings', '/no-such-page',
]
const ADMIN_PATHS = [
  '/admin', '/admin/income', '/admin/gyms', '/admin/owners', '/admin/access', '/admin/scanners',
  '/admin/card-orders', '/admin/audit', '/admin/support', '/admin/tickets', '/admin/settings',
  '/admin/more',
]
const MAX_PAGES = 90 // per build and size, links included

const failures = []
let pagesChecked = 0

// ---------- A tiny static server with the single-page fallback ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.txt': 'text/plain',
}
function serve(dir) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    let file = normalize(join(dir, path))
    if (!file.startsWith(normalize(dir))) { res.writeHead(403); res.end(); return }
    if (!existsSync(file) || statSync(file).isDirectory()) {
      // Files under /assets must exist; every other address gets index.html.
      if (path.startsWith('/assets/')) { res.writeHead(404); res.end(); return }
      file = join(dir, 'index.html')
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

// ---------- Build ----------
function build(outDir, dev) {
  const env = { ...process.env, VITE_USE_SAMPLE_DATA: 'true' }
  const args = ['vite', 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn']
  if (dev) {
    env.NODE_ENV = 'development'
    args.push('--mode', 'development')
  } else delete env.NODE_ENV
  console.log(`Building (${dev ? 'development, for the admin pages' : 'production'}, sample data)...`)
  const r = spawnSync('npx', args, { env, stdio: ['ignore', 'pipe', 'pipe'], shell: true, encoding: 'utf8' })
  if (r.status !== 0) {
    console.error(r.stdout.slice(-2000), r.stderr.slice(-2000))
    throw new Error('vite build failed')
  }
}

// ---------- One page ----------
// Collects uncaught errors, console errors and files that did not load.
function watch(page) {
  const log = { errors: [], console: [], failed: [] }
  const requests = new Map()
  page.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails
    log.errors.push(`${d.exception?.description?.split('\n')[0] ?? d.text}${d.url ? ` (${d.url.split('/').pop()}:${d.lineNumber})` : ''}`)
  })
  page.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') log.console.push(p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300))
  })
  page.on('Network.requestWillBeSent', (p) => requests.set(p.requestId, p.request.url))
  page.on('Network.responseReceived', (p) => {
    if (p.response.status >= 400) log.failed.push(`${p.response.status} ${p.response.url.split('?')[0]}`)
  })
  page.on('Network.loadingFailed', (p) => {
    if (!p.canceled) log.failed.push(`${p.errorText} ${(requests.get(p.requestId) ?? '').split('?')[0]}`)
  })
  return log
}

async function checkPage(page, log, url, label, { mustShow } = {}) {
  log.errors.length = 0
  log.console.length = 0
  log.failed.length = 0
  await page.send('Page.navigate', { url })
  // Wait until React has replaced the loading text (up to 10 s).
  let text = ''
  for (let i = 0; i < 50; i++) {
    await sleep(200)
    text = await page.eval(`document.getElementById('root')?.innerText?.trim() ?? ''`).catch(() => '')
    if (log.errors.length) break // crashed: no need to wait longer
    if (text && !text.startsWith(LOADING_TEXT) && !/Loading…$/.test(text)) break
  }
  await sleep(400) // late errors
  text = await page.eval(`document.getElementById('root')?.innerText?.trim() ?? ''`).catch(() => '')
  pagesChecked++
  const problems = []
  if (log.errors.length) problems.push(`uncaught error: ${log.errors.join(' | ')}`)
  const badFiles = log.failed.filter((f) => /\.(js|css)$/.test(f) || /\/assets\//.test(f))
  if (badFiles.length) problems.push(`files did not load: ${badFiles.join(', ')}`)
  if (/Something went wrong/.test(text)) problems.push('shows "Something went wrong"')
  if (!text) problems.push('blank page')
  else if (text.startsWith(LOADING_TEXT)) problems.push('only the loading text')
  if (mustShow && !text.includes(mustShow)) problems.push(`does not show "${mustShow}"`)
  if (problems.length) {
    failures.push(`${label}: ${problems.join('; ')}`)
    if (log.console.length) failures.push(`${label}: console errors: ${log.console.slice(0, 3).join(' | ')}`)
    console.log(`FAIL  ${label}`)
    for (const p of problems) console.log(`        ${p}`)
  } else console.log(`ok    ${label}`)
  return { text, problems }
}

// Internal links on the page, one example per address pattern.
async function linksOn(page) {
  return page.eval(`[...document.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href'))`).catch(() => [])
}
const pattern = (p) => p.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ':id')

async function checkSite(base, paths, size, name, { admin = false } = {}) {
  const [width, height] = size
  const page = await launch({ width, height, port: 9790 + (admin ? 1 : 0) + (width > 600 ? 2 : 0) })
  try {
    await page.send('Network.enable')
    const log = watch(page)
    if (admin) {
      // Use the "Testing as" bar like a person would.
      await checkPage(page, log, `${base}/`, `${name} ${width}px /`)
      const bar = await page.eval(`!!document.body.innerText.match(/Testing as/)`)
      if (!bar) failures.push(`${name}: the "Testing as" bar is missing in the development build`)
      const clicked = await page.eval(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Platform admin'); b?.click(); return !!b })()`)
      if (!clicked) failures.push(`${name}: no "Platform admin" button`)
      await sleep(800)
    }
    const seen = new Set()
    const queue = [...paths]
    while (queue.length && seen.size < MAX_PAGES) {
      const path = queue.shift()
      const key = path.includes('?') ? path : pattern(path)
      if (seen.has(key)) continue
      seen.add(key)
      await checkPage(page, log, base + path, `${name} ${width}px ${path}`)
      if (QUICK) continue
      for (const href of await linksOn(page)) {
        if (!href || href.startsWith('//')) continue
        if (admin !== href.startsWith('/admin')) continue
        if (href.includes('?')) continue
        if (!seen.has(pattern(href))) queue.push(href)
      }
    }
  } finally {
    await page.close()
  }
}

// ---------- Main ----------
async function main() {
  if (LIVE) {
    console.log(`Checking the live site ${LIVE_URL} (read only)`)
    for (const size of SIZES) {
      const page = await launch({ width: size[0], height: size[1], port: 9796 })
      try {
        await page.send('Network.enable')
        const log = watch(page)
        await checkPage(page, log, `${LIVE_URL}/`, `live ${size[0]}px /`)
        await checkPage(page, log, `${LIVE_URL}/login`, `live ${size[0]}px /login`, { mustShow: 'Continue with Google' })
        await checkPage(page, log, `${LIVE_URL}/privacy`, `live ${size[0]}px /privacy`)
      } finally {
        await page.close()
      }
    }
  } else {
    const tmp = mkdtempSync(join(tmpdir(), 'fittap-check-'))
    try {
      const prod = join(tmp, 'prod')
      const dev = join(tmp, 'dev')
      build(prod, false)
      build(dev, true)
      const prodServer = await serve(prod)
      const devServer = await serve(dev)
      const prodBase = `http://127.0.0.1:${prodServer.address().port}`
      const devBase = `http://127.0.0.1:${devServer.address().port}`
      try {
        const sizes = QUICK ? [SIZES[0]] : SIZES
        const gym = QUICK ? ['/', '/login', '/members'] : GYM_PATHS
        const admin = QUICK ? ['/admin', '/admin/gyms'] : ADMIN_PATHS
        for (const size of sizes) await checkSite(prodBase, gym, size, 'build')
        for (const size of sizes) await checkSite(devBase, admin, size, 'dev build (admin)', { admin: true })
      } finally {
        prodServer.close()
        devServer.close()
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  }
  console.log(`\n${pagesChecked} pages checked, ${failures.length ? 'FAILED' : 'all passed'}`)
  if (failures.length) {
    console.log('\nProblems:')
    for (const f of failures) console.log(`- ${f}`)
    process.exit(1)
  }
}

main().catch((e) => {
  console.error(`check:build could not run: ${e.message}`)
  process.exit(1)
})
