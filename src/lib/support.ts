// Support: repair tickets (#38), and the shared rules for the chat (#37).
// The same numbers are enforced by the database functions
// (migration 20261214020000_support_tickets.sql).

import type { TicketCategory, TicketSeverity, TicketStatus } from '../types'
import { formatDate, formatTime } from './format'

// "Today, 3:41 PM" / "Dec 12, 2026, 9:05 AM" (Manila time)
export function when(value: string): string {
  return `${formatDate(value)}, ${formatTime(value)}`
}

export const TICKET_CATEGORIES: { value: TicketCategory; label: string }[] = [
  { value: 'scanner_not_working', label: 'Scanner not working' },
  { value: 'scanner_offline', label: 'Scanner offline' },
  { value: 'card_linking', label: 'Card or linking problem' },
  { value: 'website', label: 'Website problem' },
  { value: 'billing', label: 'Billing' },
  { value: 'other', label: 'Other' },
]

export const CATEGORY_LABEL = Object.fromEntries(
  TICKET_CATEGORIES.map((c) => [c.value, c.label]),
) as Record<TicketCategory, string>

export const SEVERITIES: {
  value: TicketSeverity
  label: string
  meaning: string
  target: string
  hours: number // for the "over target" mark
}[] = [
  { value: 'critical', label: 'Critical', meaning: 'Scanner down, members can’t enter', target: 'Same day; spare scanner within 24–48 h', hours: 8 },
  { value: 'high', label: 'High', meaning: 'Scanner unreliable or linking broken', target: '1 business day', hours: 24 },
  { value: 'medium', label: 'Medium', meaning: 'Website problem with a workaround', target: '2–3 days', hours: 72 },
  { value: 'low', label: 'Low', meaning: 'Question or request', target: 'Within a week', hours: 168 },
]

export const SEVERITY_INFO = Object.fromEntries(SEVERITIES.map((s) => [s.value, s])) as Record<
  TicketSeverity,
  (typeof SEVERITIES)[number]
>

export const SEVERITY_ORDER: Record<TicketSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 }

// The severity suggested for a category (the owner can change it). A scanner
// that has been offline over 30 minutes makes "offline" critical.
export function suggestedSeverity(category: TicketCategory, offlineMinutes: number | null = null): TicketSeverity {
  switch (category) {
    case 'scanner_not_working':
      return 'critical'
    case 'scanner_offline':
      return offlineMinutes !== null && offlineMinutes > 30 ? 'critical' : 'high'
    case 'card_linking':
      return 'high'
    case 'website':
      return 'medium'
    default:
      return 'low'
  }
}

export const TICKET_STATUSES: { value: TicketStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'waiting_owner', label: 'Waiting for you' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

export const STATUS_LABEL = Object.fromEntries(TICKET_STATUSES.map((s) => [s.value, s.label])) as Record<
  TicketStatus,
  string
>
// The admin sees "Waiting for owner" instead of "Waiting for you".
export const ADMIN_STATUS_LABEL: Record<TicketStatus, string> = { ...STATUS_LABEL, waiting_owner: 'Waiting for owner' }

export function isOpenStatus(status: TicketStatus): boolean {
  return status !== 'resolved' && status !== 'closed'
}

// When the response target runs out.
export function targetAt(createdAt: string, severity: TicketSeverity): number {
  return Date.parse(createdAt) + SEVERITY_INFO[severity].hours * 3_600_000
}

// Limits (decided 2026-12-14); the database enforces them too.
export const MAX_TICKETS_PER_HOUR = 5
export const MAX_MESSAGES_PER_HOUR = 30
export const MAX_COMMENTS_PER_HOUR = 10
export const MAX_PHOTOS = 3
export const MAX_TITLE = 80
export const MAX_TEXT = 2000
export const RESOLVED_AUTO_CLOSE_DAYS = 7
export const CHAT_EMAIL_MINUTES = 10 // at most one chat email per gym in this time

// "2 h 15 min", "3 days"
export function durationWords(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours} h ${minutes % 60} min`
  return `${Math.floor(hours / 24)} days`
}
