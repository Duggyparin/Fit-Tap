// Data for the platform admin area (all gyms). Like data.ts, hooks read the
// in-memory store and actions are async. In LIVE mode every action is a
// database function that checks the caller is a platform admin and writes the
// audit log in the same transaction; sample mode changes the mock data.

import { useEffect, useMemo, useState } from 'react'
import { ADMIN_ID, OWNER_ID, STAFF_ID } from '../mock'
import type {
  AccessRequest,
  AppUser,
  AuditAction,
  AuditEntry,
  BillingCycle,
  CardBatch,
  CardBatchStatus,
  Gym,
  GymAccessNotice,
  GymLoss,
  GymPayment,
  GymPaymentKind,
  GymReceipt,
  HardwareStatus,
  PlatformContact,
  PlatformPaymentDetails,
  Scanner,
  SupportConversation,
  SupportTicket,
  TicketEvent,
  TicketSeverity,
  TicketStatus,
} from '../types'
import { emailError, linkError, normalizeLink, SOCIALS } from './contact'
import { countBatch, NO_ORDER_DETAILS, type BatchCounts, type NewCard } from './batches'
import {
  LOG_PAGE,
  addSampleMessage,
  chatView,
  markChatReadHere,
  setDefaultScanner,
  type PagedLog,
  type Query,
} from './data'
import { addDays, daysLeft, formatAgo, formatDate, formatPeso, todayInManila } from './format'
import { friendly, FriendlyError, messageFor } from './errors'
import { buildMemberRecord, canEnter, formatPhoneInput } from './members'
import { METHOD_LABEL, savedReference, type PaymentInput } from './payments'
import {
  afterPayment,
  billDue,
  cyclePrice,
  pauseExempt,
  stopDateOf,
  daysLeftText,
  daysOverdue,
  DEFAULT_ANNUAL_DISCOUNT,
  ONBOARDING_STUCK_DAYS,
  type OnboardingStep,
  onboardingSteps,
  QUIET_DAYS,
  SCANNER_ALERT_MINUTES,
  subscriptionState,
  type SubscriptionState,
} from './platform'
import {
  call,
  callInviteFunction,
  loadAll,
  loadLogPage,
  loadSupport,
  switchGym,
  platformQrPathOf,
  removePicture,
  save,
  uploadPicture,
} from './live'
import { sampleTestEmail } from './sampleEmail'
import { isOpenStatus, MAX_PHOTOS, MAX_TEXT, SEVERITY_ORDER, targetAt } from './support'
import { dayOf } from './reports'
import { sampleIncome, type IncomeSummary } from './income'
import { isScannerOnline } from './scanners'
import { currentUserId, db, newId, rememberUser, update, useAll, type Db, type QrMethod } from './store'
import { LIVE } from './supabase'
import { useNow } from './useNow'

// ---------- Development only: switch between roles ----------

export function switchUser(role: 'owner' | 'staff' | 'platform_admin') {
  const userId = role === 'owner' ? OWNER_ID : role === 'staff' ? STAFF_ID : ADMIN_ID
  rememberUser(userId)
  update({ currentUserId: userId, viewGymId: null })
}

// ---------- Gyms ----------

export interface GymSummary {
  gym: Gym
  owner: AppUser | null
  memberCount: number
  activeMembers: number
  checkinsToday: number // unique members allowed in today
  lastActivity: string | null // newest check-in
  subscription: SubscriptionState
  steps: OnboardingStep[]
  stuck: boolean // trial that has not finished onboarding
  daysLeft: number | null // until next_due_date; null while on trial
  lastNotice: GymAccessNotice | null // newest "access ending soon" notice
  noticeSentToday: boolean
  loss: GymLoss | null // marked as lost (#42)
}

function summarize(data: Db, gym: Gym): GymSummary {
  const mine = <T extends { gym_id: string | null }>(rows: T[]) =>
    rows.filter((r) => r.gym_id === gym.gym_id)
  const owners = mine(data.appUsers).filter((u) => u.role === 'owner')
  // LIVE: the member and check-in rows of other gyms are not loaded; the
  // database counts them (gym_stats). Sample mode counts the store.
  const stat = LIVE ? data.gymStats.find((s) => s.gym_id === gym.gym_id) : undefined
  const members = LIVE ? [] : mine(data.members).filter((m) => m.status === 'active')
  const records = members.map((m) =>
    buildMemberRecord(m, data.memberships, data.plans, data.cards),
  )
  const checkins = LIVE ? [] : mine(data.checkins)
  const today = todayInManila()
  const steps = onboardingSteps({
    ownerInvited: owners.length > 0,
    plans: mine(data.plans).some((p) => p.is_active),
    // "At least once", so the tick stays when the scanner goes offline.
    scannerSeen: mine(data.scanners).some((s) => s.last_seen_at !== null),
    cardLinked: mine(data.cards).some((c) => c.member_id !== null),
    checkin: LIVE ? Boolean(stat?.last_checkin_at) : checkins.length > 0,
  })
  const age = (Date.now() - Date.parse(gym.created_at)) / 86_400_000
  const lastNotice = mine(data.accessNotices).sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0] ?? null
  return {
    gym,
    owner: owners[0] ?? null,
    memberCount: LIVE ? (stat?.member_count ?? 0) : members.length,
    activeMembers: LIVE ? (stat?.active_members ?? 0) : records.filter((r) => canEnter(r.status)).length,
    checkinsToday: LIVE
      ? (stat?.checkins_today ?? 0)
      : new Set(
          checkins
            .filter((c) => c.result === 'allowed' && dayOf(c.scanned_at) === today)
            .map((c) => c.member_id),
        ).size,
    lastActivity: LIVE ? (stat?.last_checkin_at ?? null) : (checkins.map((c) => c.scanned_at).sort().at(-1) ?? null),
    subscription: subscriptionState(gym),
    steps,
    stuck: gym.status === 'trial' && age >= ONBOARDING_STUCK_DAYS && steps.some((s) => !s.done),
    daysLeft: gym.next_due_date ? daysLeft(gym.next_due_date, today) : null,
    lastNotice,
    noticeSentToday: lastNotice?.sent_day === today,
    loss: data.gymLosses.find((l) => l.gym_id === gym.gym_id) ?? null,
  }
}

export function useAdminGyms(): Query<GymSummary[]> {
  const data = useAll()
  const gyms = useMemo(
    () =>
      data.gyms
        .map((gym) => summarize(data, gym))
        .sort((a, b) => a.gym.gym_name.localeCompare(b.gym.gym_name)),
    [data],
  )
  return { data: gyms, isLoading: false }
}

export interface GymDetail extends GymSummary {
  payments: GymPayment[] // newest first
  scanners: Scanner[]
  waiting: GymReceipt | null // a receipt the admin has not checked yet
}

export function useAdminGym(gymId: string | undefined): Query<GymDetail | null> {
  const data = useAll()
  const detail = useMemo(() => {
    const gym = data.gyms.find((g) => g.gym_id === gymId)
    if (!gym) return null
    return {
      ...summarize(data, gym),
      payments: data.gymPayments
        .filter((p) => p.gym_id === gymId)
        .sort((a, b) => b.paid_at.localeCompare(a.paid_at)),
      scanners: data.scanners.filter((s) => s.gym_id === gymId),
      waiting: data.gymReceipts.find((r) => r.gym_id === gymId && r.status === 'pending') ?? null,
    }
  }, [data, gymId])
  return { data: detail, isLoading: false }
}

// ---------- Overview ----------

export interface Alert {
  id: string
  gymId: string
  kind: 'scanner' | 'quiet' | 'overdue' | 'onboarding'
  text: string
}

export interface Overview {
  byStatus: Record<Gym['status'] | 'lost', number> // lost gyms count only as lost
  testGyms: number // shown apart, counted nowhere else
  activeMembers: number
  checkinsToday: number
  scannersOffline: number
  overdueGyms: number
  pendingAccess: number // Google sign-ins waiting for approval
  alerts: Alert[]
}

export function useOverview(): Query<Overview> {
  const data = useAll()
  const now = useNow(30_000)
  const all = useAdminGyms().data
  const gyms = all.filter((g) => !g.gym.is_test) // test gyms count nowhere
  const deployed = data.scanners.filter(
    (s) =>
      s.hardware_status === 'at_gym' &&
      s.status === 'active' &&
      data.gyms.some((g) => g.gym_id === s.gym_id && g.status !== 'suspended' && !g.is_test),
  )

  const alerts: Alert[] = []
  for (const g of gyms) {
    if (g.loss) continue // a lost gym needs no reminders
    const { gym_id: gymId, gym_name: name } = g.gym
    const suspended = g.gym.status === 'suspended'
    if (g.subscription === 'grace' || g.subscription === 'overdue') {
      const late = daysOverdue(g.gym)
      alerts.push({
        id: `due-${gymId}`,
        gymId,
        kind: 'overdue',
        text: `${name}: payment ${late} ${late === 1 ? 'day' : 'days'} overdue${g.subscription === 'grace' ? ' (grace period)' : ''}`,
      })
    }
    if (suspended) continue // a suspended gym is expected to be quiet
    if (g.stuck) {
      const left = g.steps.filter((s) => !s.done).length
      alerts.push({
        id: `onb-${gymId}`,
        gymId,
        kind: 'onboarding',
        text: `${name}: stuck in onboarding (${left} steps left)`,
      })
    }
    const since = g.lastActivity ?? g.gym.created_at
    if (now - Date.parse(since) >= QUIET_DAYS * 86_400_000) {
      alerts.push({
        id: `quiet-${gymId}`,
        gymId,
        kind: 'quiet',
        text: g.lastActivity
          ? `${name}: no check-ins since ${formatDate(g.lastActivity)}`
          : `${name}: no check-ins yet`,
      })
    }
    for (const s of deployed.filter((s) => s.gym_id === gymId)) {
      const seen = s.last_seen_at
      if (seen && now - Date.parse(seen) <= SCANNER_ALERT_MINUTES * 60_000) continue
      alerts.push({
        id: `scan-${s.scanner_id}`,
        gymId,
        kind: 'scanner',
        text: `${name}: scanner “${s.scanner_name}” ${seen ? `offline, last seen ${formatAgo(seen, now)}` : 'has never connected'}`,
      })
    }
  }

  const kept = gyms.filter((g) => !g.loss)
  const count = (status: Gym['status']) => kept.filter((g) => g.gym.status === status).length
  return {
    data: {
      byStatus: {
        active: count('active'),
        trial: count('trial'),
        suspended: count('suspended'),
        lost: gyms.length - kept.length,
      },
      testGyms: all.length - gyms.length,
      activeMembers: gyms.reduce((sum, g) => sum + g.activeMembers, 0),
      checkinsToday: gyms.reduce((sum, g) => sum + g.checkinsToday, 0),
      scannersOffline: deployed.filter((s) => !isScannerOnline(s, now)).length,
      overdueGyms: kept.filter(
        (g) =>
          g.subscription === 'grace' ||
          g.subscription === 'overdue' ||
          (g.subscription === 'suspended' && daysOverdue(g.gym) > 0),
      ).length,
      pendingAccess: data.accessRequests.filter((r) => r.status === 'pending').length,
      alerts,
    },
    isLoading: false,
  }
}

// ---------- Income (#42) ----------

// Every total of the Income page. LIVE: one database function; sample: the
// same rules in income.ts. Fetched again after every save (the store reloads).
export function useIncome(): { data: IncomeSummary | null; isLoading: boolean; error: string | null } {
  const data = useAll()
  const [fetched, setFetched] = useState<{ summary: IncomeSummary | null; error: string | null } | null>(null)

  useEffect(() => {
    if (!LIVE) return
    let active = true
    call<IncomeSummary>('admin_income_summary', {})
      .then((summary) => active && setFetched({ summary, error: null }))
      .catch((problem) => active && setFetched({ summary: null, error: messageFor(problem) }))
    return () => {
      active = false
    }
  }, [data.gymPayments, data.gyms, data.gymLosses, data.saveCount])

  const sample = useMemo(
    () => (LIVE ? null : sampleIncome(data.gyms, data.gymPayments, data.gymLosses, todayInManila())),
    [data.gyms, data.gymPayments, data.gymLosses],
  )
  if (!LIVE) return { data: sample, isLoading: false, error: null }
  return { data: fetched?.summary ?? null, isLoading: fetched === null, error: fetched?.error ?? null }
}

// ---------- Actions (each writes the audit log) ----------

function entry(action: AuditAction, gymId: string | null, detail: string): AuditEntry {
  return {
    audit_id: newId(),
    actor_user_id: currentUserId(),
    action,
    gym_id: gymId,
    detail,
    created_at: new Date().toISOString(),
  }
}

// Saves the changes together with their audit entries.
function commit(changes: Partial<Db>, ...entries: AuditEntry[]) {
  update({ ...changes, auditLog: [...entries.reverse(), ...db.auditLog] })
}

function newOwner(gymId: string, name: string, email: string): AppUser {
  return {
    user_id: newId(),
    gym_id: gymId,
    role: 'owner',
    display_name: name.trim(),
    email: email.trim().toLowerCase(),
    is_active: true,
    invited_at: new Date().toISOString(),
    accepted_at: null,
  }
}

export function emailTaken(email: string): boolean {
  const wanted = email.trim().toLowerCase()
  return db.appUsers.some((u) => u.email.toLowerCase() === wanted)
}

// Adds a gym on trial and invites its owner. In LIVE mode the invite is a
// separate step that can fail on its own (for example, email settings), so
// the gym is kept and inviteProblem says what went wrong.
export async function addGym(input: {
  name: string
  city: string
  feeCentavos: number
  setupFeeCentavos: number
  billingCycle: BillingCycle
  discountPercent: number
  ownerName: string
  ownerEmail: string
  freeUntil: string | null // "Free until": the first due date (null = no end date)
}): Promise<{ gymId: string; inviteProblem: unknown }> {
  const today = todayInManila()
  if (input.freeUntil !== null && (input.freeUntil < today || input.freeUntil > addDays(today, 365)))
    throw friendly('bad_date')
  if (LIVE) {
    const gymId = await save<string>('admin_add_gym', {
      p_name: input.name.trim(),
      p_city: input.city.trim(),
      p_monthly_centavos: input.feeCentavos,
      p_setup_centavos: input.setupFeeCentavos,
      p_billing_cycle: input.billingCycle,
      p_discount_percent: input.discountPercent,
      p_free_until: input.freeUntil,
    }, ['gym', 'people'])
    try {
      await inviteOwner(gymId, input.ownerName, input.ownerEmail)
      return { gymId, inviteProblem: null }
    } catch (problem) {
      return { gymId, inviteProblem: problem }
    }
  }
  const gym: Gym = {
    gym_id: newId(),
    gym_name: input.name.trim(),
    slug: input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    logo_url: null,
    brand_color: null,
    timezone: 'Asia/Manila',
    status: 'trial',
    created_at: new Date().toISOString(),
    city: input.city.trim(),
    monthly_fee_centavos: input.feeCentavos,
    next_due_date: null,
    billing_cycle: input.billingCycle,
    annual_discount_percent: input.discountPercent,
    setup_fee_centavos: input.setupFeeCentavos,
    setup_fee_paid_at: null,
    trial_ends_on: input.freeUntil,
  }
  const owner = newOwner(gym.gym_id, input.ownerName, input.ownerEmail)
  commit(
    { gyms: [...db.gyms, gym], appUsers: [...db.appUsers, owner] },
    entry('gym_added', gym.gym_id, `Added ${gym.gym_name}${input.freeUntil ? ` (free until ${formatDate(input.freeUntil)})` : ''}`),
    entry('owner_invited', gym.gym_id, `Invited ${owner.email}`),
  )
  return { gymId: gym.gym_id, inviteProblem: null }
}

export async function inviteOwner(gymId: string, name: string, email: string) {
  if (LIVE) {
    await callInviteFunction({
      action: 'invite',
      gym_id: gymId,
      name: name.trim(),
      email: email.trim().toLowerCase(),
    })
    await loadAll() // the invite function saved through the database
    return
  }
  const owner = newOwner(gymId, name, email)
  commit(
    { appUsers: [...db.appUsers, owner] },
    entry('owner_invited', gymId, `Invited ${owner.email}`),
  )
}

export async function resendInvite(userId: string) {
  if (LIVE) {
    await callInviteFunction({ action: 'resend', user_id: userId })
    await loadAll() // the invite function saved through the database
    return
  }
  const user = db.appUsers.find((u) => u.user_id === userId)
  if (!user || user.accepted_at) return
  const invited_at = new Date().toISOString()
  commit(
    { appUsers: db.appUsers.map((u) => (u.user_id === userId ? { ...u, invited_at } : u)) },
    entry('invite_resent', user.gym_id, `Resent invite to ${user.email}`),
  )
}

function changeGym(gymId: string, changes: Partial<Gym>) {
  return db.gyms.map((g) => (g.gym_id === gymId ? { ...g, ...changes } : g))
}

// A subscription payment settles the current due date and moves it one billing
// cycle on (a trial gym: from "Free until", so paying early keeps the free
// days), adds the paused days and ends a pause when the gym is no longer
// late. A waiting receipt counts as this payment. The setup fee changes neither.
export async function recordGymPayment(
  gymId: string,
  amountCentavos: number,
  payment: PaymentInput,
  kind: GymPaymentKind,
) {
  if (LIVE) {
    await save('admin_record_gym_payment', {
      p_gym_id: gymId,
      p_kind: kind,
      p_amount_centavos: amountCentavos,
      p_method: payment.method,
      p_reference_no: savedReference(payment),
    }, ['gym', 'admin'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) return
  const changes = kind === 'setup' ? null : afterPayment(gym)
  const paid: GymPayment = {
    gym_payment_id: newId(),
    gym_id: gymId,
    kind,
    amount_centavos: amountCentavos,
    method: payment.method,
    reference_no: savedReference(payment),
    paid_at: new Date().toISOString(),
    covers_due_date: kind === 'setup' ? null : billDue(gym),
    recorded_by: currentUserId(),
  }
  commit(
    {
      gymPayments: [paid, ...db.gymPayments],
      gyms: changeGym(gymId, changes ?? { setup_fee_paid_at: paid.paid_at }),
      gymReceipts: changes
        ? db.gymReceipts.map((r) =>
            r.gym_id === gymId && r.status === 'pending'
              ? { ...r, status: 'confirmed', gym_payment_id: paid.gym_payment_id, decided_at: paid.paid_at }
              : r,
          )
        : db.gymReceipts,
    },
    entry(
      'payment_recorded',
      gymId,
      `${kind === 'setup' ? 'Setup fee' : 'Subscription'}: ${formatPeso(amountCentavos)} by ${METHOD_LABEL[payment.method]}`,
    ),
  )
}

// The new cycle and discount apply to the next payment; the due date stays.
export async function setBilling(gymId: string, cycle: BillingCycle, discountPercent: number) {
  if (LIVE) {
    await save('admin_set_billing', {
      p_gym_id: gymId,
      p_cycle: cycle,
      p_discount_percent: discountPercent,
    }, ['gym', 'admin'])
    return
  }
  commit(
    {
      gyms: changeGym(gymId, {
        billing_cycle: cycle,
        annual_discount_percent: discountPercent,
      }),
    },
    entry(
      'billing_changed',
      gymId,
      cycle === 'annual' ? `Annual prepay, ${discountPercent}% discount` : 'Monthly billing',
    ),
  )
}

// The monthly fee counts from the next payment (payments already made keep
// their amount); the setup fee can't change once it is paid. Same checks as
// admin_set_fees(). Nothing changed: nothing is saved.
export async function setFees(gymId: string, monthlyCentavos: number, setupCentavos: number) {
  if (!(monthlyCentavos > 0) || !(setupCentavos > 0)) throw friendly('bad_fee')
  if (LIVE) {
    await save('admin_set_fees', {
      p_gym_id: gymId,
      p_monthly_centavos: monthlyCentavos,
      p_setup_centavos: setupCentavos,
    }, ['gym', 'admin'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) throw friendly('gym_not_found')
  if (gym.setup_fee_paid_at && setupCentavos !== gym.setup_fee_centavos) throw friendly('setup_fee_paid')
  const parts = [
    monthlyCentavos !== gym.monthly_fee_centavos &&
      `Monthly fee ${formatPeso(gym.monthly_fee_centavos)} to ${formatPeso(monthlyCentavos)} (from the next payment)`,
    setupCentavos !== gym.setup_fee_centavos &&
      `Setup fee ${formatPeso(gym.setup_fee_centavos)} to ${formatPeso(setupCentavos)}`,
  ].filter((p): p is string => Boolean(p))
  if (parts.length === 0) return
  commit(
    { gyms: changeGym(gymId, { monthly_fee_centavos: monthlyCentavos, setup_fee_centavos: setupCentavos }) },
    entry('fees_changed', gymId, parts.join('; ')),
  )
}

// FitTap's own GCash/Maya QR code (Admin > Settings). Same flow as a gym's
// code: a new file in payment-qr/platform/, then the database, then the old
// file is removed. image null = remove.
export async function setPlatformQr(method: QrMethod, image: string | null) {
  if (LIVE) {
    const oldPath = platformQrPathOf(method)
    if (image) {
      const path = await uploadPicture('payment-qr', 'platform', image)
      try {
        await save('admin_set_platform_qr', { p_method: method, p_path: path }, ['gym'])
      } catch (problem) {
        await removePicture('payment-qr', path)
        throw problem
      }
    } else {
      await save('admin_set_platform_qr', { p_method: method, p_path: null }, ['gym'])
    }
    await removePicture('payment-qr', oldPath)
    return
  }
  const key = method === 'gcash' ? 'qr_gcash_url' : 'qr_maya_url'
  const before = db.platformSettings[key] ?? null
  if (before === image) return
  commit(
    { platformSettings: { ...db.platformSettings, [key]: image } },
    entry(
      'platform_qr_changed',
      null,
      `${METHOD_LABEL[method]} QR code ${!image ? 'removed' : before ? 'replaced' : 'added'}`,
    ),
  )
}

// Where gyms pay FitTap. An empty number means that wallet is not offered.
// Same checks as admin_set_payment_details().
export async function setPaymentDetails(details: PlatformPaymentDetails) {
  const digits = (n: string) => n.replace(/\D/g, '')
  const gcash = digits(details.gcash_number)
  const maya = digits(details.maya_number)
  if ([gcash, maya].some((n) => n !== '' && !/^09\d{9}$/.test(n))) throw friendly('bad_phone')
  if ((gcash && !details.gcash_name.trim()) || (maya && !details.maya_name.trim())) {
    throw friendly('name_required')
  }
  if (!gcash && !maya) throw friendly('payment_details_required')
  if (LIVE) {
    await save('admin_set_payment_details', {
      p_gcash_name: details.gcash_name,
      p_gcash_number: gcash,
      p_maya_name: details.maya_name,
      p_maya_number: maya,
    }, ['gym'])
    return
  }
  commit(
    {
      platformSettings: {
        ...db.platformSettings,
        gcash_name: gcash ? details.gcash_name.trim() : '',
        gcash_number: gcash,
        maya_name: maya ? details.maya_name.trim() : '',
        maya_number: maya,
      },
    },
    entry(
      'payment_details_changed',
      null,
      [gcash && `GCash ${gcash}`, maya && `Maya ${maya}`].filter(Boolean).join(', '),
    ),
  )
}

// ---------- Support chat (#37) ----------

export interface ConversationRow extends SupportConversation {
  gymName: string
  unread: number
}

// All gyms' conversations: unread first, then the newest.
export function useConversations(): ConversationRow[] {
  const data = useAll()
  return useMemo(
    () =>
      data.conversations
        .map((c) => ({
          ...c,
          gymName: data.gyms.find((g) => g.gym_id === c.gym_id)?.gym_name ?? 'Unknown gym',
          unread: chatView(data, c.gym_id, 'admin').unread,
        }))
        .sort(
          (a, b) =>
            Number(b.unread > 0) - Number(a.unread > 0) || b.last_message_at.localeCompare(a.last_message_at),
        ),
    [data],
  )
}

export function useAdminChat(gymId: string | undefined) {
  const data = useAll()
  return useMemo(() => {
    const gym = data.gyms.find((g) => g.gym_id === gymId)
    return gym ? { gym, chat: chatView(data, gym.gym_id, 'admin') } : null
  }, [data, gymId])
}

export async function adminSendSupportMessage(gymId: string, body: string, photos: string[]) {
  if (!body.trim() && photos.length === 0) throw friendly('bad_text')
  if (body.trim().length > MAX_TEXT) throw friendly('bad_text')
  if (photos.length > MAX_PHOTOS) throw friendly('too_many_photos')
  if (LIVE) {
    const paths = await Promise.all(photos.map((p) => uploadPicture('support-attachments', gymId, p)))
    await call('admin_send_support_message', { p_gym_id: gymId, p_body: body.trim(), p_attachment_paths: paths })
    await loadSupport()
    return
  }
  addSampleMessage(gymId, 'admin', body, photos)
}

export async function adminMarkSupportRead(gymId: string) {
  markChatReadHere(gymId, 'admin')
  if (LIVE) await call('admin_mark_support_read', { p_gym_id: gymId })
}

// What waits for the admin, for the menu badges and the Overview.
export function useSupportCounts() {
  const tickets = useAdminTickets()
  const conversations = useConversations()
  const open = tickets.filter((t) => isOpenStatus(t.status))
  return {
    openTickets: open.length,
    urgentTickets: open.filter((t) => t.severity === 'critical' || t.severity === 'high').length,
    unreadChats: conversations.filter((c) => c.unread > 0).length,
  }
}

// ---------- Billing between FitTap and the gyms (Part B) ----------

export interface ReceiptView extends GymReceipt {
  gymName: string
  senderName: string
}

// Payments to check: waiting receipts first (oldest first), then the 20
// newest checked ones.
export function useReceiptsToCheck(): Query<{ waiting: ReceiptView[]; checked: ReceiptView[] }> {
  const data = useAll()
  const result = useMemo(() => {
    const view = (r: GymReceipt): ReceiptView => ({
      ...r,
      gymName: data.gyms.find((g) => g.gym_id === r.gym_id)?.gym_name ?? 'Unknown gym',
      senderName: data.appUsers.find((u) => u.user_id === r.sent_by)?.display_name ?? 'The owner',
    })
    return {
      waiting: data.gymReceipts
        .filter((r) => r.status === 'pending')
        .sort((a, b) => a.sent_at.localeCompare(b.sent_at))
        .map(view),
      checked: data.gymReceipts
        .filter((r) => r.status !== 'pending')
        .sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''))
        .slice(0, 20)
        .map(view),
    }
  }, [data])
  return { data: result, isLoading: false }
}

function sampleReceipt(receiptId: string): GymReceipt {
  const receipt = db.gymReceipts.find((r) => r.receipt_id === receiptId && r.status === 'pending')
  if (!receipt) throw friendly('receipt_not_waiting')
  return receipt
}

// Confirm: the payment is recorded, the due date moves and a pause ends.
export async function confirmReceipt(receiptId: string) {
  if (LIVE) {
    await save('admin_confirm_gym_receipt', { p_receipt_id: receiptId }, ['gym', 'admin'])
    return
  }
  const receipt = sampleReceipt(receiptId)
  await recordGymPayment(receipt.gym_id, receipt.amount_centavos,
    { method: receipt.method, referenceNo: receipt.reference_no ?? '' }, 'subscription')
  commit(
    {
      gymReceipts: db.gymReceipts.map((r) =>
        r.receipt_id === receiptId
          ? { ...r, status: 'confirmed', decided_by: currentUserId(), decided_at: new Date().toISOString() }
          : r,
      ),
    },
    entry('receipt_confirmed', receipt.gym_id,
      `Receipt confirmed: ${formatPeso(receipt.amount_centavos)} by ${METHOD_LABEL[receipt.method]}`),
  )
}

// "Not received": a reason the owner sees. After the stop date the pause
// starts at once (when "Pause automatically" is on).
export async function rejectReceipt(receiptId: string, reason: string) {
  const text = reason.trim()
  if (!text || text.length > 300) throw friendly('reason_required')
  if (LIVE) {
    await save('admin_reject_gym_receipt', { p_receipt_id: receiptId, p_reason: text }, ['gym', 'admin'])
    return
  }
  const receipt = sampleReceipt(receiptId)
  const gym = db.gyms.find((g) => g.gym_id === receipt.gym_id)!
  const today = todayInManila()
  const due = billDue(gym)
  const grace = due && today > due && !gym.grace_used_for ? { grace_used_for: due } : {}
  const after = { ...gym, ...grace }
  const stop = stopDateOf(after)
  const pause =
    db.notifySetting.auto_pause && gym.status !== 'suspended' && !gym.is_test && stop !== null && today >= stop
  commit(
    {
      gymReceipts: db.gymReceipts.map((r) =>
        r.receipt_id === receiptId
          ? { ...r, status: 'rejected', reject_reason: text, decided_by: currentUserId(), decided_at: new Date().toISOString() }
          : r,
      ),
      gyms: changeGym(gym.gym_id, { ...grace, ...(pause ? { status: 'suspended', paused_on: today } : {}) }),
    },
    entry('receipt_rejected', gym.gym_id, `Receipt not received: ${text}`),
    ...(pause ? [entry('gym_paused', gym.gym_id, 'Paused: receipt not received after the stop date')] : []),
  )
}

// "Give it back": the gym gets its one grace week again (reason needed).
export async function resetGrace(gymId: string, reason: string) {
  const text = reason.trim()
  if (!text || text.length > 300) throw friendly('reason_required')
  if (LIVE) {
    await save('admin_reset_grace', { p_gym_id: gymId, p_reason: text }, ['gym', 'admin'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym?.grace_used_for) throw friendly('grace_not_used')
  commit({ gyms: changeGym(gymId, { grace_used_for: null }) },
    entry('grace_given_back', gymId, `Grace week given back: ${text}`))
}

// "Give more time": a later stop date, at most 30 days from today.
export async function giveMoreTime(gymId: string, stopDate: string, reason: string) {
  const text = reason.trim()
  if (!text || text.length > 300) throw friendly('reason_required')
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) throw friendly('gym_not_found')
  const due = billDue(gym)
  if (!due) throw friendly('no_due_date')
  const today = todayInManila()
  const current = stopDateOf(gym)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stopDate) || stopDate <= today || stopDate > addDays(today, 30)
      || (current !== null && stopDate <= current)) throw friendly('bad_stop_date')
  if (LIVE) {
    await save('admin_give_more_time', { p_gym_id: gymId, p_stop_date: stopDate, p_reason: text }, ['gym', 'admin'])
    return
  }
  const wasPaused = gym.status === 'suspended'
  commit(
    {
      gyms: changeGym(gymId, {
        stop_override: stopDate,
        stop_override_for: due,
        ...(wasPaused
          ? {
              status: gym.next_due_date ? 'active' : 'trial',
              paused_on: null,
              paused_days_owed:
                (gym.paused_days_owed ?? 0) + (gym.paused_on ? Math.max(0, -daysLeft(gym.paused_on, today)) + 1 : 0),
            }
          : {}),
      }),
    },
    entry('more_time_given', gymId,
      `Stop date moved to ${formatDate(stopDate)}: ${text}${wasPaused ? ' (pause ended)' : ''}`),
  )
}

// "Free until" for a trial gym (null = no end date).
export async function setFreeUntil(gymId: string, freeUntil: string | null) {
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) throw friendly('gym_not_found')
  if (gym.next_due_date) throw friendly('not_trial')
  const today = todayInManila()
  if (freeUntil !== null && (freeUntil < today || freeUntil > addDays(today, 365))) throw friendly('bad_date')
  if (LIVE) {
    await save('admin_set_free_until', { p_gym_id: gymId, p_free_until: freeUntil }, ['gym', 'admin'])
    return
  }
  commit({ gyms: changeGym(gymId, { trial_ends_on: freeUntil }) },
    entry('free_until_set', gymId, freeUntil ? `Free until ${formatDate(freeUntil)}` : 'Free trial without end date'))
}

// The two switches in Admin > Settings (null = leave as it is).
export async function setBillingSwitches(autoPause: boolean | null, emailOwners: boolean | null) {
  if (LIVE) {
    await save('admin_set_billing_switches', { p_auto_pause: autoPause, p_email_owners: emailOwners }, ['admin'])
    return
  }
  const old = db.notifySetting
  const entries: AuditEntry[] = []
  if (autoPause !== null && autoPause !== !!old.auto_pause)
    entries.push(entry('auto_pause_changed', null, `Pause automatically: ${autoPause ? 'on' : 'off'}`))
  if (emailOwners !== null && emailOwners !== !!old.email_owners)
    entries.push(entry('email_owners_changed', null, `Email owners: ${emailOwners ? 'on' : 'off'}`))
  commit(
    {
      notifySetting: {
        ...old,
        auto_pause: autoPause ?? old.auto_pause ?? false,
        email_owners: emailOwners ?? old.email_owners ?? false,
      },
    },
    ...entries,
  )
}

export async function sendOwnerTestEmail(email: string) {
  if (!email.trim() || emailError(email)) throw friendly('email_invalid')
  if (LIVE) {
    await save('admin_send_owner_test_email', { p_email: email.trim().toLowerCase() }, ['admin'])
    return
  }
  commit({}, entry('owner_test_email', null, 'Owner test email sent'))
}

export interface PausePreview {
  gym_id: string
  gym_name: string
  due_date: string
  stop_date: string
  run_day: string
}

// Gyms that would be paused at the next 8:00 AM run (also while the switch
// is off). LIVE: the database works it out with the same rules as the job.
export function useBillingPreview(): { data: PausePreview[]; isLoading: boolean; error: string | null } {
  const data = useAll()
  const [fetched, setFetched] = useState<{ rows: PausePreview[]; error: string | null } | null>(null)
  const now = useNow(60_000)
  const sample = useMemo(() => {
    if (LIVE) return []
    const today = todayInManila()
    const runDay = new Date(now + 8 * 3_600_000).getUTCHours() < 8 ? today : addDays(today, 1)
    return data.gyms
      .filter((g) => {
        const lost = data.gymLosses.some((l) => l.gym_id === g.gym_id)
        const stop = stopDateOf(g)
        const waiting = data.gymReceipts.some((r) => r.gym_id === g.gym_id && r.status === 'pending')
        return g.status !== 'suspended' && !pauseExempt(g, lost) && stop !== null && runDay >= stop
          && (!waiting || runDay >= addDays(stop, 3))
      })
      .map((g) => ({ gym_id: g.gym_id, gym_name: g.gym_name, due_date: billDue(g)!, stop_date: stopDateOf(g)!, run_day: runDay }))
  }, [data, now])
  useEffect(() => {
    if (!LIVE) return
    let stale = false
    call<PausePreview[]>('admin_billing_preview', {})
      .then((rows) => !stale && setFetched({ rows: rows ?? [], error: null }))
      .catch((problem) => !stale && setFetched({ rows: [], error: messageFor(problem) }))
    return () => {
      stale = true
    }
  }, [data.saveCount])
  if (!LIVE) return { data: sample, isLoading: false, error: null }
  return { data: fetched?.rows ?? [], isLoading: fetched === null, error: fetched?.error ?? null }
}

// ---------- Emails to the admin (#39) ----------

export function useEmailNotifications() {
  const data = useAll()
  return { setting: data.notifySetting, log: data.emailLog }
}

// Where new tickets and messages are emailed. Empty = no emails.
export async function setNotifyEmail(email: string, paused: boolean) {
  if (emailError(email)) throw friendly('email_invalid')
  const clean = email.trim().toLowerCase()
  if (LIVE) {
    await save('admin_set_notify_email', { p_email: clean, p_paused: paused }, ['admin'])
    return
  }
  commit(
    { notifySetting: { notify_email: clean, notify_paused: paused } },
    entry(
      'notify_email_changed',
      null,
      `${clean ? `Email notifications to ${clean}` : 'Email notifications off'}${paused ? ' (paused)' : ''}`,
    ),
  )
}

export async function sendTestEmail() {
  if (LIVE) {
    await save('admin_send_test_email', undefined, ['admin'])
    return
  }
  sampleTestEmail()
}

// How gyms reach FitTap: number, email and social pages, all optional.
export async function setContactDetails(details: PlatformContact) {
  const phone = details.contact_phone.replace(/\D/g, '')
  if (phone && !/^09\d{9}$/.test(phone)) throw friendly('bad_phone')
  if (emailError(details.contact_email)) throw friendly('email_invalid')
  if (SOCIALS.some((s) => linkError(s.key, details[s.key]))) throw friendly('bad_link')
  const clean: PlatformContact = {
    contact_phone: phone,
    contact_email: details.contact_email.trim().toLowerCase(),
    facebook_url: normalizeLink(details.facebook_url),
    instagram_url: normalizeLink(details.instagram_url),
    tiktok_url: normalizeLink(details.tiktok_url),
  }
  if (LIVE) {
    await save('admin_set_contact_details', {
      p_phone: clean.contact_phone,
      p_email: clean.contact_email,
      p_facebook: clean.facebook_url,
      p_instagram: clean.instagram_url,
      p_tiktok: clean.tiktok_url,
    }, ['gym'])
    return
  }
  commit(
    { platformSettings: { ...db.platformSettings, ...clean } },
    entry('contact_details_changed', null, 'Contact details for gyms'),
  )
}

// "Access ending soon" (decided 2026-12-22): the gym's owners get a bell
// notice and a dashboard banner. At most one per gym per Manila day. Email to
// owners waits for a verified domain (M9); phone notifications follow the
// bell once send-push is set up (M6).
export async function sendAccessNotice(gymId: string) {
  if (LIVE) {
    await save('admin_send_access_notice', { p_gym_id: gymId }, ['notices'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) throw friendly('gym_not_found')
  if (gym.is_test) throw friendly('test_gym')
  if (!gym.next_due_date) throw friendly('no_end_date')
  const owners = db.appUsers.filter((u) => u.gym_id === gymId && u.role === 'owner' && u.is_active)
  if (owners.length === 0) throw friendly('no_owner')
  const today = todayInManila()
  if (db.accessNotices.some((n) => n.gym_id === gymId && n.sent_day === today)) throw friendly('notice_sent_today')

  const days = daysLeft(gym.next_due_date, today)
  const end = formatDate(gym.next_due_date)
  const s = db.platformSettings
  const pay = [
    s.gcash_number && `GCash ${formatPhoneInput(s.gcash_number)}${s.gcash_name ? ` (${s.gcash_name})` : ''}`,
    s.maya_number && `Maya ${formatPhoneInput(s.maya_number)}${s.maya_name ? ` (${s.maya_name})` : ''}`,
  ].filter(Boolean).join(' or ')
  const contact = [s.contact_phone && formatPhoneInput(s.contact_phone), s.contact_email].filter(Boolean).join(' or ')
  const price = cyclePrice(gym)
  const title =
    days < 0 ? 'Your FitTap access has ended' : days === 0 ? 'Your FitTap access ends today' : 'Your FitTap access ends soon'
  const body =
    `${gym.gym_name}: FitTap access ${days < 0 ? 'ended on' : 'ends on'} ${end} (${daysLeftText(days)}). ` +
    `To keep using FitTap, pay${price > 0 ? ` ${formatPeso(price)}` : ''}${pay ? ` by ${pay}` : ' FitTap'}, ` +
    `then send the reference number in Support > Chat.${contact ? ` Questions: ${contact}.` : ''}`
  const sentAt = new Date().toISOString()
  const notice: GymAccessNotice = {
    notice_id: newId(),
    gym_id: gymId,
    end_date: gym.next_due_date,
    days_left: days,
    title,
    body,
    sent_day: today,
    sent_by: currentUserId(),
    sent_at: sentAt,
  }
  commit(
    {
      accessNotices: [notice, ...db.accessNotices],
      // Sample mode has one bell for every role: the owners' notice is added to it.
      notifications: [
        ...owners.map((o) => ({
          notification_id: newId(),
          user_id: o.user_id,
          kind: 'access_ending',
          title,
          body,
          link: '/',
          created_at: sentAt,
          read_at: null,
        })),
        ...db.notifications,
      ],
    },
    entry('access_notice_sent', gymId, `Access ends ${end} (${daysLeftText(days)})`),
  )
}

// "Mark gym as lost": the date they stopped and why (admin only, #42).
// Changes nothing else; the gym only leaves expected and overdue income.
export async function markGymLost(gymId: string, leftOn: string, reason: string) {
  const text = reason.trim()
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) throw friendly('gym_not_found')
  if (!leftOn || leftOn > todayInManila() || leftOn < dayOf(gym.created_at)) throw friendly('bad_day')
  if (!text) throw friendly('reason_required')
  if (text.length > 300) throw friendly('reason_too_long')
  if (LIVE) {
    await save('admin_mark_gym_lost', { p_gym_id: gymId, p_left_on: leftOn, p_reason: text }, ['admin'])
    return
  }
  const loss: GymLoss = {
    gym_id: gymId,
    left_on: leftOn,
    reason: text,
    marked_by: currentUserId(),
    marked_at: new Date().toISOString(),
  }
  commit(
    { gymLosses: [loss, ...db.gymLosses.filter((l) => l.gym_id !== gymId)] },
    entry('gym_marked_lost', gymId, `Left on ${formatDate(leftOn)}: ${text}`),
  )
}

export async function unmarkGymLost(gymId: string) {
  if (LIVE) {
    await save('admin_unmark_gym_lost', { p_gym_id: gymId }, ['admin'])
    return
  }
  if (!db.gymLosses.some((l) => l.gym_id === gymId)) throw friendly('not_lost')
  commit(
    { gymLosses: db.gymLosses.filter((l) => l.gym_id !== gymId) },
    entry('gym_lost_undone', gymId, 'Back as a customer'),
  )
}

// Test gym on or off: a test gym counts nowhere (income, counts, alerts,
// notices). Admin only, in the audit log.
export async function setGymTest(gymId: string, isTest: boolean) {
  if (LIVE) {
    await save('admin_set_gym_test', { p_gym_id: gymId, p_is_test: isTest }, ['gym', 'admin'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) throw friendly('gym_not_found')
  if (Boolean(gym.is_test) === isTest) throw friendly('no_change')
  commit(
    { gyms: changeGym(gymId, { is_test: isTest }) },
    entry(
      isTest ? 'gym_marked_test' : 'gym_test_undone',
      gymId,
      isTest ? 'Marked as a test gym (counts nowhere)' : 'Counts as a real gym again',
    ),
  )
}

export async function suspendGym(gymId: string) {
  if (LIVE) {
    await save('admin_suspend_gym', { p_gym_id: gymId }, ['gym'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym || gym.status === 'suspended' || subscriptionState(gym) !== 'overdue') throw friendly('not_overdue')
  commit(
    { gyms: changeGym(gymId, { status: 'suspended', paused_on: todayInManila() }) },
    entry('gym_suspended', gymId, 'Suspended'),
  )
}

export async function reactivateGym(gymId: string) {
  if (LIVE) {
    await save('admin_reactivate_gym', { p_gym_id: gymId }, ['gym'])
    return
  }
  const gym = db.gyms.find((g) => g.gym_id === gymId)
  if (!gym) return
  commit(
    {
      gyms: changeGym(gymId, {
        status: gym.next_due_date ? 'active' : 'trial',
        paused_on: null,
        paused_days_owed:
          (gym.paused_days_owed ?? 0) +
          (gym.paused_on ? Math.max(0, -daysLeft(gym.paused_on, todayInManila())) + 1 : 0),
      }),
    },
    entry('gym_reactivated', gymId, 'Reactivated'),
  )
}

// ---------- Owners ----------

export function useOwners(): Query<(AppUser & { gymName: string })[]> {
  const data = useAll()
  const owners = useMemo(
    () =>
      data.appUsers
        .filter((u) => u.role === 'owner')
        .map((u) => ({
          ...u,
          gymName: data.gyms.find((g) => g.gym_id === u.gym_id)?.gym_name ?? 'No gym',
        }))
        .sort((a, b) => a.gymName.localeCompare(b.gymName)),
    [data],
  )
  return { data: owners, isLoading: false }
}

// ---------- Access requests (Google sign-ins waiting for approval) ----------

export interface AccessRequestView extends AccessRequest {
  deciderName: string | null
  gymName: string | null // the gym they were approved for
}

// Waiting requests first (oldest first), then the decided ones (newest first).
export function useAccessRequests(): Query<AccessRequestView[]> {
  const data = useAll()
  const list = useMemo(() => {
    const view = (r: AccessRequest): AccessRequestView => {
      const account = data.appUsers.find((u) => u.user_id === r.user_id)
      return {
        ...r,
        deciderName: data.appUsers.find((u) => u.user_id === r.decided_by)?.display_name ?? null,
        gymName: data.gyms.find((g) => g.gym_id === account?.gym_id)?.gym_name ?? null,
      }
    }
    const pending = data.accessRequests
      .filter((r) => r.status === 'pending')
      .sort((a, b) => a.requested_at.localeCompare(b.requested_at))
    const decided = data.accessRequests
      .filter((r) => r.status !== 'pending')
      .sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''))
    return [...pending, ...decided].map(view)
  }, [data])
  return { data: list, isLoading: false }
}

// Gives the person an account: owner or staff of one gym.
export async function approveAccess(
  userId: string,
  gymId: string,
  role: 'owner' | 'staff',
  name: string,
) {
  if (!LIVE) throw friendly('not_allowed') // sample data has no Google sign-ins
  await save('admin_approve_access', {
    p_user_id: userId,
    p_gym_id: gymId,
    p_role: role,
    p_name: name.trim(),
  }, ['people', 'gym'])
}

// Approves a new owner together with their own new gym (trial, monthly
// billing) and its fees. The fees can be changed later on the gym's page.
export async function approveOwnerWithNewGym(
  userId: string,
  gymName: string,
  city: string,
  ownerName: string,
  monthlyCentavos: number,
  setupCentavos: number,
  freeUntil: string | null,
) {
  if (!LIVE) throw friendly('not_allowed')
  const gymId = await call<string>('admin_add_gym', {
    p_name: gymName.trim(),
    p_city: city.trim(),
    p_monthly_centavos: monthlyCentavos,
    p_setup_centavos: setupCentavos,
    p_billing_cycle: 'monthly',
    p_discount_percent: DEFAULT_ANNUAL_DISCOUNT,
    p_free_until: freeUntil,
  })
  try {
    await save('admin_approve_access', {
      p_user_id: userId,
      p_gym_id: gymId,
      p_role: 'owner',
      p_name: ownerName.trim(),
    }, ['people', 'gym'])
  } catch (problem) {
    await loadAll() // show the new gym
    throw new FriendlyError(
      `${gymName.trim()} was added, but the approval failed: ${messageFor(problem)} Choose “A gym already in FitTap” and approve again.`,
    )
  }
}

export async function rejectAccess(userId: string) {
  if (!LIVE) throw friendly('not_allowed')
  await save('admin_reject_access', { p_user_id: userId }, ['people'])
}

// ---------- View as gym (read-only) ----------

// Every opening is written to the audit log before the gym is shown.
export async function startViewAs(gymId: string) {
  if (LIVE) {
    await call('admin_log_view_as', { p_gym_id: gymId })
    await switchGym(gymId) // empties the old gym's rows, then loads this one's
    return
  }
  commit({ viewGymId: gymId }, entry('view_as_started', gymId, 'Opened the gym read-only'))
}

export function stopViewAs() {
  if (!db.viewGymId) return
  if (LIVE) void switchGym(null).catch((e) => console.warn('FitTap: could not leave the gym', e))
  else update({ viewGymId: null })
}

// ---------- Scanners ----------

export interface AdminScanner {
  scanner: Scanner
  gymName: string | null // null = not at a gym
  online: boolean
}

export function useAdminScanners(): Query<AdminScanner[]> {
  const data = useAll()
  const now = useNow(10_000)
  const scanners = data.scanners
    .map((scanner) => ({
      scanner,
      gymName: data.gyms.find((g) => g.gym_id === scanner.gym_id)?.gym_name ?? null,
      online: isScannerOnline(scanner, now),
    }))
    .sort(
      (a, b) =>
        // Scanners that are not at a gym go last.
        Number(a.gymName === null) - Number(b.gymName === null) ||
        (a.gymName ?? '').localeCompare(b.gymName ?? '') ||
        a.scanner.scanner_name.localeCompare(b.scanner.scanner_name),
    )
  return { data: scanners, isLoading: false }
}

// MOCK ONLY. In the real system a server-side function must create the token,
// return it once and store only its SHA-256 hash. It must never be made in the
// browser.
function mockToken(scannerId: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  const token = `mock_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
  let hash = 0
  for (const c of token) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0
  update({
    scannerTokenHashes: { ...db.scannerTokenHashes, [scannerId]: `mockhash_${hash.toString(16)}` },
  })
  return token
}

// Returns the token so it can be shown once. It is not saved anywhere. In
// LIVE mode the database makes the token and stores only its SHA-256 hash.
// gymId null = in stock (no gym yet, not a default); move it later (C8).
export async function registerScanner(gymId: string | null, name: string): Promise<string> {
  if (LIVE) {
    const reply = await save<{ scanner_id: string; token: string }>('admin_register_scanner', {
      p_gym_id: gymId,
      p_name: name.trim(),
    }, ['scanners'])
    return reply.token
  }
  const scanner: Scanner = {
    scanner_id: newId(),
    gym_id: gymId,
    scanner_name: name.trim(),
    firmware_version: null,
    last_seen_at: null,
    status: 'active',
    hardware_status: gymId ? 'at_gym' : 'in_stock',
    // The gym's first usable scanner becomes its default.
    is_default: gymId !== null && !db.scanners.some((s) => s.gym_id === gymId && s.is_default),
  }
  commit(
    { scanners: [...db.scanners, scanner] },
    entry(
      'scanner_registered',
      gymId,
      `Registered scanner “${scanner.scanner_name}”${gymId ? '' : ' (in stock)'}`,
    ),
  )
  return mockToken(scanner.scanner_id)
}

export async function rotateToken(scannerId: string): Promise<string | null> {
  if (LIVE) return save<string>('admin_rotate_token', { p_scanner_id: scannerId }, ['scanners'])
  const scanner = db.scanners.find((s) => s.scanner_id === scannerId)
  if (!scanner || scanner.status !== 'active') return null
  const token = mockToken(scannerId) // replaces the old hash
  commit({}, entry('token_rotated', scanner.gym_id, `New token for “${scanner.scanner_name}”`))
  return token
}

export async function revokeScanner(scannerId: string) {
  if (LIVE) {
    await save('admin_revoke_scanner', { p_scanner_id: scannerId }, ['scanners'])
    return
  }
  const scanner = db.scanners.find((s) => s.scanner_id === scannerId)
  if (!scanner) return
  // If it was the default, another working scanner of the gym takes over.
  const next = scanner.is_default
    ? db.scanners.find(
        (s) =>
          s.scanner_id !== scannerId &&
          s.gym_id === scanner.gym_id &&
          s.status === 'active' &&
          s.hardware_status === 'at_gym',
      )
    : undefined
  const hashes = { ...db.scannerTokenHashes }
  delete hashes[scannerId]
  commit(
    {
      scannerTokenHashes: hashes,
      scanners: db.scanners.map((s) =>
        s.scanner_id === scannerId
          ? { ...s, status: 'disabled', is_default: false }
          : s.scanner_id === next?.scanner_id
            ? { ...s, is_default: true }
            : s,
      ),
    },
    entry(
      'scanner_revoked',
      scanner.gym_id,
      `Revoked “${scanner.scanner_name}”${next ? `; “${next.scanner_name}” is now the default` : ''}`,
    ),
  )
}

export interface MoveResult {
  gymId: string | null
  isDefault: boolean
}

// C8: move a working scanner to a gym, into stock or into repair. The token and
// the scanner ID stay the same. Same rules as admin_move_scanner (migration
// 20261224000000): defaults, the new gym's Wi-Fi list number, old Wi-Fi names
// and last report cleared, a waiting card link cancelled.
export async function moveScanner(
  scannerId: string,
  gymId: string | null,
  hardwareStatus: HardwareStatus,
): Promise<MoveResult> {
  if (LIVE) {
    const reply = await save<{ gym_id: string | null; is_default: boolean }>(
      'admin_move_scanner',
      { p_scanner_id: scannerId, p_gym_id: gymId, p_hardware_status: hardwareStatus },
      ['scanners'],
    )
    return { gymId: reply.gym_id, isDefault: reply.is_default }
  }
  const scanner = db.scanners.find((s) => s.scanner_id === scannerId && s.status === 'active')
  if (!scanner) throw new FriendlyError(messageFor('scanner_not_found'))
  const newGym = hardwareStatus === 'at_gym' ? gymId : null
  if (hardwareStatus === 'at_gym' && !newGym) throw new FriendlyError(messageFor('gym_required'))
  const gym = newGym ? db.gyms.find((g) => g.gym_id === newGym) : undefined
  if (newGym && !gym) throw new FriendlyError(messageFor('gym_not_found'))
  if (scanner.gym_id === newGym && scanner.hardware_status === hardwareStatus) {
    throw new FriendlyError(messageFor('scanner_already_there'))
  }
  const oldGym = scanner.gym_id
  const place = (id: string | null, status: HardwareStatus) =>
    id
      ? (db.gyms.find((g) => g.gym_id === id)?.gym_name ?? 'a gym')
      : status === 'in_repair'
        ? 'repair'
        : 'stock'
  const from = place(oldGym, scanner.hardware_status)
  const to = place(newGym, hardwareStatus)
  // The scanner may hold the old gym's newest Wi-Fi list without having
  // reported it yet: count it as having that number (null if neither is known).
  const known = [
    scanner.wifi_version_applied,
    oldGym ? db.gyms.find((g) => g.gym_id === oldGym)?.wifi_version : undefined,
  ].filter((v): v is number => typeof v === 'number')
  const applied = known.length ? Math.max(...known) : null

  const others = db.scanners.filter((s) => s.scanner_id !== scannerId)
  // The old gym's next working scanner takes over as its default.
  const nextOld =
    scanner.is_default && oldGym
      ? others.find(
          (s) => s.gym_id === oldGym && s.status === 'active' && s.hardware_status === 'at_gym',
        )
      : undefined
  // In the new gym it is the default only if the gym has none.
  const isDefault = newGym !== null && !others.some((s) => s.gym_id === newGym && s.is_default)

  commit(
    {
      scanners: db.scanners.map((s) =>
        s.scanner_id === scannerId
          ? {
              ...s,
              gym_id: newGym,
              hardware_status: hardwareStatus,
              is_default: isDefault,
              last_seen_at: null,
              wifi_ssid: null,
              wifi_rssi: null,
              local_ssid: null,
              forget_local: false,
              wifi_version_applied: applied,
            }
          : s.scanner_id === nextOld?.scanner_id
            ? { ...s, is_default: true }
            : s,
      ),
      // The scanner fetches the new gym's Wi-Fi list (its number goes up).
      gyms: gym
        ? db.gyms.map((g) =>
            g.gym_id === newGym
              ? {
                  ...g,
                  wifi_version: Math.max(g.wifi_version ?? 0, applied ?? 0) + 1,
                }
              : g,
          )
        : db.gyms,
      linkRequests: db.linkRequests.map((r) =>
        r.scanner_id === scannerId && r.status === 'pending' ? { ...r, status: 'cancelled' } : r,
      ),
    },
    // One entry per gym involved (both gyms see it); stock to repair has none.
    ...(oldGym || newGym ? [...new Set([oldGym, newGym])].filter(Boolean) : [null]).map((id) =>
      entry('scanner_moved', id, `Moved “${scanner.scanner_name}” from ${from} to ${to}`),
    ),
  )
  return { gymId: newGym, isDefault }
}

export async function setGymDefaultScanner(scannerId: string) {
  if (LIVE) {
    await save('admin_set_default_scanner', { p_scanner_id: scannerId }, ['scanners'])
    return
  }
  const scanner = db.scanners.find((s) => s.scanner_id === scannerId)
  if (!scanner?.gym_id) return
  await setDefaultScanner(scannerId)
  commit(
    {},
    entry('default_scanner_set', scanner.gym_id, `“${scanner.scanner_name}” is the default`),
  )
}

// ---------- Card orders ----------

// ---------- Support tickets (#38) ----------

export interface AdminTicketRow extends SupportTicket {
  gymName: string
  overTarget: boolean // the severity's response target has passed (open tickets)
}

// All gyms' tickets: open first, then by severity, then oldest first.
export function useAdminTickets(): AdminTicketRow[] {
  const data = useAll()
  const now = useNow(60_000)
  return useMemo(
    () =>
      data.tickets
        .map((t) => ({
          ...t,
          gymName: data.gyms.find((g) => g.gym_id === t.gym_id)?.gym_name ?? 'Unknown gym',
          overTarget: isOpenStatus(t.status) && now > targetAt(t.created_at, t.severity),
        }))
        .sort(
          (a, b) =>
            Number(isOpenStatus(b.status)) - Number(isOpenStatus(a.status)) ||
            SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
            a.created_at.localeCompare(b.created_at),
        ),
    [data.tickets, data.gyms, now],
  )
}

export function useAdminTicket(ticketId: string | undefined) {
  const data = useAll()
  return useMemo(() => {
    const t = data.tickets.find((x) => x.ticket_id === ticketId)
    if (!t) return null
    const name = (id: string | null, role: string) => {
      if (!id) return role === 'system' ? 'FitTap (automatic)' : 'FitTap'
      const u = data.appUsers.find((x) => x.user_id === id)
      return u ? `${u.display_name}${u.role === 'platform_admin' ? ' (FitTap)' : ` (${u.role})`}` : 'Someone'
    }
    const gym = data.gyms.find((g) => g.gym_id === t.gym_id)
    const owner = data.appUsers.find((u) => u.gym_id === t.gym_id && u.role === 'owner')
    return {
      ticket: t,
      gymName: gym?.gym_name ?? 'Unknown gym',
      ownerName: owner?.display_name ?? null,
      createdByName: name(t.created_by, t.created_by ? 'gym' : 'system'),
      events: data.ticketEvents
        .filter((e) => e.ticket_id === ticketId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((e) => ({ ...e, actorName: name(e.actor_id, e.actor_role) })),
    }
  }, [data, ticketId])
}

function adminTicketEvent(ticket: SupportTicket, kind: TicketEvent['kind'], fields: Partial<TicketEvent> = {}): TicketEvent {
  return {
    event_id: newId(),
    ticket_id: ticket.ticket_id,
    gym_id: ticket.gym_id,
    actor_id: currentUserId(),
    actor_role: 'admin',
    kind,
    from_value: null,
    to_value: null,
    body: '',
    attachment_paths: [],
    created_at: new Date().toISOString(),
    ...fields,
  }
}

function sampleTicket(ticketId: string): SupportTicket {
  const t = db.tickets.find((x) => x.ticket_id === ticketId)
  if (!t) throw friendly('ticket_not_found')
  return t
}

function changeTicket(ticketId: string, changes: Partial<SupportTicket>, events: TicketEvent[], log?: AuditEntry) {
  commit(
    {
      tickets: db.tickets.map((t) =>
        t.ticket_id === ticketId ? { ...t, ...changes, updated_at: new Date().toISOString() } : t,
      ),
      ticketEvents: [...db.ticketEvents, ...events],
    },
    ...(log ? [log] : []),
  )
}

export async function adminCommentTicket(ticketId: string, body: string, photos: string[]) {
  if (!body.trim() && photos.length === 0) throw friendly('bad_text')
  if (body.trim().length > MAX_TEXT) throw friendly('bad_text')
  if (photos.length > MAX_PHOTOS) throw friendly('too_many_photos')
  if (LIVE) {
    const gymId = db.tickets.find((t) => t.ticket_id === ticketId)?.gym_id ?? ''
    const paths = await Promise.all(photos.map((p) => uploadPicture('support-attachments', gymId, p)))
    await save('admin_comment_ticket', { p_ticket_id: ticketId, p_body: body.trim(), p_attachment_paths: paths }, ['support'])
    return
  }
  const t = sampleTicket(ticketId)
  changeTicket(ticketId, {}, [
    adminTicketEvent(t, 'comment', { body: body.trim(), attachment_paths: photos.map(() => 'sample'), attachment_urls: photos }),
  ])
}

// Any status, including reopening a closed ticket.
export async function adminSetTicketStatus(ticketId: string, status: TicketStatus, note = '') {
  if (LIVE) {
    await save('admin_set_ticket_status', { p_ticket_id: ticketId, p_status: status, p_note: note.trim() }, ['support'])
    return
  }
  const t = sampleTicket(ticketId)
  if (t.status === status) return
  changeTicket(
    ticketId,
    { status, closed_at: status === 'closed' ? new Date().toISOString() : null },
    [adminTicketEvent(t, 'status', { from_value: t.status, to_value: status, body: note.trim() })],
    entry('ticket_status_changed', t.gym_id, `#${t.ticket_number} ${t.status} -> ${status}`),
  )
}

export async function adminSetTicketSeverity(ticketId: string, severity: TicketSeverity) {
  if (LIVE) {
    await save('admin_set_ticket_severity', { p_ticket_id: ticketId, p_severity: severity }, ['support'])
    return
  }
  const t = sampleTicket(ticketId)
  if (t.severity === severity) return
  changeTicket(ticketId, { severity }, [adminTicketEvent(t, 'severity', { from_value: t.severity, to_value: severity })])
}

export async function adminMarkSpareSent(ticketId: string, note: string) {
  if (LIVE) {
    await save('admin_mark_spare_sent', { p_ticket_id: ticketId, p_note: note.trim() }, ['support', 'scanners'])
    return
  }
  const t = sampleTicket(ticketId)
  changeTicket(
    ticketId,
    { spare_sent_at: new Date().toISOString(), status: t.status === 'open' ? 'in_progress' : t.status },
    [adminTicketEvent(t, 'spare_sent', { body: note.trim() })],
    entry('spare_scanner_sent', t.gym_id, `#${t.ticket_number}${note.trim() ? `: ${note.trim()}` : ''}`),
  )
}

export function useAdminBatches(): Query<(BatchCounts & { gymName: string })[]> {
  const data = useAll()
  const batches = useMemo(
    () =>
      [...data.cardBatches]
        .sort((a, b) => b.ordered_at.localeCompare(a.ordered_at))
        .map((batch) => ({
          ...countBatch(batch, data.cards),
          gymName: data.gyms.find((g) => g.gym_id === batch.gym_id)?.gym_name ?? '',
        })),
    [data],
  )
  return { data: batches, isLoading: false }
}

// UIDs registered anywhere, and the printed numbers this gym already uses.
export function useUsedCards(gymId: string): { uids: Set<string>; numbers: Set<string> } {
  const cards = useAll().cards
  return {
    uids: new Set(cards.map((c) => c.card_uid)),
    numbers: new Set(
      cards.filter((c) => c.gym_id === gymId).flatMap((c) => c.card_number ?? []),
    ),
  }
}

// Sends the gym a price for the cards they asked for.
export async function quoteCardOrder(batchId: string, priceCentavos: number, note: string) {
  if (LIVE) {
    await save('admin_quote_card_order', {
      p_batch_id: batchId,
      p_price_centavos: priceCentavos,
      p_note: note.trim(),
    }, ['cards'])
    return
  }
  const batch = db.cardBatches.find((b) => b.batch_id === batchId)
  if (!batch) return
  update({
    cardBatches: db.cardBatches.map((b) =>
      b.batch_id === batchId
        ? { ...b, status: 'quoted', price_centavos: priceCentavos, quote_note: note.trim() }
        : b,
    ),
    cardBatchEvents: [
      ...db.cardBatchEvents,
      {
        event_id: newId(),
        batch_id: batchId,
        gym_id: batch.gym_id,
        status: 'quoted',
        note: formatPeso(priceCentavos),
        actor: currentUserId(),
        created_at: new Date().toISOString(),
      },
    ],
  })
}

export async function setBatchStatus(batchId: string, status: CardBatchStatus) {
  if (LIVE) {
    await save('admin_set_batch_status', { p_batch_id: batchId, p_status: status }, ['cards'])
    return
  }
  const batch = db.cardBatches.find((b) => b.batch_id === batchId)
  if (!batch || batch.status === status) return
  commit(
    {
      cardBatches: db.cardBatches.map((b) => (b.batch_id === batchId ? { ...b, status } : b)),
      cardBatchEvents: [
        ...db.cardBatchEvents,
        {
          event_id: newId(),
          batch_id: batchId,
          gym_id: batch.gym_id,
          status,
          note: '',
          actor: currentUserId(),
          created_at: new Date().toISOString(),
        },
      ],
    },
    entry(
      'batch_status_changed',
      batch.gym_id,
      `Order of ${batch.quantity} cards: ${batch.status} → ${status}`,
    ),
  )
}

// Saves cards as stock for a gym, into an existing order or a new one.
export async function registerBatch(gymId: string, batchId: string | null, cards: NewCard[]) {
  if (LIVE) {
    await save('admin_register_batch', {
      p_gym_id: gymId,
      p_batch_id: batchId,
      p_cards: cards.map((c) => ({ uid: c.uid, number: c.number })),
    }, ['cards'])
    return
  }
  const batch: CardBatch | null = batchId
    ? null
    : {
        batch_id: newId(),
        gym_id: gymId,
        quantity: cards.length,
        chip_type: 'NTAG215',
        design_url: null,
        price_centavos: 0,
        status: 'received',
        ordered_at: new Date().toISOString(),
        ...NO_ORDER_DETAILS,
      }
  const target = batchId ?? batch!.batch_id
  commit(
    {
      cardBatches: batch ? [...db.cardBatches, batch] : db.cardBatches,
      cards: [
        ...db.cards,
        ...cards.map((c) => ({
          card_id: newId(),
          gym_id: gymId,
          member_id: null,
          batch_id: target,
          card_uid: c.uid,
          card_number: c.number,
          status: 'stock' as const,
          assigned_at: null,
        })),
      ],
    },
    entry('batch_registered', gymId, `${cards.length} cards saved as stock`),
  )
}

// ---------- Audit log ----------

// The newest 50 actions, "Show more" adds 50. LIVE: fetched from the database.
export function useAuditLog(): PagedLog<AuditEntry & { actor: string; gymName: string }> {
  const data = useAll()
  const [pages, setPages] = useState(1)
  const [fetched, setFetched] = useState<AuditEntry[] | null>(null)

  useEffect(() => {
    if (!LIVE) return
    let active = true
    loadLogPage<AuditEntry>('audit_log', null, 0, pages * LOG_PAGE + 1)
      .then((rows) => active && setFetched(rows))
      .catch((problem) => console.warn('FitTap: audit log not loaded', problem))
    return () => {
      active = false
    }
  }, [pages, data.saveCount])

  const source = LIVE ? (fetched ?? []) : data.auditLog
  const log = useMemo(
    () =>
      [...source]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((e) => ({
          ...e,
          actor:
            data.appUsers.find((u) => u.user_id === e.actor_user_id)?.display_name ?? 'Unknown',
          gymName: data.gyms.find((g) => g.gym_id === e.gym_id)?.gym_name ?? '—',
        })),
    [data, source],
  )
  const limit = pages * LOG_PAGE
  return {
    data: log.slice(0, limit),
    isLoading: LIVE && fetched === null,
    hasMore: log.length > limit,
    showMore: () => setPages((p) => p + 1),
  }
}
