// The in-memory copy of the data behind data.ts and adminData.ts. Screens
// never import this file.
//
// LIVE mode (src/lib/supabase.ts): it starts empty and is filled from Supabase
// after login (src/lib/live.ts), then refreshed after every save and every few
// seconds. Sample mode: it starts with the mock data and resets on reload.

import { useSyncExternalStore } from 'react'
import * as mock from '../mock'
import type { CashClosing } from './cash'
import type {
  GymStat,
  Gym,
  GymReceipt,
  GymAccessNotice,
  GymLoss,
  AccessRequest,
  AppNotification,
  CardBatchEvent,
  EmailLogRow,
  GymAuditEntry,
  GymWifiNetwork,
  NotifySetting,
  PlatformSettings,
  RenewalReminder,
  SupportTicket,
  TicketEvent,
  StaffInvite,
  SupportConversation,
  SupportMessage,
} from '../types'
import { mockId } from '../mock/helpers'
import { anonymizeMembers } from './anonymize'
import { WALK_IN_DEFAULT_CENTAVOS } from './constants'
import { retentionDue, type PrivacyContact } from './privacy'
import { LIVE } from './supabase'

export type QrMethod = 'gcash' | 'maya'

export interface GymSettings {
  walkInCentavos: number // default price on the Walk-in form
  qrCodes: Record<QrMethod, string | null> // the owner's payment QR pictures
  privacyContact: PrivacyContact | null // null = use the owner's name and email
}

export const DEFAULT_SETTINGS: GymSettings = {
  walkInCentavos: WALK_IN_DEFAULT_CENTAVOS,
  qrCodes: { gcash: null, maya: null },
  privacyContact: null,
}

// Development only: remember which role you are testing across reloads.
const ROLE_KEY = 'fittap-dev-user'

function startingUser(): string {
  if (LIVE) return '' // set after login
  if (!import.meta.env.DEV) return mock.OWNER_ID
  try {
    return sessionStorage.getItem(ROLE_KEY) ?? mock.OWNER_ID
  } catch {
    return mock.OWNER_ID
  }
}

const { platform } = mock

// Development only: play a late payment in sample data. sessionStorage
// 'fittap-dev-due-days' = the sample gym's due date in days from today
// (e.g. -3), 'fittap-dev-grace-used' = '1' for a gym whose grace is used.
function sampleGym(): Gym {
  if (LIVE || !import.meta.env.DEV) return mock.gym
  try {
    const days = sessionStorage.getItem('fittap-dev-due-days')
    if (days === null) return mock.gym
    const due = new Date(Date.now() + 8 * 3_600_000 + Number(days) * 86_400_000).toISOString().slice(0, 10)
    return {
      ...mock.gym,
      next_due_date: due,
      grace_used_for: sessionStorage.getItem('fittap-dev-grace-used') === '1' ? '2026-01-01' : null,
    }
  } catch {
    return mock.gym
  }
}

// Sample mode: a few notifications so the bell has something to show.
function sampleNotifications(): AppNotification[] {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
  const note = (n: number, kind: string, title: string, body: string, link: string, minutes: number, read = false) => ({
    notification_id: mockId(970_000 + n),
    user_id: startingUser(),
    kind,
    title,
    body,
    link,
    created_at: ago(minutes),
    read_at: read ? ago(minutes - 1) : null,
  })
  return [
    note(1, 'memberships_expiring', '3 memberships end this week', 'Remind them to renew before their last day.', '/members?filter=expiring', 20),
    note(2, 'staff_joined', 'New staff member', 'Maria can now use FitTap at your gym.', '/staff', 300),
    note(3, 'payment_due', 'Your FitTap payment is due soon', 'Due on Dec 15. Thank you!', '/', 1500, true),
  ]
}

// Where the login stands (LIVE mode). Sample mode is always 'ready'.
//   loading     checking the saved login, or loading data after it
//   signed_out  no login: show the login page
//   no_account  logged in, but no active FitTap account for this email
//   error       the data could not be loaded
//   ready       logged in and the data is loaded
export type SessionState = 'loading' | 'signed_out' | 'no_account' | 'error' | 'ready'

// Why a login has no account (session 'no_account'):
//   pending   signed in with Google, waiting for the platform admin
//   rejected  the admin declined the request
//   disabled  the account exists but was turned off
export type NoAccountReason = 'pending' | 'rejected' | 'disabled'

const sampleDb = {
  session: 'ready' as SessionState,
  noAccountReason: null as NoAccountReason | null,
  currentUserId: startingUser(),
  viewGymId: null as string | null, // set while the admin uses "View as gym"
  // LIVE: the gym whose rows (members, check-ins, ...) are loaded; screens
  // wait while it differs from the open gym. Sample mode has every gym.
  loadedGymId: null as string | null,
  // Goes up after every save, so screens that fetch from the database
  // (reports, history, activity) fetch again.
  saveCount: 0,
  // Numbers per gym counted in the database (admin Overview, gym list,
  // "First check-in"). LIVE only; sample mode counts the store.
  gymStats: [] as GymStat[],
  gyms: [sampleGym(), ...platform.gyms],
  settingsByGym: {} as Record<string, GymSettings>,
  appUsers: [...mock.appUsers, ...platform.users],
  members: [...mock.members, ...platform.members],
  memberships: [...mock.memberships, ...platform.memberships],
  payments: [...mock.payments, ...platform.payments],
  cards: mock.nfcCards,
  checkins: [...mock.checkins, ...mock.pastCheckins, ...platform.checkins],
  linkRequests: mock.linkRequests,
  walkIns: [...mock.walkIns, ...mock.pastWalkIns],
  plans: [...mock.plans, ...platform.plans],
  scanners: [...mock.scanners, ...platform.scanners],
  cardBatches: [...mock.cardBatches, ...platform.cardBatches],
  gymPayments: platform.gymPayments,
  // Receipts owners sent for FitTap's fee (owner and admin only).
  gymReceipts: [] as GymReceipt[],
  auditLog: platform.auditLog,
  gymAuditLog: [] as GymAuditEntry[],
  // Mock only: the real hashes live on the server and never reach the browser.
  scannerTokenHashes: {} as Record<string, string>,
  // Google sign-ins waiting for approval (LIVE only; the admin sees all).
  accessRequests: [] as AccessRequest[],
  // Staff the owner added who have not signed in yet.
  staffInvites: [] as StaffInvite[],
  // The signed-in person's own notifications, newest first.
  notifications: sampleNotifications(),
  renewalReminders: [] as RenewalReminder[],
  // "Access ending soon" notices from the platform admin.
  accessNotices: [] as GymAccessNotice[],
  // Daily cash closings (#41). Sample: yesterday was closed 50 pesos short.
  cashClosings: mock.cashClosings as CashClosing[],
  // Gyms that stopped using FitTap (#42, admin only).
  gymLosses: platform.gymLosses as GymLoss[],
  cardBatchEvents: [] as CardBatchEvent[],
  // Scanner Wi-Fi networks of the gym(s) the user may see (#35).
  wifiNetworks: mock.wifiNetworks as GymWifiNetwork[],
  // Support tickets and their timelines (#38).
  tickets: mock.tickets as SupportTicket[],
  ticketEvents: mock.ticketEvents as TicketEvent[],
  // The support chat (#37).
  conversations: mock.conversations as SupportConversation[],
  supportMessages: mock.supportMessages as SupportMessage[],
  // Emails to the platform admin (#39): settings and the newest log rows.
  notifySetting: {
    notify_email: 'admin@fittap.example',
    notify_paused: false,
    auto_pause: false,
    email_owners: false,
  } as NotifySetting,
  emailLog: [] as EmailLogRow[],
  // Where gyms pay and contact FitTap (sample values).
  platformSettings: {
    gcash_name: 'FitTap Sample',
    gcash_number: '09171234567',
    maya_name: '',
    maya_number: '',
    contact_phone: '09171234567',
    contact_email: 'support@fittap.example',
    facebook_url: 'https://www.facebook.com/fittap.sample',
    instagram_url: '',
    tiktok_url: '',
  } as PlatformSettings,
}

export type Db = typeof sampleDb

export const NO_PLATFORM_SETTINGS: PlatformSettings = {
  gcash_name: '',
  gcash_number: '',
  maya_name: '',
  maya_number: '',
  contact_phone: '',
  contact_email: '',
  facebook_url: '',
  instagram_url: '',
  tiktok_url: '',
}

// LIVE mode starts with nothing; live.ts fills it in.
export const EMPTY_DB: Db = {
  session: 'loading',
  noAccountReason: null,
  currentUserId: '',
  viewGymId: null,
  loadedGymId: null,
  saveCount: 0,
  gymStats: [],
  gyms: [],
  settingsByGym: {},
  appUsers: [],
  members: [],
  memberships: [],
  payments: [],
  cards: [],
  checkins: [],
  linkRequests: [],
  walkIns: [],
  plans: [],
  scanners: [],
  cardBatches: [],
  gymPayments: [],
  gymReceipts: [],
  auditLog: [],
  gymAuditLog: [],
  scannerTokenHashes: {},
  accessRequests: [],
  staffInvites: [],
  notifications: [],
  renewalReminders: [],
  accessNotices: [],
  cashClosings: [],
  gymLosses: [],
  cardBatchEvents: [],
  wifiNetworks: [],
  tickets: [],
  ticketEvents: [],
  conversations: [],
  supportMessages: [],
  notifySetting: { notify_email: '', notify_paused: false },
  emailLog: [],
  platformSettings: NO_PLATFORM_SETTINGS,
}

// Removes the personal details of members whose retention period has passed.
// Mock only: for real this must be a scheduled job on the server.
function applyRetention(data: Db): Db {
  const due = data.members.filter((m) => retentionDue(m, data.memberships))
  if (due.length === 0) return data
  const now = new Date().toISOString()
  const changed = anonymizeMembers(data, new Set(due.map((m) => m.member_id)), now)
  return {
    ...data,
    ...changed,
    gymAuditLog: [
      ...due.map((m, i) => ({
        gym_audit_id: mockId(950_000 + i),
        gym_id: m.gym_id,
        actor_user_id: null,
        action: 'member_anonymized' as const,
        detail: `Member #${Number(m.member_id.slice(-12))}: 1 year after the membership ended`,
        created_at: now,
      })),
      ...data.gymAuditLog,
    ],
  }
}

export let db: Db = LIVE ? EMPTY_DB : applyRetention(sampleDb)
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function update(changes: Partial<Db>) {
  db = { ...db, ...changes }
  listeners.forEach((listener) => listener())
}

export function useAll(): Db {
  return useSyncExternalStore(subscribe, () => db)
}

let idCount = 800_000 // keeps new IDs apart from the fixed mock IDs
export function newId() {
  idCount += 1
  return mockId(idCount)
}

export function currentUserId() {
  return db.currentUserId
}

// The gym whose screens are open.
export function activeGymId(data: Db): string {
  const user = data.appUsers.find((u) => u.user_id === data.currentUserId)
  return data.viewGymId ?? user?.gym_id ?? (LIVE ? '' : mock.GYM_ID)
}

export function rememberUser(userId: string) {
  try {
    sessionStorage.setItem(ROLE_KEY, userId)
  } catch {
    // Private windows may block storage; the switch still works until reload.
  }
}
