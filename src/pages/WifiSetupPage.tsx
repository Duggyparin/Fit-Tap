import { ArrowLeft, Bluetooth, CircleCheck, Lock, RefreshCw, TriangleAlert, Wifi } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import Button from '../components/Button'
import ErrorNote from '../components/ErrorNote'
import Field from '../components/Field'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import Spinner from '../components/Spinner'
import HotspotTips from '../components/wifi/HotspotTips'
import { LIVE } from '../lib/supabase'
import {
  bluetoothSupport,
  connectBluetooth,
  isIPhone,
  PairingFailed,
  signalWords,
  SIMULATED_CODE,
  simulatedScanner,
  type BluetoothSupport,
  type ScannedNetwork,
  type ScannerSetupLink,
  type WifiResult,
} from '../lib/wifiSetup'

type Method = 'bluetooth' | 'page'

// Scanners > Set up scanner Wi-Fi (#34 Bluetooth, #36 FitTap-Setup page).
// Used on the spot, with the scanner in setup mode. Works without the
// scanner being online; nothing here goes through the FitTap server.
export default function WifiSetupPage() {
  const [support, setSupport] = useState<BluetoothSupport | null>(null)
  const [method, setMethod] = useState<Method | null>(null)
  // Sample data: a simulated scanner, so the Bluetooth flow works anywhere.
  const simulated = !LIVE

  useEffect(() => {
    let alive = true
    void bluetoothSupport().then((s) => {
      if (!alive) return
      setSupport(s)
      setMethod(s === 'yes' || simulated ? 'bluetooth' : 'page')
    })
    return () => {
      alive = false
    }
  }, [simulated])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <Link to="/scanners" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary">
        <Icon icon={ArrowLeft} size={18} />
        Scanners
      </Link>
      <PageHeader title="Set up scanner Wi-Fi" subtitle="Do this next to the scanner" />

      <section className="rounded-xl border border-line bg-card p-4 text-sm">
        <h2 className="font-bold text-navy">1. Put the scanner in setup mode</h2>
        <ul className="mt-2 ml-5 list-disc">
          <li>It starts by itself when it has no Wi-Fi, or cannot connect for 2 minutes.</li>
          <li>
            Or hold the scanner’s <strong>setup button for 5 seconds</strong>.
          </li>
        </ul>
        <p className="mt-2">
          The screen then shows <strong>“Wi-Fi setup”</strong>, a code and a name like{' '}
          <strong>FitTap-Setup-7A3C</strong>. Setup mode ends after 5 minutes; hold the button
          again if it does.
        </p>
      </section>

      <HotspotTips />

      {method === null ? (
        <p className="flex items-center gap-2 text-sm text-ink-muted">
          <Spinner /> Checking this browser…
        </p>
      ) : (
        <>
          <div role="tablist" aria-label="How to send the Wi-Fi details" className="grid grid-cols-2 gap-2">
            {(
              [
                ['bluetooth', 'Bluetooth', Bluetooth],
                ['page', 'FitTap-Setup page', Wifi],
              ] as const
            ).map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={method === value}
                onClick={() => setMethod(value)}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-sm font-semibold ${
                  method === value ? 'border-primary bg-primary text-card' : 'border-line bg-card'
                }`}
              >
                <Icon icon={icon} size={18} />
                {label}
              </button>
            ))}
          </div>

          {method === 'bluetooth' ? (
            support === 'yes' || simulated ? (
              <BluetoothFlow simulated={simulated && support !== 'yes'} onUsePage={() => setMethod('page')} />
            ) : (
              <NoBluetooth support={support!} onUsePage={() => setMethod('page')} />
            )
          ) : (
            <SetupPageSteps />
          )}
        </>
      )}
    </div>
  )
}

function NoBluetooth({ support, onUsePage }: { support: BluetoothSupport; onUsePage: () => void }) {
  const why =
    support === 'iphone'
      ? 'iPhones and iPads cannot use Bluetooth from a website (in any browser).'
      : support === 'off'
        ? 'Bluetooth is off or missing on this device. Turn it on, then reload this page.'
        : 'This browser cannot use Bluetooth from a website. Chrome on Android or on a computer can.'
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <p>{why}</p>
      <Button onClick={onUsePage}>Use the FitTap-Setup page instead</Button>
    </div>
  )
}

// ---------- #34 Bluetooth ----------

type Step =
  | { name: 'start' }
  | { name: 'working'; text: string }
  | { name: 'pick'; networks: ScannedNetwork[] }
  | { name: 'done'; ssid: string }
  | { name: 'pairing_failed' }

const RESULT_TEXT: Record<Exclude<WifiResult, 'ok'>, string> = {
  wrong_password: 'The scanner could not join: the password is wrong. Nothing was saved.',
  not_found:
    'The scanner cannot see that network. Is it 2.4 GHz, switched on and close enough? Nothing was saved.',
  failed: 'The scanner could not join that network. Nothing was saved. Try again.',
}

function BluetoothFlow({ simulated, onUsePage }: { simulated: boolean; onUsePage: () => void }) {
  const [link, setLink] = useState<ScannerSetupLink | null>(null)
  const [step, setStep] = useState<Step>({ name: 'start' })
  const [error, setError] = useState<string | null>(null)
  // The network last tried, so a wrong password does not mean picking it again.
  const [lastSsid, setLastSsid] = useState<string | null>(null)
  // Sample data: stands in for the phone's own "enter the code" prompt.
  const [askCode, setAskCode] = useState<((ok: boolean) => void) | null>(null)

  useEffect(() => () => link?.disconnect(), [link])

  async function connect() {
    setError(null)
    setStep({ name: 'working', text: 'Connecting…' })
    try {
      const next = simulated ? simulatedScanner() : await connectBluetooth()
      setLink(next)
      await scan(next)
    } catch (problem) {
      // Closing Chrome's device list is not an error.
      if (problem instanceof Error && problem.name === 'NotFoundError') {
        setStep({ name: 'start' })
        return
      }
      setError(problem instanceof Error ? problem.message : String(problem))
      setStep({ name: 'start' })
    }
  }

  async function scan(current = link) {
    if (!current) return
    setStep({ name: 'working', text: 'The scanner is looking for networks…' })
    try {
      setStep({ name: 'pick', networks: await current.scan() })
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem))
      setStep({ name: 'start' })
    }
  }

  async function send(ssid: string, password: string) {
    if (!link) return
    setError(null)
    setLastSsid(ssid)
    try {
      if (simulated) {
        const ok = await new Promise<boolean>((resolve) => setAskCode(() => resolve))
        setAskCode(null)
        if (!ok) throw new PairingFailed('wrong code')
      }
      setStep({ name: 'working', text: 'Sending… your phone may ask for the code on the scanner’s screen.' })
      const result = await link.sendWifi(ssid, password, (s) => {
        if (s === 'trying') setStep({ name: 'working', text: `The scanner is trying “${ssid}”…` })
      })
      if (result === 'ok') {
        setStep({ name: 'done', ssid })
        link.disconnect()
      } else {
        setError(RESULT_TEXT[result])
        setStep({ name: 'pick', networks: step.name === 'pick' ? step.networks : [] })
      }
    } catch (problem) {
      if (problem instanceof PairingFailed) setStep({ name: 'pairing_failed' })
      else {
        setError(problem instanceof Error ? problem.message : String(problem))
        setStep({ name: 'start' })
      }
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <h2 className="font-bold text-navy">2. Send the Wi-Fi details by Bluetooth</h2>
      {simulated && (
        <p className="rounded-lg bg-page p-2 text-sm">
          Sample data: a simulated scanner answers. Its code is <strong>{SIMULATED_CODE}</strong>;
          the password “wrongpass” acts as a wrong password.
        </p>
      )}
      <ErrorNote message={error} />

      {step.name === 'start' && (
        <>
          <p className="text-sm">
            Chrome shows nearby scanners. Pick the <strong>FitTap-…</strong> whose name matches the
            scanner’s screen.
          </p>
          <Button icon={Bluetooth} onClick={() => void connect()}>
            Connect by Bluetooth
          </Button>
        </>
      )}

      {step.name === 'working' && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {step.text}
        </p>
      )}

      {step.name === 'pick' && (
        <PickNetwork
          networks={step.networks}
          initialSsid={lastSsid}
          scannerName={link?.name ?? 'the scanner'}
          onRescan={() => void scan()}
          onSend={(ssid, password) => void send(ssid, password)}
        />
      )}

      {step.name === 'done' && (
        <div role="status" className="flex flex-col items-center gap-2 py-4 text-center">
          <Icon icon={CircleCheck} size={48} className="text-success" />
          <p className="text-lg font-bold">Connected to “{step.ssid}”</p>
          <p className="text-sm text-ink-muted">
            The scanner saved it and restarts. It shows Online on the Scanners page within about 1
            minute. It is kept on the scanner as “Set on the scanner”.
          </p>
          <Link to="/scanners" className="mt-2 min-h-11 font-semibold text-primary underline">
            Back to Scanners
          </Link>
        </div>
      )}

      {step.name === 'pairing_failed' && (
        <CodeFallback link={link} onUsePage={onUsePage} onRetry={() => void connect()} />
      )}

      {askCode && <SimulatedCodePrompt onDone={(ok) => askCode(ok)} />}
    </section>
  )
}

function PickNetwork({
  networks,
  initialSsid,
  scannerName,
  onRescan,
  onSend,
}: {
  networks: ScannedNetwork[]
  initialSsid: string | null
  scannerName: string
  onRescan: () => void
  onSend: (ssid: string, password: string) => void
}) {
  const listed = initialSsid !== null && networks.some((n) => n.ssid === initialSsid)
  // '' = other (hidden) network
  const [chosen, setChosen] = useState<string | null>(
    initialSsid === null ? null : listed ? initialSsid : '',
  )
  const [other, setOther] = useState(initialSsid !== null && !listed ? initialSsid : '')
  const [password, setPassword] = useState('')
  const [tried, setTried] = useState(false)
  const pick = networks.find((n) => n.ssid === chosen)
  const ssid = chosen === '' ? other : (chosen ?? '')
  const needsPassword = chosen === '' || (pick?.secured ?? true)
  const problem = !ssid.trim()
    ? 'Choose a network.'
    : needsPassword && (password.length < 8 || password.length > 63)
      ? 'A Wi-Fi password has 8 to 63 characters.'
      : null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (problem) return setTried(true)
    onSend(ssid, needsPassword ? password : '')
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="text-sm">
        Connected to <strong>{scannerName}</strong>. Networks it can see (2.4 GHz only):
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Network</legend>
        {networks.map((n) => (
          <label
            key={n.ssid}
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 ${
              chosen === n.ssid ? 'border-primary bg-page' : 'border-line'
            }`}
          >
            <input type="radio" name="network" className="size-5 accent-primary" checked={chosen === n.ssid} onChange={() => setChosen(n.ssid)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{n.ssid}</span>
              <span className="text-xs text-ink-muted">{signalWords(n.rssi)}</span>
            </span>
            {n.secured && <Icon icon={Lock} size={16} className="text-ink-muted" />}
          </label>
        ))}
        <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 ${chosen === '' ? 'border-primary bg-page' : 'border-line'}`}>
          <input type="radio" name="network" className="size-5 accent-primary" checked={chosen === ''} onChange={() => setChosen('')} />
          <span className="font-semibold">Other network (type its name)</span>
        </label>
      </fieldset>
      <Button variant="secondary" icon={RefreshCw} onClick={onRescan}>
        Look again
      </Button>
      {chosen === '' && (
        <Field label="Network name" autoCapitalize="none" autoComplete="off" value={other} onChange={(e) => setOther(e.target.value)} />
      )}
      {chosen !== null && needsPassword && (
        <Field
          label="Wi-Fi password"
          type="password"
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Your phone will then ask for the 6-digit code on the scanner’s screen."
        />
      )}
      {tried && problem && <p role="alert" className="text-sm font-medium">⚠ {problem}</p>}
      <Button type="submit">Send to the scanner</Button>
      <p className="text-xs text-ink-muted">
        The password goes straight to the scanner over an encrypted Bluetooth link. FitTap does not
        keep it.
      </p>
    </form>
  )
}

// The phone could not pair securely. The code box only confirms it is the
// right scanner: a Wi-Fi password is never sent without the encrypted link
// (decided 2026-12-14), so the FitTap-Setup page is the way forward.
function CodeFallback({
  link,
  onUsePage,
  onRetry,
}: {
  link: ScannerSetupLink | null
  onUsePage: () => void
  onRetry: () => void
}) {
  const [code, setCode] = useState('')
  const [result, setResult] = useState<'ok' | 'wrong' | null>(null)
  const [busy, setBusy] = useState(false)

  async function check(event: FormEvent) {
    event.preventDefault()
    if (!link || !/^\d{6}$/.test(code)) return setResult('wrong')
    setBusy(true)
    try {
      setResult((await link.sendCode(code)) ? 'ok' : 'wrong')
    } catch {
      setResult('wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="flex gap-2 rounded-xl border border-warning p-3 text-sm">
        <Icon icon={TriangleAlert} size={20} className="shrink-0 text-warning" />
        <span>
          Your phone did not finish the secure Bluetooth pairing (no code prompt, a wrong code, or it
          was cancelled). The Wi-Fi password was <strong>not</strong> sent.
        </span>
      </p>
      <Button onClick={onRetry}>Try Bluetooth again</Button>
      <form onSubmit={check} noValidate className="flex flex-col gap-2">
        <Field
          label="Check the scanner’s code"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          hint="Confirms you are connected to the right scanner."
        />
        <Button type="submit" variant="secondary" loading={busy}>
          Check code
        </Button>
      </form>
      {result === 'wrong' && <p role="alert" className="text-sm font-medium">⚠ That code does not match the scanner’s screen.</p>}
      {result === 'ok' && (
        <p role="status" className="text-sm">
          Right scanner. This browser still cannot make the secure link a password needs, so send
          the Wi-Fi details with the FitTap-Setup page instead.
        </p>
      )}
      <Button variant="secondary" icon={Wifi} onClick={onUsePage}>
        Use the FitTap-Setup page instead
      </Button>
    </div>
  )
}

// Sample data only: what the phone's pairing prompt does for a real scanner.
function SimulatedCodePrompt({ onDone }: { onDone: (ok: boolean) => void }) {
  const [code, setCode] = useState('')
  return (
    <Modal title="Bluetooth pairing request" onClose={() => onDone(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onDone(code === SIMULATED_CODE)
        }}
        className="flex flex-col gap-3"
      >
        <p className="text-sm">
          (Simulated phone prompt) “FitTap-7A3C” wants to pair. Enter the code shown on its screen.
        </p>
        <Field label="Code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <Button type="submit">Pair</Button>
        <Button variant="secondary" onClick={() => onDone(false)}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}

// ---------- #36 FitTap-Setup page ----------

function SetupPageSteps() {
  const [phone, setPhone] = useState<'iphone' | 'android'>(isIPhone() ? 'iphone' : 'android')
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4 text-sm">
      <h2 className="font-bold text-navy">2. Use the scanner’s own setup page</h2>
      <p>Works on every phone. The scanner makes its own small Wi-Fi network with a setup page.</p>
      <div role="tablist" aria-label="Your phone" className="grid grid-cols-2 gap-2">
        {(
          [
            ['iphone', 'iPhone'],
            ['android', 'Android'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={phone === value}
            onClick={() => setPhone(value)}
            className={`min-h-11 rounded-xl border font-semibold ${phone === value ? 'border-primary bg-page' : 'border-line'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <ol className="ml-5 flex list-decimal flex-col gap-2">
        {phone === 'iphone' ? (
          <>
            <li>
              Hotspot on <strong>this same iPhone</strong>? First turn Personal Hotspot on with{' '}
              <strong>Maximize Compatibility</strong>, and note its name and password (Settings ›
              Personal Hotspot).
            </li>
            <li>
              Settings › <strong>Wi-Fi</strong> › join <strong>FitTap-Setup-XXXX</strong> (the name on
              the scanner). Password: the <strong>8-digit code</strong> on the scanner’s screen.
            </li>
          </>
        ) : (
          <li>
            Settings › <strong>Wi-Fi</strong> › join <strong>FitTap-Setup-XXXX</strong> (the name on the
            scanner). Password: the <strong>8-digit code</strong> on the scanner’s screen. If the
            phone says “No internet”, choose <strong>Stay connected</strong>.
          </li>
        )}
        <li>
          The setup page opens by itself. If it does not, open the browser and go to{' '}
          <strong>http://192.168.4.1</strong>.
        </li>
        <li>
          Pick your network from the list (strongest first), type its password and press{' '}
          <strong>Connect</strong>. The scanner tries it right away and says “Connected” or “Wrong
          password”. Nothing is saved if it fails.
        </li>
        <li>
          When it says “Connected”, the scanner restarts. Rejoin your normal Wi-Fi
          {phone === 'iphone' ? ' (and leave FitTap-Setup in Wi-Fi settings)' : ''}. The scanner
          shows Online on the Scanners page within about 1 minute.
        </li>
      </ol>
      <p className="text-ink-muted">
        A network set this way stays on the scanner (“Set on the scanner”) and is tried first. To add
        backup networks for all scanners, use Settings › Scanner Wi-Fi while they are online.
      </p>
    </section>
  )
}
