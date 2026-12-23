// Renewal reminders (roadmap #14, phase 1): the phone's own SMS app opens
// with the member's number and a ready text; staff press Send, using the
// gym's own load. FitTap never sends SMS itself (that is phase 2, after DTI
// registration: PH networks require a registered sender name).

import type { Member } from '../types'
import { formatDate, todayInManila } from './format'

export const TEXT_TEMPLATE_MAX = 300
export const PLACEHOLDERS = ['<first name>', '<gym name>', '<date>'] as const

export const DEFAULT_TEXT_TEMPLATE =
  'Hi <first name>, your <gym name> membership ends on <date>. Renew at the front desk or via GCash/Maya. Thank you!'

// The placeholders a template is missing (empty = fine).
export function missingPlaceholders(template: string): string[] {
  return PLACEHOLDERS.filter((p) => !template.includes(p))
}

// Fills in the template. FitTap picks the word before <date>: "ends on" when
// the date is today or later, "ended on" when it has passed.
export function reminderText(
  template: string | null | undefined,
  fullName: string,
  gymName: string,
  endDate: string,
  today: string = todayInManila(),
): string {
  const first = fullName.trim().split(/\s+/)[0] || fullName
  const ended = endDate < today
  return (template?.trim() || DEFAULT_TEXT_TEMPLATE)
    .replace(/\b(ends|ended)( on)?(\s*)<date>/g, (_, _w, on = '', space) =>
      `${ended ? 'ended' : 'ends'}${on}${space}<date>`,
    )
    .replaceAll('<first name>', first)
    .replaceAll('<gym name>', gymName)
    .replaceAll('<date>', formatDate(endDate))
}

// A Philippine mobile number: 09XXXXXXXXX or +639XXXXXXXXX (spaces allowed).
export function isValidMobile(phone: string | null | undefined): boolean {
  const digits = (phone ?? '').replace(/[\s-]/g, '')
  return /^09\d{9}$/.test(digits) || /^\+639\d{9}$/.test(digits)
}

// Why the Text button is hidden for this member, or null when it can show.
export function textBlockedReason(
  member: Pick<Member, 'phone' | 'anonymized_at' | 'text_consent_at'>,
  endDate: string | null,
): string | null {
  if (member.anonymized_at) return 'Former member: no contact details.'
  if (!member.text_consent_at) return 'Not agreed to text reminders. Tick it in the member’s details.'
  if (!isValidMobile(member.phone)) return 'No valid mobile number (09XX XXX XXXX).'
  if (!endDate) return 'No membership yet, so there is no date to remind about.'
  return null
}

// An sms: link that opens the Messages app with the number and the text.
// "?&body=" works on both Android and iPhone.
export function smsLink(phone: string, text: string): string {
  const number = phone.replace(/[^\d+]/g, '')
  return `sms:${number}?&body=${encodeURIComponent(text)}`
}
