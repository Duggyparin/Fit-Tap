import type { SupportConversation, SupportMessage, SupportTicket, TicketEvent } from '../types'
import { ADMIN_ID, OWNER_ID, STAFF_ID } from './appUsers'
import { GYM_ID } from './gym'
import { minutesAgo, mockId } from './helpers'
import { BARRIO_ID } from './platform'
import { BACK_DOOR_ID } from './scanners'

// Sample support tickets (#38): an automatic "scanner offline" ticket, one in
// progress, one resolved, and another gym's critical ticket for the admin.
const NONE = { attachment_paths: [] as string[] }

export const tickets: SupportTicket[] = [
  {
    ticket_id: mockId(601),
    ticket_number: 3,
    gym_id: GYM_ID,
    created_by: null,
    category: 'scanner_offline',
    severity: 'high',
    title: 'Back door scanner offline',
    description: 'Opened automatically: the scanner has not reported in for more than 30 minutes during gym hours.',
    status: 'open',
    scanner_id: BACK_DOOR_ID,
    scanner_snapshot: {
      scanner_name: 'Back door',
      online: false,
      last_seen_at: minutesAgo(180),
      offline_minutes: 31,
      firmware_version: '1.5.0',
      wifi_ssid: 'Ramil’s iPhone',
      wifi_rssi: -71,
    },
    ...NONE,
    spare_sent_at: null,
    back_online_at: null,
    created_at: minutesAgo(149),
    updated_at: minutesAgo(149),
    closed_at: null,
  },
  {
    ticket_id: mockId(602),
    ticket_number: 2,
    gym_id: GYM_ID,
    created_by: STAFF_ID,
    category: 'card_linking',
    severity: 'high',
    title: 'Card T-0007 will not link',
    description: 'Tapping the card in link mode shows “See front desk”. Other cards link fine.',
    status: 'in_progress',
    scanner_id: null,
    scanner_snapshot: null,
    ...NONE,
    spare_sent_at: null,
    back_online_at: null,
    created_at: minutesAgo(60 * 26),
    updated_at: minutesAgo(60 * 20),
    closed_at: null,
  },
  {
    ticket_id: mockId(603),
    ticket_number: 1,
    gym_id: GYM_ID,
    created_by: OWNER_ID,
    category: 'billing',
    severity: 'low',
    title: 'Receipt for the setup fee',
    description: 'Can you send a receipt for the setup fee I paid in June?',
    status: 'resolved',
    scanner_id: null,
    scanner_snapshot: null,
    ...NONE,
    spare_sent_at: null,
    back_online_at: null,
    created_at: minutesAgo(60 * 24 * 5),
    updated_at: minutesAgo(60 * 24 * 2),
    closed_at: null,
  },
  {
    ticket_id: mockId(604),
    ticket_number: 1,
    gym_id: BARRIO_ID,
    created_by: null,
    category: 'scanner_not_working',
    severity: 'critical',
    title: 'Main door scanner shows “Reader not found”',
    description: 'Members cannot tap in since this morning.',
    status: 'open',
    scanner_id: null,
    scanner_snapshot: null,
    ...NONE,
    spare_sent_at: null,
    back_online_at: null,
    created_at: minutesAgo(60 * 10),
    updated_at: minutesAgo(60 * 10),
    closed_at: null,
  },
]

// Sample chats (#37): one answered but unread by the gym, one waiting for the admin.
export const conversations: SupportConversation[] = [
  {
    gym_id: GYM_ID,
    last_message_at: minutesAgo(35),
    last_message_preview: 'Yes, up to 3 networks. Open Settings, then Scanner Wi-Fi.',
    gym_read_at: minutesAgo(60),
    admin_read_at: minutesAgo(35),
  },
  {
    gym_id: BARRIO_ID,
    last_message_at: minutesAgo(12),
    last_message_preview: 'Is the spare scanner on its way?',
    gym_read_at: minutesAgo(12),
    admin_read_at: minutesAgo(60 * 24),
  },
]

export const supportMessages: SupportMessage[] = [
  {
    message_id: mockId(751),
    gym_id: GYM_ID,
    sender_id: OWNER_ID,
    sender_role: 'gym',
    body: 'Hi! Can the scanner keep more than one Wi-Fi network?',
    ...NONE,
    created_at: minutesAgo(60),
  },
  {
    message_id: mockId(752),
    gym_id: GYM_ID,
    sender_id: ADMIN_ID,
    sender_role: 'admin',
    body: 'Yes, up to 3 networks. Open Settings, then Scanner Wi-Fi.',
    ...NONE,
    created_at: minutesAgo(35),
  },
  {
    message_id: mockId(753),
    gym_id: BARRIO_ID,
    sender_id: null,
    sender_role: 'gym',
    body: 'Is the spare scanner on its way?',
    ...NONE,
    created_at: minutesAgo(12),
  },
]

function event(
  n: number,
  ticket: number,
  gym: string,
  actor: string | null,
  role: TicketEvent['actor_role'],
  kind: TicketEvent['kind'],
  minutes: number,
  body = '',
  from: string | null = null,
  to: string | null = null,
): TicketEvent {
  return {
    event_id: mockId(700 + n),
    ticket_id: mockId(600 + ticket),
    gym_id: gym,
    actor_id: actor,
    actor_role: role,
    kind,
    from_value: from,
    to_value: to,
    body,
    ...NONE,
    created_at: minutesAgo(minutes),
  }
}

export const ticketEvents: TicketEvent[] = [
  event(1, 1, GYM_ID, null, 'system', 'created', 149),
  event(2, 2, GYM_ID, STAFF_ID, 'gym', 'created', 60 * 26),
  event(3, 2, GYM_ID, ADMIN_ID, 'admin', 'status', 60 * 20, '', 'open', 'in_progress'),
  event(4, 2, GYM_ID, ADMIN_ID, 'admin', 'comment', 60 * 20, 'Thanks! Please send the card number printed on the back and I will check it.'),
  event(5, 3, GYM_ID, OWNER_ID, 'gym', 'created', 60 * 24 * 5),
  event(6, 3, GYM_ID, ADMIN_ID, 'admin', 'comment', 60 * 24 * 2, 'Sent to your email. Marking this resolved.'),
  event(7, 3, GYM_ID, ADMIN_ID, 'admin', 'status', 60 * 24 * 2, '', 'open', 'resolved'),
  event(8, 4, BARRIO_ID, null, 'gym', 'created', 60 * 10),
]
