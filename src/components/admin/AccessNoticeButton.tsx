import { BellRing } from 'lucide-react'
import { useState } from 'react'
import { sendAccessNotice, type GymSummary } from '../../lib/adminData'
import { formatAgo, formatDate } from '../../lib/format'
import { daysLeftText } from '../../lib/platform'
import { useOnline } from '../../lib/useOnline'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'

// "Send access notice": tells a gym's owners that their FitTap access ends
// soon (bell + dashboard banner). Shows the end date, days left and when the
// last notice went out. One per gym per day.
export default function AccessNoticeButton({ summary }: { summary: GymSummary }) {
  const online = useOnline()
  const [asking, setAsking] = useState(false)
  const { gym, daysLeft, lastNotice, noticeSentToday, owner } = summary
  const end = gym.next_due_date

  const reason = gym.is_test
    ? 'Test gym: no access notices.'
    : !end
    ? 'No end date yet (trial).'
    : !owner
      ? 'No owner yet.'
      : noticeSentToday
        ? 'Already sent today. You can send the next one tomorrow.'
        : null

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        {end && daysLeft !== null ? (
          <>
            Access ends <span className="font-semibold">{formatDate(end)}</span> ({daysLeftText(daysLeft)})
          </>
        ) : (
          'Access end date: not set (trial)'
        )}
      </p>
      <p className="text-sm text-ink-muted">
        {lastNotice
          ? `Last notice: ${formatDate(lastNotice.sent_at)}, ${formatAgo(lastNotice.sent_at)}`
          : 'No notice sent yet'}
      </p>
      <Button
        variant="secondary"
        icon={BellRing}
        onClick={() => setAsking(true)}
        disabled={!online || reason !== null}
      >
        Send access notice
      </Button>
      {reason && <p className="text-sm text-ink-muted">{reason}</p>}
      {asking && end && daysLeft !== null && (
        <ConfirmDialog
          title="Send access notice?"
          message={`${gym.gym_name}'s owner gets a notice in FitTap: access ends ${formatDate(end)} (${daysLeftText(daysLeft)}), how to pay, and your contact details. It shows in their bell and on their dashboard. No email yet.`}
          confirmText="Send notice"
          onClose={() => setAsking(false)}
          onConfirm={async () => {
            await sendAccessNotice(gym.gym_id)
            setAsking(false)
          }}
        />
      )}
    </div>
  )
}
