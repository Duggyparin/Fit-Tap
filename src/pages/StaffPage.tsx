import { Clock, UserPlus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import Button from '../components/Button'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import ErrorNote from '../components/ErrorNote'
import Field from '../components/Field'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import {
  addStaff,
  cancelStaffInvite,
  setStaffActive,
  useIsOwner,
  useStaff,
  useStaffInvites,
  useViewingGym,
} from '../lib/data'
import { formatDate } from '../lib/format'
import { accountLook } from '../lib/status'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { AppUser, StaffInvite } from '../types'

const EMAIL = /^\S+@\S+\.\S+$/

// Who can sign in to this gym. The owner adds staff by their Google email;
// they get in the first time they use "Continue with Google" with it.
export default function StaffPage() {
  const users = useStaff().data
  const invites = useStaffInvites().data
  const viewing = useViewingGym() !== null
  const canManage = useIsOwner() && !viewing
  const online = useOnline()
  const [adding, setAdding] = useState(false)
  const [toggling, setToggling] = useState<AppUser | null>(null)
  const [removing, setRemoving] = useState<StaffInvite | null>(null)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageHeader
        title="Staff"
        subtitle={
          canManage
            ? 'Add staff by their Google email. They sign in with “Continue with Google”.'
            : 'Who can sign in to this gym. Only the owner can add staff.'
        }
        action={
          canManage && (
            <Button icon={UserPlus} onClick={() => setAdding(true)} disabled={!online}>
              Add staff
            </Button>
          )
        }
      />

      <ul className="divide-y divide-line rounded-xl border border-line bg-card">
        {users.map((user) => (
          <li key={user.user_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="font-semibold">{user.display_name}</p>
              <p className="text-sm break-all text-ink-muted">{user.email}</p>
              <p className="text-sm font-medium capitalize">{user.role}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge {...accountLook(user.is_active)} />
              {canManage && user.role === 'staff' && (
                <Button variant="secondary" disabled={!online} onClick={() => setToggling(user)}>
                  {user.is_active ? 'Turn off' : 'Turn on'}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {canManage && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold text-navy">Waiting for first sign-in</h2>
          {invites.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No one waiting"
              text="Staff you add appear here until they sign in with Google."
            />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-card">
              {invites.map((invite) => (
                <li
                  key={invite.invite_id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{invite.display_name}</p>
                    <p className="text-sm break-all text-ink-muted">{invite.email}</p>
                    <p className="text-sm text-ink-muted">Added {formatDate(invite.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="warning" icon={Clock} label="Not signed in yet" />
                    <Button variant="secondary" disabled={!online} onClick={() => setRemoving(invite)}>
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {adding && <AddStaffDialog onClose={() => setAdding(false)} />}
      {toggling && (
        <ConfirmDialog
          title={toggling.is_active ? 'Turn off this account?' : 'Turn this account on again?'}
          message={
            toggling.is_active
              ? `${toggling.display_name} will lose access to FitTap at once. You can turn the account on again later.`
              : `${toggling.display_name} will be able to sign in again.`
          }
          confirmText={toggling.is_active ? 'Turn off' : 'Turn on'}
          onClose={() => setToggling(null)}
          onConfirm={async () => {
            await setStaffActive(toggling.user_id, !toggling.is_active)
            setToggling(null)
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this invite?"
          message={`${removing.email} will not get access when they sign in.`}
          confirmText="Remove"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await cancelStaffInvite(removing.invite_id)
            setRemoving(null)
          }}
        />
      )}
    </div>
  )
}

function AddStaffDialog({ onClose }: { onClose: () => void }) {
  const online = useOnline()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [tried, setTried] = useState(false)
  const action = useAction()
  const errors = {
    name: !name.trim() ? 'Enter the staff member’s name.' : null,
    email: !EMAIL.test(email.trim()) ? 'Enter their Google (Gmail) address.' : null,
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (errors.name || errors.email) return setTried(true)
    void action.run(async () => {
      await addStaff(name, email)
      onClose()
    })
  }

  return (
    <Modal title="Add staff" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label="Name"
          data-autofocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={tried ? errors.name : null}
        />
        <Field
          label="Google email"
          type="email"
          placeholder="name@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={tried ? errors.email : null}
          hint="The address they use with “Continue with Google”."
        />
        <p className="text-sm text-ink-muted">
          Staff can register members, renew, link cards, check members in and record walk-ins. They
          cannot change plans or settings.
        </p>
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || action.busy}
        >
          {action.busy ? 'Saving…' : 'Add staff'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
