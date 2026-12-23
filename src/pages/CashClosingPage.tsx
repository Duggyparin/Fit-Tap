import { CircleCheck, Coins, TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import Badge from '../components/Badge'
import Button from '../components/Button'
import Card from '../components/Card'
import ErrorNote from '../components/ErrorNote'
import Field from '../components/Field'
import FilterChips from '../components/FilterChips'
import Icon from '../components/Icon'
import KpiCard from '../components/KpiCard'
import PageHeader from '../components/PageHeader'
import Panel from '../components/Panel'
import ProofButton from '../components/ProofButton'
import { receiptLines } from '../lib/proof'
import { CASH_KIND_LABEL, parseCount, type CashDayReport, type CashKind } from '../lib/cash'
import { closeCashDay, useCashDay, useIsOwner, useViewingGym } from '../lib/data'
import { formatDate, formatPeso, formatTime, todayInManila } from '../lib/format'
import { METHOD_LABEL } from '../lib/payments'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { PaymentMethod } from '../types'

const METHODS: PaymentMethod[] = ['cash', 'gcash', 'maya']
const KINDS: CashKind[] = ['new', 'renewal', 'walk_in']
type MethodFilter = 'all' | PaymentMethod
const FILTERS: { value: MethodFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...METHODS.map((m) => ({ value: m as MethodFilter, label: METHOD_LABEL[m] })),
]

// "+₱20.00 over", "₱50.00 short", "Exact"
function differenceText(centavos: number): string {
  if (centavos === 0) return 'Exact'
  return centavos > 0 ? `${formatPeso(centavos)} over` : `${formatPeso(-centavos)} short`
}

// Daily cash closing (#41). Owner: any day, everything. Staff: today, their
// own payments, and the cash count for the whole drawer.
export default function CashClosingPage() {
  const isOwner = useIsOwner()
  const today = todayInManila()
  const [day, setDay] = useState(today)
  const [filter, setFilter] = useState<MethodFilter>('all')
  const report = useCashDay(isOwner ? day : today)
  const r = report.data

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader
        title="Cash closing"
        subtitle={isOwner ? 'Payments of one day, and the cash count' : 'Your payments today, and the cash count'}
      />

      {isOwner ? (
        <Field
          label="Day"
          type="date"
          max={today}
          value={day}
          onChange={(e) => setDay(e.target.value || today)}
          hint={day === today ? 'Today' : formatDate(day)}
        />
      ) : (
        <p className="text-sm text-ink-muted">Today, {formatDate(today)}. Only the owner sees other days and everyone’s totals.</p>
      )}

      <ErrorNote message={report.error} />
      {report.isLoading && <p className="text-sm text-ink-muted">Loading…</p>}

      {r && (
        <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
            <KpiCard label={r.full_view ? 'Total' : 'Your total'} value={formatPeso(r.total_centavos)} hint={`${r.items.length} ${r.items.length === 1 ? 'payment' : 'payments'}`} />
            {METHODS.map((m) => (
              <KpiCard key={m} label={METHOD_LABEL[m]} value={formatPeso(r.by_method[m] ?? 0)} />
            ))}
          </div>

          <Panel title="By type">
            <ul className="divide-y divide-line">
              {KINDS.map((k) => (
                <li key={k} className="flex min-h-12 items-center justify-between px-4">
                  <span>{CASH_KIND_LABEL[k]}</span>
                  <span className="font-semibold tabular-nums">{formatPeso(r.by_kind[k] ?? 0)}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {r.full_view && (
            <Panel title="By staff member">
              {r.by_staff.length === 0 ? (
                <p className="p-4 text-sm text-ink-muted">No payments this day.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {r.by_staff.map((s) => (
                    <li key={s.name} className="flex min-h-12 items-center justify-between gap-3 px-4">
                      <span className="min-w-0 truncate">
                        {s.name} <span className="text-sm text-ink-muted">· {s.count}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{formatPeso(s.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          <CashCount report={r} canClose={isOwner || r.day === today} />

          <Panel title={r.full_view ? 'Every payment' : 'Your payments'}>
            {r.items.length > 0 && (
              <div className="border-b border-line p-4">
                <FilterChips label="Show payments by method" options={FILTERS} value={filter} onChange={setFilter} />
              </div>
            )}
            {r.items.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">No payments this day.</p>
            ) : !r.items.some((i) => filter === 'all' || i.method === filter) ? (
              <p className="p-4 text-sm text-ink-muted">No {METHOD_LABEL[filter as PaymentMethod]} payments this day.</p>
            ) : (
              <ul className="divide-y divide-line">
                {r.items.map((i, n) => (filter !== 'all' && i.method !== filter) ? null : (
                  <li key={`${i.at}-${n}`} className="flex flex-col gap-1 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 font-semibold break-words">{i.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{formatPeso(i.amount_centavos)}</span>
                    </div>
                    <p className="text-sm text-ink-muted">
                      {formatTime(i.at)} · {CASH_KIND_LABEL[i.kind].replace(/s$/, '')} · {METHOD_LABEL[i.method]}
                      {i.reference ? ` ${i.reference}` : ''} · {i.recorded_by}
                    </p>
                    {(i.method === 'gcash' || i.method === 'maya') && (
                    <span>
                      <ProofButton
                        proof={{ method: i.method, hasProof: i.has_proof, proofDeleted: i.proof_deleted, proofPath: i.proof_path }}
                        title={i.name}
                        lines={receiptLines({ amountCentavos: i.amount_centavos, method: i.method, at: i.at, recordedBy: i.recorded_by })}
                      />
                    </span>
                    )}
                    {i.after_closing && (
                      <span>
                        <Badge tone="warning" icon={TriangleAlert}>
                          Changed after closing
                        </Badge>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}

      <p className="text-center text-sm text-ink-muted">FitTap records are not official receipts.</p>
    </div>
  )
}

// "Count the cash": expected vs counted, then save the day's closing.
function CashCount({ report, canClose }: { report: CashDayReport; canClose: boolean }) {
  const online = useOnline()
  const viewing = useViewingGym() !== null
  const action = useAction()
  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const value = parseCount(counted)
  const closing = report.closing
  const expected = report.expected_cash_centavos

  function submit(event: FormEvent) {
    event.preventDefault()
    if (value === null) return setTried(true)
    void action.run(async () => {
      await closeCashDay(report.day, value, note)
      setCounted('')
      setNote('')
      setTried(false)
    })
  }

  return (
    <Card as="section" aria-label="Count the cash">
      <div className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 font-bold text-navy">
          <Icon icon={Coins} size={20} /> Count the cash
        </h2>
        <div className="flex items-center justify-between rounded-lg bg-page p-3">
          <span className="text-sm">Expected cash in the drawer</span>
          <span className="text-lg font-bold tabular-nums">{formatPeso(expected)}</span>
        </div>

        {closing && (
          <div className="flex flex-col gap-1 rounded-lg border border-line p-3 text-sm" role="status">
            <p className="flex items-center gap-2 font-semibold">
              <Icon icon={CircleCheck} size={18} className="text-success" />
              Closed by {closing.closed_by} at {formatTime(closing.closed_at)}
              {closing.closed_at.slice(0, 10) !== report.day ? `, ${formatDate(closing.closed_at.slice(0, 10))}` : ''}
            </p>
            <p>
              Expected {formatPeso(closing.expected_cash_centavos)} · counted{' '}
              {formatPeso(closing.counted_cash_centavos)} ·{' '}
              <span className={closing.difference_centavos < 0 ? 'font-semibold text-danger-text' : 'font-semibold'}>
                {differenceText(closing.difference_centavos)}
              </span>
            </p>
            {closing.note && <p className="text-ink-muted">Note: {closing.note}</p>}
            {closing.expected_cash_centavos !== expected && (
              <p className="font-medium text-warning-text">
                Cash came in after closing: expected is now {formatPeso(expected)}. Count again to close the day again.
              </p>
            )}
          </div>
        )}

        {canClose && !viewing && (
          <form onSubmit={submit} noValidate className="flex flex-col gap-3">
            <Field
              label="Cash counted in the drawer"
              prefix="₱"
              inputMode="decimal"
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
              error={tried && value === null ? 'Enter the amount, for example 1250 or 1250.50.' : null}
            />
            {value !== null && (
              <p className="text-sm">
                Difference:{' '}
                <span className={value - expected < 0 ? 'font-semibold text-danger-text' : 'font-semibold'}>
                  {differenceText(value - expected)}
                </span>
              </p>
            )}
            <Field label="Note" optional value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
            <ErrorNote message={action.error} />
            <Button type="submit" loading={action.busy} disabled={!online || action.busy}>
              {closing ? 'Save the recount' : 'Close the day'}
            </Button>
          </form>
        )}
      </div>
    </Card>
  )
}
