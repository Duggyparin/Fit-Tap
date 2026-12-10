// Renewal reminders (roadmap #14, phase 1): the phone's own SMS app opens
// with the member's number and a ready text; staff press Send, using the
// gym's own load. FitTap never sends SMS itself (that is phase 2).

import { formatDate, todayInManila } from './format'

export function reminderText(fullName: string, gymName: string, endDate: string | null): string {
  const first = fullName.trim().split(/\s+/)[0] || fullName
  if (!endDate) {
    return `Hi ${first}, this is ${gymName}. Visit the front desk to start your membership. Salamat!`
  }
  const ended = endDate < todayInManila()
  return ended
    ? `Hi ${first}, your ${gymName} membership ended on ${formatDate(endDate)}. Renew at the front desk to keep training. Salamat!`
    : `Hi ${first}, your ${gymName} membership ends on ${formatDate(endDate)}. Renew at the front desk so you can keep training. Salamat!`
}

// An sms: link that opens the Messages app with the number and the text.
// "?&body=" works on both Android and iPhone.
export function smsLink(phone: string, text: string): string {
  const number = phone.replace(/[^\d+]/g, '')
  return `sms:${number}?&body=${encodeURIComponent(text)}`
}
