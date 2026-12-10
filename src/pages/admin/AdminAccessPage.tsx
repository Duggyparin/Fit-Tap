import { Check, CircleCheck, CircleX, Clock, UserCheck, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import NoGymsNote from '../../components/admin/NoGymsNote'
import Button from '../../components/Button'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyState from '../../components/EmptyState'
import ErrorNote from '../../components/ErrorNote'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import PageHeader from '../../components/PageHeader'
import SelectField from '../../components/SelectField'
import StatusBadge from '../../components/StatusBadge'
import {
  approveAccess,
  approveOwnerWithNewGym,
  rejectAccess,
  useAccessRequests,
  useAdminGyms,
  type AccessRequestView,
} from '../../lib/adminData'
import { formatAgo, formatDate } from '../../lib/format'
import type { StatusLook } from '../../lib/status'
import { LIVE } from '../../lib/supabase'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'

const STATUS_LOOK: Record<AccessRequestView['status'], StatusLook> = {
  pending: { label: 'Waiting', tone: 'warning', icon: Clock },
  approved: { label: 'Approved', tone: 'success', icon: CircleCheck },
  rejected: { label: 'Declined', tone: 'danger', icon: CircleX },
}

// People who signed in with Google. Nobody gets an account (or sees any
// data) until the platform admin approves them here.
export default function AdminAccessPage() {
  const requests = useAccessRequests().data
  const online = useOnline()
  const [approving, setApproving] = useState<AccessRequestView | null>(null)
  const [declining, setDeclining] = useState<AccessRequestView | null>(null)
  const waiting = requests.filter((r) => r.status === 'pending').length

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageHeader
        title="Access requests"
        subtitle={
          LIVE
            ? `${waiting} waiting. People who sign in with Google wait here for your approval.`
            : 'Google sign-in only works with the real database.'
        }
      />
      {requests.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No requests"
          text="When someone signs in with Google, they appear here."
        />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {requests.map((r) => (
            <li key={r.user_id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.display_name || r.email}</p>
                <p className="text-sm break-all text-ink-muted">{r.email}</p>
                <p className="text-sm text-ink-muted">
                  {r.status === 'pending'
                    ? `Asked ${formatAgo(r.requested_at)}`
                    : `${r.status === 'approved' ? 'Approved' : 'Declined'} ${r.decided_at ? formatDate(r.decided_at) : ''}${r.deciderName ? ` by ${r.deciderName}` : ''}${r.gymName ? ` · ${r.gymName}` : ''}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge {...STATUS_LOOK[r.status]} />
                {r.status === 'pending' && (
                  <>
                    <Button icon={Check} disabled={!online} onClick={() => setApproving(r)}>
                      Approve
                    </Button>
                    <Button
                      variant="secondary"
                      icon={X}
                      disabled={!online}
                      onClick={() => setDeclining(r)}
                    >
                      Decline
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {approving && <ApproveDialog request={approving} onClose={() => setApproving(null)} />}
      {declining && (
        <ConfirmDialog
          title="Decline this request?"
          message={`${declining.email} will not get access to FitTap. They will see that the request was not approved.`}
          confirmText="Decline"
          onClose={() => setDeclining(null)}
          onConfirm={async () => {
            await rejectAccess(declining.user_id)
            setDeclining(null)
          }}
        />
      )}
    </div>
  )
}

function ApproveDialog({
  request,
  onClose,
}: {
  request: AccessRequestView
  onClose: () => void
}) {
  const online = useOnline()
  const gyms = useAdminGyms().data
  const [name, setName] = useState(request.display_name)
  const [role, setRole] = useState<'owner' | 'staff'>('owner')
  // An owner usually brings a new gym; staff always join an existing one.
  const [newGym, setNewGym] = useState(true)
  const [gymName, setGymName] = useState('')
  const [city, setCity] = useState('')
  const [gymId, setGymId] = useState(gyms[0]?.gym.gym_id ?? '')
  const [tried, setTried] = useState(false)
  const action = useAction()
  const creating = role === 'owner' && newGym
  const errors = {
    name: !name.trim() ? 'Enter the name to show in FitTap.' : null,
    gymName: creating && !gymName.trim() ? 'Enter the gym’s name.' : null,
  }
  const canSubmit = creating || gymId !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online || !canSubmit) return
    if (errors.name || errors.gymName) return setTried(true)
    void action.run(async () => {
      if (creating) await approveOwnerWithNewGym(request.user_id, gymName, city, name)
      else await approveAccess(request.user_id, gymId, role, name)
      onClose()
    })
  }

  return (
    <Modal title="Approve access" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p className="text-sm break-all">{request.email}</p>
        <Field
          label="Person’s name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={tried ? errors.name : null}
        />
        <SelectField
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as 'owner' | 'staff')}
          options={[
            { value: 'owner', label: 'Gym owner' },
            { value: 'staff', label: 'Staff of an existing gym (front desk)' },
          ]}
        />
        {role === 'owner' && gyms.length > 0 && (
          <SelectField
            label="Their gym"
            value={newGym ? 'new' : 'existing'}
            onChange={(e) => setNewGym(e.target.value === 'new')}
            options={[
              { value: 'new', label: 'A new gym (type its name)' },
              { value: 'existing', label: 'A gym already in FitTap' },
            ]}
          />
        )}
        {creating ? (
          <>
            <Field
              label="Gym name (brand)"
              placeholder="Iron Republic Gym"
              value={gymName}
              onChange={(e) => setGymName(e.target.value)}
              error={tried ? errors.gymName : null}
            />
            <Field
              label="City or town"
              optional
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <p className="text-sm text-ink-muted">
              The gym starts on trial with the default fees. You can change them on the gym’s page.
            </p>
          </>
        ) : gyms.length === 0 ? (
          <NoGymsNote />
        ) : (
          <SelectField
            label="Gym"
            value={gymId}
            onChange={(e) => setGymId(e.target.value)}
            options={gyms.map((g) => ({ value: g.gym.gym_id, label: g.gym.gym_name }))}
          />
        )}
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || action.busy || !canSubmit}
        >
          {action.busy ? 'Saving…' : creating ? 'Add the gym and approve' : 'Approve'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
