import { Store } from 'lucide-react'
import ButtonLink from '../ButtonLink'

// Shown instead of an empty "Gym" list: there is nothing to choose until a
// gym has been added.
export default function NoGymsNote() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-warning bg-card p-4">
      <p className="text-sm">
        <span className="font-semibold">There are no gyms yet.</span> Add the gym first (Gyms &gt;
        Add gym), then come back here.
      </p>
      <ButtonLink to="/admin/gyms" icon={Store}>
        Go to Gyms
      </ButtonLink>
    </div>
  )
}
