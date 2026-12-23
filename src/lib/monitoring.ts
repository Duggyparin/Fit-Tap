// Error alerts with Sentry (error monitoring only).
//
// - On only when VITE_SENTRY_DSN is set (Vercel and .env.local). Sample data
//   and local copies without it send nothing.
// - Errors only: no performance tracing (tracesSampleRate 0), no Session
//   Replay, no logs, no metrics, no session counting, no console breadcrumbs.
// - Privacy: no user info, cookies, headers, query strings or request bodies
//   (dataCollection, the Sentry 11 name for "sendDefaultPii: false"). Before
//   anything is sent, scrub() removes member and staff names, gym names,
//   phone numbers, email addresses, ids, card UIDs and tokens from every text
//   of the report (message, error text, addresses, breadcrumbs).
// - Tags: role, page, app version, and an anonymous gym id (the first 12
//   characters of a SHA-256 of the gym id). Nothing else about the person.
// Sentry is loaded as its own file after the page starts, so it does not
// slow down the first screen (see docs/perf-report.md, test 6).

import type { Breadcrumb, ErrorEvent } from '@sentry/react'
import { activeGymId, db } from './store'

const DSN = import.meta.env.VITE_SENTRY_DSN?.trim()
export const MONITORING_ON = Boolean(DSN)
export const APP_VERSION = __APP_VERSION__

type SentryModule = typeof import('./sentryClient')
let sentry: SentryModule | null = null
const early: { error: unknown; componentStack?: string }[] = [] // caught before Sentry loaded

// ---------- Scrubbing ----------

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE = /(?:\+?63|0)\s?9\d{2}[\s-]?\d{3}[\s-]?\d{4}/g
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi
const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g
const LONG_TOKEN = /\b[A-Za-z0-9_-]{32,}\b/g
const CARD_UID = /\b(?:[0-9A-F]{8}|[0-9A-F]{14}|[0-9A-F]{20})\b/g
const DIGITS = /\d{7,}/g

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Names the website has in memory right now: members, walk-in guests, staff,
// owners and gyms. Longest first, so "Juan Dela Cruz" goes before "Juan".
function knownNames(): RegExp | null {
  const names = new Set<string>()
  const add = (value: string | null | undefined) => {
    const v = value?.trim()
    if (v && v.length >= 3) names.add(v)
  }
  for (const m of db.members) add(m.full_name)
  for (const w of db.walkIns) add(w.guest_name)
  for (const u of db.appUsers) {
    add(u.display_name)
    add(u.email)
  }
  for (const g of db.gyms) add(g.gym_name)
  if (names.size === 0) return null
  const sorted = [...names].sort((a, b) => b.length - a.length).map(escape)
  return new RegExp(sorted.join('|'), 'gi')
}

export function scrubText(text: string, names: RegExp | null = knownNames()): string {
  let out = text
  if (names) out = out.replace(names, '[name]')
  return out
    .replace(EMAIL, '[email]')
    .replace(JWT, '[token]')
    .replace(UUID, '[id]')
    .replace(LONG_TOKEN, '[token]')
    .replace(PHONE, '[phone]')
    .replace(CARD_UID, '[card]')
    .replace(DIGITS, '[number]')
}

// Addresses: no query string or #part (search words, signed-link tokens), and
// ids in the path become [id].
export function scrubUrl(url: string, names: RegExp | null = knownNames()): string {
  const bare = url.split(/[?#]/)[0]
  return scrubText(bare, names)
}

// Every text in the report, however deep (stack file names are kept: they
// hold only the website's own file names).
function scrubDeep(value: unknown, names: RegExp | null, depth = 0): unknown {
  if (depth > 8) return '[cut]'
  if (typeof value === 'string') return /^(?:https?:\/\/|\/)/.test(value) ? scrubUrl(value, names) : scrubText(value, names)
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, names, depth + 1))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = k === 'filename' || k === 'abs_path' || k === 'module' ? v : scrubDeep(v, names, depth + 1)
    }
    return out
  }
  return value
}

// The page name for the "page" tag: the address without ids, e.g.
// "/members/:id", "/admin/gyms/:id".
export function pageName(path: string = window.location.pathname): string {
  return path
    .split('/')
    .map((part) => (IS_UUID.test(part) || /^\d+$/.test(part) ? ':id' : part))
    .join('/') || '/'
}

async function anonymousGymId(): Promise<string> {
  const id = activeGymId(db)
  if (!id || !crypto?.subtle) return 'none'
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`fittap:${id}`))
  return [...new Uint8Array(hash)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function currentRole(): string {
  if (db.viewGymId) return 'platform_admin (view as gym)'
  return db.appUsers.find((u) => u.user_id === db.currentUserId)?.role ?? 'signed_out'
}

export async function cleanEvent(event: ErrorEvent): Promise<ErrorEvent> {
  const names = knownNames()
  const clean = scrubDeep(event, names) as ErrorEvent
  delete clean.user
  delete clean.extra
  delete clean.server_name
  if (clean.request) {
    const ua = event.request?.headers?.['User-Agent']
    clean.request = { url: clean.request.url ? scrubUrl(clean.request.url, names) : undefined }
    if (ua) clean.request.headers = { 'User-Agent': ua } // which phone/browser, for iPhone bugs
  }
  clean.tags = {
    role: currentRole(),
    page: pageName(),
    app_version: APP_VERSION,
    gym: await anonymousGymId(),
  }
  return clean
}

function cleanBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (crumb.category === 'console') return null // console text can hold anything
  const names = knownNames()
  const data: Record<string, unknown> = {}
  for (const key of ['url', 'from', 'to', 'method', 'status_code']) {
    const v = crumb.data?.[key]
    if (typeof v === 'string') data[key] = key === 'method' ? v : scrubUrl(v, names)
    else if (typeof v === 'number') data[key] = v
  }
  return {
    type: crumb.type,
    category: crumb.category,
    level: crumb.level,
    timestamp: crumb.timestamp,
    message: crumb.message ? scrubText(crumb.message, names) : undefined,
    data,
  }
}

// ---------- Start and report ----------

export function startMonitoring() {
  if (!DSN) return
  void import('./sentryClient').then((module) => {
    module.init({
      dsn: DSN,
      release: `fittap@${APP_VERSION}`,
      environment: import.meta.env.MODE,
      tracesSampleRate: 0,
      // Errors only: the default helpers minus the session counter.
      integrations: (defaults) => defaults.filter((i) => i.name !== 'BrowserSession'),
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
      maxBreadcrumbs: 30,
      beforeBreadcrumb: (crumb) => cleanBreadcrumb(crumb),
      beforeSend: (event: ErrorEvent) => cleanEvent(event),
    })
    sentry = module
    for (const e of early.splice(0)) report(module, e.error, e.componentStack)
  })
}

// The React component names around a crash (no data), scrubbed like the rest.
function report(module: SentryModule, error: unknown, componentStack?: string): string {
  return module.captureException(error, componentStack ? { contexts: { react: { componentStack } } } : undefined)
}

// Report an error we caught ourselves (the error screen). Returns the Sentry
// event id, 'queued' before Sentry has loaded, or null when monitoring is off.
export function captureError(error: unknown, componentStack?: string): string | null {
  if (!DSN) return null
  if (!sentry) {
    early.push({ error, componentStack })
    return 'queued'
  }
  return report(sentry, error, componentStack)
}

// Admin Settings > "Send test error". Waits until the report has left.
export async function sendTestError(): Promise<string | null> {
  if (!DSN) return null
  for (let i = 0; i < 50 && !sentry; i++) await new Promise((r) => setTimeout(r, 100))
  if (!sentry) return null
  const id = sentry.captureException(new Error(`FitTap test error from Admin Settings (${new Date().toISOString()})`))
  await sentry.flush(5000)
  return id
}
