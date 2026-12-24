import { useGymActivity } from '../lib/data'
import { formatDate, formatTime } from '../lib/format'
import type { GymAuditAction } from '../types'
import Button from './Button'
import Panel from './Panel'

const ACTION: Record<GymAuditAction, string> = {
  qr_added: 'QR code added',
  qr_changed: 'QR code changed',
  qr_removed: 'QR code removed',
  member_anonymized: 'Member anonymized',
  membership_frozen: 'Membership frozen',
  membership_unfrozen: 'Membership unfrozen',
  staff_invited: 'Staff added',
  staff_invite_cancelled: 'Staff invite removed',
  staff_joined: 'Staff signed in for the first time',
  staff_disabled: 'Staff turned off',
  staff_enabled: 'Staff turned on',
  cards_requested: 'Cards ordered',
  card_order_cancelled: 'Card order cancelled',
  card_payment_sent: 'Card order paid',
  cards_received: 'Cards received',
  wifi_networks_changed: 'Scanner Wi-Fi networks changed',
  wifi_local_forgotten: 'Scanner told to forget a network',
  ticket_created: 'Support ticket created',
  ticket_closed: 'Support ticket closed',
  repeat_tap_allowed: 'Repeat tap allowed anyway',
  repeat_tap_settings: 'Card sharing setting changed',
  text_consent_on: 'Member agreed to text reminders',
  text_consent_off: 'Member stopped text reminders',
  text_template_changed: 'Reminder text changed',
  cash_closed: 'Cash counted (day closed)',
  data_exported: 'Data exported (CSV)',
  walk_in_price_changed: 'Walk-in price changed',
  fittap_receipt_sent: 'Receipt sent to FitTap',
}

// What the owner, staff or the system changed in this gym, newest first.
export default function ActivityLog() {
  const log = useGymActivity()
  const entries = log.data

  return (
    <Panel title="Activity log">
      {entries.length === 0 ? (
        <p className="p-4 text-sm text-ink-muted">{log.isLoading ? 'Loading…' : 'Nothing recorded yet.'}</p>
      ) : (
        <ol className="divide-y divide-line">
          {entries.map((e) => (
            <li key={e.gym_audit_id} className="px-4 py-3">
              <p className="font-semibold">{ACTION[e.action]}</p>
              <p className="text-sm">{e.detail}</p>
              <p className="text-sm text-ink-muted">
                {e.actor} · {formatDate(e.created_at)}, {formatTime(e.created_at)}
              </p>
            </li>
          ))}
        </ol>
      )}
      {log.hasMore && (
        <div className="border-t border-line p-3">
          <Button variant="secondary" onClick={log.showMore} className="w-full">
            Show more
          </Button>
        </div>
      )}
    </Panel>
  )
}
