import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { allowRepeatTap, useViewingGym, type CheckinView } from '../lib/data'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Icon from './Icon'

// Card sharing protection (#40) on a Check-ins row:
// - flagged (let in): amber "Second tap in 12 min – check the face";
// - refused (Block mode): red, with "Allow anyway" for staff;
// - the check-in made by "Allow anyway": who allowed it.
// Returns null for every other tap.
export default function RepeatTapNote({ view }: { view: CheckinView }) {
  const { checkin } = view
  const action = useAction()
  const online = useOnline()
  const viewing = useViewingGym() !== null
  const minutes = checkin.repeat_minutes

  if (checkin.override_of) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2 text-sm font-medium text-success-text">
        <Icon icon={ShieldCheck} size={18} />
        Allowed anyway by {view.allowedBy ?? 'staff'} (second tap)
      </p>
    )
  }
  if (minutes == null) return null

  if (checkin.result === 'allowed') {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm font-semibold text-warning-text">
        <Icon icon={ShieldAlert} size={18} />
        Second tap in {minutes} min – check the face
      </p>
    )
  }

  if (checkin.result !== 'repeat') return null
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text">
      <p className="flex items-center gap-2 font-semibold">
        <Icon icon={ShieldAlert} size={18} />
        Refused: second tap in {minutes} min – check the face
      </p>
      {view.overriddenBy ? (
        <p className="font-medium">Allowed anyway by {view.overriddenBy}.</p>
      ) : (
        !viewing && (
          <>
            <Button
              variant="secondary"
              loading={action.busy}
              disabled={!online || action.busy}
              onClick={() => void action.run(() => allowRepeatTap(checkin.checkin_id))}
            >
              Allow anyway
            </Button>
            <ErrorNote message={action.error} />
          </>
        )
      )}
    </div>
  )
}
