// LIVE mode: login, loading data from Supabase, and saving through the
// database functions. Used by data.ts and adminData.ts; screens never import
// this file directly (except the login pages).
//
// How it works:
// - After login, what the screens need is loaded into the in-memory store
//   (Row Level Security decides which rows): the open gym's members, their
//   latest memberships, check-ins of today and yesterday, today's walk-ins,
//   and the small tables. Older history is fetched when a screen asks.
// - Each save calls one database function, then loads again only the parts
//   it changed (see Part below).
// - New check-ins arrive live (Supabase Realtime, own gym only; every 10 s
//   from the database while Realtime is down). Scanners, link requests and
//   the bell are refreshed every 15 s,
//   the current rows every 5 minutes, while the tab is visible. Support
//   (tickets and chat) every 10 s while a support screen is open.
// - Member photos and QR pictures live in private storage buckets; the store
//   holds short-lived signed links to them.

import type { AuthChangeEvent, RealtimeChannel } from '@supabase/supabase-js'
import type {
  GymAccessNotice,
  GymLoss,
  AccessRequest,
  AccessStatus,
  AppNotification,
  AppUser,
  CardBatch,
  CardBatchEvent,
  Checkin,
  EmailLogRow,
  Gym,
  GymPayment,
  GymReceipt,
  GymWifiNetwork,
  LinkRequest,
  Member,
  Membership,
  NfcCard,
  NotifySetting,
  Payment,
  Plan,
  PlatformSettings,
  RenewalReminder,
  Scanner,
  StaffInvite,
  SupportConversation,
  SupportMessage,
  SupportTicket,
  TicketEvent,
  WalkIn,
  GymStat,
} from '../types'
import { addDays, todayInManila } from './format'
import { friendly, uploadProblem } from './errors'
import {
  DEFAULT_SETTINGS,
  EMPTY_DB,
  NO_PLATFORM_SETTINGS,
  activeGymId,
  db,
  update,
  type Db,
  type GymSettings,
  type QrMethod,
} from './store'
import { LIVE, db as client, hasSavedLogin, loadSupabase } from './supabase'

// ---------- Reading tables ----------

const PAGE = 1000 // Supabase returns at most 1,000 rows per request

// Every row of a table the user may read, newest first.
// Tables added by later migrations. If the website is updated before the
// database (migration not pushed yet), these load as empty with a warning
// instead of blocking the whole login. Core tables still stop loading.
const OPTIONAL_TABLES = new Set([
  'access_request',
  'staff_invite',
  'notification',
  'renewal_reminder',
  'card_batch_event',
  'platform_setting',
  'gym_wifi_network',
  'support_ticket',
  'ticket_event',
  'support_conversation',
  'support_message',
  'notify_setting',
  'email_outbox',
  'gym_access_notice',
  'gym_loss',
  'gym_receipt',
])

// Missing (migration not pushed yet) or not readable (42501: a grant is
// missing, as on 2026-12-14). Either way: go on without that table.
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42501' ||
    /could not find the table/i.test(error.message ?? '')
  )
}

function warnMissing(table: string) {
  console.warn(
    `FitTap: the table "${table}" does not exist yet. Run "npx supabase db push --remote" to update the database.`,
  )
}

async function fetchAll<T>(table: string, order: string, columns = '*'): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    let query = client().from(table).select(columns).order(order, { ascending: false })
    if (KEY[table] && KEY[table] !== order) query = query.order(KEY[table], { ascending: false })
    const { data, error } = await query.range(from, from + PAGE - 1)
    if (error && OPTIONAL_TABLES.has(table) && isMissingTable(error)) {
      warnMissing(table)
      return []
    }
    if (error) throw error
    rows.push(...(data as T[]))
    if (data.length < PAGE) return rows
  }
}

async function fetchSince<T>(table: string, column: string, since: string, columns = '*') {
  const { data, error } = await client()
    .from(table)
    .select(columns)
    .gte(column, since)
    .order(column, { ascending: false })
    .limit(PAGE)
  if (error) throw error
  return data as T[]
}

// The scanner's token hash is never readable, so its columns are listed.
const SCANNER_COLUMNS =
  'scanner_id, gym_id, scanner_name, firmware_version, last_seen_at, status, hardware_status, is_default, created_at'
// Wi-Fi status columns from migration 20261214000000 (#34-#36).
const SCANNER_WIFI_COLUMNS =
  ', wifi_version_applied, wifi_ssid, wifi_rssi, local_ssid, forget_local, heap_min, uptime_s'
let scannerWifiColumns = true

// Scanners with their Wi-Fi status. If the website is updated before the
// database (the migration is not pushed yet), the new columns do not exist:
// load without them instead of blocking the login.
async function fetchScanners(): Promise<Scanner[]> {
  if (scannerWifiColumns) {
    try {
      return await fetchAll<Scanner>('scanner', 'created_at', SCANNER_COLUMNS + SCANNER_WIFI_COLUMNS)
    } catch (error) {
      // 42703 = no such column (migration not pushed); 42501 = column not
      // granted to the website (see 20261214010000_scanner_wifi_grants.sql).
      const code = (error as { code?: string }).code
      if (code !== '42703' && code !== '42501') throw error
      scannerWifiColumns = false
      console.warn(
        `FitTap: scanner Wi-Fi columns ${code === '42501' ? 'not readable' : 'missing'}. Run "npx supabase db push --remote".`,
      )
    }
  }
  return fetchAll<Scanner>('scanner', 'created_at', SCANNER_COLUMNS)
}

// Extra columns on the gym row that the website keeps in GymSettings.
interface GymRow extends Gym {
  privacy_contact_name: string | null
  privacy_contact_detail: string | null
  walk_in_default_centavos: number
  qr_gcash_path: string | null
  qr_maya_path: string | null
}

// ---------- Private files (member photos, payment QR codes) ----------

const PHOTOS = 'member-photos'
const QR = 'payment-qr'
const DESIGNS = 'card-designs'
const PROOFS = 'payment-proofs'
const SUPPORT = 'support-attachments'
const LINK_SECONDS = 6 * 3600 // how long a signed link works
const signedCache = new Map<string, { url: string; until: number }>()

// Storage paths, kept so old files can be removed when replaced.
const photoPaths = new Map<string, string>() // member_id -> path
const qrPaths = new Map<string, Record<QrMethod, string | null>>() // gym_id -> paths
const platformQrPaths: Record<QrMethod, string | null> = { gcash: null, maya: null }

export function platformQrPathOf(method: QrMethod): string | null {
  return platformQrPaths[method]
}

async function signLinks(bucket: string, paths: (string | null)[]) {
  const wanted = [...new Set(paths.filter((p): p is string => !!p))].filter((path) => {
    const cached = signedCache.get(`${bucket}/${path}`)
    return !cached || cached.until < Date.now() + 3600_000 // renew in the last hour
  })
  if (wanted.length === 0) return
  const { data, error } = await client().storage.from(bucket).createSignedUrls(wanted, LINK_SECONDS)
  if (error) {
    console.warn('FitTap: could not sign file links', error.message)
    return
  }
  for (const item of data) {
    if (item.path && item.signedUrl) {
      signedCache.set(`${bucket}/${item.path}`, {
        url: item.signedUrl,
        until: Date.now() + LINK_SECONDS * 1000,
      })
    }
  }
}

function linkFor(bucket: string, path: string | null): string | null {
  return path ? (signedCache.get(`${bucket}/${path}`)?.url ?? null) : null
}

export function photoPathOf(memberId: string): string | null {
  return photoPaths.get(memberId) ?? null
}

export function qrPathOf(gymId: string, method: QrMethod): string | null {
  return qrPaths.get(gymId)?.[method] ?? null
}

// Uploads a picture made by the website (a data: URL) as a new file in the
// gym's folder and returns its path. Files are never overwritten.
export async function uploadPicture(
  bucket: 'member-photos' | 'payment-qr' | 'card-designs' | 'payment-proofs' | 'support-attachments' | 'member-payment-proofs' | 'fittap-receipts',
  gymId: string,
  dataUrl: string,
): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob()
  const ext = blob.type === 'image/png' ? 'png' : 'jpg'
  const path = `${gymId}/${crypto.randomUUID()}.${ext}`
  let error: { message: string } | null
  try {
    ;({ error } = await client()
      .storage.from(bucket)
      .upload(path, blob, { contentType: blob.type, upsert: false }))
  } catch (problem) {
    error = { message: String((problem as Error)?.message ?? problem) }
  }
  // Plain words plus the reason, so a failed upload can be understood on a phone.
  if (error) throw uploadProblem(error.message, `${bucket}, ${blob.type}, ${Math.round(blob.size / 1024)} KB`)
  return path
}

// Best effort: a file left behind is removed later by the cleanup job.
export async function removePicture(
  bucket: 'member-photos' | 'payment-qr' | 'card-designs' | 'payment-proofs' | 'support-attachments' | 'member-payment-proofs' | 'fittap-receipts',
  path: string | null,
) {
  if (!path) return
  const { error } = await client().storage.from(bucket).remove([path])
  if (error) console.warn('FitTap: could not remove file', error.message)
}

// A receipt for FitTap's fee, opened by that gym's owner or the admin: a
// 5-minute link made only on tap. null when storage refuses.
export async function fittapReceiptLink(path: string): Promise<string | null> {
  const { data, error } = await client().storage.from('fittap-receipts').createSignedUrl(path, 300)
  if (error) {
    console.warn('FitTap: could not open the FitTap receipt', error.message)
    return null
  }
  return data.signedUrl
}

// A member's receipt picture, opened by the owner: a link made only on tap,
// working for 5 minutes, not kept. null when storage refuses (not the owner).
export async function paymentProofLink(path: string): Promise<string | null> {
  const { data, error } = await client().storage.from('member-payment-proofs').createSignedUrl(path, 300)
  if (error) {
    console.warn('FitTap: could not open the receipt picture', error.message)
    return null
  }
  return data.signedUrl
}

// ---------- Loading everything ----------

// ---------- Loading in parts (light loading, performance fix 1) ----------
//
// The website loads only what its screens need: the gym's members, the
// latest membership of each member (plus every one that has not ended) with
// their payments, check-ins of today and yesterday, today's walk-ins, and
// the small tables. Older history comes from the database when a screen
// asks for it (Reports, a member's history, Activity, Repeat taps). After a
// save, only the parts that the action changed are loaded again.

export type Part =
  | 'gym' // gyms, their settings and QR codes, FitTap's own settings
  | 'people' // accounts, access requests, staff invites
  | 'plans'
  | 'scanners'
  | 'cards' // cards, card orders and their history
  | 'members' // the open gym's members, with photo links
  | 'memberships' // the open gym's loaded memberships and their payments
  | 'checkins' // the open gym's check-ins of today and yesterday (Manila)
  | 'walkIns' // the open gym's walk-ins of today (Manila)
  | 'reminders' // the open gym's text reminders of the last 120 days
  | 'notices' // access notices, the bell, link requests
  | 'wifi'
  | 'support'
  | 'admin' // admin only: email settings and log, lost gyms, gym numbers (and 'billing')
  | 'billing' // owner and admin: payments to FitTap and receipts sent

// Everything a screen may need at sign-in (and on the 5-minute refresh).
const ALL_PARTS: Part[] = [
  'gym', 'people', 'plans', 'scanners', 'cards', 'members', 'memberships',
  'checkins', 'walkIns', 'reminders', 'notices', 'wifi', 'support', 'admin', 'billing',
]
// Parts that belong to one gym: emptied and loaded again when the gym changes.
const GYM_PARTS: Part[] = ['members', 'memberships', 'checkins', 'walkIns', 'reminders']

let myRole: AppUser['role'] | null = null

// The start of a Manila day as a UTC time (Manila has no daylight saving).
function manilaStart(day: string): string {
  return new Date(`${day}T00:00:00+08:00`).toISOString()
}

// The gym whose rows are loaded: the user's own, or the one the admin views.
// null = the admin's own screens (no gym open): gym rows are not loaded.
function openGym(): string | null {
  return activeGymId(db) || null
}

// The primary key of each paged table: a second sort key, so pages never
// skip or repeat rows that share the same time (found 2026-12-22: the old
// loader lost 2 of 4,377 check-ins this way).
const KEY: Record<string, string> = {
  member: 'member_id',
  checkin: 'checkin_id',
  walk_in: 'walkin_id',
  renewal_reminder: 'reminder_id',
  loaded_memberships: 'membership_id',
  loaded_payments: 'payment_id',
  support_message: 'message_id',
  ticket_event: 'event_id',
  card_batch_event: 'event_id',
  gym_payment: 'gym_payment_id',
  support_ticket: 'ticket_id',
  gym_access_notice: 'notice_id',
  staff_invite: 'invite_id',
  gym_receipt: 'receipt_id',
}

// Rows of a gym-only table for one gym, newest first, all pages.
async function fetchGymRows<T>(table: string, gymId: string, order: string, since?: { column: string; at: string }) {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    let query = client().from(table).select('*').eq('gym_id', gymId)
    if (since) query = query.gte(since.column, since.at)
    const { data, error } = await query
      .order(order, { ascending: false })
      .order(KEY[table], { ascending: false })
      .range(from, from + PAGE - 1)
    if (error && OPTIONAL_TABLES.has(table) && isMissingTable(error)) {
      warnMissing(table)
      return rows
    }
    if (error) throw error
    rows.push(...(data as T[]))
    if (data.length < PAGE) return rows
  }
}

// All rows of a set-returning database function, in pages.
async function fetchFunctionRows<T>(fn: string, args: Record<string, unknown>, order: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client()
      .rpc(fn, args)
      .order(order, { ascending: false })
      .order(KEY[fn], { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as T[]))
    if ((data as T[]).length < PAGE) return rows
  }
}

// Loads the given parts and puts them in the store in one update.
export async function loadParts(parts: Part[]): Promise<void> {
  update(await collectParts(parts))
}

// The given parts, ready for one store update.
async function collectParts(parts: Part[]): Promise<Partial<Db>> {
  const want = new Set(parts)
  if (want.has('admin')) want.add('billing')
  const gymId = openGym()
  const isAdmin = myRole === 'platform_admin'
  const today = todayInManila()
  const changes: Partial<Db> = {}
  const jobs: Promise<void>[] = []
  const job = (work: () => Promise<void>) => jobs.push(work())

  if (want.has('gym')) job(async () => void Object.assign(changes, await loadGymPart()))
  if (want.has('people'))
    job(async () => {
      const [appUsers, accessRequests, staffInvites] = await Promise.all([
        fetchAll<AppUser>('app_user', 'user_id'),
        fetchAll<AccessRequest>('access_request', 'requested_at'),
        fetchAll<StaffInvite>('staff_invite', 'created_at'),
      ])
      Object.assign(changes, { appUsers, accessRequests, staffInvites })
    })
  if (want.has('plans')) job(async () => void (changes.plans = await fetchAll<Plan>('plan', 'created_at')))
  if (want.has('scanners')) job(async () => void (changes.scanners = await fetchScanners()))
  if (want.has('cards'))
    job(async () => {
      const [cards, cardBatches, cardBatchEvents] = await Promise.all([
        fetchAll<NfcCard>('nfc_card', 'card_id'),
        fetchAll<CardBatch>('card_batch', 'ordered_at'),
        fetchAll<CardBatchEvent>('card_batch_event', 'created_at'),
      ])
      await Promise.all([
        signLinks(DESIGNS, cardBatches.map((b) => b.logo_path)),
        signLinks(PROOFS, cardBatches.map((b) => b.payment_proof_path)),
      ])
      Object.assign(changes, {
        cards,
        cardBatchEvents,
        cardBatches: cardBatches.map((b) => ({
          ...b,
          logo_url: linkFor(DESIGNS, b.logo_path),
          proof_url: linkFor(PROOFS, b.payment_proof_path),
        })),
      })
    })
  if (want.has('notices'))
    job(async () => {
      const [accessNotices, notifications, linkRequests] = await Promise.all([
        fetchAll<GymAccessNotice>('gym_access_notice', 'sent_at'),
        loadNotifications(),
        fetchSince<LinkRequest>('link_request', 'created_at', manilaStart(addDays(today, -1))),
      ])
      Object.assign(changes, { accessNotices, notifications, linkRequests })
    })
  if (want.has('wifi'))
    job(async () => void (changes.wifiNetworks = await fetchAll<GymWifiNetwork>('gym_wifi_network', 'position')))
  if (want.has('support')) job(async () => void Object.assign(changes, await fetchSupport()))
  if (want.has('admin') && isAdmin)
    job(async () => {
      const [notifySettings, emailLog, gymLosses, gymStats] = await Promise.all([
        fetchAll<NotifySetting>('notify_setting', 'updated_at'),
        loadEmailLog(),
        fetchAll<GymLoss>('gym_loss', 'marked_at'),
        loadGymStats(),
      ])
      Object.assign(changes, {
        notifySetting: notifySettings[0] ?? { notify_email: '', notify_paused: false },
        emailLog,
        gymLosses,
        gymStats,
      })
    })
  // The bill: only the owner and the admin may read it (staff: nothing to load).
  if (want.has('billing') && (isAdmin || myRole === 'owner'))
    job(async () => {
      const [gymPayments, gymReceipts] = await Promise.all([
        fetchAll<GymPayment>('gym_payment', 'paid_at'),
        fetchAll<GymReceipt>('gym_receipt', 'sent_at'),
      ])
      Object.assign(changes, { gymPayments, gymReceipts })
    })
  // The "First check-in" step of an owner or staff member.
  if (want.has('checkins') && !isAdmin) job(async () => void (changes.gymStats = await loadGymStats()))

  // ---- The open gym's rows ----
  if (gymId) {
    if (want.has('members'))
      job(async () => {
        const members = await fetchGymRows<Member>('member', gymId, 'created_at')
        await signLinks(PHOTOS, members.map((m) => m.photo_url))
        photoPaths.clear()
        for (const m of members) if (m.photo_url) photoPaths.set(m.member_id, m.photo_url)
        changes.members = members.map((m) => ({ ...m, photo_url: linkFor(PHOTOS, m.photo_url) }))
      })
    if (want.has('memberships'))
      job(async () => {
        const [memberships, payments] = await Promise.all([
          fetchFunctionRows<Membership>('loaded_memberships', { p_gym_id: gymId }, 'created_at'),
          fetchFunctionRows<Payment>('loaded_payments', { p_gym_id: gymId }, 'paid_at'),
        ])
        Object.assign(changes, { memberships, payments })
      })
    if (want.has('checkins'))
      job(async () => {
        const since = manilaStart(addDays(today, -1))
        changes.checkins = await fetchGymRows<Checkin>('checkin', gymId, 'scanned_at', { column: 'scanned_at', at: since })
      })
    if (want.has('walkIns'))
      job(async () => {
        const since = manilaStart(today)
        changes.walkIns = await fetchGymRows<WalkIn>('walk_in', gymId, 'visited_at', { column: 'visited_at', at: since })
      })
    if (want.has('reminders'))
      job(async () => {
        const since = manilaStart(addDays(today, -120))
        changes.renewalReminders = await fetchGymRows<RenewalReminder>('renewal_reminder', gymId, 'sent_at', {
          column: 'sent_at',
          at: since,
        })
      })
  }

  await Promise.all(jobs)
  // The gym changed while loading (View as gym): these rows are of the old one.
  if (openGym() !== gymId) {
    for (const part of GYM_PARTS) delete changes[GYM_KEYS[part]]
    delete changes.payments
  }
  return changes
}

const GYM_KEYS: Record<string, keyof Db> = {
  members: 'members',
  memberships: 'memberships',
  checkins: 'checkins',
  walkIns: 'walkIns',
  reminders: 'renewalReminders',
}

async function loadGymStats(): Promise<GymStat[]> {
  const { data, error } = await client().rpc('gym_stats')
  if (error) {
    // The function arrives with migration 20261223080000.
    console.warn('FitTap: gym numbers not loaded', error.message)
    return []
  }
  return data as GymStat[]
}

// Gyms with their settings and QR codes, and FitTap's own settings.
async function loadGymPart(): Promise<Partial<Db>> {
  const [gymRows, platformSettings] = await Promise.all([
    fetchAll<GymRow>('gym', 'created_at'),
    fetchAll<PlatformSettings>('platform_setting', 'updated_at'),
  ])
  // FitTap's own QR paths (columns from 20261223020000; missing before it is live).
  const platformRow = (platformSettings[0] ?? {}) as {
    qr_gcash_path?: string | null
    qr_maya_path?: string | null
  }
  platformQrPaths.gcash = platformRow.qr_gcash_path ?? null
  platformQrPaths.maya = platformRow.qr_maya_path ?? null
  await Promise.all([
    signLinks(QR, gymRows.flatMap((g) => [g.qr_gcash_path, g.qr_maya_path])),
    // FitTap's own codes: owners and the admin only (staff get no link).
    signLinks(QR, [platformRow.qr_gcash_path ?? null, platformRow.qr_maya_path ?? null]),
  ])
  const settingsByGym: Record<string, GymSettings> = {}
  qrPaths.clear()
  for (const g of gymRows) {
    qrPaths.set(g.gym_id, { gcash: g.qr_gcash_path, maya: g.qr_maya_path })
    settingsByGym[g.gym_id] = {
      ...DEFAULT_SETTINGS,
      walkInCentavos: g.walk_in_default_centavos,
      qrCodes: { gcash: linkFor(QR, g.qr_gcash_path), maya: linkFor(QR, g.qr_maya_path) },
      privacyContact:
        g.privacy_contact_name && g.privacy_contact_detail
          ? { name: g.privacy_contact_name, detail: g.privacy_contact_detail }
          : null,
    }
  }
  return {
    gyms: gymRows,
    settingsByGym,
    // Columns added by a later migration may be missing until it is pushed.
    platformSettings: {
      ...NO_PLATFORM_SETTINGS,
      ...platformSettings[0],
      qr_gcash_url: linkFor(QR, platformRow.qr_gcash_path ?? null),
      qr_maya_url: linkFor(QR, platformRow.qr_maya_path ?? null),
    },
  }
}

// ---------- History, when a screen asks for it ----------

// After a save about one member (renew, freeze, register, ...): load only
// that member's memberships and payments again, not the whole gym's.
async function collectMember(memberId: string): Promise<Partial<Db>> {
  const [own, member] = await Promise.all([
    client().from('membership').select('*').eq('member_id', memberId),
    client().from('member').select('*').eq('member_id', memberId).maybeSingle(),
  ])
  if (own.error) throw own.error
  if (member.error) throw member.error
  const today = todayInManila()
  const rows = own.data as Membership[]
  // The same rule as loaded_memberships(): not ended, or the member's latest.
  const made = (m: Membership) => (m as Membership & { created_at?: string }).created_at ?? ''
  const latest = [...rows].sort((a, b) => b.end_date.localeCompare(a.end_date) || made(b).localeCompare(made(a)))[0]
  const keep = rows.filter((m) => m.end_date >= today || m === latest)
  const ids = keep.map((m) => m.membership_id)
  const payments = ids.length
    ? await client().from('payment').select('*').in('membership_id', ids)
    : { data: [] as Payment[], error: null }
  if (payments.error) throw payments.error
  const changes: Partial<Db> = {
    memberships: [...db.memberships.filter((m) => m.member_id !== memberId), ...keep],
    payments: [
      ...db.payments.filter((p) => !rows.some((m) => m.membership_id === p.membership_id)),
      ...(payments.data as Payment[]),
    ],
  }
  const row = member.data as Member | null
  if (row) {
    await signLinks(PHOTOS, [row.photo_url])
    if (row.photo_url) photoPaths.set(row.member_id, row.photo_url)
    const fresh = { ...row, photo_url: linkFor(PHOTOS, row.photo_url) }
    const exists = db.members.some((m) => m.member_id === memberId)
    changes.members = exists ? db.members.map((m) => (m.member_id === memberId ? fresh : m)) : [fresh, ...db.members]
  }
  return changes
}

// One member's whole history for the member page: every membership, their
// payments (staff: Row Level Security gives only today's) and the newest 100
// check-ins.
export async function loadMemberHistory(memberId: string) {
  const [memberships, checkins] = await Promise.all([
    client().from('membership').select('*').eq('member_id', memberId).order('start_date', { ascending: false }),
    client().from('checkin').select('*').eq('member_id', memberId).order('scanned_at', { ascending: false }).limit(100),
  ])
  if (memberships.error) throw memberships.error
  if (checkins.error) throw checkins.error
  const ids = (memberships.data as Membership[]).map((m) => m.membership_id)
  const payments = ids.length
    ? await client().from('payment').select('*').in('membership_id', ids).order('paid_at', { ascending: false })
    : { data: [], error: null }
  if (payments.error) throw payments.error
  return {
    memberships: memberships.data as Membership[],
    payments: payments.data as Payment[],
    checkins: checkins.data as Checkin[],
  }
}

// Newest first, `limit` rows from `offset`: the gym's activity log, or the
// admin audit log (Row Level Security decides which rows).
export async function loadLogPage<T>(table: 'gym_audit_log' | 'audit_log', gymId: string | null, offset: number, limit: number) {
  let query = client().from(table).select('*')
  if (gymId) query = query.eq('gym_id', gymId)
  const { data, error } = await query.order('created_at', { ascending: false }).range(offset, offset + limit - 1)
  if (error) throw error
  return data as T[]
}

// Repeat taps of the last `days` Manila days (Reports > Repeat taps).
export async function loadRepeatTaps(gymId: string, days: number): Promise<Checkin[]> {
  const since = manilaStart(addDays(todayInManila(), -(days - 1)))
  const rows: Checkin[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client()
      .from('checkin')
      .select('*')
      .eq('gym_id', gymId)
      .not('repeat_minutes', 'is', null)
      .gte('scanned_at', since)
      .order('scanned_at', { ascending: false })
      .order('checkin_id', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as Checkin[]))
    if (data.length < PAGE) return rows
  }
}

// Everything the screens need (sign-in, "Try again", the 5-minute refresh).
export async function loadAll(): Promise<void> {
  const gymId = openGym()
  await loadParts(ALL_PARTS)
  if (openGym() === gymId) update({ loadedGymId: gymId })
}

// The open gym changed (the admin opens or leaves "View as gym", later a
// branch switch): empty the old gym's rows first, so they never show, then
// load the new gym's.
export async function switchGym(gymId: string | null): Promise<void> {
  update({ viewGymId: gymId, loadedGymId: null, members: [], memberships: [], payments: [], checkins: [], walkIns: [], renewalReminders: [] })
  photoPaths.clear()
  stopWatching()
  await loadParts(GYM_PARTS)
  if (db.viewGymId === gymId) update({ loadedGymId: openGym() })
  if (db.session === 'ready') watchCheckins()
}

// Tickets with their history, and the chat (#37, #38), with photo links.
async function fetchSupport() {
  const [tickets, ticketEvents, conversations, supportMessages] = await Promise.all([
    fetchAll<SupportTicket>('support_ticket', 'created_at'),
    fetchAll<TicketEvent>('ticket_event', 'created_at'),
    fetchAll<SupportConversation>('support_conversation', 'last_message_at'),
    fetchAll<SupportMessage>('support_message', 'created_at'),
  ])
  const rows = [...tickets, ...ticketEvents, ...supportMessages]
  await signLinks(SUPPORT, rows.flatMap((r) => r.attachment_paths ?? []))
  return {
    tickets: tickets.map((t) => withAttachmentLinks(t)),
    ticketEvents: ticketEvents.map((e) => withAttachmentLinks(e)),
    conversations,
    supportMessages: supportMessages.map((m) => withAttachmentLinks(m)),
  }
}

// Only the support data: while a support screen is open, and after a message.
export async function loadSupport(): Promise<void> {
  update(await fetchSupport())
}

// Signed links for a support row's photos (missing links are left out).
function withAttachmentLinks<T extends { attachment_paths: string[] }>(row: T): T & { attachment_urls: string[] } {
  const paths = row.attachment_paths ?? []
  return {
    ...row,
    attachment_paths: paths,
    attachment_urls: paths.map((p) => linkFor(SUPPORT, p)).filter((u): u is string => !!u),
  }
}

// The newest 20 emails of the queue/log (#39). Row Level Security gives rows
// to the platform admin only.
async function loadEmailLog(): Promise<EmailLogRow[]> {
  const { data, error } = await client()
    .from('email_outbox')
    .select('*')
    .order('email_id', { ascending: false })
    .limit(20)
  if (error && isMissingTable(error)) {
    warnMissing('email_outbox')
    return []
  }
  if (error) throw error
  return data as EmailLogRow[]
}

// The newest 50 notifications of the signed-in person (Row Level Security
// returns only their own).
async function loadNotifications(): Promise<AppNotification[]> {
  const { data, error } = await client()
    .from('notification')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error && isMissingTable(error)) {
    warnMissing('notification')
    return []
  }
  if (error) throw error
  return data as AppNotification[]
}

// The fast-changing parts, every 15 s: scanners, link requests and the bell
// (the admin's own screens: the gym numbers too). New check-ins arrive by
// Realtime; see watchCheckins().
async function loadRecent(): Promise<void> {
  await loadParts(openGym() ? ['scanners', 'notices'] : ['scanners', 'notices', 'admin'])
}

// ---------- Check-ins live (Realtime, performance fix 2) ----------
//
// New check-in rows of the open gym are pushed by Supabase Realtime, so a
// tap shows within about a second. Realtime checks Row Level Security for
// every listener. While Realtime is not connected, check-ins are fetched
// every 10 s instead; after a reconnect (or when the phone wakes up), the
// missed ones are fetched once.

let channel: RealtimeChannel | null = null
let channelGym: string | null = null
let realtimeUp = false

function watchCheckins() {
  const gymId = openGym()
  if (channel && channelGym === gymId) return
  stopWatching()
  if (!gymId) return
  channelGym = gymId
  channel = client()
    .channel(`checkins-${gymId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'checkin', filter: `gym_id=eq.${gymId}` },
      (payload) => {
        const row = payload.new as Checkin
        if (row.gym_id !== openGym() || db.checkins.some((c) => c.checkin_id === row.checkin_id)) return
        update({ checkins: [row, ...db.checkins] })
      },
    )
    .subscribe((status) => {
      const was = realtimeUp
      realtimeUp = status === 'SUBSCRIBED'
      if (realtimeUp && !was) void loadParts(['checkins']).catch((e) => console.warn('FitTap: check-ins not loaded', e))
    })
}

function stopWatching() {
  if (channel) void client().removeChannel(channel)
  channel = null
  channelGym = null
  realtimeUp = false
}

// One link request, while the Link card page waits for a tap.
export async function loadLinkRequest(requestId: string): Promise<LinkRequest | null> {
  const { data, error } = await client()
    .from('link_request')
    .select('*')
    .eq('request_id', requestId)
    .maybeSingle()
  if (error) throw error
  if (data) mergeLinkRequest(data as LinkRequest)
  return data as LinkRequest | null
}

export function mergeLinkRequest(request: LinkRequest) {
  const others = db.linkRequests.filter((r) => r.request_id !== request.request_id)
  update({ linkRequests: [...others, request] })
}

// ---------- Saving ----------

// Calls one database function and returns its result.
export async function call<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args)
  if (error) throw error
  return data as T
}

// Calls a database function, then loads again only the parts the action
// changed (screens that fetch from the database see saveCount go up).
// `member`: the save is about one member, so their memberships and payments
// are loaded alone (instead of the 'members' and 'memberships' parts).
export async function save<T = void>(
  fn: string,
  args: Record<string, unknown> | undefined,
  parts: Part[],
  member?: string | ((result: T) => string),
): Promise<T> {
  const result = await call<T>(fn, args)
  const memberId = typeof member === 'function' ? member(result) : member
  const [changes, memberChanges] = await Promise.all([
    collectParts(memberId ? parts.filter((p) => p !== 'members' && p !== 'memberships') : parts),
    memberId ? collectMember(memberId) : Promise.resolve({}),
  ])
  // One update, so screens fetch their history once.
  update({ ...changes, ...memberChanges, saveCount: db.saveCount + 1 })
  return result
}

// The invite-owner Edge Function (sending invite emails needs the server).
export async function callInviteFunction(body: Record<string, unknown>): Promise<void> {
  const { error } = await client().functions.invoke('invite-owner', { body })
  if (!error) return
  let word = 'invite_failed'
  try {
    const context = (error as { context?: Response }).context
    if (context?.status === 404) word = 'invite_service_missing'
    else word = ((await context?.json()) as { error?: string })?.error ?? word
  } catch {
    // keep the general message
  }
  throw friendly(word)
}

// ---------- Keeping data fresh ----------

let timers: number[] = []

function startRefreshing() {
  stopRefreshing()
  watchCheckins()
  document.addEventListener('visibilitychange', onVisible)
  const whenVisible = (work: () => Promise<void>) => () => {
    if (document.visibilityState === 'visible' && db.session === 'ready') {
      work().catch((e) => console.warn('FitTap: refresh failed', e))
    }
  }
  timers = [
    window.setInterval(whenVisible(loadRecent), 15_000),
    // Realtime down: check-ins every 10 s until it is back.
    window.setInterval(
      whenVisible(async () => {
        if (openGym() && !realtimeUp) await loadParts(['checkins'])
      }),
      10_000,
    ),
    // Changes made on other phones (new members, renewals, settings): the
    // current rows only, never the history.
    window.setInterval(whenVisible(() => loadParts(ALL_PARTS)), 5 * 60_000),
  ]
}

// A phone that wakes up may have missed taps while the page slept.
function onVisible() {
  if (document.visibilityState !== 'visible' || db.session !== 'ready' || !openGym()) return
  loadParts(['checkins']).catch((e) => console.warn('FitTap: check-ins not loaded', e))
}

function stopRefreshing() {
  timers.forEach((t) => window.clearInterval(t))
  timers = []
  document.removeEventListener('visibilitychange', onVisible)
  stopWatching()
}

// ---------- Login ----------

let openUserId: string | null = null
let started = false

// Called once at start-up. Supabase reports the saved login (if any) and
// every later change through onAuthStateChange.
export function startLive() {
  if (!LIVE || started) return
  started = true
  // No saved login: show the sign-in page at once, without the Supabase
  // library (it loads when "Continue with Google" is tapped).
  if (!hasSavedLogin()) {
    update({ ...EMPTY_DB, session: 'signed_out' })
    return
  }
  void listen()
}

let listening = false

async function listen() {
  if (listening) return
  listening = true
  try {
    const supabase = await loadSupabase()
    supabase.auth.onAuthStateChange((event, session) => {
      // Supabase advises not to call it again from inside this callback.
      window.setTimeout(() => void onAuthChange(event, session?.user.id ?? null))
    })
  } catch (problem) {
    listening = false
    console.error('FitTap: could not load Supabase', problem)
    update({ session: 'error' })
  }
}

async function onAuthChange(event: AuthChangeEvent, userId: string | null) {
  if (!userId) {
    openUserId = null
    stopRefreshing()
    update({ ...EMPTY_DB, session: 'signed_out' })
    return
  }
  // Token refreshes and other events for the same person need no reload.
  if (userId === openUserId && event !== 'USER_UPDATED') return
  openUserId = userId
  await openAccount(userId)
}

async function openAccount(userId: string) {
  update({ ...EMPTY_DB, session: 'loading' })
  try {
    const { data: me, error } = await client()
      .from('app_user')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw error
    if (me && !(me as AppUser).is_active) {
      update({ session: 'no_account', noAccountReason: 'disabled' })
      return
    }
    if (!me) {
      // A new Google login: record the request for the platform admin.
      const status = await call<AccessStatus>('request_access')
      if (status === 'approved') {
        // Approved a moment ago: the account row exists now.
        return openAccount(userId)
      }
      update({ session: 'no_account', noAccountReason: status })
      return
    }
    if (!(me as AppUser).accepted_at) {
      // First login after an email invite.
      await call('accept_invite').catch((e) => console.warn('FitTap: accept_invite failed', e))
    }
    myRole = (me as AppUser).role
    update({ currentUserId: userId, appUsers: [me as AppUser] })
    await loadAll()
    update({ session: 'ready' })
    startRefreshing()
  } catch (problem) {
    console.error('FitTap: could not load the account', problem)
    update({ session: 'error' })
  }
}

// "Try again" after a loading error.
export function retryLoading() {
  if (openUserId) void openAccount(openUserId)
  else void listen() // the Supabase library did not load
}

// The "Waiting for approval" screen asks quietly whether the account exists
// yet; when it does, the app opens by itself.
export async function checkApproval(): Promise<void> {
  if (!openUserId || db.session !== 'no_account') return
  const status = await call<AccessStatus>('request_access')
  if (status === 'approved') await openAccount(openUserId)
  else if (status !== db.noAccountReason) update({ noAccountReason: status })
}

// Opens Google's sign-in page; Supabase brings the person back here.
// A first-time Google login waits for the platform admin's approval.
export async function signInWithGoogle(): Promise<void> {
  const supabase = await loadSupabase()
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/` },
  })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  stopRefreshing()
  await client().auth.signOut()
}

