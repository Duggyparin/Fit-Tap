// Rules for the platform admin: subscriptions, onboarding and alerts.

import type { AuditAction, DateString, Gym } from '../types'

// Suggested fees for a new gym (Part B, 2026-12-24). Existing gyms keep theirs.
export const DEFAULT_SETUP_FEE_CENTAVOS = 250_000
export const DEFAULT_MONTHLY_FEE_CENTAVOS = 59_900
export const DEFAULT_FREE_DAYS = 30 // "Free until" for a new gym
export const DEFAULT_ANNUAL_DISCOUNT = 10 // percent
import { addDays, daysLeft, todayInManila } from './format'

export const SCANNER_ALERT_MINUTES = 30
export const QUIET_DAYS = 3 // "no check-ins for 3+ days"
export const ONBOARDING_STUCK_DAYS = 7 // still on trial and not finished

export const ACTION_LABEL: Record<AuditAction, string> = {
  gym_added: 'Gym added',
  owner_invited: 'Owner invited',
  invite_resent: 'Invite resent',
  payment_recorded: 'Payment recorded',
  gym_suspended: 'Gym suspended',
  gym_reactivated: 'Gym reactivated',
  gym_marked_lost: 'Gym marked as lost',
  data_exported: 'Gym data exported (CSV)',
  gym_lost_undone: 'Gym back as a customer',
  gym_marked_test: 'Gym marked as a test gym',
  gym_test_undone: 'Gym counts as a real gym again',
  view_as_started: 'Viewed as gym',
  scanner_registered: 'Scanner registered',
  token_rotated: 'Token rotated',
  scanner_revoked: 'Scanner revoked',
  scanner_moved: 'Scanner moved',
  default_scanner_set: 'Default scanner set',
  batch_registered: 'Batch registered',
  batch_status_changed: 'Order status changed',
  billing_changed: 'Billing changed',
  fees_changed: 'Fees changed',
  access_approved: 'Access approved',
  access_rejected: 'Access declined',
  platform_qr_changed: 'FitTap QR code changed',
  payment_details_changed: 'Payment details changed',
  contact_details_changed: 'Contact details changed',
  ticket_status_changed: 'Ticket status changed',
  spare_scanner_sent: 'Spare scanner sent',
  notify_email_changed: 'Email notifications changed',
  access_notice_sent: 'Access notice sent',
  grace_used: 'Grace week used',
  grace_given_back: 'Grace week given back',
  gym_paused: 'Gym paused',
  more_time_given: 'More time given',
  free_until_set: 'Free until set',
  receipt_confirmed: 'Receipt confirmed',
  receipt_rejected: 'Receipt not received',
  auto_pause_changed: 'Pause automatically changed',
  email_owners_changed: 'Email owners changed',
  owner_test_email: 'Owner test email sent',
}

export type SubscriptionState = 'trial' | 'paid' | 'grace' | 'overdue' | 'suspended'

export function daysOverdue(
  gym: Pick<Gym, 'next_due_date' | 'trial_ends_on'>,
  today: DateString = todayInManila(),
): number {
  const due = billDue(gym)
  return due ? Math.max(0, -daysLeft(due, today)) : 0
}

type BillFields = Pick<
  Gym,
  'status' | 'next_due_date' | 'trial_ends_on' | 'grace_used_for' | 'stop_override' | 'stop_override_for' | 'stop_date'
>

// D: the due date the gym is billed for ("Free until" for a trial gym).
export function billDue(gym: Pick<Gym, 'next_due_date' | 'trial_ends_on'>): DateString | null {
  return gym.next_due_date ?? gym.trial_ends_on ?? null
}

// The stop date. The database works it out (gym_stop_date(), kept in
// gym.stop_date); the website only reads it. The lines below are the same
// rule for sample data and for a database without the column yet.
export function stopDateOf(gym: Omit<BillFields, 'status'>): DateString | null {
  if (gym.stop_date !== undefined) return gym.stop_date
  const due = billDue(gym)
  if (!due) return null
  if (gym.stop_override && gym.stop_override_for === due) return gym.stop_override
  if (!gym.grace_used_for || gym.grace_used_for === due) return addDays(due, 8)
  return addDays(due, 1)
}

// trial: free, nothing due yet. paid: due date not passed. grace: late, the
// scanner still works until the stop date. overdue: on or after the stop
// date (Suspend is offered). suspended: paused.
export function subscriptionState(gym: BillFields, today: DateString = todayInManila()): SubscriptionState {
  if (gym.status === 'suspended') return 'suspended'
  const due = billDue(gym)
  if (!due) return 'trial'
  if (today <= due) return gym.status === 'trial' ? 'trial' : 'paid'
  const stop = stopDateOf(gym)
  return stop && today >= stop ? 'overdue' : 'grace'
}

// Was the one grace week used (and for which due date)?
export function graceUsedFor(gym: Pick<Gym, 'grace_used_for'>): DateString | null {
  return gym.grace_used_for ?? null
}

// Never paused automatically: test gyms, lost gyms, trials without end.
export function pauseExempt(gym: Pick<Gym, 'is_test' | 'next_due_date' | 'trial_ends_on'>, lost: boolean): string | null {
  if (gym.is_test) return 'test gym'
  if (lost) return 'lost gym'
  if (!billDue(gym)) return 'free trial'
  return null
}

// "8 days left", "1 day left", "ends today", "ended 3 days ago"
// (the same words as days_left_text() in the database).
export function daysLeftText(days: number): string {
  if (days > 1) return `${days} days left`
  if (days === 1) return '1 day left'
  if (days === 0) return 'ends today'
  if (days === -1) return 'ended 1 day ago'
  return `ended ${-days} days ago`
}

// Months later, kept inside the month: Jan 31 + 1 -> Feb 28.
export function addMonth(date: DateString, months = 1): DateString {
  const [y, m, d] = date.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10)
}

// The next due date, keeping the due date's day (Jan 31 -> Feb 28 -> Mar 31);
// the same as add_billing_cycle() in the database.
export function addBillingCycle(date: DateString, cycle: Gym['billing_cycle'], day: number): DateString {
  const [y, m] = date.split('-').map(Number)
  const months = cycle === 'annual' ? 12 : 1
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10)
}

// Sample data: what a subscription payment changes (as record_subscription_payment()).
export function afterPayment(gym: Gym, today: DateString = todayInManila()): Partial<Gym> {
  const due = billDue(gym)
  const base = due ?? today
  const day = gym.billing_day ?? Number(base.slice(8, 10))
  const next = addBillingCycle(base, gym.billing_cycle, day)
  const unpause = gym.status === 'suspended' && next >= today
  const paused =
    (gym.paused_days_owed ?? 0) +
    (unpause && gym.paused_on ? Math.max(0, -daysLeft(gym.paused_on, today)) + 1 : 0)
  const final = paused > 0 ? addDays(next, paused) : next
  const changes: Partial<Gym> = {
    next_due_date: final,
    billing_day: paused > 0 ? Number(final.slice(8, 10)) : day,
    paused_days_owed: 0,
    status: gym.status === 'trial' || unpause ? 'active' : gym.status,
    paused_on: unpause ? null : (gym.paused_on ?? null),
  }
  return { ...changes, stop_date: undefined }
}

type Pricing = Pick<Gym, 'billing_cycle' | 'monthly_fee_centavos' | 'annual_discount_percent'>

export function cycleMonths(gym: Pick<Gym, 'billing_cycle'>): number {
  return gym.billing_cycle === 'annual' ? 12 : 1
}

// What one billing cycle costs: the monthly fee, or 12 of them less the
// annual discount (rounded to whole centavos).
export function cyclePrice(gym: Pricing): number {
  if (gym.billing_cycle === 'monthly') return gym.monthly_fee_centavos
  return Math.round((gym.monthly_fee_centavos * 12 * (100 - gym.annual_discount_percent)) / 100)
}

export interface OnboardingStep {
  label: string
  done: boolean
}

export function onboardingSteps(done: {
  ownerInvited: boolean
  plans: boolean
  scannerSeen: boolean
  cardLinked: boolean
  checkin: boolean
}): OnboardingStep[] {
  return [
    { label: 'Owner invited', done: done.ownerInvited },
    { label: 'Plans set up', done: done.plans },
    { label: 'Scanner checked in at least once', done: done.scannerSeen },
    { label: 'First card linked', done: done.cardLinked },
    { label: 'First check-in', done: done.checkin },
  ]
}
