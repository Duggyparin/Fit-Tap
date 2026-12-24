// One place that decides the wording, icon and color of every status, so the
// phone and desktop layouts always say the same thing.

import {
  Ban,
  BadgeCheck,
  CircleCheck,
  FileText,
  Send,
  PackageCheck,
  Store,
  Wrench,
  Printer,
  Truck,
  CircleQuestionMark,
  CircleSlash,
  CircleX,
  Clock,
  CreditCard,
  Snowflake,
  Wifi,
  WifiOff,
  FlaskConical,
  type LucideIcon,
} from 'lucide-react'
import type {
  CardBatchStatus,
  CheckinResult,
  CheckinSource,
  GymStatus,
  HardwareStatus,
  ScannerStatus,
} from '../types'
import type { MembershipState } from './membership'
import type { SubscriptionState } from './platform'

export type StatusTone = 'success' | 'danger' | 'warning' | 'muted'

export interface StatusLook {
  tone: StatusTone
  icon: LucideIcon
  label: string
}

export const MEMBERSHIP_STATUS: Record<MembershipState, StatusLook> = {
  active: { tone: 'success', icon: CircleCheck, label: 'Active' },
  expiring: { tone: 'warning', icon: Clock, label: 'Expiring' },
  expired: { tone: 'danger', icon: CircleX, label: 'Expired' },
  frozen: { tone: 'muted', icon: Snowflake, label: 'Frozen' },
  cancelled: { tone: 'muted', icon: CircleSlash, label: 'Cancelled' },
}

// A check-in result: anything denied by the membership or card is red, like the
// scanner's red light. An unknown card is neutral because staff may link it.
export const CHECKIN_STATUS: Record<CheckinResult, StatusLook> = {
  allowed: { tone: 'success', icon: CircleCheck, label: 'Allowed' },
  expired: { tone: 'danger', icon: CircleX, label: 'Expired' },
  frozen: { tone: 'danger', icon: Snowflake, label: 'Frozen' },
  disabled: { tone: 'danger', icon: Ban, label: 'Card disabled' },
  unknown: { tone: 'muted', icon: CircleQuestionMark, label: 'Unknown card' },
  repeat: { tone: 'danger', icon: CircleX, label: 'Repeat tap' },
}

export const NO_CARD_STATUS: StatusLook = { tone: 'muted', icon: CreditCard, label: 'No card' }

// "23 days left", "1 day left", "Last day today", "Expired 6 days ago"
export function daysLeftText(days: number): string {
  if (days === 0) return 'Last day today'
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`
  return days > 0 ? `${count} left` : `Expired ${count} ago`
}

// The badge for "how long does this member have left?"
export function daysLeftLook(status: MembershipState, days: number | null): StatusLook {
  // Frozen and cancelled memberships are not counting down.
  if (status === 'frozen' || status === 'cancelled') return MEMBERSHIP_STATUS[status]
  if (days === null) return { ...MEMBERSHIP_STATUS.expired, label: 'No membership' }
  return { ...MEMBERSHIP_STATUS[status], label: daysLeftText(days) }
}

export function scannerLook(online: boolean): StatusLook {
  return online
    ? { tone: 'success', icon: Wifi, label: 'Online' }
    : { tone: 'danger', icon: WifiOff, label: 'Offline' }
}

export function accountLook(active: boolean): StatusLook {
  return active
    ? { tone: 'success', icon: CircleCheck, label: 'Active' }
    : { tone: 'muted', icon: CircleSlash, label: 'Disabled' }
}

export const BATCH_STATUS: Record<CardBatchStatus, StatusLook> = {
  requested: { tone: 'muted', icon: Send, label: 'Requested' },
  quoted: { tone: 'warning', icon: FileText, label: 'Quote ready' },
  payment_sent: { tone: 'warning', icon: CreditCard, label: 'Payment sent' },
  paid: { tone: 'success', icon: BadgeCheck, label: 'Paid' },
  ordered: { tone: 'muted', icon: Clock, label: 'Ordered' },
  printing: { tone: 'warning', icon: Printer, label: 'Printing' },
  shipped: { tone: 'warning', icon: Truck, label: 'Shipped' },
  received: { tone: 'success', icon: PackageCheck, label: 'Received' },
  cancelled: { tone: 'muted', icon: Ban, label: 'Cancelled' },
}

// A revoked scanner is shown as such, whatever it last reported.
export function scannerStatusLook(status: ScannerStatus, online: boolean): StatusLook {
  return status === 'disabled'
    ? { tone: 'danger', icon: Ban, label: 'Revoked' }
    : scannerLook(online)
}

export const HARDWARE_STATUS: Record<HardwareStatus, StatusLook> = {
  in_stock: { tone: 'muted', icon: PackageCheck, label: 'In stock' },
  at_gym: { tone: 'success', icon: Store, label: 'At gym' },
  in_repair: { tone: 'warning', icon: Wrench, label: 'In repair' },
}

export const GYM_STATUS: Record<GymStatus, StatusLook> = {
  trial: { tone: 'muted', icon: Clock, label: 'Trial' },
  active: { tone: 'success', icon: CircleCheck, label: 'Active' },
  suspended: { tone: 'danger', icon: Ban, label: 'Suspended' },
}

// A gym that stopped using FitTap (#42), shown next to its status.
export const LOST_STATUS: StatusLook = { tone: 'muted', icon: CircleSlash, label: 'Lost' }

// A test or demo gym: counts nowhere.
export const TEST_STATUS: StatusLook = { tone: 'warning', icon: FlaskConical, label: 'Test gym' }

export const SUBSCRIPTION_STATUS: Record<SubscriptionState, StatusLook> = {
  trial: { tone: 'muted', icon: Clock, label: 'Free trial' },
  paid: { tone: 'success', icon: CircleCheck, label: 'Paid up' },
  grace: { tone: 'warning', icon: Clock, label: 'Late (scanner still works)' },
  overdue: { tone: 'danger', icon: CircleX, label: 'Late (past the stop date)' },
  suspended: { tone: 'danger', icon: Ban, label: 'Paused' },
}

export function inviteLook(accepted: boolean): StatusLook {
  return accepted
    ? { tone: 'success', icon: CircleCheck, label: 'Joined' }
    : { tone: 'warning', icon: Clock, label: 'Invited' }
}

// "offline" taps (a later firmware stage) also come from a scanner.
export const SOURCE_LABEL: Record<CheckinSource, string> = {
  online: 'Scanner',
  offline: 'Scanner',
  manual: 'Manual',
}
