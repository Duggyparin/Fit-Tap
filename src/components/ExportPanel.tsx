import { Download, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { exportGymData } from '../lib/data'
import {
  EXPORT_CONTENTS,
  EXPORT_LABEL,
  exportFileName,
  exportTable,
  MAX_EXPORT_DAYS,
  type ExportKind,
} from '../lib/exportCsv'
import { daysLeft, formatDate, todayInManila } from '../lib/format'
import { downloadCsv, rangeFor } from '../lib/reports'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Field from './Field'
import Icon from './Icon'
import Modal from './Modal'
import Panel from './Panel'

const KINDS: ExportKind[] = ['payments', 'checkins', 'members']

// "Export CSV" (#23): any date range up to a year, plus a members file.
// The owner on Reports; the admin on the gym's admin page (gymId), because
// "View as gym" is read-only. A confirm step says what personal data is in
// the file; every export is logged by the database.
export default function ExportPanel({ gymId = null }: { gymId?: string | null }) {
  const today = todayInManila()
  const month = rangeFor('month', today)
  const [from, setFrom] = useState(month.from)
  const [to, setTo] = useState(month.to)
  const [asking, setAsking] = useState<ExportKind | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const rangeError =
    from > to
      ? 'The start date is after the end date.'
      : daysLeft(to, from) >= MAX_EXPORT_DAYS
        ? 'Export at most one year at a time.'
        : null

  return (
    <Panel title="Export CSV">
      <div className="flex flex-col gap-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" type="date" max={today} value={from} onChange={(e) => setFrom(e.target.value || month.from)} />
          <Field label="To" type="date" max={today} value={to} onChange={(e) => setTo(e.target.value || today)} />
        </div>
        {rangeError && <p className="text-sm font-semibold text-danger">{rangeError}</p>}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {KINDS.map((kind) => (
            <Button
              key={kind}
              variant="secondary"
              icon={Download}
              disabled={kind !== 'members' && rangeError !== null}
              onClick={() => {
                setDone(null)
                setAsking(kind)
              }}
            >
              {kind === 'members' ? 'Members (all)' : EXPORT_LABEL[kind]}
            </Button>
          ))}
        </div>
        {done && (
          <p className="text-sm text-success" role="status">
            {done}
          </p>
        )}
        <p className="text-sm text-ink-muted">
          Files open in Excel or Google Sheets. Photos and chip IDs are never exported. Every export is in the activity log.
        </p>
      </div>
      {asking && (
        <ConfirmExport
          kind={asking}
          gymId={gymId}
          from={from}
          to={to}
          onClose={() => setAsking(null)}
          onDone={(text) => {
            setDone(text)
            setAsking(null)
          }}
        />
      )}
    </Panel>
  )
}

function ConfirmExport({
  kind,
  gymId,
  from,
  to,
  onClose,
  onDone,
}: {
  kind: ExportKind
  gymId: string | null
  from: string
  to: string
  onClose: () => void
  onDone: (text: string) => void
}) {
  const online = useOnline()
  const action = useAction()
  const what = kind === 'members' ? 'all members (not removed ones)' : `${formatDate(from)} to ${formatDate(to)}`

  return (
    <Modal title={`Export ${EXPORT_LABEL[kind].toLowerCase()}?`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p>
          <span className="font-semibold">{EXPORT_LABEL[kind]}</span>, {what}.
        </p>
        <p className="text-sm text-ink-muted">In the file: {EXPORT_CONTENTS[kind]}.</p>
        <div className="flex gap-3 rounded-lg border border-warning bg-warning-soft p-3 text-sm">
          <Icon icon={ShieldAlert} className="shrink-0 text-warning" />
          <p>
            This file has members' personal details. Keep it private: do not post or share it, and delete it when you
            no longer need it (Data Privacy Act).
          </p>
        </div>
        <ErrorNote message={action.error} />
        <Button
          icon={Download}
          loading={action.busy}
          disabled={!online || action.busy}
          onClick={() =>
            action.run(async () => {
              const result = await exportGymData(kind, from, to, gymId)
              downloadCsv(exportFileName(kind, from, to), exportTable(result))
              const n = result.rows.length
              onDone(`Downloaded ${EXPORT_LABEL[kind].toLowerCase()}: ${n} ${n === 1 ? 'row' : 'rows'}.`)
            })
          }
        >
          {action.busy ? 'Preparing…' : 'Download CSV'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  )
}
