import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import AccessNoticeButton from '../../components/admin/AccessNoticeButton'
import AddGymDialog from '../../components/admin/AddGymDialog'
import Button from '../../components/Button'
import PageHeader from '../../components/PageHeader'
import StatusBadge from '../../components/StatusBadge'
import { useAdminGyms } from '../../lib/adminData'
import { formatDate } from '../../lib/format'
import { GYM_STATUS, LOST_STATUS, SUBSCRIPTION_STATUS, TEST_STATUS } from '../../lib/status'

export default function AdminGymsPage() {
  const gyms = useAdminGyms().data
  const [adding, setAdding] = useState(false)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <PageHeader
        title="Gyms"
        subtitle={`${gyms.length} gyms`}
        action={
          <Button icon={Plus} onClick={() => setAdding(true)}>
            Add gym
          </Button>
        }
      />
      <ul className="flex flex-col gap-3">
        {gyms.map((g) => (
          <li key={g.gym.gym_id} className="rounded-xl border border-line bg-card hover:border-primary">
            <Link
              to={`/admin/gyms/${g.gym.gym_id}`}
              className="grid gap-2 p-4 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-center lg:gap-4"
            >
              <div className="min-w-0">
                <p className="font-semibold">{g.gym.gym_name}</p>
                <p className="text-sm text-ink-muted">
                  {g.gym.city} · {g.owner?.display_name ?? 'No owner yet'}
                </p>
              </div>
              <p className="text-sm">
                {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
              </p>
              <p className="text-sm text-ink-muted">
                {g.lastActivity ? `Last activity ${formatDate(g.lastActivity)}` : 'No activity yet'}
              </p>
              <div className="flex flex-wrap gap-2 lg:w-64 lg:justify-end">
                <StatusBadge {...GYM_STATUS[g.gym.status]} />
                {g.gym.is_test ? (
                  <StatusBadge {...TEST_STATUS} />
                ) : g.loss ? (
                  <StatusBadge {...LOST_STATUS} />
                ) : (
                  <StatusBadge {...SUBSCRIPTION_STATUS[g.subscription]} />
                )}
              </div>
            </Link>
            <div className="border-t border-line px-4 py-3 lg:max-w-md">
              <AccessNoticeButton summary={g} />
            </div>
          </li>
        ))}
      </ul>
      {adding && <AddGymDialog onClose={() => setAdding(false)} />}
    </div>
  )
}
