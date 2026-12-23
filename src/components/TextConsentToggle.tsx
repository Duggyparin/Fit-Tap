import { setTextConsent, useViewingGym } from '../lib/data'
import { formatDate } from '../lib/format'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { Member } from '../types'
import ErrorNote from './ErrorNote'

// "May we text you reminders?" on the member profile (#14). Saved at once;
// owner or staff, logged with the member number only.
export default function TextConsentToggle({ member }: { member: Member }) {
  const action = useAction()
  const online = useOnline()
  const viewing = useViewingGym() !== null
  const agreed = Boolean(member.text_consent_at)

  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-12 items-start gap-3 rounded-xl border border-line bg-card p-3">
        <input
          type="checkbox"
          checked={agreed}
          disabled={action.busy || !online || viewing}
          onChange={(e) => void action.run(() => setTextConsent(member.member_id, e.target.checked))}
          className="mt-0.5 size-5 shrink-0 accent-primary"
        />
        <span className="text-sm">
          <span className="font-semibold">May we text you reminders?</span>{' '}
          {agreed && member.text_consent_at
            ? `Agreed on ${formatDate(member.text_consent_at)}.`
            : 'Not agreed. Ask the member before ticking.'}
        </span>
      </label>
      <ErrorNote message={action.error} />
    </div>
  )
}
