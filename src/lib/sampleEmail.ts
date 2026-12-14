// SAMPLE DATA ONLY: what the database queues for the admin's email (#39),
// so Admin > Settings can preview it. Same rules as the migration
// 20261214030000_support_email.sql: new tickets and gym replies at once,
// chat messages grouped into one email per gym every 10 minutes, and
// nothing for the admin's own actions. Nothing is really sent.

import type { EmailLogRow, SupportTicket } from '../types'
import { CHAT_EMAIL_MINUTES } from './support'
import { db, newId, update } from './store'

function add(row: Pick<EmailLogRow, 'kind' | 'subject' | 'body_text' | 'gym_id'> & Partial<EmailLogRow>) {
  const now = new Date().toISOString()
  const { notify_email: to, notify_paused: paused } = db.notifySetting
  const due = !row.send_after || row.send_after <= now
  const status = !to ? 'skipped' : paused || !due ? 'pending' : 'sent'
  update({
    emailLog: [
      {
        email_id: Number(newId().slice(-6)),
        message_count: 1,
        link: '/admin',
        send_after: now,
        status,
        attempts: status === 'sent' ? 1 : 0,
        last_error: to ? null : 'no notify_email set',
        created_at: now,
        sent_at: status === 'sent' ? now : null,
        ...row,
      },
      ...db.emailLog,
    ],
  })
}

const gymName = (id: string) => db.gyms.find((g) => g.gym_id === id)?.gym_name ?? 'A gym'

export function sampleTicketEmail(ticket: SupportTicket) {
  add({
    kind: 'ticket_new',
    gym_id: ticket.gym_id,
    subject: `[${ticket.severity.toUpperCase()}] ${gymName(ticket.gym_id)} - ${ticket.title}`,
    body_text: ticket.description.slice(0, 300),
    link: `/admin/tickets/${ticket.ticket_id}`,
  })
}

export function sampleTicketUpdateEmail(ticket: SupportTicket, body: string, closed = false) {
  add({
    kind: 'ticket_owner_update',
    gym_id: ticket.gym_id,
    subject: `${closed ? 'Closed by' : 'Reply from'} ${gymName(ticket.gym_id)}: #${ticket.ticket_number} ${ticket.title}`,
    body_text: body.slice(0, 300),
    link: `/admin/tickets/${ticket.ticket_id}`,
  })
}

export function sampleChatEmail(gymId: string, preview: string) {
  const waiting = db.emailLog.find((e) => e.kind === 'chat_digest' && e.gym_id === gymId && e.status === 'pending')
  if (waiting) {
    const count = waiting.message_count + 1
    update({
      emailLog: db.emailLog.map((e) =>
        e === waiting
          ? { ...e, message_count: count, subject: `New message from ${gymName(gymId)} (${count} messages)`, body_text: preview.slice(0, 300) }
          : e,
      ),
    })
    return
  }
  const last = db.emailLog.find((e) => e.kind === 'chat_digest' && e.gym_id === gymId && e.status === 'sent')?.sent_at
  const next = last ? Date.parse(last) + CHAT_EMAIL_MINUTES * 60_000 : 0
  add({
    kind: 'chat_digest',
    gym_id: gymId,
    subject: `New message from ${gymName(gymId)} (1 message)`,
    body_text: preview.slice(0, 300),
    link: `/admin/support/${gymId}`,
    send_after: new Date(Math.max(Date.now(), next)).toISOString(),
  })
}

export function sampleTestEmail() {
  add({ kind: 'test', gym_id: null, subject: 'FitTap test email', body_text: 'Email notifications work.', link: '/admin/settings' })
}
