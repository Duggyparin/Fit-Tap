import { useState } from 'react'
import { freezeMembership } from '../lib/data'
import { formatDate } from '../lib/format'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Field from './Field'
import Modal from './Modal'

// The usual reasons, so most freezes are one tap.
const REASONS = ['Injury', 'Travel', 'Illness', 'Work schedule']

// Pauses a running membership (#15). The member cannot enter while frozen;
// unfreezing adds the frozen days to the end date.
export default function FreezeDialog({
  membershipId,
  memberName,
  endDate,
  onClose,
}: {
  membershipId: string
  memberName: string
  endDate: string
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const online = useOnline()
  const action = useAction()
  const missing = !reason.trim()

  return (
    <Modal title="Freeze membership" onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setTried(true)
          if (missing) return
          action.run(async () => {
            await freezeMembership(membershipId, reason)
            onClose()
          })
        }}
      >
        <p>
          {memberName} cannot enter while the membership is frozen. When you unfreeze it, the days
          it was frozen are added to the end date ({formatDate(endDate)} now).
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={reason === r}
              onClick={() => setReason(r)}
              className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                reason === r ? 'border-primary bg-primary text-card' : 'border-line bg-card'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <Field
          label="Reason"
          hint="Kept private: it is not shown in the activity log."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={tried && missing ? 'Enter a reason.' : null}
          maxLength={200}
        />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online}>
          {action.busy ? 'Saving…' : 'Freeze membership'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
