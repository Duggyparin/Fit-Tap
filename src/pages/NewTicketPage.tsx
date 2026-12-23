import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import Button from '../components/Button'
import ErrorNote from '../components/ErrorNote'
import Field from '../components/Field'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { PhotoPicker, ScannerSnapshotBox } from '../components/support/TicketParts'
import { createTicket, scannerSnapshot, useScanners } from '../lib/data'
import {
  MAX_TEXT,
  MAX_TITLE,
  SEVERITIES,
  suggestedSeverity,
  TICKET_CATEGORIES,
} from '../lib/support'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { TicketCategory, TicketSeverity } from '../types'

// New ticket (#38): category → suggested urgency (changeable, with its
// response target) → title, description, photos. From the Scanners page the
// scanner's details are attached (?scanner=<id>).
export default function NewTicketPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const online = useOnline()
  const action = useAction()
  const scanners = useScanners().data
  const scanner = scanners.find((s) => s.scanner.scanner_id === params.get('scanner'))?.scanner ?? null
  const snapshot = scanner ? scannerSnapshot(scanner) : null

  const [category, setCategory] = useState<TicketCategory | null>(
    scanner ? (snapshot!.online ? 'scanner_not_working' : 'scanner_offline') : null,
  )
  const [severity, setSeverity] = useState<TicketSeverity | null>(
    category ? suggestedSeverity(category, snapshot?.offline_minutes ?? null) : null,
  )
  const [severityTouched, setSeverityTouched] = useState(false)
  const [title, setTitle] = useState(
    scanner ? `${scanner.scanner_name} scanner ${snapshot!.online ? 'not working' : 'offline'}` : '',
  )
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [tried, setTried] = useState(false)

  const errors = {
    category: !category ? 'Choose what the problem is about.' : null,
    title: !title.trim() ? 'Write a short title.' : null,
  }

  function pickCategory(value: TicketCategory) {
    setCategory(value)
    if (!severityTouched) setSeverity(suggestedSeverity(value, snapshot?.offline_minutes ?? null))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (errors.category || errors.title || !severity) return setTried(true)
    void action.run(async () => {
      const id = await createTicket({
        category: category!,
        severity,
        title,
        description,
        scannerId: scanner?.scanner_id ?? null,
        photos,
      })
      navigate(`/support/tickets/${id}?new=1`, { replace: true })
    })
  }

  // Number only the parts that are shown: "How urgent is it?" appears after a
  // topic is picked.
  const titleNumber = category ? 3 : 2

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <Link to="/support" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary">
        <Icon icon={ArrowLeft} size={18} />
        Support
      </Link>
      <PageHeader title="New ticket" subtitle="FitTap gets it right away" />
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        {snapshot && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">Scanner details (added automatically)</p>
            <ScannerSnapshotBox snapshot={snapshot} />
          </div>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">1. What is it about?</legend>
          <div className="grid grid-cols-2 gap-2">
            {TICKET_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={category === c.value}
                onClick={() => pickCategory(c.value)}
                className={`min-h-14 rounded-xl border px-3 text-left text-sm font-semibold ${
                  category === c.value ? 'border-primary bg-primary text-card' : 'border-line bg-card'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          {tried && errors.category && <p className="text-sm font-medium">⚠ {errors.category}</p>}
        </fieldset>

        {category && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">2. How urgent is it?</legend>
            <p className="text-xs text-ink-muted">Suggested from what you picked. Change it if it’s wrong.</p>
            {SEVERITIES.map((s) => (
              <label
                key={s.value}
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${
                  severity === s.value ? 'border-primary bg-page' : 'border-line bg-card'
                }`}
              >
                <input
                  type="radio"
                  name="severity"
                  className="size-5 accent-primary"
                  checked={severity === s.value}
                  onChange={() => {
                    setSeverity(s.value)
                    setSeverityTouched(true)
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {s.label} <span className="font-normal text-ink-muted">· {s.meaning}</span>
                  </span>
                  <span className="text-xs text-ink-muted">FitTap’s target: {s.target}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <Field
          label={`${titleNumber}. Short title`}
          maxLength={MAX_TITLE}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={tried ? errors.title : null}
          placeholder="Front door scanner shows “Reader not found”"
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-description" className="text-sm font-semibold">
            What happened? <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <textarea
            id="ticket-description"
            rows={5}
            maxLength={MAX_TEXT}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Since when, what the screen shows, what you already tried"
            className="min-h-32 w-full rounded-lg border border-line bg-card p-3 text-base focus:border-primary focus:outline-none"
          />
          <p className="text-xs text-ink-muted">Please don’t write members’ names or phone numbers here.</p>
        </div>
        <PhotoPicker photos={photos} onChange={setPhotos} />

        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online}>
          {action.busy ? 'Sending…' : 'Send ticket'}
        </Button>
        {!online && <p className="text-sm text-ink-muted">Reconnect to the internet to send it.</p>}
      </form>
    </div>
  )
}
