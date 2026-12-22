import { CircleSlash, RotateCcw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { markGymLost, unmarkGymLost } from '../../lib/adminData'
import { formatDate, todayInManila } from '../../lib/format'
import { dayOf } from '../../lib/reports'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import type { Gym, GymLoss } from '../../types'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Modal from '../Modal'

// "Mark gym as lost" (#42): the day the gym stopped using FitTap and why.
// Admin only; the owner never sees it. Nothing else changes: the gym only
// leaves expected and overdue income. Every change is in the audit log.
export default function GymLossPanel({ gym, loss }: { gym: Gym; loss: GymLoss | null }) {
  const online = useOnline()
  const [dialog, setDialog] = useState<'mark' | 'undo' | null>(null)
  const close = () => setDialog(null)

  return (
    <div className="flex flex-col gap-2">
      {loss ? (
        <>
          <p className="text-sm">
            Stopped using FitTap on <span className="font-semibold">{formatDate(loss.left_on)}</span>
          </p>
          <p className="text-sm break-words text-ink-muted">Reason: {loss.reason}</p>
          <Button variant="secondary" icon={RotateCcw} onClick={() => setDialog('undo')} disabled={!online}>
            Back as a customer
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            For a gym that stopped using FitTap. It leaves expected and overdue income; nothing else changes.
          </p>
          <Button variant="secondary" icon={CircleSlash} onClick={() => setDialog('mark')} disabled={!online}>
            Mark gym as lost
          </Button>
        </>
      )}
      {dialog === 'mark' && <MarkLostDialog gym={gym} onClose={close} />}
      {dialog === 'undo' && (
        <ConfirmDialog
          title="Back as a customer?"
          message={`${gym.gym_name} counts in expected and overdue income again.`}
          confirmText="Yes, they are back"
          onConfirm={async () => {
            await unmarkGymLost(gym.gym_id)
            close()
          }}
          onClose={close}
        />
      )}
    </div>
  )
}

function MarkLostDialog({ gym, onClose }: { gym: Gym; onClose: () => void }) {
  const online = useOnline()
  const action = useAction()
  const today = todayInManila()
  const [day, setDay] = useState(today)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const missing = reason.trim().length === 0

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (missing) return setTried(true)
    void action.run(async () => {
      await markGymLost(gym.gym_id, day, reason)
      onClose()
    })
  }

  return (
    <Modal title="Mark gym as lost" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label="Stopped using FitTap on"
          type="date"
          min={dayOf(gym.created_at)}
          max={today}
          value={day}
          onChange={(e) => setDay(e.target.value || today)}
        />
        <Field
          label="Reason"
          hint="Only you see this. Do not write personal details."
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          error={tried && missing ? 'Enter a reason, for example "Gym closed".' : null}
        />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online || action.busy}>
          {action.busy ? 'Saving…' : 'Mark as lost'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
