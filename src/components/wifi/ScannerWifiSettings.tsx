import { ArrowDown, ArrowUp, CircleCheck, Plus, Trash2, TriangleAlert, Wifi } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  forgetLocalNetwork,
  MAX_WIFI_NETWORKS,
  saveWifiNetworks,
  useGym,
  useScanners,
  useWifiNetworks,
  wifiNetworkProblem,
  type WifiNetworkInput,
} from '../../lib/data'
import { messageFor } from '../../lib/errors'
import { signalWords } from '../../lib/wifiSetup'
import { useAction } from '../../lib/useAction'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Icon from '../Icon'
import Panel from '../Panel'
import HotspotTips from './HotspotTips'

// A row being edited. hasPassword: what is saved now (passwords are never shown).
interface Draft extends WifiNetworkInput {
  key: string
  hasPassword: boolean
  changingPassword: boolean
}

// Settings > Scanner Wi-Fi (#35): up to 3 networks the gym's scanners try in
// order, the order warning, and what each scanner reports. Owner only.
export default function ScannerWifiSettings({ disabled }: { disabled: boolean }) {
  const saved = useWifiNetworks()
  const gym = useGym().data
  const scanners = useScanners().data
  const action = useAction()
  const [drafts, setDrafts] = useState<Draft[] | null>(null) // null = not editing
  const [adding, setAdding] = useState(false)
  const [done, setDone] = useState(false)
  const [forgetting, setForgetting] = useState<{ id: string; name: string; ssid: string } | null>(null)

  const rows: Draft[] =
    drafts ??
    saved.map((n) => ({
      key: n.network_id,
      network_id: n.network_id,
      ssid: n.ssid,
      password: null,
      hasPassword: n.has_password,
      changingPassword: false,
    }))
  const editing = drafts !== null

  function change(next: Draft[]) {
    setDrafts(next)
    setDone(false)
  }
  function move(index: number, by: number) {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    next.splice(index + by, 0, row)
    change(next)
  }

  function save() {
    void action.run(async () => {
      await saveWifiNetworks(rows.map((r) => ({ network_id: r.network_id, ssid: r.ssid, password: r.password })))
      setDrafts(null)
      setDone(true)
    })
  }

  return (
    <Panel title="Scanner Wi-Fi">
      <div className="flex flex-col gap-4 p-4">
        <p className="text-sm text-ink-muted">
          Up to {MAX_WIFI_NETWORKS} networks your scanners try, top first. Passwords are kept
          encrypted and are never shown again after saving. Scanners pick up changes within about 2
          minutes while they are online.
        </p>

        <p role="note" className="flex gap-2 rounded-xl border border-warning bg-card p-3 text-sm">
          <Icon icon={TriangleAlert} size={20} className="shrink-0 text-warning" />
          <span>
            <strong>Changing your hotspot’s name or password?</strong> Add the NEW details here
            first, wait until every scanner below says “Has the latest list”, and only then change
            the phone. Otherwise the scanner goes offline and needs{' '}
            <Link to="/scanners/wifi-setup" className="font-semibold text-primary underline">
              Wi-Fi setup
            </Link>
            .
          </span>
        </p>

        {rows.length === 0 ? (
          <p className="rounded-xl border border-line bg-page p-4 text-sm">
            No networks yet. Add your gym Wi-Fi or hotspot. Until then, scanners use the network
            they were set up with.
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {rows.map((row, i) => (
              <li key={row.key} className="rounded-xl border border-line bg-card p-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-page font-bold text-navy">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words">{row.ssid}</p>
                    <p className="text-sm text-ink-muted">
                      {row.password !== null
                        ? row.password === ''
                          ? 'Open network (no password)'
                          : 'New password (saved when you press Save)'
                        : row.hasPassword
                          ? 'Password saved'
                          : 'Open network (no password)'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${row.ssid} up`}
                      disabled={disabled || i === 0}
                      onClick={() => move(i, -1)}
                      className="flex size-11 items-center justify-center rounded-lg border border-line disabled:opacity-40"
                    >
                      <Icon icon={ArrowUp} size={18} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${row.ssid} down`}
                      disabled={disabled || i === rows.length - 1}
                      onClick={() => move(i, 1)}
                      className="flex size-11 items-center justify-center rounded-lg border border-line disabled:opacity-40"
                    >
                      <Icon icon={ArrowDown} size={18} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${row.ssid}`}
                      disabled={disabled}
                      onClick={() => change(rows.filter((_, j) => j !== i))}
                      className="flex size-11 items-center justify-center rounded-lg border border-line disabled:opacity-40"
                    >
                      <Icon icon={Trash2} size={18} />
                    </button>
                  </div>
                </div>
                {row.changingPassword ? (
                  <div className="mt-3">
                    <Field
                      label={`New password for ${row.ssid}`}
                      type="password"
                      autoComplete="new-password"
                      value={row.password ?? ''}
                      onChange={(e) =>
                        change(rows.map((r, j) => (j === i ? { ...r, password: e.target.value } : r)))
                      }
                      hint="8 to 63 characters. Leave empty for an open network."
                      error={
                        row.password && wifiNetworkProblem(row) ? messageFor(wifiNetworkProblem(row)) : null
                      }
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      change(rows.map((r, j) => (j === i ? { ...r, changingPassword: true, password: '' } : r)))
                    }
                    className="mt-2 min-h-11 text-sm font-semibold text-primary disabled:opacity-40"
                  >
                    Change password
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}

        {adding ? (
          <AddNetwork
            taken={rows.map((r) => r.ssid)}
            onCancel={() => setAdding(false)}
            onAdd={(ssid, password) => {
              change([
                ...rows,
                { key: `new-${Date.now()}`, network_id: null, ssid, password, hasPassword: password !== '', changingPassword: false },
              ])
              setAdding(false)
            }}
          />
        ) : (
          rows.length < MAX_WIFI_NETWORKS && (
            <Button variant="secondary" icon={Plus} disabled={disabled} onClick={() => setAdding(true)}>
              Add network
            </Button>
          )
        )}

        <ErrorNote message={action.error} />
        {editing && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={save} loading={action.busy} disabled={disabled}>
              {action.busy ? 'Saving…' : 'Save networks'}
            </Button>
            <Button variant="secondary" onClick={() => setDrafts(null)} disabled={action.busy}>
              Undo changes
            </Button>
          </div>
        )}
        {done && (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold">
            <Icon icon={CircleCheck} className="text-success" />
            Saved. Online scanners get the new list within about 2 minutes.
          </p>
        )}

        <HotspotTips />

        <h3 className="mt-2 font-bold text-navy">Your scanners</h3>
        {scanners.length === 0 ? (
          <p className="text-sm text-ink-muted">No scanner yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {scanners.map(({ scanner, online }) => {
              const reports = scanner.wifi_version_applied != null
              const latest = reports && scanner.wifi_version_applied === (gym.wifi_version ?? 0)
              return (
                <li key={scanner.scanner_id} className="rounded-xl border border-line bg-card p-3 text-sm">
                  <p className="flex items-center gap-2 font-semibold">
                    <Icon icon={Wifi} size={18} className="text-ink-muted" />
                    {scanner.scanner_name}
                  </p>
                  {!reports ? (
                    <p className="text-ink-muted">
                      Firmware {scanner.firmware_version ?? 'unknown'}: Wi-Fi is set in the firmware.
                      Ask FitTap to update it to 1.5.0.
                    </p>
                  ) : (
                    <>
                      <p className={latest ? 'font-medium text-success' : 'font-medium'}>
                        {latest
                          ? 'Has the latest list'
                          : online
                            ? 'Gets the new list within about 2 minutes'
                            : 'Offline: gets the new list when it is back online'}
                      </p>
                      {scanner.wifi_ssid && (
                        <p className="text-ink-muted">
                          {online ? 'On' : 'Last on'}: {scanner.wifi_ssid}
                          {scanner.wifi_rssi != null && ` (${signalWords(scanner.wifi_rssi)})`}
                        </p>
                      )}
                      {scanner.local_ssid && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-page p-2">
                          <span>
                            Set on the scanner: <strong>{scanner.local_ssid}</strong>
                            {scanner.forget_local && (
                              <span className="block text-ink-muted">
                                Will be forgotten once the scanner is on another network.
                              </span>
                            )}
                          </span>
                          {!scanner.forget_local && (
                            <Button
                              variant="secondary"
                              disabled={disabled}
                              onClick={() =>
                                setForgetting({
                                  id: scanner.scanner_id,
                                  name: scanner.scanner_name,
                                  ssid: scanner.local_ssid!,
                                })
                              }
                            >
                              Forget
                            </Button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <Link to="/scanners/wifi-setup" className="min-h-11 text-sm font-semibold text-primary underline">
          Scanner offline or new? Set up its Wi-Fi on the spot
        </Link>
      </div>
      {forgetting && (
        <ConfirmDialog
          title="Forget this network?"
          message={`${forgetting.name} will stop using “${forgetting.ssid}”, which was set on the scanner itself. It does this only while it is connected through one of your saved networks, so it never cuts itself off.`}
          confirmText="Forget network"
          onClose={() => setForgetting(null)}
          onConfirm={async () => {
            await forgetLocalNetwork(forgetting.id)
            setForgetting(null)
          }}
        />
      )}
    </Panel>
  )
}

function AddNetwork({
  taken,
  onAdd,
  onCancel,
}: {
  taken: string[]
  onAdd: (ssid: string, password: string) => void
  onCancel: () => void
}) {
  const [ssid, setSsid] = useState('')
  const [password, setPassword] = useState('')
  const [open, setOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const pass = open ? '' : password
  const problem = taken.includes(ssid)
    ? 'duplicate_ssid'
    : !open && !password
      ? 'password_required'
      : wifiNetworkProblem({ network_id: null, ssid, password: pass })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (problem) return setTried(true)
    onAdd(ssid, pass)
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-xl border border-primary p-3">
      <Field
        label="Network name"
        autoComplete="off"
        autoCapitalize="none"
        value={ssid}
        onChange={(e) => setSsid(e.target.value)}
        hint="Exactly as the phone or router shows it (capital letters count)."
        error={tried && (problem === 'bad_ssid' || problem === 'duplicate_ssid') ? messageFor(problem) : null}
      />
      {!open && (
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={
            tried && (problem === 'bad_wifi_password' || problem === 'password_required')
              ? messageFor(problem)
              : null
          }
        />
      )}
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input type="checkbox" className="size-5 accent-primary" checked={open} onChange={(e) => setOpen(e.target.checked)} />
        Open network (no password)
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit">Add to the list</Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
