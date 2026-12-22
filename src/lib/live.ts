// LIVE mode: login, loading data from Supabase, and saving through the
// database functions. Used by data.ts and adminData.ts; screens never import
// this file directly (except the login pages).
//
// How it works:
// - After login, every table the user may read (Row Level Security decides
//   which rows) is loaded into the in-memory store, so screens stay fast and
//   unchanged.
// - Each save calls one database function, then reloads the store.
// - Recent check-ins, scanners and link requests are refreshed every 15 s,
//   everything else every 5 minutes, while the tab is visible. Support
//   (tickets and chat) every 10 s while a support screen is open.
// - Member photos and QR pictures live in private storage buckets; the store
//   holds short-lived signed links to them.

import type { AuthChangeEvent } from '@supabase/supabase-js'
import type {
  GymAccessNotice,
  GymLoss,
  AccessRequest,
  AccessStatus,
  AppNotification,
  AppUser,
  AuditEntry,
  CardBatch,
  CardBatchEvent,
  Checkin,
  EmailLogRow,
  Gym,
  GymAuditEntry,
  GymPayment,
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
} from '../types'
import { friendly, uploadProblem } from './errors'
import {
  DEFAULT_SETTINGS,
  EMPTY_DB,
  NO_PLATFORM_SETTINGS,
  db,
  update,
  type GymSettings,
  type QrMethod,
} from './store'
import { LIVE, db as client } from './supabase'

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
    const { data, error } = await client()
      .from(table)
      .select(columns)
      .order(order, { ascending: false })
      .range(from, from + PAGE - 1)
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
  bucket: 'member-photos' | 'payment-qr' | 'card-designs' | 'payment-proofs' | 'support-attachments',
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
  bucket: 'member-photos' | 'payment-qr' | 'card-designs' | 'payment-proofs' | 'support-attachments',
  path: string | null,
) {
  if (!path) return
  const { error } = await client().storage.from(bucket).remove([path])
  if (error) console.warn('FitTap: could not remove file', error.message)
}

// ---------- Loading everything ----------

export async function loadAll(): Promise<void> {
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString()
  const [
    gymRows,
    appUsers,
    plans,
    scanners,
    memberRows,
    cardBatches,
    cards,
    memberships,
    payments,
    checkins,
    linkRequests,
    walkIns,
    gymPayments,
    auditLog,
    gymAuditLog,
    accessRequests,
    staffInvites,
    notifications,
    renewalReminders,
    accessNotices,
    cardBatchEvents,
    platformSettings,
    wifiNetworks,
    support,
    notifySettings,
    emailLog,
    gymLosses,
  ] = await Promise.all([
    fetchAll<GymRow>('gym', 'created_at'),
    fetchAll<AppUser>('app_user', 'user_id'),
    fetchAll<Plan>('plan', 'created_at'),
    fetchScanners(),
    fetchAll<Member>('member', 'created_at'),
    fetchAll<CardBatch>('card_batch', 'ordered_at'),
    fetchAll<NfcCard>('nfc_card', 'card_id'),
    fetchAll<Membership>('membership', 'created_at'),
    fetchAll<Payment>('payment', 'paid_at'),
    fetchAll<Checkin>('checkin', 'scanned_at'),
    fetchSince<LinkRequest>('link_request', 'created_at', twoDaysAgo),
    fetchAll<WalkIn>('walk_in', 'visited_at'),
    fetchAll<GymPayment>('gym_payment', 'paid_at'),
    fetchAll<AuditEntry>('audit_log', 'created_at'),
    fetchAll<GymAuditEntry>('gym_audit_log', 'created_at'),
    fetchAll<AccessRequest>('access_request', 'requested_at'),
    fetchAll<StaffInvite>('staff_invite', 'created_at'),
    loadNotifications(),
    fetchAll<RenewalReminder>('renewal_reminder', 'sent_at'),
    fetchAll<GymAccessNotice>('gym_access_notice', 'sent_at'),
    fetchAll<CardBatchEvent>('card_batch_event', 'created_at'),
    fetchAll<PlatformSettings>('platform_setting', 'updated_at'),
    fetchAll<GymWifiNetwork>('gym_wifi_network', 'position'),
    fetchSupport(),
    fetchAll<NotifySetting>('notify_setting', 'updated_at'),
    loadEmailLog(),
    // Admin only (#42); everyone else reads no rows.
    fetchAll<GymLoss>('gym_loss', 'marked_at'),
  ])

  // FitTap's own QR paths (columns from 20261223020000; missing before it is live).
  const platformRow = (platformSettings[0] ?? {}) as {
    qr_gcash_path?: string | null
    qr_maya_path?: string | null
  }
  platformQrPaths.gcash = platformRow.qr_gcash_path ?? null
  platformQrPaths.maya = platformRow.qr_maya_path ?? null

  await Promise.all([
    signLinks(PHOTOS, memberRows.map((m) => m.photo_url)),
    signLinks(QR, gymRows.flatMap((g) => [g.qr_gcash_path, g.qr_maya_path])),
    // FitTap's own codes: owners and the admin only (staff get no link).
    signLinks(QR, [platformRow.qr_gcash_path ?? null, platformRow.qr_maya_path ?? null]),
    signLinks(DESIGNS, cardBatches.map((b) => b.logo_path)),
    signLinks(PROOFS, cardBatches.map((b) => b.payment_proof_path)),
  ])

  photoPaths.clear()
  for (const m of memberRows) if (m.photo_url) photoPaths.set(m.member_id, m.photo_url)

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

  update({
    gyms: gymRows,
    settingsByGym,
    appUsers,
    plans,
    scanners,
    members: memberRows.map((m) => ({ ...m, photo_url: linkFor(PHOTOS, m.photo_url) })),
    cardBatches: cardBatches.map((b) => ({
      ...b,
      logo_url: linkFor(DESIGNS, b.logo_path),
      proof_url: linkFor(PROOFS, b.payment_proof_path),
    })),
    cardBatchEvents,
    // Columns added by a later migration may be missing until it is pushed.
    platformSettings: {
      ...NO_PLATFORM_SETTINGS,
      ...platformSettings[0],
      qr_gcash_url: linkFor(QR, platformRow.qr_gcash_path ?? null),
      qr_maya_url: linkFor(QR, platformRow.qr_maya_path ?? null),
    },
    wifiNetworks,
    ...support,
    notifySetting: notifySettings[0] ?? { notify_email: '', notify_paused: false },
    emailLog,
    cards,
    memberships,
    payments,
    checkins,
    linkRequests,
    walkIns,
    gymPayments,
    auditLog,
    gymAuditLog,
    accessRequests,
    staffInvites,
    notifications,
    renewalReminders,
    accessNotices,
    gymLosses,
  })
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

// The fast-changing parts: what scanners did in the last two days.
async function loadRecent(): Promise<void> {
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString()
  const [checkins, scanners, linkRequests, notifications] = await Promise.all([
    fetchSince<Checkin>('checkin', 'scanned_at', since),
    fetchScanners(),
    fetchSince<LinkRequest>('link_request', 'created_at', since),
    loadNotifications(),
  ])
  update({
    checkins: [...checkins, ...db.checkins.filter((c) => c.scanned_at < since)],
    scanners,
    linkRequests,
    notifications,
  })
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

// Calls a database function, then reloads the store so every screen updates.
export async function save<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const result = await call<T>(fn, args)
  await loadAll()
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
  const whenVisible = (work: () => Promise<void>) => () => {
    if (document.visibilityState === 'visible' && db.session === 'ready') {
      work().catch((e) => console.warn('FitTap: refresh failed', e))
    }
  }
  timers = [
    window.setInterval(whenVisible(loadRecent), 15_000),
    window.setInterval(whenVisible(loadAll), 5 * 60_000),
  ]
}

function stopRefreshing() {
  timers.forEach((t) => window.clearInterval(t))
  timers = []
}

// ---------- Login ----------

let openUserId: string | null = null
let started = false

// Called once at start-up. Supabase reports the saved login (if any) and
// every later change through onAuthStateChange.
export function startLive() {
  if (!LIVE || started) return
  started = true
  client().auth.onAuthStateChange((event, session) => {
    // Supabase advises not to call it again from inside this callback.
    window.setTimeout(() => void onAuthChange(event, session?.user.id ?? null))
  })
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
    update({ currentUserId: userId })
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
  const { error } = await client().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/` },
  })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  stopRefreshing()
  await client().auth.signOut()
}

