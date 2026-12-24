import { CalendarPlus, Receipt, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { giveMoreTime, resetGrace, setFreeUntil } from '../../lib/adminData'
import { freeUntilError } from '../../lib/billing'
import { addDays, formatDate, todayInManila } from '../../lib/format'
import { billDue, stopDateOf } from '../../lib/platform'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import type { Gym, GymReceipt } from '../../types'
import Button from '../Button'
import ButtonLink from '../ButtonLink'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Modal from '../Modal'

// Admin > a gym: the stop date, the one grace week, "Give more time" and
// "Free until". The stop date comes from the database (gym_stop_date()).
export default function GymBillingPanel({ gym, waiting }: { gym: Gym; waiting: GymReceipt | null }) {
  const online = useOnline()
  const [dialog, setDialog] = useState<'grace' | 'time' | 'free' | null>(null)
  const due = billDue(gym)
  const stop = stopDateOf(gym)
  const close = () => setDialog(null)

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-sm text-ink-muted">Scanner stops on</dt>
          <dd className="font-bold">{stop ? `${formatDate(stop)}, 8:00 AM` : 'Nothing due'}</dd>
          {stop && gym.stop_override && gym.stop_override_for === due && (
            <dd className="text-sm text-ink-muted">More time given</dd>
          )}
        </div>
        <div>
          <dt className="text-sm text-ink-muted">Grace period</dt>
          <dd className="font-bold">
            {gym.grace_used_for ? `Used on ${formatDate(gym.grace_used_for)}` : 'Not used yet'}
          </dd>
        </div>
        {gym.status === 'trial' && (
          <div>
            <dt className="text-sm text-ink-muted">Free until</dt>
            <dd className="font-bold">{gym.trial_ends_on ? formatDate(gym.trial_ends_on) : 'No end date'}</dd>
          </div>
        )}
        {(gym.paused_days_owed ?? 0) > 0 && (
          <div>
            <dt className="text-sm text-ink-muted">Paused days</dt>
            <dd className="font-bold">{gym.paused_days_owed} added to the next due date</dd>
          </div>
        )}
      </dl>
      {waiting && (
        <ButtonLink to="/admin/receipts" icon={Receipt}>
          A receipt is waiting: check it
        </ButtonLink>
      )}
      {gym.grace_used_for && (
        <Button variant="secondary" icon={Undo2} onClick={() => setDialog('grace')} disabled={!online}>
          Give the grace period back
        </Button>
      )}
      {due && (
        <Button variant="secondary" icon={CalendarPlus} onClick={() => setDialog('time')} disabled={!online}>
          Give more time
        </Button>
      )}
      {gym.status === 'trial' && !gym.next_due_date && (
        <Button variant="secondary" onClick={() => setDialog('free')} disabled={!online}>
          {gym.trial_ends_on ? 'Change Free until' : 'Set Free until'}
        </Button>
      )}

      {dialog === 'grace' && <GraceDialog gym={gym} onClose={close} />}
      {dialog === 'time' && <MoreTimeDialog gym={gym} stop={stop} onClose={close} />}
      {dialog === 'free' && <FreeUntilDialog gym={gym} onClose={close} />}
    </div>
  )
}

function GraceDialog({ gym, onClose }: { gym: Gym; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const action = useAction()
  const error = !reason.trim() ? 'Write why (for the audit log).' : null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (error) return setTried(true)
    void action.run(async () => {
      await resetGrace(gym.gym_id, reason)
      onClose()
    })
  }

  return (
    <Modal title="Give the grace period back?" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p>
          {gym.gym_name} gets its one 7-day grace period again: the next time it pays late, the scanner
          stops 8 days after the due date instead of 1.
        </p>
        <Field label="Reason" data-autofocus maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={tried ? error : null} />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={action.busy}>
          Give it back
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}

function MoreTimeDialog({ gym, stop, onClose }: { gym: Gym; stop: string | null; onClose: () => void }) {
  const today = todayInManila()
  const last = addDays(today, 30)
  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const action = useAction()
  const errors = {
    date: !date
      ? 'Choose the new stop date.'
      : date <= today || date > last
        ? `Choose a day after today, up to ${formatDate(last)}.`
        : stop && date <= stop
          ? `Choose a day after ${formatDate(stop)} (the stop date now).`
          : null,
    reason: !reason.trim() ? 'Write why (for the audit log).' : null,
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (errors.date || errors.reason) return setTried(true)
    void action.run(async () => {
      await giveMoreTime(gym.gym_id, date, reason)
      onClose()
    })
  }

  return (
    <Modal title="Give more time" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p>
          A later stop date for this due date only (at most 30 days from today).
          {gym.status === 'suspended' && ' The gym works again until then.'}
        </p>
        <Field label="New stop date" type="date" data-autofocus min={addDays(today, 1)} max={last} value={date} onChange={(e) => setDate(e.target.value)} error={tried ? errors.date : null} />
        <Field label="Reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={tried ? errors.reason : null} />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={action.busy}>
          Save the new stop date
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}

function FreeUntilDialog({ gym, onClose }: { gym: Gym; onClose: () => void }) {
  const [date, setDate] = useState(gym.trial_ends_on ?? '')
  const [tried, setTried] = useState(false)
  const action = useAction()
  const error = freeUntilError(date)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (error) return setTried(true)
    void action.run(async () => {
      await setFreeUntil(gym.gym_id, date || null)
      onClose()
    })
  }

  return (
    <Modal title="Free until" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p>
          The free trial ends on this day: it works as the first due date, with the same reminders.
          Paying early keeps the free days. Empty = no end date.
        </p>
        <Field label="Free until" type="date" data-autofocus value={date} onChange={(e) => setDate(e.target.value)} error={tried ? error : null} />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={action.busy}>
          Save
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
