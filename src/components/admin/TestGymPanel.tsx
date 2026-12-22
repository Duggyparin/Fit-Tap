import { FlaskConical, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { setGymTest } from '../../lib/adminData'
import { useOnline } from '../../lib/useOnline'
import type { Gym } from '../../types'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'

// Test or demo gym on or off. A test gym works like any gym, but it counts
// nowhere: income, gym counts, "due soon", overdue, alerts, access notices.
export default function TestGymPanel({ gym }: { gym: Gym }) {
  const online = useOnline()
  const [asking, setAsking] = useState(false)
  const on = Boolean(gym.is_test)

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-ink-muted">
        {on
          ? 'This is a test gym. It is left out of income, gym counts, due dates, alerts and access notices.'
          : 'For a demo or test gym with fake members. It is then left out of income, gym counts, due dates, alerts and access notices.'}
      </p>
      <Button variant="secondary" icon={on ? RotateCcw : FlaskConical} onClick={() => setAsking(true)} disabled={!online}>
        {on ? 'Count as a real gym' : 'Mark as test gym'}
      </Button>
      {asking && (
        <ConfirmDialog
          title={on ? 'Count as a real gym?' : 'Mark as test gym?'}
          message={
            on
              ? `${gym.gym_name} counts in income, gym counts and alerts again.`
              : `${gym.gym_name} will count nowhere: no income, due dates, alerts or access notices.`
          }
          confirmText={on ? 'Yes, a real gym' : 'Yes, a test gym'}
          onConfirm={async () => {
            await setGymTest(gym.gym_id, !on)
            setAsking(false)
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  )
}
