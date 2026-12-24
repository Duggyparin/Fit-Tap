// The only place the screens get their data from. Hooks read the in-memory
// store (src/lib/store.ts). Actions (saves) are async: in LIVE mode each one
// calls a database function (src/lib/live.ts) and throws if it is refused; in
// sample mode they change the mock data in memory.

import { useCallback, useEffect, useMemo, useState } from 'react'
import * as mock from '../mock'
import { randomCheckin } from '../mock/simulate'
import type {
  DateString,
  GymAccessNotice,
  AppUser,
  AuditEntry,
  Checkin,
  Gym,
  GymAuditAction,
  GymAuditEntry,
  GymPayment,
  GymReceipt,
  LinkRequest,
  LinkResult,
  Member,
  Membership,
  NfcCard,
  Payment,
  Plan,
  GymWifiNetwork,
  PlatformContact,
  PlatformPaymentDetails,
  PlatformQrCodes,
  AppNotification,
  CardBatch,
  CardBatchEvent,
  CardBatchStatus,
  RenewalReminder,
  RepeatTapMode,
  Scanner,
  ScannerSnapshot,
  StaffInvite,
  SupportConversation,
  SupportMessage,
  SupportTicket,
  TicketCategory,
  TicketEvent,
  TicketSeverity,
  WalkIn,
} from '../types'
import { anonymizeMembers, memberNumber } from './anonymize'
import { countBatch, NO_ORDER_DETAILS, type BatchCounts } from './batches'
import { summarizeCheckins, type CheckinSummary } from './checkins'
import { LINK_SECONDS, RECENT_TAPS_HOURS } from './constants'
import { addDays, daysLeft, formatDate, formatPeso, todayInManila } from './format'
import { buildMemberRecord, canEnter, type MemberRecord } from './members'
import { friendly, FriendlyError, messageFor } from './errors'
import {
  call,
  fittapReceiptLink,
  loadLinkRequest,
  loadSupport,
  loadMemberHistory,
  loadLogPage,
  loadParts,
  loadRepeatTaps,
  mergeLinkRequest,
  paymentProofLink,
  photoPathOf,
  qrPathOf,
  removePicture,
  save,
  uploadPicture,
} from './live'
import { endDateFor, latestRunning, memberAccess, renewalStartFor } from './membership'
import { METHOD_LABEL, savedProof, savedReference, type MemberPaymentInput, type PaymentInput } from './payments'
import { PRIVACY_VERSION, type PrivacyContact } from './privacy'
import { missingPlaceholders, TEXT_TEMPLATE_MAX } from './reminders'
import { sampleCashReport, type CashClosing, type CashDayReport } from './cash'
import {
  MAX_EXPORT_DAYS,
  type CheckinExportRow,
  type ExportKind,
  type ExportResult,
  type MemberExportRow,
  type PaymentExportRow,
} from './exportCsv'
import { dayOf, daysIn, inRange, membersPerDay, type Range } from './reports'
import { samplePeakHours, type PeakDays, type PeakHours } from './peakHours'
import { sampleChatEmail, sampleTicketEmail, sampleTicketUpdateEmail } from './sampleEmail'
import { isScannerOnline } from './scanners'
import {
  isOpenStatus,
  MAX_COMMENTS_PER_HOUR,
  MAX_MESSAGES_PER_HOUR,
  MAX_PHOTOS,
  MAX_TEXT,
  MAX_TICKETS_PER_HOUR,
  MAX_TITLE,
} from './support'
import { showAccessBanner } from './accessBanner'
import { billDue, cyclePrice, stopDateOf, subscriptionState, type SubscriptionState } from './platform'
import { LIVE } from './supabase'
import {
  activeGymId,
  currentUserId,
  db,
  DEFAULT_SETTINGS,
  newId,
  update,
  useAll,
  type Db,
  type GymSettings,
  type QrMethod,
  type SessionState,
} from './store'
import { useNow } from './useNow'

// Every hook returns this. Mock data is instant, so isLoading is always false.
export interface Query<T> {
  data: T
  isLoading: boolean
}

// A check-in joined with what the screen needs to show it.
export interface CheckinView {
  checkin: Checkin
  member: Member | null // null = unknown card
  scannerName: string | null // null = manual check-in
  allowedBy?: string | null // "Allow anyway" check-in: who let the member in (#40)
  overriddenBy?: string | null // refused repeat tap that was allowed anyway: by whom
}

// ---------- The gym whose screens are open ----------

// Gym screens only ever see one gym: the signed-in user's, or the one the
// platform admin is viewing. (Row Level Security must enforce this for real.)
// cards stay unfiltered so "belongs to another gym" can be detected.
function scoped(all: Db) {
  const id = activeGymId(all)
  const mine = <T extends { gym_id: string | null }>(rows: T[]) =>
    rows.filter((r) => r.gym_id === id)
  const memberships = mine(all.memberships)
  const sold = new Set(memberships.map((m) => m.membership_id))
  return {
    ...all,
    gym: all.gyms.find((g) => g.gym_id === id)!,
    settings: all.settingsByGym[id] ?? DEFAULT_SETTINGS,
    appUsers: mine(all.appUsers),
    members: mine(all.members),
    memberships,
    payments: all.payments.filter((p) => sold.has(p.membership_id)),
    checkins: mine(all.checkins),
    linkRequests: mine(all.linkRequests),
    walkIns: mine(all.walkIns),
    plans: mine(all.plans),
    scanners: mine(all.scanners),
    cardBatches: mine(all.cardBatches),
    gymAuditLog: mine(all.gymAuditLog),
    staffInvites: mine(all.staffInvites),
    renewalReminders: mine(all.renewalReminders),
    accessNotices: mine(all.accessNotices),
    cashClosings: mine(all.cashClosings),
    wifiNetworks: mine(all.wifiNetworks),
    tickets: mine(all.tickets),
    ticketEvents: mine(all.ticketEvents),
    conversations: mine(all.conversations),
    supportMessages: mine(all.supportMessages),
  }
}

type GymView = ReturnType<typeof scoped>
const views = new WeakMap<Db, GymView>()

// LIVE: false while the open gym's rows are loading (after a gym switch).
export function useGymReady(): boolean {
  const all = useAll()
  return !LIVE || (all.loadedGymId ?? '') === activeGymId(all)
}

function useDb(): GymView {
  const all = useAll()
  let view = views.get(all)
  if (!view) views.set(all, (view = scoped(all)))
  return view
}

// ---------- Helpers ----------

// The member a membership belongs to (for loading only that member again).
function memberOf(membershipId: string): string | undefined {
  return db.memberships.find((m) => m.membership_id === membershipId)?.member_id
}

function isToday(c: Checkin): boolean {
  return todayInManila(new Date(c.scanned_at)) === todayInManila()
}

function newestFirst(a: Checkin, b: Checkin): number {
  return b.scanned_at.localeCompare(a.scanned_at)
}

function recordsOf(data: GymView): MemberRecord[] {
  return data.members
    .filter((m) => m.gym_id === data.gym.gym_id && m.status === 'active')
    .map((m) => buildMemberRecord(m, data.memberships, data.plans, data.cards))
}

function planName(data: GymView, planId: string): string {
  return data.plans.find((p) => p.plan_id === planId)?.plan_name ?? 'Unknown plan'
}

// ---------- Gym and user ----------

export function useGym(): Query<Gym> {
  return { data: useDb().gym, isLoading: false }
}

export function useCurrentUser(): Query<AppUser> {
  const all = useAll()
  return { data: all.appUsers.find((u) => u.user_id === all.currentUserId)!, isLoading: false }
}

// Owner-only parts. While the admin views a gym, show what its owner would see.
export function useIsOwner(): boolean {
  const all = useAll()
  const role = all.appUsers.find((u) => u.user_id === all.currentUserId)?.role
  return role === 'owner' || all.viewGymId !== null
}

// The signed-in user is this gym's own owner (not the admin viewing it).
// Walk-in price button; receipt pictures of member payments (only the gym's
// own owner opens them: not staff, not the admin, also not in View as gym).
export function useIsRealOwner(): boolean {
  const all = useAll()
  const role = all.appUsers.find((u) => u.user_id === all.currentUserId)?.role
  return role === 'owner' && all.viewGymId === null
}

export function useCanOpenProofs(): boolean {
  return useIsRealOwner()
}

// The display name of a user of this gym ("Someone" when unknown).
export function useUserName(): (userId: string | null) => string {
  const users = useAll().appUsers
  return useCallback(
    (userId) => users.find((u) => u.user_id === userId)?.display_name ?? 'Someone',
    [users],
  )
}

// The picture to show, made only when the owner taps. LIVE: a link that
// works for 5 minutes. Sample data keeps the picture itself.
export async function openPaymentProof(path: string): Promise<string> {
  if (!LIVE) return path
  const link = await paymentProofLink(path)
  if (!link) throw new FriendlyError('The picture could not be opened. Reload the page and try again.')
  return link
}

// Testing only (npm run dev): sessionStorage 'fittap-dev-fail-upload' = '1'
// makes the receipt upload fail, to see the message.
function devUploadFails(): boolean {
  return import.meta.env.DEV && sessionStorage.getItem('fittap-dev-fail-upload') === '1'
}

// Uploads the receipt picture (GCash/Maya only) before the payment is saved.
// Returns its path (sample data: the picture itself), or null without one.
async function uploadProof(payment: MemberPaymentInput): Promise<string | null> {
  const picture = savedProof(payment)
  if (!picture) return null
  try {
    if (devUploadFails()) throw new Error('test: upload switched off (fittap-dev-fail-upload)')
    if (!LIVE) return picture
    return await uploadPicture('member-payment-proofs', activeGymId(db), picture)
  } catch (problem) {
    console.warn('FitTap: receipt picture upload failed', messageFor(problem))
    throw friendly('proof_upload_failed')
  }
}

// ---------- Getting started (new owners) ----------

export interface StartStep {
  key: string
  label: string
  hint: string
  done: boolean
  to: string // where to do it
  optional?: boolean
}

// What a new gym still has to set up. Each step ticks itself off.
export function useGettingStarted(): StartStep[] {
  const data = useDb()
  return useMemo(() => {
    const gymId = data.gym.gym_id
    const records = recordsOf(data)
    return [
      {
        key: 'plan',
        label: 'Add a membership plan',
        hint: 'For example Monthly, 30 days.',
        done: data.plans.some((p) => p.is_active),
        to: '/plans',
      },
      {
        key: 'settings',
        label: 'Check your gym settings',
        hint: 'Gym name, walk-in price and who members contact about their data.',
        done: data.settings.privacyContact !== null,
        to: '/settings',
      },
      {
        key: 'qr',
        label: 'Add your GCash or Maya QR code',
        hint: 'Members scan it to pay. Optional.',
        done: data.settings.qrCodes.gcash !== null || data.settings.qrCodes.maya !== null,
        to: '/settings',
        optional: true,
      },
      {
        key: 'scanner',
        label: 'Connect your scanner',
        hint: 'FitTap sets it up with you; it shows here once it is online.',
        done: data.scanners.some(
          (s) => s.gym_id === gymId && s.status === 'active' && s.last_seen_at !== null,
        ),
        to: '/scanners',
      },
      {
        key: 'member',
        label: 'Register your first member',
        hint: 'Take their photo and choose a plan.',
        done: records.length > 0,
        to: '/members/new',
      },
      {
        key: 'card',
        label: 'Link a card to a member',
        hint: 'Open the member, then Link card.',
        done: records.some((r) => r.card !== null),
        to: '/members',
      },
      {
        key: 'checkin',
        label: 'First check-in',
        hint: 'A member taps their card on the scanner.',
        // LIVE: older check-ins are not loaded; the database says (gym_stats).
        done:
          data.checkins.some((c) => c.result === 'allowed') ||
          (LIVE && data.gymStats.some((s) => s.gym_id === data.gym.gym_id && s.has_allowed)),
        to: '/checkins',
      },
    ]
  }, [data])
}

// ---------- Renewal reminders ----------

export interface ReminderInfo {
  reminder: RenewalReminder
  senderName: string
  forThisEnd: boolean // sent about the membership end date shown now
}

// The newest reminder sent to a member, if any.
export function useLastReminder(memberId: string, endDate: string | null): ReminderInfo | null {
  const data = useDb()
  const all = useAll()
  const reminder = data.renewalReminders
    .filter((r) => r.member_id === memberId)
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0]
  if (!reminder) return null
  return {
    reminder,
    senderName:
      all.appUsers.find((u) => u.user_id === reminder.sent_by)?.display_name ?? 'Someone',
    forThisEnd: reminder.membership_end === endDate,
  }
}

// Records that a reminder was just sent (the SMS app does the sending).
export async function recordReminder(memberId: string) {
  if (LIVE) {
    await save('record_reminder', { p_member_id: memberId }, ['reminders'])
    return
  }
  const member = db.members.find((m) => m.member_id === memberId)
  if (!member || member.anonymized_at) throw friendly('member_not_found')
  if (!member.text_consent_at) throw friendly('no_text_consent')
  const own = db.memberships.filter(
    (m) => m.member_id === memberId && (m.status === 'active' || m.status === 'frozen'),
  )
  const end = own.map((m) => m.end_date).sort().at(-1) ?? null
  update({
    renewalReminders: [
      ...db.renewalReminders,
      {
        reminder_id: newId(),
        gym_id: activeGymId(db),
        member_id: memberId,
        membership_end: end,
        sent_by: currentUserId(),
        sent_at: new Date().toISOString(),
      },
    ],
  })
}

// "May we text you reminders?" ticked or unticked later (owner or staff).
export async function setTextConsent(memberId: string, agree: boolean) {
  if (LIVE) {
    await save('set_text_consent', { p_member_id: memberId, p_agree: agree }, ['members'], memberId)
    return
  }
  const member = db.members.find((m) => m.member_id === memberId && m.gym_id === activeGymId(db))
  if (!member || member.status !== 'active' || member.anonymized_at) throw friendly('member_not_found')
  if (agree === Boolean(member.text_consent_at)) return
  update({
    members: db.members.map((m) =>
      m.member_id === memberId ? { ...m, text_consent_at: agree ? new Date().toISOString() : null } : m,
    ),
    gymAuditLog: gymLog(agree ? 'text_consent_on' : 'text_consent_off', `Member #${memberNumber(memberId)}`),
  })
}

// The owner's reminder text. Empty = the default text.
export async function saveTextTemplate(template: string) {
  const text = template.trim()
  if (LIVE) {
    await save('save_text_template', { p_template: text }, ['gym'])
    return
  }
  if (!isRealOwner()) throw friendly('not_allowed')
  if (text && text.length > TEXT_TEMPLATE_MAX) throw friendly('template_too_long')
  if (text && missingPlaceholders(text).length > 0) throw friendly('template_placeholders')
  const id = activeGymId(db)
  update({
    gyms: db.gyms.map((g) => (g.gym_id === id ? { ...g, text_template: text || null } : g)),
    gymAuditLog: gymLog('text_template_changed', text ? 'New text' : 'Back to the default text'),
  })
}

// ---------- "Access ending soon" banner (owners) ----------

// The newest notice from FitTap for this gym's current end date. It hides
// once the gym has paid (the end date moves on). When the owner closes it,
// it stays closed that day; while 7 or fewer days are left
// it comes back the next day (src/lib/accessBanner.ts). Closing is remembered on this phone only.
export function useAccessBanner(): { notice: GymAccessNotice; daysLeft: number } | null {
  const data = useDb()
  const owner = useIsOwner()
  if (!owner || !data.gym?.next_due_date) return null
  const notice = data.accessNotices
    .filter((n) => n.gym_id === data.gym.gym_id && n.end_date === data.gym.next_due_date)
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0]
  if (!notice) return null
  const today = todayInManila()
  const left = daysLeft(notice.end_date, today)
  if (!showAccessBanner(left, readClosed(notice.notice_id), today)) return null
  return { notice, daysLeft: left }
}

const BANNER_KEY = 'fittap-access-banner-closed-'

function readClosed(noticeId: string): string | null {
  try {
    return localStorage.getItem(BANNER_KEY + noticeId)
  } catch {
    return null
  }
}

export function closeAccessBanner(noticeId: string) {
  try {
    localStorage.setItem(BANNER_KEY + noticeId, todayInManila())
  } catch {
    // Private browsing without storage: it simply shows again next time.
  }
  update({}) // redraw
}

// ---------- Notifications (the bell) ----------

export function useNotifications(): Query<{ items: AppNotification[]; unread: number }> {
  const items = useAll().notifications
  const unread = items.filter((n) => !n.read_at).length
  return { data: { items, unread }, isLoading: false }
}

// Marks some notifications (or all, with null) as read. The bell updates at
// once; the database is told in the background.
export async function markNotificationsRead(ids: string[] | null) {
  const now = new Date().toISOString()
  const hit = (n: AppNotification) => !n.read_at && (ids === null || ids.includes(n.notification_id))
  if (!db.notifications.some(hit)) return
  update({ notifications: db.notifications.map((n) => (hit(n) ? { ...n, read_at: now } : n)) })
  if (LIVE) await call('mark_notifications_read', { p_ids: ids })
}

// Where the login stands (see SessionState in store.ts).
export function useSession(): SessionState {
  return useAll().session
}

// The gym the platform admin is viewing read-only, or null.
export function useViewingGym(): Gym | null {
  const all = useAll()
  return all.gyms.find((g) => g.gym_id === all.viewGymId) ?? null
}

// ---------- Check-ins ----------

// Today's taps in Manila, newest first.
export function useTodayCheckins(): Query<CheckinView[]> {
  const data = useDb()
  const views = useMemo(
    () =>
      data.checkins
        .filter(isToday)
        .sort(newestFirst)
        .map((checkin) => {
          const nameOf = (id: string | null | undefined) =>
            id ? (data.appUsers.find((u) => u.user_id === id)?.display_name ?? 'Someone') : null
          const override =
            checkin.result === 'repeat'
              ? data.checkins.find((c) => c.override_of === checkin.checkin_id)
              : undefined
          return {
            checkin,
            member: data.members.find((m) => m.member_id === checkin.member_id) ?? null,
            scannerName:
              data.scanners.find((s) => s.scanner_id === checkin.scanner_id)?.scanner_name ?? null,
            allowedBy: nameOf(checkin.allowed_by),
            overriddenBy: override ? (nameOf(override.allowed_by) ?? 'Someone') : null,
          }
        }),
    [data],
  )
  return { data: views, isLoading: false }
}

export interface Summary extends CheckinSummary {
  activeMembers: number // can enter today, including those expiring soon
  expiring: number
}

export function useCheckinSummary(): Query<Summary> {
  const data = useDb()
  const summary = useMemo(() => {
    const records = recordsOf(data)
    return {
      ...summarizeCheckins(data.checkins.filter(isToday)),
      activeMembers: records.filter((r) => canEnter(r.status)).length,
      expiring: records.filter((r) => r.status === 'expiring').length,
    }
  }, [data])
  return { data: summary, isLoading: false }
}

// Records a check-in made by staff. Throws (and saves nothing) if the member
// may not enter today; the database checks this again.
export async function addManualCheckin(memberId: string): Promise<Checkin> {
  if (LIVE) return save<Checkin>('manual_checkin', { p_member_id: memberId }, ['checkins'])

  const member = db.members.find((m) => m.member_id === memberId)
  if (member?.status !== 'active') throw friendly('member_not_found')
  const access = memberAccess(db.memberships.filter((m) => m.member_id === memberId))
  if (!canEnter(access)) throw friendly(`membership_${access}`)

  const now = new Date().toISOString()
  const checkin: Checkin = {
    checkin_id: newId(),
    gym_id: activeGymId(db),
    member_id: memberId,
    scanner_id: null,
    card_uid: null,
    result: 'allowed',
    source: 'manual',
    scanned_at: now,
    synced_at: now,
  }
  update({ checkins: [checkin, ...db.checkins] })
  return checkin
}

// ---------- Card sharing protection (#40) ----------

export interface RepeatTapSettings {
  mode: RepeatTapMode
  minutes: number
}

// The gym's setting; Flag only, 30 minutes until the owner changes it (or
// while the migration is not live yet).
export function repeatTapSettings(gym: Gym): RepeatTapSettings {
  return { mode: gym.repeat_tap_mode ?? 'flag', minutes: gym.repeat_tap_minutes ?? 30 }
}

export async function saveRepeatTapSettings(mode: RepeatTapMode, minutes: number) {
  if (LIVE) {
    await save('save_repeat_tap_settings', { p_mode: mode, p_minutes: minutes }, ['gym'])
    return
  }
  if (!isRealOwner()) throw friendly('not_allowed')
  if (!['off', 'flag', 'block'].includes(mode)) throw friendly('bad_repeat_mode')
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw friendly('bad_repeat_minutes')
  const id = activeGymId(db)
  const label = mode === 'off' ? 'Off' : mode === 'flag' ? 'Flag only' : 'Block'
  update({
    gyms: db.gyms.map((g) =>
      g.gym_id === id ? { ...g, repeat_tap_mode: mode, repeat_tap_minutes: minutes } : g,
    ),
    gymAuditLog: gymLog('repeat_tap_settings', `Card sharing: ${label}, ${minutes} min`),
  })
}

// "Allow anyway" on a tap refused in Block mode: checks the member in and
// records who allowed it. The database checks everything again.
export async function allowRepeatTap(checkinId: string) {
  if (LIVE) {
    await save('allow_repeat_tap', { p_checkin_id: checkinId }, ['checkins'])
    return
  }
  const tap = db.checkins.find((c) => c.checkin_id === checkinId && c.gym_id === activeGymId(db))
  if (!tap || tap.result !== 'repeat') throw friendly('checkin_not_found')
  if (!isToday(tap)) throw friendly('tap_too_old')
  if (db.checkins.some((c) => c.override_of === checkinId)) throw friendly('already_allowed')
  const member = db.members.find((m) => m.member_id === tap.member_id)
  if (!member || member.status !== 'active' || member.anonymized_at) throw friendly('member_not_found')
  const access = memberAccess(db.memberships.filter((m) => m.member_id === member.member_id))
  if (!canEnter(access)) throw friendly(`membership_${access}`)

  const now = new Date().toISOString()
  const checkin: Checkin = {
    checkin_id: newId(),
    gym_id: activeGymId(db),
    member_id: member.member_id,
    scanner_id: null,
    card_uid: null,
    result: 'allowed',
    source: 'manual',
    scanned_at: now,
    synced_at: now,
    allowed_by: currentUserId(),
    override_of: checkinId,
  }
  update({
    checkins: [checkin, ...db.checkins],
    gymAuditLog: gymLog(
      'repeat_tap_allowed',
      `Member #${memberNumber(member.member_id)}, second tap after ${tap.repeat_minutes ?? 0} min`,
    ),
  })
}

export interface RepeatTapRow {
  cardUid: string
  cardNumber: string | null
  member: Member | null
  count: number // flagged + refused
  refused: number
  last: string // newest repeat tap
}

// "Repeat taps" report: per card, the last 30 days, most first.
// LIVE: the repeat taps of those days are fetched from the database (the
// store holds only today and yesterday).
export function useRepeatTapReport(days = 30): RepeatTapRow[] {
  const data = useDb()
  const all = useAll()
  const gymId = data.gym?.gym_id
  const [fetched, setFetched] = useState<{ key: string; rows: Checkin[] } | null>(null)
  const key = `${gymId}|${days}`

  useEffect(() => {
    if (!LIVE || !gymId) return
    let active = true
    loadRepeatTaps(gymId, days)
      .then((rows) => active && setFetched({ key, rows }))
      .catch((problem) => console.warn('FitTap: repeat taps not loaded', problem))
    return () => {
      active = false
    }
  }, [key, gymId, days, all.saveCount, all.checkins.length])

  const taps = LIVE ? (fetched?.key === key ? fetched.rows : []) : data.checkins
  return useMemo(() => {
    const since = addDays(todayInManila(), -(days - 1)) // Manila days, today included
    const rows = new Map<string, RepeatTapRow>()
    for (const c of taps) {
      if (c.repeat_minutes == null || !c.card_uid) continue
      if (todayInManila(new Date(c.scanned_at)) < since) continue
      const row = rows.get(c.card_uid) ?? {
        cardUid: c.card_uid,
        cardNumber: data.cards.find((k) => k.card_uid === c.card_uid)?.card_number ?? null,
        member: data.members.find((m) => m.member_id === c.member_id) ?? null,
        count: 0,
        refused: 0,
        last: c.scanned_at,
      }
      row.count += 1
      if (c.result === 'repeat') row.refused += 1
      if (c.scanned_at > row.last) row.last = c.scanned_at
      rows.set(c.card_uid, row)
    }
    return [...rows.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
  }, [data, days, taps])
}

// SAMPLE MODE ONLY: the newest member who came in by card taps again, as if
// 3 to 25 minutes had passed, so Flag only and Block can be tried.
export function simulateRepeatTap() {
  const gym = scoped(db).gym
  const { mode, minutes } = repeatTapSettings(gym)
  const last = db.checkins
    .filter((c) => c.gym_id === gym.gym_id && c.result === 'allowed' && c.card_uid && c.member_id)
    .sort(newestFirst)[0]
  if (!last) return
  const gap = Math.min(3 + Math.floor(Math.random() * 23), minutes - 1)
  const now = new Date().toISOString()
  const tap: Checkin = {
    ...last,
    checkin_id: newId(),
    result: mode === 'block' ? 'repeat' : 'allowed',
    source: 'online',
    scanned_at: now,
    synced_at: now,
    repeat_minutes: mode === 'off' ? null : gap,
    allowed_by: null,
    override_of: null,
  }
  update({ checkins: [tap, ...db.checkins] })
}

// ---------- Daily cash closing (#41) ----------

// One Manila day's payments and totals. LIVE: worked out by the database
// (cash_day_report), reloaded after every save. The owner (or the admin
// viewing the gym) may pick any day; staff get today and their own payments.
export function useCashDay(day: string): {
  data: CashDayReport | null
  isLoading: boolean
  error: string | null
} {
  const all = useAll()
  const data = useDb()
  const isOwner = useIsOwner()
  const canOpenProofs = useCanOpenProofs()
  const viewing = useViewingGym()
  const [fetched, setFetched] = useState<{ key: string; report: CashDayReport | null; error: string | null } | null>(null)
  const key = `${day}|${viewing?.gym_id ?? ''}`

  useEffect(() => {
    if (!LIVE) return
    let active = true
    call<CashDayReport>('cash_day_report', { p_day: day, p_gym_id: viewing?.gym_id ?? null })
      .then((report) => active && setFetched({ key, report, error: null }))
      .catch((problem) => active && setFetched({ key, report: null, error: messageFor(problem) }))
    return () => {
      active = false
    }
    // all.payments / all.walkIns change after every save (the store reloads).
  }, [key, day, viewing?.gym_id, all.payments, all.walkIns, all.cashClosings, all.saveCount])

  const sample = useMemo(() => {
    if (LIVE) return null
    const full = isOwner
    if (!full && day !== todayInManila()) return null
    return sampleCashReport({
      day,
      full,
      userId: all.currentUserId,
      payments: data.payments,
      memberships: data.memberships,
      members: data.members,
      walkIns: data.walkIns,
      closing: data.cashClosings.find((c) => c.day === day) ?? null,
      nameOf: (id) => data.appUsers.find((u) => u.user_id === id)?.display_name ?? 'Someone',
      owner: canOpenProofs,
    })
  }, [data, day, isOwner, canOpenProofs, all.currentUserId])

  if (!LIVE) return { data: sample, isLoading: false, error: sample ? null : messageFor(friendly('not_allowed')) }
  const mineNow = fetched?.key === key ? fetched : null
  return { data: mineNow?.report ?? null, isLoading: !mineNow, error: mineNow?.error ?? null }
}

// "Count the cash": saves the day's closing (a recount replaces it). The
// expected cash is worked out by the database, not sent from here.
export async function closeCashDay(day: string, countedCentavos: number, note: string) {
  if (LIVE) {
    await save('close_cash_day', { p_day: day, p_counted_centavos: countedCentavos, p_note: note.trim() }, [])
    return
  }
  const user = db.appUsers.find((u) => u.user_id === db.currentUserId)
  if (!user || db.viewGymId || (user.role !== 'owner' && user.role !== 'staff')) throw friendly('not_allowed')
  if (day > todayInManila()) throw friendly('bad_day')
  if (user.role === 'staff' && day !== todayInManila()) throw friendly('not_allowed')
  if (!Number.isInteger(countedCentavos) || countedCentavos < 0 || countedCentavos > 100_000_000) {
    throw friendly('bad_amount')
  }
  const view = scoped(db)
  const expected = sampleCashReport({
    day,
    full: true,
    userId: user.user_id,
    payments: view.payments,
    memberships: view.memberships,
    members: view.members,
    walkIns: view.walkIns,
    closing: null,
    nameOf: () => '',
    owner: false,
  }).expected_cash_centavos
  const gymId = activeGymId(db)
  const closing: CashClosing = {
    closing_id: newId(),
    gym_id: gymId,
    day,
    expected_cash_centavos: expected,
    counted_cash_centavos: countedCentavos,
    note: note.trim().slice(0, 300),
    closed_by: user.user_id,
    closed_at: new Date().toISOString(),
  }
  const peso = (c: number) => `PHP ${(c / 100).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
  update({
    cashClosings: [
      closing,
      ...db.cashClosings.filter((c) => !(c.gym_id === gymId && c.day === day)),
    ],
    gymAuditLog: gymLog(
      'cash_closed',
      `${day}: expected ${peso(expected)}, counted ${peso(countedCentavos)}, difference ${peso(countedCentavos - expected)}`,
    ),
  })
}

// ---------- Peak hours (Reports) ----------

// Counts per weekday and hour. LIVE: the database counts (fetched again when
// check-ins change); sample: the same counting in peakHours.ts.
export function usePeakHours(days: PeakDays): { data: PeakHours | null; isLoading: boolean; error: string | null } {
  const all = useAll()
  const data = useDb()
  const viewing = useViewingGym()
  const key = `${days}|${viewing?.gym_id ?? ''}`
  const [fetched, setFetched] = useState<{ key: string; peak: PeakHours | null; error: string | null } | null>(null)

  useEffect(() => {
    if (!LIVE) return
    let active = true
    call<PeakHours>('peak_hours', { p_days: days, p_gym_id: viewing?.gym_id ?? null })
      .then((peak) => active && setFetched({ key, peak, error: null }))
      .catch((problem) => active && setFetched({ key, peak: null, error: messageFor(problem) }))
    return () => {
      active = false
    }
  }, [key, days, viewing?.gym_id, all.checkins, all.saveCount])

  const sample = useMemo(
    () => (LIVE ? null : samplePeakHours(data.checkins, days, todayInManila())),
    [data.checkins, days],
  )
  if (!LIVE) return { data: sample, isLoading: false, error: null }
  const mine = fetched?.key === key ? fetched : null
  return { data: mine?.peak ?? null, isLoading: !mine, error: mine?.error ?? null }
}

// ---------- CSV export (#23) ----------

// The rows of one export file. The owner (Reports), or the admin from the
// gym's admin page (gymId). The database checks the range and logs the
// export (gym log for owners, admin audit log for the admin); sample mode
// does the same in memory.
export async function exportGymData(
  kind: ExportKind,
  from: string,
  to: string,
  gymId: string | null = null,
): Promise<ExportResult> {
  if (LIVE) {
    return call<ExportResult>('export_gym_data', {
      p_kind: kind,
      p_from: kind === 'members' ? null : from,
      p_to: kind === 'members' ? null : to,
      p_gym_id: gymId,
    })
  }
  const user = db.appUsers.find((u) => u.user_id === db.currentUserId)
  const admin = user?.role === 'platform_admin' && gymId !== null
  if (!admin && user?.role !== 'owner') throw friendly('not_allowed')
  if (kind !== 'members') {
    if (!from || !to || from > to || to > todayInManila()) throw friendly('bad_range')
    if (daysLeft(to, from) >= MAX_EXPORT_DAYS) throw friendly('range_too_long')
  }
  const view = scoped(admin ? { ...db, viewGymId: gymId } : db)
  const within = (at: string) => inRange(at, { from, to })
  const nameOf = (id: string | null) => db.appUsers.find((u) => u.user_id === id)?.display_name ?? null
  const memberOf = (id: string | null) => view.members.find((m) => m.member_id === id) ?? null
  let rows: ExportResult['rows']
  if (kind === 'payments') {
    const paid: PaymentExportRow[] = view.payments.filter((p) => within(p.paid_at)).map((p) => {
      const ms = view.memberships.find((m) => m.membership_id === p.membership_id)!
      const member = memberOf(ms.member_id)
      return {
        at: p.paid_at,
        type: 'membership',
        name: member?.full_name ?? '',
        member_number: member ? memberNumber(member.member_id) : null,
        plan: planName(view, ms.plan_id),
        amount_centavos: p.amount_centavos,
        method: p.method,
        reference: p.reference_no,
        recorded_by: nameOf(p.recorded_by),
        picture: p.proof_path ? 'yes' : 'no',
      }
    })
    const visits: PaymentExportRow[] = view.walkIns.filter((w) => within(w.visited_at)).map((w) => ({
      at: w.visited_at,
      type: 'walk_in',
      name: w.guest_name ?? '',
      member_number: null,
      plan: 'Walk-in',
      amount_centavos: w.amount_centavos,
      method: w.method,
      reference: w.reference_no,
      recorded_by: nameOf(w.recorded_by),
      picture: w.proof_path ? 'yes' : 'no',
    }))
    rows = [...paid, ...visits].sort((a, b) => a.at.localeCompare(b.at))
  } else if (kind === 'checkins') {
    rows = view.checkins
      .filter((c) => within(c.scanned_at))
      .sort((a, b) => a.scanned_at.localeCompare(b.scanned_at))
      .map((c): CheckinExportRow => {
        const member = memberOf(c.member_id)
        return {
          at: c.scanned_at,
          name: member?.full_name ?? '',
          member_number: member ? memberNumber(member.member_id) : null,
          result: c.result,
          source: c.source,
          scanner: view.scanners.find((s) => s.scanner_id === c.scanner_id)?.scanner_name ?? '',
          card_number: view.cards.find((k) => k.card_uid === c.card_uid && k.gym_id === c.gym_id)?.card_number ?? '',
        }
      })
  } else {
    rows = view.members
      .filter((m) => m.anonymized_at === null)
      .map((m): MemberExportRow => {
        const record = buildMemberRecord(m, view.memberships, view.plans, view.cards)
        const last = view.memberships
          .filter((ms) => ms.member_id === m.member_id && ms.status !== 'cancelled')
          .sort((a, b) => b.end_date.localeCompare(a.end_date))[0]
        return {
          member_number: memberNumber(m.member_id),
          name: m.full_name,
          phone: m.phone ?? '',
          email: m.email ?? '',
          status: m.status,
          access: record.status === 'frozen' ? 'frozen' : canEnter(record.status) ? 'allowed' : 'expired',
          plan: last ? planName(view, last.plan_id) : '',
          start_date: last?.start_date ?? null,
          end_date: last?.end_date ?? null,
          card_number: view.cards
            .filter((k) => k.member_id === m.member_id && k.status === 'active' && k.card_number)
            .map((k) => k.card_number)
            .sort()
            .join(' '),
          registered: dayOf(m.created_at),
          text_ok: !!m.text_consent_at,
        }
      })
      .sort((a, b) => a.member_number - b.member_number)
  }
  const count = rows.length
  const label = { payments: 'Payments', checkins: 'Checkins', members: 'Members' }[kind]
  const detail =
    kind === 'members'
      ? `${label} CSV: ${count} ${count === 1 ? 'member' : 'members'}`
      : `${label} CSV: ${formatDate(from)} to ${formatDate(to)}, ${count} ${count === 1 ? 'row' : 'rows'}`
  if (admin) {
    const entry: AuditEntry = {
      audit_id: newId(),
      actor_user_id: currentUserId(),
      action: 'data_exported',
      gym_id: gymId,
      detail,
      created_at: new Date().toISOString(),
    }
    update({ auditLog: [entry, ...db.auditLog] })
  } else {
    update({ gymAuditLog: gymLog('data_exported', detail) })
  }
  return { kind, rows }
}

// ---------- Members ----------

// All members of this gym except archived ones.
export function useMembers(): Query<MemberRecord[]> {
  const data = useDb()
  const records = useMemo(() => recordsOf(data), [data])
  return { data: records, isLoading: false }
}

export interface MemberDetail extends MemberRecord {
  memberships: (Membership & { planName: string })[] // newest first
  payments: (Payment & { planName: string })[] // newest first
  checkins: Checkin[] // newest first
}

// data is null when no member has this id.
type MemberHistoryRows = Awaited<ReturnType<typeof loadMemberHistory>>
const historyFetches = new Map<string, Promise<MemberHistoryRows>>() // member id -> newest fetch
const historyKeys = new Map<string, string>()

function memberHistory(id: string, key: string): Promise<MemberHistoryRows> {
  if (historyKeys.get(id) !== key || !historyFetches.has(id)) {
    historyKeys.set(id, key)
    historyFetches.set(id, loadMemberHistory(id))
  }
  return historyFetches.get(id)!
}

// LIVE: the history (older memberships, payments, check-ins) is fetched when
// the member page opens; the status comes from the loaded memberships.
export function useMember(id: string | undefined): Query<MemberDetail | null> {
  const data = useDb()
  const all = useAll()
  const [history, setHistory] = useState<{ key: string; rows: MemberHistoryRows } | null>(null)
  // Fetched again after a save or a new check-in; screens showing the same
  // member share one fetch.
  const key = `${id}|${all.saveCount}|${all.checkins.length}`

  useEffect(() => {
    if (!LIVE || !id) return
    let active = true
    memberHistory(id, key)
      .then((rows) => active && setHistory({ key, rows }))
      .catch((problem) => console.warn('FitTap: member history not loaded', problem))
    return () => {
      active = false
    }
  }, [id, key])

  const rows = LIVE && history && history.key === key ? history.rows : null
  const detail = useMemo(() => {
    // Includes anonymized members, whose history can still be read.
    const found = data.members.find((m) => m.member_id === id)
    if (!found) return null
    const record = buildMemberRecord(found, data.memberships, data.plans, data.cards)
    const memberships = rows?.memberships ?? data.memberships
    const payments = rows?.payments ?? data.payments
    const checkins = rows?.checkins ?? data.checkins
    const own = memberships
      .filter((m) => m.member_id === id)
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((m) => ({ ...m, planName: planName(data, m.plan_id) }))
    return {
      ...record,
      memberships: own,
      payments: payments
        .flatMap((p) => {
          const membership = own.find((m) => m.membership_id === p.membership_id)
          return membership ? [{ ...p, planName: membership.planName }] : []
        })
        .sort((a, b) => b.paid_at.localeCompare(a.paid_at)),
      checkins: checkins.filter((c) => c.member_id === id).sort(newestFirst),
    }
  }, [data, id, rows])
  return { data: detail, isLoading: false }
}

// A member's newest payment. Staff see only this one: the database lets them
// read today's payments, plus this through member_latest_payment().
export function useLatestPayment(memberId: string): Query<Payment | null> {
  const all = useAll()
  const [fetched, setFetched] = useState<{ memberId: string; payment: Payment | null } | null>(null)

  useEffect(() => {
    if (!LIVE) return
    let active = true
    call<Payment | null>('member_latest_payment', { p_member_id: memberId })
      .then((payment) => {
        // No payment comes back as a row of empty fields.
        if (active) setFetched({ memberId, payment: payment?.payment_id ? payment : null })
      })
      .catch((problem) => console.warn('FitTap: could not load the latest payment', problem))
    return () => {
      active = false
    }
  }, [memberId, all.payments])

  if (!LIVE) {
    const own = new Set(
      all.memberships.filter((m) => m.member_id === memberId).map((m) => m.membership_id),
    )
    const newest = all.payments
      .filter((p) => own.has(p.membership_id))
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at))[0]
    return { data: newest ?? null, isLoading: false }
  }
  const ready = fetched?.memberId === memberId
  return { data: ready ? fetched.payment : null, isLoading: !ready }
}

// ---------- Plans, memberships and payments ----------

export function usePlans(): Query<Plan[]> {
  return { data: useDb().plans, isLoading: false }
}

// A new membership and its payment, not saved yet.
function sale(
  memberId: string,
  plan: Plan,
  start: string,
  payment: PaymentInput,
  amountCentavos: number,
  proofPath: string | null = null,
) {
  const membership: Membership = {
    membership_id: newId(),
    gym_id: activeGymId(db),
    member_id: memberId,
    plan_id: plan.plan_id,
    start_date: start,
    end_date: endDateFor(start, plan.duration_days),
    status: 'active',
    created_by: currentUserId(),
  }
  const paid: Payment = {
    payment_id: newId(),
    membership_id: membership.membership_id,
    amount_centavos: amountCentavos,
    method: payment.method,
    reference_no: savedReference(payment),
    proof_path: proofPath,
    paid_at: new Date().toISOString(),
    recorded_by: currentUserId(),
  }
  return { membership, paid }
}

export interface NewMember {
  fullName: string
  phone: string
  email: string
  photoUrl: string
  planId: string
  payment: MemberPaymentInput
  textConsent: boolean // "May we text you reminders?" (#14)
}

// Saves the member (with consent), their first membership starting today, and
// the payment. Returns the new member's id.
export async function registerMember(input: NewMember): Promise<string> {
  // The receipt picture first: if it fails, nothing is saved.
  const proofPath = await uploadProof(input.payment)
  if (LIVE) {
    // The photo goes to private storage first; the database keeps its path.
    const photoPath = await uploadPicture('member-photos', activeGymId(db), input.photoUrl)
    return save<string>('register_member', {
      p_full_name: input.fullName.trim(),
      p_phone: input.phone,
      p_email: input.email.trim() || null,
      p_photo_path: photoPath,
      p_consent_version: PRIVACY_VERSION,
      p_plan_id: input.planId,
      p_method: input.payment.method,
      p_reference_no: savedReference(input.payment),
      // Sent only when ticked, so this also works before the migration is live.
      ...(input.textConsent ? { p_text_consent: true } : {}),
      ...(proofPath ? { p_proof_path: proofPath } : {}),
    }, ['members', 'memberships', 'gym'], (memberId) => memberId)
  }

  const plan = db.plans.find((p) => p.plan_id === input.planId)!
  const now = new Date().toISOString()
  const member: Member = {
    member_id: newId(),
    gym_id: activeGymId(db),
    full_name: input.fullName.trim(),
    phone: input.phone,
    email: input.email.trim() || null,
    photo_url: input.photoUrl,
    consent_at: now,
    consent_version: PRIVACY_VERSION,
    anonymized_at: null,
    text_consent_at: input.textConsent ? now : null,
    status: 'active',
    created_at: now,
  }
  const { membership, paid } = sale(
    member.member_id,
    plan,
    todayInManila(),
    input.payment,
    plan.price_centavos,
    proofPath,
  )
  update({
    members: [...db.members, member],
    memberships: [...db.memberships, membership],
    payments: [...db.payments, paid],
  })
  return member.member_id
}

// ---------- Scanners ----------

export interface ScannerView {
  scanner: Scanner
  online: boolean
}

// This gym's working scanners, the default one first. Revoked scanners and
// ones taken back for repair or stock are not shown to the gym (the platform
// admin still sees them). Rechecks "online" every 10 s.
export function useScanners(): Query<ScannerView[]> {
  const data = useDb()
  const now = useNow(10_000)
  const views = data.scanners
    .filter(
      (s) => s.gym_id === data.gym.gym_id && s.status === 'active' && s.hardware_status === 'at_gym',
    )
    .sort((a, b) => Number(b.is_default) - Number(a.is_default))
    .map((scanner) => ({ scanner, online: isScannerOnline(scanner, now) }))
  return { data: views, isLoading: false }
}

// SAMPLE MODE ONLY: pretend the scanners that are online keep reporting in.
// Real scanners send a heartbeat every 2 minutes; firmware 1.5.0 also picks
// up a newer Wi-Fi list (#35) and forgets its local network when asked.
const beating = LIVE ? [] : mock.scanners.filter((s) => isScannerOnline(s)).map((s) => s.scanner_id)
function sampleHeartbeat() {
  const now = new Date().toISOString()
  update({
    scanners: db.scanners.map((s) => {
      if (!beating.includes(s.scanner_id)) return s
      const version = db.gyms.find((g) => g.gym_id === s.gym_id)?.wifi_version ?? 0
      return {
        ...s,
        last_seen_at: now,
        wifi_version_applied: version,
        ...(s.forget_local ? { local_ssid: null, forget_local: false } : {}),
      }
    }),
  })
}
if (!LIVE) window.setInterval(sampleHeartbeat, 30_000)

// ---------- Support tickets (#38) ----------

export interface TicketView extends SupportTicket {
  createdByName: string // "FitTap (automatic)" for automatic tickets
}

export interface TicketEventView extends TicketEvent {
  actorName: string
}

function userName(all: Db, id: string | null, role?: string): string {
  if (role === 'admin') return 'FitTap' // a gym cannot read the admin's account row
  if (!id) return 'FitTap (automatic)'
  const user = all.appUsers.find((u) => u.user_id === id)
  if (user?.role === 'platform_admin') return 'FitTap'
  return user?.display_name ?? 'Someone'
}

// The gym's tickets: open ones first, then the most recently changed.
export function useTickets(): TicketView[] {
  const data = useDb()
  const all = useAll()
  return useMemo(
    () =>
      data.tickets
        .map((t) => ({ ...t, createdByName: userName(all, t.created_by) }))
        .sort(
          (a, b) =>
            Number(isOpenStatus(b.status)) - Number(isOpenStatus(a.status)) ||
            b.updated_at.localeCompare(a.updated_at),
        ),
    [data.tickets, all],
  )
}

export function useTicket(ticketId: string | undefined): { ticket: TicketView | null; events: TicketEventView[] } {
  const data = useDb()
  const all = useAll()
  return useMemo(() => {
    const t = data.tickets.find((x) => x.ticket_id === ticketId)
    if (!t) return { ticket: null, events: [] }
    return {
      ticket: { ...t, createdByName: userName(all, t.created_by) },
      events: data.ticketEvents
        .filter((e) => e.ticket_id === ticketId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((e) => ({ ...e, actorName: userName(all, e.actor_id, e.actor_role) })),
    }
  }, [data.tickets, data.ticketEvents, all, ticketId])
}

// The open ticket of each scanner, for the Scanners page.
export function useOpenScannerTickets(): Map<string, SupportTicket> {
  const tickets = useDb().tickets
  return useMemo(() => {
    const map = new Map<string, SupportTicket>()
    for (const t of tickets) if (t.scanner_id && isOpenStatus(t.status)) map.set(t.scanner_id, t)
    return map
  }, [tickets])
}

// What FitTap knows about a scanner right now (the database takes its own
// snapshot for real tickets, so it cannot be faked from the browser).
export function scannerSnapshot(scanner: Scanner, now = Date.now()): ScannerSnapshot {
  const online = isScannerOnline(scanner, now)
  return {
    scanner_name: scanner.scanner_name,
    online,
    last_seen_at: scanner.last_seen_at,
    offline_minutes:
      online || !scanner.last_seen_at ? null : Math.round((now - Date.parse(scanner.last_seen_at)) / 60_000),
    firmware_version: scanner.firmware_version,
    wifi_ssid: scanner.wifi_ssid ?? null,
    wifi_rssi: scanner.wifi_rssi ?? null,
  }
}

export interface NewTicket {
  category: TicketCategory
  severity: TicketSeverity
  title: string
  description: string
  scannerId: string | null
  photos: string[] // pictures as data: URLs (already made small)
}

function checkTicketText(title: string | null, text: string, photos: string[]) {
  if (title !== null && (!title.trim() || title.trim().length > MAX_TITLE)) throw friendly('bad_title')
  if (text.trim().length > MAX_TEXT) throw friendly('bad_text')
  if (photos.length > MAX_PHOTOS) throw friendly('too_many_photos')
}

async function uploadPhotos(photos: string[]): Promise<string[]> {
  const gymId = activeGymId(db)
  return Promise.all(photos.map((p) => uploadPicture('support-attachments', gymId, p)))
}

function ticketEvent(
  ticket: SupportTicket,
  kind: TicketEvent['kind'],
  fields: Partial<TicketEvent> = {},
): TicketEvent {
  return {
    event_id: newId(),
    ticket_id: ticket.ticket_id,
    gym_id: ticket.gym_id,
    actor_id: currentUserId(),
    actor_role: 'gym',
    kind,
    from_value: null,
    to_value: null,
    body: '',
    attachment_paths: [],
    created_at: new Date().toISOString(),
    ...fields,
  }
}

// Owner or staff open a ticket. Returns its id.
export async function createTicket(input: NewTicket): Promise<string> {
  checkTicketText(input.title, input.description, input.photos)
  if (LIVE) {
    const paths = await uploadPhotos(input.photos)
    return save<string>('create_ticket', {
      p_category: input.category,
      p_severity: input.severity,
      p_title: input.title.trim(),
      p_description: input.description.trim(),
      p_scanner_id: input.scannerId,
      p_attachment_paths: paths,
    }, ['support'])
  }
  const gymId = activeGymId(db)
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const recent = db.tickets.filter((t) => t.gym_id === gymId && t.created_by && t.created_at > hourAgo)
  if (recent.length >= MAX_TICKETS_PER_HOUR) throw friendly('too_many_tickets')
  const scanner = input.scannerId ? db.scanners.find((s) => s.scanner_id === input.scannerId) : null
  const now = new Date().toISOString()
  const ticket: SupportTicket = {
    ticket_id: newId(),
    ticket_number: Math.max(0, ...db.tickets.filter((t) => t.gym_id === gymId).map((t) => t.ticket_number)) + 1,
    gym_id: gymId,
    created_by: currentUserId(),
    category: input.category,
    severity: input.severity,
    title: input.title.trim(),
    description: input.description.trim(),
    status: 'open',
    scanner_id: scanner?.scanner_id ?? null,
    scanner_snapshot: scanner ? scannerSnapshot(scanner) : null,
    attachment_paths: input.photos.map(() => 'sample'),
    attachment_urls: input.photos,
    spare_sent_at: null,
    back_online_at: null,
    created_at: now,
    updated_at: now,
    closed_at: null,
  }
  update({
    tickets: [...db.tickets, ticket],
    ticketEvents: [...db.ticketEvents, ticketEvent(ticket, 'created')],
    gymAuditLog: gymLog('ticket_created', `#${ticket.ticket_number} ${ticket.title}`),
  })
  sampleTicketEmail(ticket)
  return ticket.ticket_id
}

// A comment from the gym. Answering a ticket that waits for the gym (or one
// marked resolved) opens it again.
export async function commentTicket(ticketId: string, body: string, photos: string[]) {
  if (!body.trim() && photos.length === 0) throw friendly('bad_text')
  checkTicketText(null, body, photos)
  if (LIVE) {
    const paths = await uploadPhotos(photos)
    await save('comment_ticket', { p_ticket_id: ticketId, p_body: body.trim(), p_attachment_paths: paths }, ['support'])
    return
  }
  const ticket = db.tickets.find((t) => t.ticket_id === ticketId)
  if (!ticket) throw friendly('ticket_not_found')
  if (ticket.status === 'closed') throw friendly('ticket_closed')
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const recent = db.ticketEvents.filter(
    (e) => e.ticket_id === ticketId && e.kind === 'comment' && e.actor_role === 'gym' && e.created_at > hourAgo,
  )
  if (recent.length >= MAX_COMMENTS_PER_HOUR) throw friendly('too_many_comments')
  const events = [
    ticketEvent(ticket, 'comment', { body: body.trim(), attachment_paths: photos.map(() => 'sample'), attachment_urls: photos }),
  ]
  const reopen = ticket.status === 'waiting_owner' || ticket.status === 'resolved'
  if (reopen) events.push(ticketEvent(ticket, 'status', { from_value: ticket.status, to_value: 'open' }))
  update({
    tickets: db.tickets.map((t) =>
      t.ticket_id === ticketId ? { ...t, status: reopen ? 'open' : t.status, updated_at: new Date().toISOString() } : t,
    ),
    ticketEvents: [...db.ticketEvents, ...events],
  })
  sampleTicketUpdateEmail(ticket, body.trim())
}

// "Solved, thanks": the owner closes their own ticket (staff cannot).
export async function ownerCloseTicket(ticketId: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    await save('owner_close_ticket', { p_ticket_id: ticketId }, ['support'])
    return
  }
  const ticket = db.tickets.find((t) => t.ticket_id === ticketId)
  if (!ticket) throw friendly('ticket_not_found')
  if (ticket.status === 'closed') return
  const now = new Date().toISOString()
  update({
    tickets: db.tickets.map((t) =>
      t.ticket_id === ticketId ? { ...t, status: 'closed', updated_at: now, closed_at: now } : t,
    ),
    ticketEvents: [
      ...db.ticketEvents,
      ticketEvent(ticket, 'status', { from_value: ticket.status, to_value: 'closed', body: 'Solved, thanks' }),
    ],
    gymAuditLog: gymLog('ticket_closed', `#${ticket.ticket_number} ${ticket.title}`),
  })
  sampleTicketUpdateEmail(ticket, 'The owner closed the ticket ("Solved, thanks").', true)
}

// ---------- Support chat (#37) ----------

// Refreshes tickets and chat every 10 s while a support screen is open.
export function useSupportRefresh() {
  useEffect(() => {
    if (!LIVE) return
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      loadSupport().catch((e) => console.warn('FitTap: support refresh failed', e))
    }
    refresh()
    const timer = window.setInterval(refresh, 10_000)
    return () => window.clearInterval(timer)
  }, [])
}

export interface ChatMessageView extends SupportMessage {
  senderName: string
}

export interface ChatView {
  messages: ChatMessageView[] // oldest first
  unread: number
  seenUntil: string | null // how far the other side has read
}

// One gym's chat as one side sees it (also used by the admin screens).
export function chatView(all: Db, gymId: string, side: 'gym' | 'admin'): ChatView {
  const conversation = all.conversations.find((c) => c.gym_id === gymId)
  const read = (side === 'gym' ? conversation?.gym_read_at : conversation?.admin_read_at) ?? ''
  const messages = all.supportMessages
    .filter((m) => m.gym_id === gymId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((m) => ({
      ...m,
      senderName: m.sender_role === 'admin' ? 'FitTap' : m.sender_id ? userName(all, m.sender_id) : 'Gym',
    }))
  return {
    messages,
    unread: messages.filter((m) => m.sender_role !== side && m.created_at > read).length,
    seenUntil: (side === 'gym' ? conversation?.admin_read_at : conversation?.gym_read_at) ?? null,
  }
}

export function useSupportChat(): ChatView {
  const all = useAll()
  return useMemo(() => chatView(all, activeGymId(all), 'gym'), [all])
}

// SAMPLE MODE: adds a message and keeps the conversation row in step.
export function addSampleMessage(gymId: string, role: 'gym' | 'admin', body: string, photos: string[]) {
  const now = new Date().toISOString()
  const message: SupportMessage = {
    message_id: newId(),
    gym_id: gymId,
    sender_id: currentUserId(),
    sender_role: role,
    body: body.trim(),
    attachment_paths: photos.map(() => 'sample'),
    attachment_urls: photos,
    created_at: now,
  }
  const old = db.conversations.find((c) => c.gym_id === gymId)
  const conversation: SupportConversation = {
    gym_id: gymId,
    gym_read_at: role === 'gym' ? now : (old?.gym_read_at ?? null),
    admin_read_at: role === 'admin' ? now : (old?.admin_read_at ?? null),
    last_message_at: now,
    last_message_preview: body.trim().slice(0, 120) || '(photo)',
  }
  update({
    supportMessages: [...db.supportMessages, message],
    conversations: [...db.conversations.filter((c) => c.gym_id !== gymId), conversation],
  })
}

// Marks one side's messages as read in the store (and nothing else).
export function markChatReadHere(gymId: string, side: 'gym' | 'admin') {
  const now = new Date().toISOString()
  update({
    conversations: db.conversations.map((c) =>
      c.gym_id === gymId ? { ...c, [side === 'gym' ? 'gym_read_at' : 'admin_read_at']: now } : c,
    ),
  })
}

// Owner or staff write to FitTap.
export async function sendSupportMessage(body: string, photos: string[]) {
  if (!body.trim() && photos.length === 0) throw friendly('bad_text')
  checkTicketText(null, body, photos)
  if (LIVE) {
    const paths = await uploadPhotos(photos)
    await call('send_support_message', { p_body: body.trim(), p_attachment_paths: paths })
    await loadSupport()
    return
  }
  const gymId = activeGymId(db)
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const recent = db.supportMessages.filter(
    (m) => m.gym_id === gymId && m.sender_role === 'gym' && m.created_at > hourAgo,
  )
  if (recent.length >= MAX_MESSAGES_PER_HOUR) throw friendly('too_many_messages')
  addSampleMessage(gymId, 'gym', body, photos)
  sampleChatEmail(gymId, body.trim() || '(photo: see the website)')
}

// Called while the chat is on screen. Not in "View as gym": looking at a
// gym's screens must not mark its messages as read.
export async function markSupportRead() {
  const gymId = activeGymId(db)
  if (db.viewGymId) return
  markChatReadHere(gymId, 'gym')
  if (LIVE) await call('mark_support_read')
}

// ---------- Scanner Wi-Fi (#34, #35, #36) ----------

// The gym's networks, in the order scanners try them.
export function useWifiNetworks(): GymWifiNetwork[] {
  const networks = useDb().wifiNetworks
  return useMemo(() => [...networks].sort((a, b) => a.position - b.position), [networks])
}

// One network as the owner edits it. password: null = keep the saved one,
// '' = open network (no password).
export interface WifiNetworkInput {
  network_id: string | null // null = new
  ssid: string
  password: string | null
}

export const MAX_WIFI_NETWORKS = 3

// Same checks as owner_save_wifi_networks(); null when fine.
export function wifiNetworkProblem(n: WifiNetworkInput): string | null {
  const bytes = new TextEncoder().encode(n.ssid).length
  if (!n.ssid.trim() || bytes > 32) return 'bad_ssid'
  if (n.password !== null && n.password !== '' && (n.password.length < 8 || n.password.length > 63)) {
    return 'bad_wifi_password'
  }
  if (n.network_id === null && n.password === null) return 'password_required'
  return null
}

// Saves the whole list, in order (owner only). Scanners pick it up at their
// next heartbeat (within about 2 minutes).
export async function saveWifiNetworks(list: WifiNetworkInput[]) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (list.length > MAX_WIFI_NETWORKS) throw friendly('too_many_networks')
  const names = new Set<string>()
  for (const n of list) {
    const problem = wifiNetworkProblem(n)
    if (problem) throw friendly(problem)
    if (names.has(n.ssid)) throw friendly('duplicate_ssid')
    names.add(n.ssid)
  }
  if (LIVE) {
    await save<number>('owner_save_wifi_networks', {
      p_networks: list.map((n) => ({ network_id: n.network_id, ssid: n.ssid, password: n.password })),
    }, ['wifi', 'gym'])
    return
  }
  const gymId = activeGymId(db)
  const old = db.wifiNetworks.filter((n) => n.gym_id === gymId)
  const now = new Date().toISOString()
  update({
    wifiNetworks: [
      ...db.wifiNetworks.filter((n) => n.gym_id !== gymId),
      ...list.map((n, i) => ({
        network_id: n.network_id ?? newId(),
        gym_id: gymId,
        position: i + 1,
        ssid: n.ssid,
        has_password:
          n.password === null
            ? (old.find((o) => o.network_id === n.network_id)?.has_password ?? false)
            : n.password !== '',
        updated_at: now,
      })),
    ],
    gyms: db.gyms.map((g) => (g.gym_id === gymId ? { ...g, wifi_version: (g.wifi_version ?? 0) + 1 } : g)),
    gymAuditLog: gymLog('wifi_networks_changed', list.map((n) => n.ssid).join(', ') || 'no networks'),
  })
  // Online sample scanners "hear" the change a few seconds later.
  window.setTimeout(sampleHeartbeat, 4000)
}

// Asks a scanner to forget the network typed on it in setup mode (owner
// only). The scanner does it at its next heartbeat, and only while it is
// connected through another network.
export async function forgetLocalNetwork(scannerId: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    await save('owner_forget_local_network', { p_scanner_id: scannerId }, ['scanners', 'wifi'])
    return
  }
  const scanner = db.scanners.find((s) => s.scanner_id === scannerId)
  if (!scanner?.local_ssid) throw friendly('no_local_network')
  update({
    scanners: db.scanners.map((s) => (s.scanner_id === scannerId ? { ...s, forget_local: true } : s)),
    gymAuditLog: gymLog('wifi_local_forgotten', `${scanner.scanner_name}: ${scanner.local_ssid}`),
  })
  window.setTimeout(sampleHeartbeat, 4000)
}

// ---------- Link mode ----------

// LIVE: while a request waits, its row is read every 2 s, so the screen sees
// the scanner's tap. When the card is linked, everything reloads.
export function useLinkRequest(requestId: string | null): Query<LinkRequest | null> {
  const requests = useDb().linkRequests
  useEffect(() => {
    if (!LIVE || !requestId) return
    let finished = false
    const timer = window.setInterval(async () => {
      if (finished) return
      try {
        const request = await loadLinkRequest(requestId)
        if (request && request.status !== 'pending') {
          finished = true
          if (request.status === 'done') await loadParts(['cards', 'notices'])
        }
      } catch (problem) {
        console.warn('FitTap: could not check the link request', problem)
      }
    }, 2000)
    return () => {
      finished = true
      window.clearInterval(timer)
    }
  }, [requestId])
  const data = requests.find((r) => r.request_id === requestId) ?? null
  return { data, isLoading: false }
}

function setRequest(requestId: string, changes: Partial<LinkRequest>) {
  update({
    linkRequests: db.linkRequests.map((r) =>
      r.request_id === requestId ? { ...r, ...changes } : r,
    ),
  })
}

function isPending(r: LinkRequest): boolean {
  return r.status === 'pending' && Date.parse(r.expires_at) > Date.now()
}

// Starts waiting for a card. Only one pending request per scanner: an earlier
// one for the same member is cancelled; another member's means "busy" (null).
export async function startLinkRequest(
  memberId: string,
  scannerId: string,
): Promise<LinkRequest | null> {
  if (LIVE) {
    try {
      const request = await call<LinkRequest>('start_link_request', {
        p_member_id: memberId,
        p_scanner_id: scannerId,
      })
      mergeLinkRequest(request)
      return request
    } catch (problem) {
      if (String((problem as Error)?.message).includes('scanner_busy')) return null
      throw problem
    }
  }

  const pending = db.linkRequests.filter((r) => r.scanner_id === scannerId && isPending(r))
  if (pending.some((r) => r.member_id !== memberId)) return null
  pending.forEach((r) => setRequest(r.request_id, { status: 'cancelled' }))

  const request: LinkRequest = {
    request_id: newId(),
    gym_id: activeGymId(db),
    scanner_id: scannerId,
    member_id: memberId,
    requested_by: currentUserId(),
    status: 'pending',
    card_uid: null,
    result: null,
    expires_at: new Date(Date.now() + LINK_SECONDS * 1000).toISOString(),
  }
  update({ linkRequests: [...db.linkRequests, request] })
  return request
}

// Ends a request that is still pending (no effect otherwise). An expired
// request needs no save: the database ignores it after expires_at.
export async function endLinkRequest(requestId: string, status: 'cancelled' | 'expired') {
  const request = db.linkRequests.find((r) => r.request_id === requestId)
  if (request?.status !== 'pending') return
  setRequest(requestId, { status })
  if (LIVE && status === 'cancelled') {
    try {
      await call('cancel_link_request', { p_request_id: requestId })
    } catch (problem) {
      console.warn('FitTap: could not cancel the link request', problem)
    }
  }
}

// ---------- Cards ----------

// Used by "Replace card": the old card stops working before a new one is linked.
export async function markCardsLost(memberId: string) {
  if (LIVE) {
    await save('mark_card_lost', { p_member_id: memberId }, ['cards'])
    return
  }
  update({
    cards: db.cards.map((c) =>
      c.member_id === memberId && c.status === 'active' ? { ...c, status: 'lost' } : c,
    ),
  })
}

// Attaches a card to a member (an existing card row, or a new plain card).
function assignCard(memberId: string, uid: string) {
  const changes = {
    member_id: memberId,
    status: 'active' as const,
    assigned_at: new Date().toISOString(),
  }
  const existing = db.cards.find((c) => c.card_uid === uid)
  update({
    cards: existing
      ? db.cards.map((c) => (c.card_id === existing.card_id ? { ...c, ...changes } : c))
      : [
          ...db.cards,
          {
            card_id: newId(),
            gym_id: activeGymId(db),
            batch_id: null,
            card_uid: uid,
            card_number: null,
            ...changes,
          },
        ],
  })
}

// Why this card cannot go to this member, or null if it can.
function cardProblem(card: NfcCard | undefined, memberId: string): string | null {
  if (!card) return null
  if (card.gym_id !== activeGymId(db)) return 'This card belongs to another gym.'
  if (card.status === 'lost') return 'This card was marked lost and cannot be used.'
  if (card.status === 'disabled') return 'This card is disabled and cannot be used.'
  if (card.member_id === memberId) return 'This card is already linked to this member.'
  if (card.member_id) {
    const owner = db.members.find((m) => m.member_id === card.member_id)
    return `This card is already in use by ${owner?.full_name ?? 'another member'}.`
  }
  return null
}

// What the database's link_card answers, for the screen.
function linkMessage(result: string, number?: string): string | null {
  switch (result) {
    case 'linked':
      return null
    case 'already_linked':
      return 'This card is already linked to another member.'
    case 'other_gym':
      return 'This card belongs to another gym.'
    case 'blocked':
      return 'This card was marked lost or disabled and cannot be used.'
    case 'not_found':
      return `No card with the number ${number?.trim().toUpperCase()} was found.`
    default:
      return 'The card could not be linked. Try again.'
  }
}

// Both return an error message, or null when the card was linked.
export async function linkCardByUid(memberId: string, uid: string): Promise<string | null> {
  if (LIVE) {
    return linkMessage(await save<string>('link_card', { p_member_id: memberId, p_card_uid: uid }, ['cards', 'notices']))
  }
  const problem = cardProblem(
    db.cards.find((c) => c.card_uid === uid),
    memberId,
  )
  if (!problem) assignCard(memberId, uid)
  return problem
}

export async function linkCardByNumber(memberId: string, number: string): Promise<string | null> {
  if (LIVE) {
    const result = await save<string>('link_card', {
      p_member_id: memberId,
      p_card_number: number.trim(),
    }, ['cards', 'notices'])
    return linkMessage(result, number)
  }
  const wanted = number.trim().toUpperCase()
  const matches = db.cards.filter((c) => c.card_number?.toUpperCase() === wanted)
  // Numbers can repeat between gyms: prefer this gym's card.
  const card = matches.find((c) => c.gym_id === activeGymId(db)) ?? matches[0]
  if (!card) return `No card with the number ${wanted} was found.`
  return cardProblem(card, memberId) ?? linkCardByUid(memberId, card.card_uid)
}

export interface UnknownTap {
  uid: string
  tappedAt: string
  scannerName: string
}

// Unlinked cards tapped recently, newest first, one row per card.
export function useRecentUnknownTaps(): Query<UnknownTap[]> {
  const data = useDb()
  const now = useNow(30_000)
  const since = now - RECENT_TAPS_HOURS * 3_600_000
  const taps = new Map<string, UnknownTap>()
  for (const c of [...data.checkins].sort(newestFirst)) {
    if (c.result !== 'unknown' || !c.card_uid || taps.has(c.card_uid)) continue
    if (Date.parse(c.scanned_at) < since) continue
    const card = data.cards.find((x) => x.card_uid === c.card_uid)
    // Skip cards that have since been linked or blocked.
    if (card && (card.status !== 'stock' || card.gym_id !== data.gym.gym_id)) continue
    taps.set(c.card_uid, {
      uid: c.card_uid,
      tappedAt: c.scanned_at,
      scannerName:
        data.scanners.find((s) => s.scanner_id === c.scanner_id)?.scanner_name ?? 'Scanner',
    })
  }
  return { data: [...taps.values()], isLoading: false }
}

// Development, sample mode only: pretends a card was tapped while the scanner
// waits to link.
export function simulateLinkTap(requestId: string, result: LinkResult) {
  if (LIVE) return
  const request = db.linkRequests.find((r) => r.request_id === requestId)
  if (!request || !isPending(request)) return
  if (result !== 'linked') {
    // Like index.ts, a refused card leaves the request pending.
    setRequest(requestId, { result })
    return
  }
  const stock = db.cards.find((c) => c.gym_id === activeGymId(db) && c.status === 'stock')
  const uid = stock?.card_uid ?? `04AA${newId().slice(-10)}`
  assignCard(request.member_id, uid)
  setRequest(requestId, { status: 'done', card_uid: uid, result })
}

// Saves a renewal and its payment. The start date follows the renewal rule.
export async function renewMembership(
  memberId: string,
  planId: string,
  payment: MemberPaymentInput,
  amountCentavos: number,
): Promise<Membership> {
  const proofPath = await uploadProof(payment)
  if (LIVE) {
    return save<Membership>('renew_membership', {
      p_member_id: memberId,
      p_plan_id: planId,
      p_amount_centavos: amountCentavos,
      p_method: payment.method,
      p_reference_no: savedReference(payment),
      ...(proofPath ? { p_proof_path: proofPath } : {}),
    }, ['memberships'], memberId)
  }
  const plan = db.plans.find((p) => p.plan_id === planId)!
  const today = todayInManila()
  const own = db.memberships.filter((m) => m.member_id === memberId)
  const start = renewalStartFor(latestRunning(own, today), today)
  const { membership, paid } = sale(memberId, plan, start, payment, amountCentavos, proofPath)
  update({
    memberships: [...db.memberships, membership],
    payments: [...db.payments, paid],
  })
  return membership
}

// ---------- Gym settings ----------

export function useSettings(): Query<GymSettings> {
  return { data: useDb().settings, isLoading: false }
}

// Who members contact about their data: from Settings, else the owner.
export function usePrivacyContact(): Query<PrivacyContact> {
  const data = useDb()
  const owner = data.appUsers.find((u) => u.role === 'owner')
  return {
    data: data.settings.privacyContact ?? {
      name: owner?.display_name ?? 'The gym owner',
      detail: owner?.email ?? 'ask at the front desk',
    },
    isLoading: false,
  }
}

// ---------- Owner-only actions and the gym's activity log ----------

// The signed-in user is this gym's owner (not the admin viewing it).
function isRealOwner(): boolean {
  const user = db.appUsers.find((u) => u.user_id === db.currentUserId)
  return user?.role === 'owner' && !db.viewGymId
}

function gymLog(action: GymAuditAction, detail: string): GymAuditEntry[] {
  const entry: GymAuditEntry = {
    gym_audit_id: newId(),
    gym_id: activeGymId(db),
    actor_user_id: currentUserId(),
    action,
    detail,
    created_at: new Date().toISOString(),
  }
  return [entry, ...db.gymAuditLog]
}

// The newest 50 entries, "Show more" adds 50. LIVE: fetched from the database
// (the store does not hold the log).
export const LOG_PAGE = 50

export interface PagedLog<T> {
  data: T[]
  isLoading: boolean
  hasMore: boolean
  showMore: () => void
}

export function useGymActivity(): PagedLog<GymAuditEntry & { actor: string }> {
  const data = useDb()
  const all = useAll()
  const gymId = data.gym?.gym_id ?? null
  const [pages, setPages] = useState(1)
  const [fetched, setFetched] = useState<{ key: string; rows: GymAuditEntry[] } | null>(null)
  const key = `${gymId}|${pages}`

  useEffect(() => {
    if (!LIVE || !gymId) return
    let active = true
    // One more row than shown tells whether there is more.
    loadLogPage<GymAuditEntry>('gym_audit_log', gymId, 0, pages * LOG_PAGE + 1)
      .then((rows) => active && setFetched({ key, rows }))
      .catch((problem) => console.warn('FitTap: activity log not loaded', problem))
    return () => {
      active = false
    }
  }, [key, gymId, pages, all.saveCount])

  const source = LIVE ? (fetched?.rows ?? []) : data.gymAuditLog
  const entries = source
    .map((e) => ({
      ...e,
      actor: e.actor_user_id
        ? (all.appUsers.find((u) => u.user_id === e.actor_user_id)?.display_name ?? 'Unknown')
        : 'Automatic',
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const limit = pages * LOG_PAGE
  return {
    data: entries.slice(0, limit),
    isLoading: LIVE && fetched === null,
    hasMore: entries.length > limit,
    showMore: () => setPages((p) => p + 1),
  }
}

// Sets, replaces or (with null) removes a payment QR picture. Every change is
// logged, because a swapped QR code would send money to someone else.
export async function setQrCode(method: QrMethod, image: string | null) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    const gymId = activeGymId(db)
    const oldPath = qrPathOf(gymId, method)
    if (image) {
      const path = await uploadPicture('payment-qr', gymId, image)
      try {
        await save('set_qr_code', { p_method: method, p_path: path }, ['gym'])
      } catch (problem) {
        await removePicture('payment-qr', path)
        throw problem
      }
    } else {
      await save('set_qr_code', { p_method: method, p_path: null }, ['gym'])
    }
    await removePicture('payment-qr', oldPath)
    return
  }
  const id = activeGymId(db)
  const settings = db.settingsByGym[id] ?? DEFAULT_SETTINGS
  const before = settings.qrCodes[method]
  if (before === image) return
  const action = !image ? 'qr_removed' : before ? 'qr_changed' : 'qr_added'
  update({
    settingsByGym: {
      ...db.settingsByGym,
      [id]: { ...settings, qrCodes: { ...settings.qrCodes, [method]: image } },
    },
    gymAuditLog: gymLog(action, `${METHOD_LABEL[method]} QR code`),
  })
}

// Removes a member's personal details for good (owner only).
export async function anonymizeMember(memberId: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    // The database clears the photo's path; then the file itself is removed.
    const photoPath = photoPathOf(memberId)
    await save('anonymize_member', { p_member_id: memberId }, ['members', 'memberships', 'cards'])
    await removePicture('member-photos', photoPath)
    return
  }
  const member = db.members.find((m) => m.member_id === memberId)
  if (!member || member.anonymized_at) return
  update({
    ...anonymizeMembers(db, new Set([memberId])),
    gymAuditLog: gymLog('member_anonymized', `Member #${memberNumber(memberId)}`),
  })
}

// ---------- Freeze membership (#15) ----------

// The membership that can be frozen now: active and covering today.
export function freezableMembership(memberships: Membership[], today = todayInManila()) {
  return (
    memberships.find(
      (m) => m.status === 'active' && m.start_date <= today && m.end_date >= today,
    ) ?? null
  )
}

// Pauses a membership (owner or staff). Same rules as freeze_membership().
export async function freezeMembership(membershipId: string, reason: string) {
  if (!reason.trim()) throw friendly('reason_required')
  if (LIVE) {
    await save('freeze_membership', { p_membership_id: membershipId, p_reason: reason.trim() }, ['memberships'], memberOf(membershipId))
    return
  }
  const today = todayInManila()
  const ms = db.memberships.find((m) => m.membership_id === membershipId)
  if (!ms || ms.status !== 'active' || ms.start_date > today || ms.end_date < today) {
    throw friendly('cannot_freeze')
  }
  update({
    memberships: db.memberships.map((m) =>
      m.membership_id === membershipId
        ? { ...m, status: 'frozen' as const, frozen_on: today, frozen_reason: reason.trim() }
        : m,
    ),
    // The reason may be about health, so it stays out of the log.
    gymAuditLog: gymLog('membership_frozen', `Member #${memberNumber(ms.member_id)}`),
  })
}

// Ends a freeze: the end date, and any renewal queued after it, move forward
// by the days frozen. Same rules as unfreeze_membership().
export async function unfreezeMembership(membershipId: string) {
  if (LIVE) {
    await save('unfreeze_membership', { p_membership_id: membershipId }, ['memberships'], memberOf(membershipId))
    return
  }
  const ms = db.memberships.find((m) => m.membership_id === membershipId)
  if (!ms || ms.status !== 'frozen') throw friendly('not_frozen')
  const days = Math.max(-daysLeft(ms.frozen_on ?? todayInManila()), 0)
  update({
    memberships: db.memberships.map((m) => {
      if (m.membership_id === membershipId) {
        return {
          ...m,
          status: 'active' as const,
          end_date: addDays(m.end_date, days),
          frozen_on: null,
          frozen_reason: null,
        }
      }
      if (m.member_id === ms.member_id && m.status !== 'cancelled' && m.start_date > ms.end_date) {
        return { ...m, start_date: addDays(m.start_date, days), end_date: addDays(m.end_date, days) }
      }
      return m
    }),
    gymAuditLog: gymLog('membership_unfrozen', `Member #${memberNumber(ms.member_id)}: ${days} days added`),
  })
}

// ---------- Walk-ins ----------

export function useTodayWalkIns(): Query<{ walkIns: WalkIn[]; totalCentavos: number }> {
  const all = useDb().walkIns
  const data = useMemo(() => {
    const today = todayInManila()
    const walkIns = all
      .filter((w) => todayInManila(new Date(w.visited_at)) === today)
      .sort((a, b) => b.visited_at.localeCompare(a.visited_at))
    return { walkIns, totalCentavos: walkIns.reduce((sum, w) => sum + w.amount_centavos, 0) }
  }, [all])
  return { data, isLoading: false }
}

export async function addWalkIn(input: {
  guestName: string
  amountCentavos: number
  payment: MemberPaymentInput
}): Promise<WalkIn> {
  const proofPath = await uploadProof(input.payment)
  if (LIVE) {
    return save<WalkIn>('record_walk_in', {
      p_guest_name: input.guestName.trim() || null,
      p_amount_centavos: input.amountCentavos,
      p_method: input.payment.method,
      p_reference_no: savedReference(input.payment),
      ...(proofPath ? { p_proof_path: proofPath } : {}),
    }, ['walkIns'])
  }
  const walkIn: WalkIn = {
    walkin_id: newId(),
    gym_id: activeGymId(db),
    guest_name: input.guestName.trim() || null,
    amount_centavos: input.amountCentavos,
    method: input.payment.method,
    reference_no: savedReference(input.payment),
    proof_path: proofPath,
    visited_at: new Date().toISOString(), // always filled in automatically
    recorded_by: currentUserId(),
  }
  update({ walkIns: [walkIn, ...db.walkIns] })
  return walkIn
}

// ---------- Reports ----------

export interface Report {
  totals: { memberships: number; walkIns: number; total: number; walkInCount: number }
  allowed: number // allowed entries in the range
  days: { day: DateString; count: number }[] // unique members allowed in, every day of the range
}

const NO_REPORT_TOTALS = { memberships: 0, walkIns: 0, total: 0, walkInCount: 0 }

// What the database function gym_report() returns.
interface ReportRow {
  totals: { memberships: number; walk_ins: number; total: number; walk_in_count: number }
  allowed: number
  days: { day: DateString; count: number }[]
}

// Income and check-ins at this gym between two Manila dates (inclusive).
// LIVE: counted by the database (gym_report), owner or the admin in View as
// gym; staff see no income, so nothing is fetched for them. Sample: the
// same rules on the store.
export function useReport(range: Range): Query<Report> {
  const data = useDb()
  const all = useAll()
  const viewing = useViewingGym()
  const isOwner = useIsOwner()
  const { from, to } = range
  const key = `${from}|${to}|${viewing?.gym_id ?? ''}`
  const [fetched, setFetched] = useState<{ key: string; row: ReportRow | null } | null>(null)

  useEffect(() => {
    if (!LIVE || !(isOwner || viewing)) return
    let active = true
    call<ReportRow>('gym_report', { p_from: from, p_to: to, p_gym_id: viewing?.gym_id ?? null })
      .then((row) => active && setFetched({ key, row }))
      .catch((problem) => {
        console.warn('FitTap: report not loaded', problem)
        if (active) setFetched({ key, row: null })
      })
    return () => {
      active = false
    }
  }, [key, from, to, viewing?.gym_id, isOwner, all.saveCount, all.checkins.length])

  const sample = useMemo(() => {
    if (LIVE) return null
    const within = (at: string) => inRange(at, { from, to })
    const paid = data.payments.filter((p) => within(p.paid_at))
    const visits = data.walkIns.filter((w) => within(w.visited_at))
    const memberships = paid.reduce((t, p) => t + p.amount_centavos, 0)
    const walkIns = visits.reduce((t, w) => t + w.amount_centavos, 0)
    const inRangeTaps = data.checkins.filter((c) => within(c.scanned_at))
    return {
      totals: { memberships, walkIns, total: memberships + walkIns, walkInCount: visits.length },
      allowed: inRangeTaps.filter((c) => c.result === 'allowed').length,
      days: membersPerDay(inRangeTaps, { from, to }),
    }
  }, [data, from, to])

  if (sample) return { data: sample, isLoading: false }
  const row = fetched?.key === key ? fetched.row : null
  const counts = new Map((row?.days ?? []).map((d) => [d.day, d.count]))
  return {
    data: {
      totals: row
        ? {
            memberships: Number(row.totals.memberships),
            walkIns: Number(row.totals.walk_ins),
            total: Number(row.totals.total),
            walkInCount: row.totals.walk_in_count,
          }
        : NO_REPORT_TOTALS,
      allowed: Number(row?.allowed ?? 0),
      days: daysIn({ from, to }).map((day) => ({ day, count: counts.get(day) ?? 0 })),
    },
    isLoading: (isOwner || !!viewing) && fetched?.key !== key,
  }
}

// ---------- Plans ----------

export interface PlanInput {
  name: string
  durationDays: number
  priceCentavos: number
}

// Adds a plan, or edits the one with planId. Existing memberships keep their
// dates and payments.
export async function savePlan(input: PlanInput, planId?: string) {
  if (LIVE) {
    await save('save_plan', {
      p_plan_id: planId ?? null,
      p_name: input.name.trim(),
      p_duration_days: input.durationDays,
      p_price_centavos: input.priceCentavos,
    }, ['plans'])
    return
  }
  const fields = {
    plan_name: input.name.trim(),
    duration_days: input.durationDays,
    price_centavos: input.priceCentavos,
  }
  update({
    plans: planId
      ? db.plans.map((p) => (p.plan_id === planId ? { ...p, ...fields } : p))
      : [...db.plans, { plan_id: newId(), gym_id: activeGymId(db), is_active: true, ...fields }],
  })
}

// Plans are retired, never deleted, so old memberships keep their history.
export async function setPlanActive(planId: string, active: boolean) {
  if (LIVE) {
    await save('set_plan_active', { p_plan_id: planId, p_active: active }, ['plans'])
    return
  }
  update({
    plans: db.plans.map((p) => (p.plan_id === planId ? { ...p, is_active: active } : p)),
  })
}

// ---------- Scanners, staff and settings ----------

export async function setDefaultScanner(scannerId: string) {
  if (LIVE) {
    await save('set_default_scanner', { p_scanner_id: scannerId }, ['scanners'])
    return
  }
  const gym = db.scanners.find((s) => s.scanner_id === scannerId)?.gym_id
  update({
    scanners: db.scanners.map((s) =>
      s.gym_id === gym ? { ...s, is_default: s.scanner_id === scannerId } : s,
    ),
  })
}

// This gym's owner and staff accounts (not the platform admin).
export function useStaff(): Query<AppUser[]> {
  const data = useDb()
  const users = data.appUsers.filter(
    (u) => u.gym_id === data.gym.gym_id && u.role !== 'platform_admin',
  )
  return { data: users, isLoading: false }
}

// Staff the owner added who have not signed in yet, newest first.
export function useStaffInvites(): Query<StaffInvite[]> {
  const invites = useDb().staffInvites
  const open = useMemo(
    () =>
      invites
        .filter((i) => !i.used_at)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [invites],
  )
  return { data: open, isLoading: false }
}

// The owner adds a staff member by name and Google email. They get their
// account the first time they sign in with Google using that email.
export async function addStaff(name: string, email: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  const wanted = email.trim().toLowerCase()
  if (LIVE) {
    await save('owner_add_staff', { p_name: name.trim(), p_email: wanted }, ['people'])
    return
  }
  if (db.appUsers.some((u) => u.email.toLowerCase() === wanted)) throw friendly('email_taken')
  if (db.staffInvites.some((i) => i.email === wanted && !i.used_at)) {
    throw friendly('already_invited')
  }
  const invite: StaffInvite = {
    invite_id: newId(),
    gym_id: activeGymId(db),
    email: wanted,
    display_name: name.trim(),
    invited_by: currentUserId(),
    created_at: new Date().toISOString(),
    used_at: null,
  }
  update({
    staffInvites: [...db.staffInvites, invite],
    gymAuditLog: gymLog('staff_invited', `Added ${wanted}`),
  })
}

export async function cancelStaffInvite(inviteId: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    await save('owner_cancel_staff_invite', { p_invite_id: inviteId }, ['people'])
    return
  }
  const invite = db.staffInvites.find((i) => i.invite_id === inviteId)
  if (!invite) throw friendly('invite_not_found')
  update({
    staffInvites: db.staffInvites.filter((i) => i.invite_id !== inviteId),
    gymAuditLog: gymLog('staff_invite_cancelled', `Removed the invite for ${invite.email}`),
  })
}

// Turns a staff account off (no access at all) or back on.
export async function setStaffActive(userId: string, active: boolean) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    await save('owner_set_staff_active', { p_user_id: userId, p_active: active }, ['people'])
    return
  }
  const staff = db.appUsers.find((u) => u.user_id === userId && u.role === 'staff')
  if (!staff) throw friendly('staff_not_found')
  update({
    appUsers: db.appUsers.map((u) => (u.user_id === userId ? { ...u, is_active: active } : u)),
    gymAuditLog: gymLog(active ? 'staff_enabled' : 'staff_disabled', staff.display_name),
  })
}

// The walk-in price only (owner, from the Walk-in screen).
export async function setWalkInPrice(centavos: number) {
  if (!Number.isInteger(centavos) || centavos <= 0) throw friendly('bad_price')
  if (LIVE) {
    await save('set_walk_in_price', { p_centavos: centavos }, ['gym'])
    return
  }
  if (!isRealOwner()) throw friendly('not_allowed')
  const id = activeGymId(db)
  const settings = db.settingsByGym[id] ?? DEFAULT_SETTINGS
  if (settings.walkInCentavos === centavos) return
  update({
    settingsByGym: { ...db.settingsByGym, [id]: { ...settings, walkInCentavos: centavos } },
    gymAuditLog: gymLog(
      'walk_in_price_changed',
      `${formatPeso(settings.walkInCentavos)} to ${formatPeso(centavos)}`,
    ),
  })
}

export async function saveSettings(input: {
  gymName: string
  walkInCentavos: number
  privacyContact: PrivacyContact
}) {
  if (LIVE) {
    await save('save_settings', {
      p_gym_name: input.gymName.trim(),
      p_walk_in_centavos: input.walkInCentavos,
      p_contact_name: input.privacyContact.name.trim(),
      p_contact_detail: input.privacyContact.detail.trim(),
    }, ['gym'])
    return
  }
  const id = activeGymId(db)
  update({
    gyms: db.gyms.map((g) => (g.gym_id === id ? { ...g, gym_name: input.gymName.trim() } : g)),
    settingsByGym: {
      ...db.settingsByGym,
      [id]: {
        ...(db.settingsByGym[id] ?? DEFAULT_SETTINGS),
        walkInCentavos: input.walkInCentavos,
        privacyContact: {
          name: input.privacyContact.name.trim(),
          detail: input.privacyContact.detail.trim(),
        },
      },
    },
  })
}

// ---------- Card orders ----------

export function useCardBatches(): Query<BatchCounts[]> {
  const data = useDb()
  const views = useMemo(
    () =>
      data.cardBatches
        .filter((b) => b.gym_id === data.gym.gym_id)
        .sort((a, b) => b.ordered_at.localeCompare(a.ordered_at))
        .map((batch) => countBatch(batch, data.cards)),
    [data],
  )
  return { data: views, isLoading: false }
}

// The gym's cards: ready to link, in use, and lost or disabled.
export interface CardStock {
  available: number
  inUse: number
  blocked: number
  total: number
}

export const LOW_CARD_STOCK = 10

export function useCardStock(): CardStock {
  const data = useDb()
  return useMemo(() => {
    const mine = data.cards.filter((c) => c.gym_id === data.gym.gym_id)
    const count = (...status: string[]) => mine.filter((c) => status.includes(c.status)).length
    return {
      available: count('stock'),
      inUse: count('active'),
      blocked: count('lost', 'disabled'),
      total: mine.length,
    }
  }, [data])
}

export interface BatchCardRow {
  card: NfcCard
  memberName: string | null // who it is linked to (active cards)
}

// The cards registered for an order, by printed number.
export function useBatchCards(batchId: string): BatchCardRow[] {
  const all = useAll()
  return useMemo(
    () =>
      all.cards
        .filter((c) => c.batch_id === batchId)
        .sort((a, b) => (a.card_number ?? a.card_uid).localeCompare(b.card_number ?? b.card_uid))
        .map((card) => ({
          card,
          memberName:
            card.member_id && card.status === 'active'
              ? (all.members.find((m) => m.member_id === card.member_id)?.full_name ?? 'A member')
              : null,
        })),
    [all.cards, all.members, batchId],
  )
}

// A card order's timeline, oldest first.
export function useBatchEvents(batchId: string): CardBatchEvent[] {
  const events = useAll().cardBatchEvents
  return useMemo(
    () =>
      events
        .filter((e) => e.batch_id === batchId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [events, batchId],
  )
}

// Sample mode: move an order to its next step and add it to the timeline.
function stepBatch(batchId: string, status: CardBatchStatus, note: string, changes: Partial<CardBatch> = {}) {
  const batch = db.cardBatches.find((b) => b.batch_id === batchId)
  if (!batch) throw friendly('batch_not_found')
  update({
    cardBatches: db.cardBatches.map((b) => (b.batch_id === batchId ? { ...b, ...changes, status } : b)),
    cardBatchEvents: [
      ...db.cardBatchEvents,
      {
        event_id: newId(),
        batch_id: batchId,
        gym_id: batch.gym_id,
        status,
        note,
        actor: currentUserId(),
        created_at: new Date().toISOString(),
      },
    ],
  })
}

export interface CardRequest {
  quantity: number
  kind: 'plain' | 'branded'
  logo: string | null // picture as a data: URL
  notes: string
}

// The owner orders cards; FitTap answers with a quote.
export async function requestCards(input: CardRequest) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    const logoPath = input.logo
      ? await uploadPicture('card-designs', activeGymId(db), input.logo)
      : null
    await save('owner_request_cards', {
      p_quantity: input.quantity,
      p_kind: input.kind,
      p_logo_path: logoPath,
      p_notes: input.notes.trim(),
    }, ['cards'])
    return
  }
  const batch: CardBatch = {
    batch_id: newId(),
    gym_id: activeGymId(db),
    quantity: input.quantity,
    chip_type: 'NTAG215',
    design_url: null,
    price_centavos: 0,
    status: 'requested',
    ordered_at: new Date().toISOString(),
    ...NO_ORDER_DETAILS,
    kind: input.kind,
    notes: input.notes.trim(),
    logo_url: input.logo,
    requested_by: currentUserId(),
  }
  update({ cardBatches: [...db.cardBatches, batch] })
  stepBatch(batch.batch_id, 'requested', '')
}

export async function cancelCardOrder(batchId: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    await save('owner_cancel_card_order', { p_batch_id: batchId }, ['cards'])
    return
  }
  stepBatch(batchId, 'cancelled', 'Cancelled by the owner')
}

// ---------- FitTap plan: the gym's own bill (Part B) ----------
// Only the gym's owner (and the admin) sees it; staff never do.

export interface FitTapPlan {
  gym: Gym
  price: number // one billing cycle
  due: DateString | null // the due date (or "Free until")
  stop: DateString | null // the scanner stops on this day at 8:00 AM
  state: SubscriptionState
  freeTrial: boolean // still on the free trial
  graceUsedBefore: boolean // the one grace week was used for an earlier due date
  late: boolean // the due date has passed (or paused)
  payments: GymPayment[] // subscription and setup payments, newest first
  receipts: GymReceipt[] // receipts sent, newest first
  waiting: GymReceipt | null // a receipt FitTap has not checked yet
}

export function useFitTapPlan(): FitTapPlan | null {
  const all = useAll()
  const gym = useDb().gym
  return useMemo(() => {
    if (!gym) return null
    const today = todayInManila()
    const due = billDue(gym)
    const state = subscriptionState(gym, today)
    const receipts = all.gymReceipts
      .filter((r) => r.gym_id === gym.gym_id)
      .sort((a, b) => b.sent_at.localeCompare(a.sent_at))
    return {
      gym,
      price: cyclePrice(gym),
      due,
      stop: stopDateOf(gym),
      state,
      freeTrial: gym.status === 'trial',
      graceUsedBefore: !!gym.grace_used_for && gym.grace_used_for !== due,
      late: state === 'grace' || state === 'overdue' || state === 'suspended',
      payments: all.gymPayments
        .filter((p) => p.gym_id === gym.gym_id)
        .sort((a, b) => b.paid_at.localeCompare(a.paid_at)),
      receipts,
      waiting: receipts.find((r) => r.status === 'pending') ?? null,
    }
  }, [all.gymPayments, all.gymReceipts, gym])
}

// The banner on every owner screen while the payment is late or the gym is
// paused. Staff never see it.
export function useBillingBanner(): FitTapPlan | null {
  const owner = useIsOwner()
  const plan = useFitTapPlan()
  if (!owner || !plan || !plan.late) return null
  return plan
}

// The owner sends a receipt: GCash or Maya, a picture and/or the reference
// number (at least one). Works while paused. One waiting at a time.
export async function sendFitTapReceipt(input: { method: 'gcash' | 'maya'; reference: string; picture: string | null }) {
  if (!isRealOwner()) throw friendly('not_allowed')
  const reference = input.reference.trim() || null
  if (!reference && !input.picture) throw friendly('receipt_needs_proof')
  if (reference && reference.length > 40) throw friendly('reference_too_long')
  const gym = db.gyms.find((g) => g.gym_id === activeGymId(db))
  if (!gym) throw friendly('not_allowed')
  if (db.gymReceipts.some((r) => r.gym_id === gym.gym_id && r.status === 'pending')) throw friendly('receipt_waiting')
  if (LIVE) {
    const path = input.picture ? await uploadPicture('fittap-receipts', gym.gym_id, input.picture) : null
    try {
      await save('owner_send_fittap_receipt', {
        p_method: input.method,
        p_reference_no: reference,
        p_proof_path: path,
      }, ['billing', 'notices'])
    } catch (problem) {
      await removePicture('fittap-receipts', path)
      throw problem
    }
    return
  }
  const receipt: GymReceipt = {
    receipt_id: newId(),
    gym_id: gym.gym_id,
    due_date: billDue(gym),
    amount_centavos: cyclePrice(gym),
    method: input.method,
    reference_no: reference,
    proof_path: input.picture,
    status: 'pending',
    sent_by: currentUserId(),
    sent_at: new Date().toISOString(),
    sent_on: todayInManila(),
    decided_by: null,
    decided_at: null,
    reject_reason: null,
    gym_payment_id: null,
  }
  update({
    gymReceipts: [receipt, ...db.gymReceipts],
    gymAuditLog: gymLog('fittap_receipt_sent', `Receipt for FitTap: ${formatPeso(receipt.amount_centavos)} by ${METHOD_LABEL[input.method]}`),
  })
}

// A FitTap receipt picture: LIVE a 5-minute link made on tap (owner of that
// gym or the admin); sample data keeps the picture itself.
export async function openFitTapReceipt(path: string): Promise<string> {
  if (!LIVE) return path
  const link = await fittapReceiptLink(path)
  if (!link) throw new FriendlyError('The picture could not be opened. Reload the page and try again.')
  return link
}

// Where gyms pay FitTap, set by the platform admin.
export function usePlatformPayment(): PlatformPaymentDetails & PlatformQrCodes {
  return useAll().platformSettings
}

// How gyms reach FitTap, set by the platform admin.
export function usePlatformContact(): PlatformContact {
  return useAll().platformSettings
}

// The owner pays a quote: GCash or Maya, the reference number, and a picture
// of the receipt (all required).
export async function sendCardPayment(batchId: string, payment: PaymentInput, proof: string | null) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (payment.method !== 'gcash' && payment.method !== 'maya') throw friendly('bad_method')
  const reference = savedReference(payment)
  if (!reference) throw friendly('reference_required')
  if (!proof) throw friendly('proof_required')
  if (LIVE) {
    const path = await uploadPicture('payment-proofs', activeGymId(db), proof)
    try {
      await save('owner_send_card_payment', {
        p_batch_id: batchId,
        p_method: payment.method,
        p_reference: reference,
        p_proof_path: path,
      }, ['cards'])
    } catch (problem) {
      await removePicture('payment-proofs', path)
      throw problem
    }
    return
  }
  stepBatch(batchId, 'payment_sent', `${payment.method.toUpperCase()} · ${reference}`, {
    payment_method: payment.method,
    payment_reference: reference,
    payment_sent_at: new Date().toISOString(),
    payment_proof_path: 'sample',
    proof_url: proof,
  })
}

export async function markCardsReceived(batchId: string) {
  if (!isRealOwner()) throw friendly('not_allowed')
  if (LIVE) {
    await save('owner_mark_cards_received', { p_batch_id: batchId }, ['cards'])
    return
  }
  stepBatch(batchId, 'received', 'Received by the gym')
}

// ---------- Development, sample mode only ----------
// Call these only behind `import.meta.env.DEV && !LIVE`, so production builds
// drop them and they never touch the real database.

export function simulateTap() {
  update({ checkins: [randomCheckin(scoped(db)), ...db.checkins] })
}

export function clearCheckins() {
  update({ checkins: [] })
}
