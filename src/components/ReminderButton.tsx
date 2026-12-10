import { Copy, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { buttonClasses } from '../lib/buttonStyles'
import { recordReminder, useGym, useLastReminder, useViewingGym } from '../lib/data'
import { formatAgo } from '../lib/format'
import type { MemberRecord } from '../lib/members'
import { reminderText, smsLink } from '../lib/reminders'
import { useAction } from '../lib/useAction'
import ErrorNote from './ErrorNote'
import Icon from './Icon'

// "Send reminder": opens the phone's Messages app with the member's number
// and a ready text, and records who sent it, so it is not sent twice.
// On a computer (no SMS app), "Copy text" copies the message instead.
export default function ReminderButton({ record }: { record: MemberRecord }) {
  const gym = useGym().data
  const viewing = useViewingGym() !== null
  const { member, endDate } = record
  const last = useLastReminder(member.member_id, endDate)
  const action = useAction()
  const [copied, setCopied] = useState(false)

  if (viewing || !member.phone || member.anonymized_at) return null

  const text = reminderText(member.full_name, gym.gym_name, endDate)

  function copy() {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => setCopied(false))
    void action.run(() => recordReminder(member.member_id))
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <a
          href={smsLink(member.phone, text)}
          onClick={() => void action.run(() => recordReminder(member.member_id))}
          className={buttonClasses('secondary')}
        >
          <Icon icon={MessageSquare} size={18} />
          {last?.forThisEnd ? 'Remind again' : 'Send reminder'}
        </a>
        <button
          type="button"
          onClick={copy}
          className={buttonClasses('secondary', 'hidden lg:inline-flex')}
          aria-label={`Copy the reminder text for ${member.full_name}`}
        >
          <Icon icon={Copy} size={18} />
          {copied ? 'Copied' : 'Copy text'}
        </button>
      </div>
      {last && (
        <p className="text-xs text-ink-muted">
          Reminded {formatAgo(last.reminder.sent_at)} by {last.senderName}
        </p>
      )}
      <ErrorNote message={action.error} />
    </div>
  )
}
