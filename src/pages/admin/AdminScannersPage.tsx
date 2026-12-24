import { ArrowRightLeft, Ban, ChevronDown, ChevronUp, KeyRound, Plus, Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import TokenDialog from '../../components/admin/TokenDialog'
import NoGymsNote from '../../components/admin/NoGymsNote'
import Button from '../../components/Button'
import ConfirmDialog from '../../components/ConfirmDialog'
import ErrorNote from '../../components/ErrorNote'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import PageHeader from '../../components/PageHeader'
import SelectField from '../../components/SelectField'
import StatusBadge from '../../components/StatusBadge'
import {
  moveScanner,
  registerScanner,
  revokeScanner,
  rotateToken,
  setGymDefaultScanner,
  useAdminGyms,
  useAdminScanners,
  type AdminScanner,
} from '../../lib/adminData'
import { formatAgo } from '../../lib/format'
import { HARDWARE_STATUS, scannerStatusLook } from '../../lib/status'
import type { HardwareStatus } from '../../types'
import { useNow } from '../../lib/useNow'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'

type Open =
  | { kind: 'register' }
  | { kind: 'rotate' | 'revoke' | 'move'; item: AdminScanner }
  | { kind: 'token'; name: string; token: string }
  | null

export default function AdminScannersPage() {
  const scanners = useAdminScanners().data
  // Revoked scanners can never work again: keep them out of the way, behind
  // a button, so only the scanners that can be set up are in the list.
  const working = scanners.filter((s) => s.scanner.status === 'active')
  const revoked = scanners.filter((s) => s.scanner.status !== 'active')
  const [showRevoked, setShowRevoked] = useState(false)
  const online = useOnline()
  const now = useNow(30_000)
  const [open, setOpen] = useState<Open>(null)
  const close = () => setOpen(null)
  const makeDefault = useAction()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <PageHeader
        title="Scanners"
        subtitle={`${working.length} working across all gyms${revoked.length ? `, ${revoked.length} revoked` : ''}`}
        action={
          <Button icon={Plus} onClick={() => setOpen({ kind: 'register' })}>
            Register scanner
          </Button>
        }
      />
      <ErrorNote message={makeDefault.error} />
      {working.length === 0 && (
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-muted">
          No working scanner. Use Register scanner to add one.
        </p>
      )}
      <ul className="grid gap-3 lg:grid-cols-2">
        {(showRevoked ? [...working, ...revoked] : working).map((item) => {
          const { scanner, gymName } = item
          const usable =
            scanner.gym_id !== null &&
            scanner.status === 'active' &&
            scanner.hardware_status === 'at_gym'
          return (
            <li key={scanner.scanner_id} className="rounded-xl border border-line bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{scanner.scanner_name}</p>
                  <p className="text-sm text-ink-muted">{gymName ?? 'Not at a gym'}</p>
                </div>
                <StatusBadge {...scannerStatusLook(scanner.status, item.online)} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-ink-muted">Last seen</dt>
                  <dd className="font-medium">
                    {scanner.last_seen_at ? formatAgo(scanner.last_seen_at, now) : 'Never'}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Firmware</dt>
                  <dd className="font-medium">{scanner.firmware_version ?? 'Unknown'}</dd>
                </div>
              </dl>
              {scanner.status === 'active' ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusBadge {...HARDWARE_STATUS[scanner.hardware_status]} />
                  {scanner.is_default && (
                    <span className="text-sm font-semibold">Default scanner</span>
                  )}
                  {scanner.gym_id === null && (
                    <p className="w-full text-sm text-ink-muted">
                      Until you move it to a gym, its screen says “Not active” (firmware 1.6.0) or
                      “Scanner revoked” (1.4.0 and 1.5.0). To test it at home, move it to TEST -
                      FitTap.
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink-muted">
                  Revoked: its token no longer works. Kept for the history.
                </p>
              )}
              {scanner.status === 'active' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    icon={ArrowRightLeft}
                    disabled={!online}
                    onClick={() => setOpen({ kind: 'move', item })}
                  >
                    Move
                  </Button>
                  {usable && !scanner.is_default && (
                    <Button
                      variant="secondary"
                      icon={Star}
                      loading={makeDefault.busy}
                      disabled={!online || makeDefault.busy}
                      onClick={() =>
                        makeDefault.run(() => setGymDefaultScanner(scanner.scanner_id))
                      }
                    >
                      Make default
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    icon={KeyRound}
                    onClick={() => setOpen({ kind: 'rotate', item })}
                  >
                    Rotate token
                  </Button>
                  <Button
                    variant="secondary"
                    icon={Ban}
                    onClick={() => setOpen({ kind: 'revoke', item })}
                  >
                    Revoke
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {revoked.length > 0 && (
        <Button
          variant="secondary"
          icon={showRevoked ? ChevronUp : ChevronDown}
          onClick={() => setShowRevoked((v) => !v)}
          className="self-start"
        >
          {showRevoked ? 'Hide revoked scanners' : `Show revoked scanners (${revoked.length})`}
        </Button>
      )}

      {open?.kind === 'register' && (
        <RegisterDialog
          onClose={close}
          onDone={(name, token) => setOpen({ kind: 'token', name, token })}
        />
      )}
      {open?.kind === 'rotate' && (
        <ConfirmDialog
          title="Rotate token?"
          message={`The old token of “${open.item.scanner.scanner_name}” stops working at once. The scanner stays offline until you put the new token on it.`}
          confirmText="Rotate token"
          onClose={close}
          onConfirm={async () => {
            const token = await rotateToken(open.item.scanner.scanner_id)
            if (token) {
              setOpen({ kind: 'token', name: open.item.scanner.scanner_name, token })
            } else close()
          }}
        />
      )}
      {open?.kind === 'revoke' && (
        <ConfirmDialog
          title="Revoke scanner?"
          message={`“${open.item.scanner.scanner_name}” ${open.item.gymName ? `at ${open.item.gymName}` : `(${HARDWARE_STATUS[open.item.scanner.hardware_status].label.toLowerCase()})`} will be disabled and its token refused.`}
          confirmText="Revoke scanner"
          onClose={close}
          onConfirm={async () => {
            await revokeScanner(open.item.scanner.scanner_id)
            close()
          }}
        />
      )}
      {open?.kind === 'move' && <MoveDialog item={open.item} onClose={close} />}
      {open?.kind === 'token' && (
        <TokenDialog scannerName={open.name} token={open.token} onClose={close} />
      )}
    </div>
  )
}

function RegisterDialog({
  onClose,
  onDone,
}: {
  onClose: () => void
  onDone: (name: string, token: string) => void
}) {
  const online = useOnline()
  const gyms = useAdminGyms().data
  const [gymId, setGymId] = useState(gyms[0]?.gym.gym_id ?? STOCK)
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  const action = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (!name.trim()) return setTried(true)
    const gym = gymId === STOCK ? null : gymId
    void action.run(async () => onDone(name.trim(), await registerScanner(gym, name)))
  }

  return (
    <Modal title="Register scanner" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {gyms.length === 0 && <NoGymsNote />}
        <SelectField
          label="Gym"
          value={gymId}
          onChange={(e) => setGymId(e.target.value)}
          options={[
            ...gyms.map((g) => ({ value: g.gym.gym_id, label: g.gym.gym_name })),
            { value: STOCK, label: 'No gym yet (in stock)' },
          ]}
        />
        {gymId === STOCK && (
          <p className="-mt-2 text-sm text-ink-muted">
            It is not a gym’s scanner yet. Move it to a gym later with the Move button.
          </p>
        )}
        <Field
          label="Scanner name"
          placeholder="Front door"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={tried && !name.trim() ? 'Name the scanner.' : null}
        />
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || action.busy}
        >
          {action.busy ? 'Saving…' : 'Register and show token'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}

const STOCK = 'stock'

const PLACES: { value: HardwareStatus; label: string; text: string }[] = [
  { value: 'at_gym', label: 'At a gym', text: 'It lets in that gym’s members.' },
  { value: 'in_stock', label: 'In stock', text: 'With you, ready for the next gym.' },
  { value: 'in_repair', label: 'In repair', text: 'Broken or being fixed.' },
]

// C8: move a working scanner. The token and the scanner ID stay the same, so
// nothing new goes on the scanner; at a new gym it only needs that gym's Wi-Fi.
function MoveDialog({ item, onClose }: { item: AdminScanner; onClose: () => void }) {
  const { scanner } = item
  const online = useOnline()
  const gyms = useAdminGyms().data
  const [place, setPlace] = useState<HardwareStatus>(
    scanner.hardware_status === 'at_gym' ? 'in_stock' : 'at_gym',
  )
  const [gymId, setGymId] = useState(
    gyms.find((g) => g.gym.gym_id !== scanner.gym_id)?.gym.gym_id ?? '',
  )
  const [done, setDone] = useState<{ gymName: string; isDefault: boolean } | null>(null)
  const action = useAction()
  const gymName = gyms.find((g) => g.gym.gym_id === gymId)?.gym.gym_name ?? ''
  const same =
    place === scanner.hardware_status && (place !== 'at_gym' || gymId === scanner.gym_id)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online || same || (place === 'at_gym' && !gymId)) return
    void action.run(async () => {
      const result = await moveScanner(scanner.scanner_id, place === 'at_gym' ? gymId : null, place)
      if (place === 'at_gym') setDone({ gymName, isDefault: result.isDefault })
      else onClose()
    })
  }

  if (done) {
    return (
      <Modal title="Now set up the Wi-Fi" onClose={onClose}>
        <div className="flex flex-col gap-4 text-sm">
          <p>
            “{scanner.scanner_name}” now works for <strong>{done.gymName}</strong>
            {done.isDefault ? ' and is its default scanner' : ''}. The token stays the same. At the
            gym, connect it to the gym’s Wi-Fi:
          </p>
          <ol className="ml-5 flex list-decimal flex-col gap-2">
            <li>
              Hold the scanner’s <strong>setup button for 5 seconds</strong>. The screen shows
              FitTap-Setup-XXXX and an 8-digit code.
            </li>
            <li>
              On your phone: Settings › <strong>Wi-Fi</strong> › join{' '}
              <strong>FitTap-Setup-XXXX</strong>. Password: the <strong>8-digit code</strong>.
            </li>
            <li>
              The setup page opens (or go to <strong>http://192.168.4.1</strong>). Choose the
              gym’s Wi-Fi, type its password and press <strong>Connect</strong>.
            </li>
            <li>
              Wait until the scanner’s screen says <strong>“Ready”</strong>. Then tap a member’s
              card to test.
            </li>
          </ol>
          <Button onClick={onClose}>Done</Button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title={`Move “${scanner.scanner_name}”`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">
          Now: {item.gymName ?? HARDWARE_STATUS[scanner.hardware_status].label}
        </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Move it to</legend>
          {PLACES.map((p) => (
            <label
              key={p.value}
              className={`flex min-h-12 items-start gap-3 rounded-xl border p-3 ${
                place === p.value ? 'border-primary bg-primary-soft' : 'border-line bg-card'
              }`}
            >
              <input
                type="radio"
                name="move-place"
                value={p.value}
                checked={place === p.value}
                onChange={() => setPlace(p.value)}
                className="mt-0.5 size-5 shrink-0 accent-primary"
              />
              <span className="text-sm">
                <span className="block font-semibold">{p.label}</span>
                {p.text}
              </span>
            </label>
          ))}
        </fieldset>
        {place === 'at_gym' &&
          (gyms.length === 0 ? (
            <NoGymsNote />
          ) : (
            <SelectField
              label="Gym"
              value={gymId}
              onChange={(e) => setGymId(e.target.value)}
              options={gyms.map((g) => ({ value: g.gym.gym_id, label: g.gym.gym_name }))}
            />
          ))}
        <p className="rounded-xl bg-neutral-soft p-3 text-neutral-text text-sm" role="status">
          {same
            ? 'The scanner is already there. Choose another place.'
            : place === 'at_gym'
              ? `It will work for ${gymName || 'the gym you choose'} only. The token stays the same: nothing new goes on the scanner, it only needs the gym’s Wi-Fi.`
              : 'It will not work for any gym until you move it to a gym: its screen says “Not active” (firmware 1.6.0) or “Scanner revoked” (1.4.0 and 1.5.0). The token stays the same.'}
        </p>
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || action.busy || same || (place === 'at_gym' && !gymId)}
        >
          {action.busy ? 'Moving…' : 'Move scanner'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
