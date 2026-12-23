import {
  ArrowRightLeft,
  CircleAlert,
  CircleCheck,
  CircleDot,
  Clock,
  Gauge,
  ImagePlus,
  MessageSquare,
  Package,
  PlusCircle,
  ScanLine,
  Send,
  Wifi,
  X,
} from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import {
  IMAGE_ACCEPT,
  looksLikePicture,
  pictureProblem,
  supportPhotoFromFile,
  type PictureProblemText,
  type ReadMethod,
} from '../../lib/photo'
import PictureNote from '../PictureNote'
import {
  ADMIN_STATUS_LABEL,
  durationWords,
  MAX_PHOTOS,
  MAX_TEXT,
  SEVERITY_INFO,
  STATUS_LABEL,
  when,
} from '../../lib/support'
import type { StatusLook } from '../../lib/status'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import { signalWords } from '../../lib/wifiSetup'
import type { ScannerSnapshot, TicketEvent, TicketSeverity, TicketStatus } from '../../types'
import Button from '../Button'
import ErrorNote from '../ErrorNote'
import Icon from '../Icon'
import StatusBadge from '../StatusBadge'

// ---------- Badges ----------

const SEVERITY_LOOK: Record<TicketSeverity, StatusLook> = {
  critical: { tone: 'danger', icon: CircleAlert, label: 'Critical' },
  high: { tone: 'warning', icon: Gauge, label: 'High' },
  medium: { tone: 'muted', icon: Gauge, label: 'Medium' },
  low: { tone: 'muted', icon: CircleDot, label: 'Low' },
}

export function SeverityBadge({ severity }: { severity: TicketSeverity }) {
  return <StatusBadge {...SEVERITY_LOOK[severity]} />
}

export function TicketStatusBadge({ status, admin = false }: { status: TicketStatus; admin?: boolean }) {
  const label = (admin ? ADMIN_STATUS_LABEL : STATUS_LABEL)[status]
  const look: StatusLook =
    status === 'resolved' || status === 'closed'
      ? { tone: 'success', icon: CircleCheck, label }
      : status === 'waiting_owner'
        ? { tone: 'warning', icon: Clock, label }
        : { tone: 'muted', icon: CircleDot, label }
  return <StatusBadge {...look} />
}

// ---------- Photos ----------

// Pick up to 3 photos; each is made small on the phone before upload.
export function PhotoPicker({
  photos,
  onChange,
  disabled = false,
}: {
  photos: string[]
  onChange: (photos: string[]) => void
  disabled?: boolean
}) {
  const id = useId()
  const [error, setError] = useState<string | null>(null)
  const [problem, setProblem] = useState<PictureProblemText | null>(null)
  const [method, setMethod] = useState<ReadMethod | null>(null)
  const [busy, setBusy] = useState(false)

  async function add(files: FileList | null) {
    if (!files) return
    setError(null)
    setProblem(null)
    setBusy(true)
    try {
      const room = MAX_PHOTOS - photos.length
      const picked = [...files].filter(looksLikePicture).slice(0, room)
      const made = await Promise.all(picked.map((f) => supportPhotoFromFile(f)))
      onChange([...photos, ...made.map((m) => m.url)])
      setMethod(made.some((m) => m.method === 'fallback') ? 'fallback' : null)
      if (files.length > room) setError(`Add at most ${MAX_PHOTOS} photos.`)
    } catch (e) {
      setProblem(pictureProblem(e))
      setMethod(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <span key={i} className="relative">
            <img src={p} alt={`Photo ${i + 1}`} className="size-20 rounded-lg border border-line object-cover" />
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => onChange(photos.filter((_, j) => j !== i))}
              className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-navy text-card"
            >
              <Icon icon={X} size={14} />
            </button>
          </span>
        ))}
        {photos.length < MAX_PHOTOS && (
          <label
            htmlFor={id}
            className={`flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line text-xs text-ink-muted ${
              disabled || busy ? 'opacity-50' : ''
            }`}
          >
            <Icon icon={ImagePlus} size={20} />
            {busy ? 'Adding…' : 'Photo'}
            <input
              id={id}
              type="file"
              accept={IMAGE_ACCEPT}
              multiple
              disabled={disabled || busy}
              className="sr-only"
              onChange={(e) => {
                void add(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
        )}
      </div>
      <p className="text-xs text-ink-muted">
        Up to {MAX_PHOTOS} photos, for example the scanner’s screen. Please don’t send photos of members.
      </p>
      {error && <p className="text-sm font-medium">⚠ {error}</p>}
      <PictureNote problem={problem} method={method} />
    </div>
  )
}

export function Attachments({ urls }: { urls?: string[] }) {
  if (!urls?.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <a key={i} href={u} target="_blank" rel="noreferrer" aria-label={`Open photo ${i + 1}`}>
          <img src={u} alt={`Photo ${i + 1}`} className="size-24 rounded-lg border border-line object-cover" />
        </a>
      ))}
    </div>
  )
}

// ---------- The scanner, as it was when the ticket was made ----------

export function ScannerSnapshotBox({ snapshot }: { snapshot: ScannerSnapshot }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-line bg-page p-3 text-sm">
      <div className="col-span-2 flex items-center gap-2 font-semibold">
        <Icon icon={ScanLine} size={18} className="text-ink-muted" />
        {snapshot.scanner_name}
      </div>
      <div>
        <dt className="text-ink-muted">Status then</dt>
        <dd className="font-medium">
          {snapshot.online
            ? 'Online'
            : snapshot.offline_minutes !== null
              ? `Offline for ${durationWords(snapshot.offline_minutes * 60_000)}`
              : 'Offline'}
        </dd>
      </div>
      <div>
        <dt className="text-ink-muted">Last seen</dt>
        <dd className="font-medium">{snapshot.last_seen_at ? when(snapshot.last_seen_at) : 'Never'}</dd>
      </div>
      <div>
        <dt className="text-ink-muted">Firmware</dt>
        <dd className="font-medium">{snapshot.firmware_version ?? 'Unknown'}</dd>
      </div>
      {snapshot.wifi_ssid && (
        <div>
          <dt className="text-ink-muted">Wi-Fi</dt>
          <dd className="flex items-center gap-1 font-medium">
            <Icon icon={Wifi} size={14} />
            {snapshot.wifi_ssid}
            {snapshot.wifi_rssi != null && ` · ${signalWords(snapshot.wifi_rssi)}`}
          </dd>
        </div>
      )}
    </dl>
  )
}

// ---------- Timeline ----------

export function TicketTimeline({
  events,
  admin = false,
}: {
  events: (TicketEvent & { actorName: string })[]
  admin?: boolean
}) {
  const statusText = (v: string | null) =>
    v ? (admin ? ADMIN_STATUS_LABEL : STATUS_LABEL)[v as TicketStatus] ?? v : ''
  return (
    <ol className="flex flex-col gap-3" aria-label="Ticket history">
      {events.map((e) => {
        const fromFitTap = e.actor_role !== 'gym'
        const icon =
          e.kind === 'comment'
            ? MessageSquare
            : e.kind === 'created'
              ? PlusCircle
              : e.kind === 'spare_sent'
                ? Package
                : e.kind === 'back_online'
                  ? Wifi
                  : ArrowRightLeft
        const text =
          e.kind === 'created'
            ? 'opened the ticket'
            : e.kind === 'status'
              ? `changed the status: ${statusText(e.from_value)} → ${statusText(e.to_value)}`
              : e.kind === 'severity'
                ? `changed the urgency: ${SEVERITY_INFO[e.from_value as TicketSeverity]?.label ?? e.from_value} → ${
                    SEVERITY_INFO[e.to_value as TicketSeverity]?.label ?? e.to_value
                  }`
                : e.kind === 'spare_sent'
                  ? 'sent a spare scanner'
                  : e.kind === 'back_online'
                    ? `The scanner is back online${e.to_value ? ` (${when(e.to_value)})` : ''}`
                    : null
        return (
          <li key={e.event_id} className="flex gap-3">
            <span
              className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${
                fromFitTap ? 'bg-primary/10 text-primary' : 'bg-page text-ink-muted'
              }`}
            >
              <Icon icon={icon} size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                {e.kind !== 'back_online' && <strong>{e.actorName}</strong>} {text}
                <span className="text-ink-muted"> · {when(e.created_at)}</span>
              </p>
              {e.body && (
                <p
                  className={`mt-1 rounded-xl p-3 text-sm break-words whitespace-pre-wrap ${
                    fromFitTap ? 'bg-primary/5' : 'border border-line bg-card'
                  }`}
                >
                  {e.body}
                </p>
              )}
              <Attachments urls={e.attachment_urls} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// ---------- Comment box ----------

export function CommentBox({
  label,
  onSend,
  disabled = false,
}: {
  label: string
  onSend: (body: string, photos: string[]) => Promise<void>
  disabled?: boolean
}) {
  const id = useId()
  const online = useOnline()
  const action = useAction()
  const [body, setBody] = useState('')
  const [photos, setPhotos] = useState<string[]>([])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim() && photos.length === 0) return
    void action.run(async () => {
      await onSend(body, photos)
      setBody('')
      setPhotos([])
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={MAX_TEXT}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        disabled={disabled}
        className="min-h-24 w-full rounded-lg border border-line bg-card p-3 text-base focus:border-primary focus:outline-none"
      />
      <PhotoPicker photos={photos} onChange={setPhotos} disabled={disabled} />
      <ErrorNote message={action.error} />
      <Button
        type="submit"
        icon={Send}
        loading={action.busy}
        disabled={disabled || !online || (!body.trim() && photos.length === 0)}
      >
        {action.busy ? 'Sending…' : 'Send'}
      </Button>
    </form>
  )
}
