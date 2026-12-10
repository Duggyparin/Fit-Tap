import { ImageIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { BatchCounts } from '../lib/batches'
import { useBatchCards, useBatchEvents, type BatchCardRow } from '../lib/data'
import { formatDate, formatPeso, formatTime } from '../lib/format'
import { METHOD_LABEL } from '../lib/payments'
import { BATCH_STATUS } from '../lib/status'
import Icon from './Icon'
import StatusBadge from './StatusBadge'

// One card order, shown to gym owners and to the platform admin: what was
// ordered, the price, the payment, its timeline, and (once registered) how
// many of its cards are in stock, in use or lost.
export default function BatchCard({
  counts,
  gymName,
  showPrice,
  children,
}: {
  counts: BatchCounts
  gymName?: string
  showPrice: boolean
  children?: ReactNode // actions (owner or admin)
}) {
  const { batch, registered, inStock, linked, blocked } = counts
  const events = useBatchEvents(batch.batch_id)
  // Cards only count once FitTap has registered their UIDs.
  const showCounts = registered > 0 || batch.status === 'received'

  return (
    <li className="rounded-xl border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          {batch.kind === 'branded' && (
            <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-page">
              {batch.logo_url ? (
                <img src={batch.logo_url} alt="Logo for the cards" className="size-full object-contain" />
              ) : (
                <Icon icon={ImageIcon} className="text-ink-muted" />
              )}
            </span>
          )}
          <div className="min-w-0">
            {gymName && <p className="text-sm font-semibold">{gymName}</p>}
            <p className="font-semibold">
              {batch.quantity} {batch.kind === 'plain' ? 'plain' : 'printed'} cards ·{' '}
              {batch.chip_type}
            </p>
            <p className="text-sm text-ink-muted">
              Ordered {formatDate(batch.ordered_at)}
              {showPrice && batch.price_centavos > 0 && ` · ${formatPeso(batch.price_centavos)}`}
            </p>
            {batch.notes && <p className="mt-1 text-sm">“{batch.notes}”</p>}
            {showPrice && batch.quote_note && (
              <p className="mt-1 text-sm text-ink-muted">Quote note: {batch.quote_note}</p>
            )}
            {showPrice && batch.payment_method && (
              <p className="mt-1 text-sm text-ink-muted">
                Paid by {METHOD_LABEL[batch.payment_method]}
                {batch.payment_reference && ` · ref ${batch.payment_reference}`}
                {batch.payment_sent_at && ` · ${formatDate(batch.payment_sent_at)}`}
              </p>
            )}
            {showPrice && batch.proof_url && (
              <a
                href={batch.proof_url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex flex-col gap-1 text-sm font-semibold text-primary"
              >
                <img
                  src={batch.proof_url}
                  alt="Payment receipt"
                  className="max-h-40 max-w-48 rounded-lg border border-line object-contain"
                />
                Open the receipt
              </a>
            )}
          </div>
        </div>
        <StatusBadge {...BATCH_STATUS[batch.status]} />
      </div>

      {events.length > 0 && (
        <ol className="mt-3 flex flex-col gap-1 border-l-2 border-line pl-3" aria-label="Order timeline">
          {events.map((event) => (
            <li key={event.event_id} className="relative text-sm">
              <span
                aria-hidden="true"
                className="absolute top-1.5 -left-[17px] size-2 rounded-full bg-primary"
              />
              <span className="font-medium">{BATCH_STATUS[event.status].label}</span>
              <span className="text-ink-muted">
                {' '}
                · {formatDate(event.created_at)} {formatTime(event.created_at)}
                {event.note && ` · ${event.note}`}
              </span>
            </li>
          ))}
        </ol>
      )}

      {showCounts && (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
          {(
            [
              ['Registered', registered],
              ['In stock', inStock],
              ['Linked', linked],
              ['Lost or disabled', blocked],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-xl font-bold text-navy">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {registered > 0 && <CardList batchId={batch.batch_id} count={registered} />}
      {children}
    </li>
  )
}

const CARD_STATE: Record<string, string> = {
  stock: 'In stock',
  lost: 'Lost',
  disabled: 'Disabled',
}

function cardState(row: BatchCardRow): string {
  if (row.card.status === 'active') return `Linked · ${row.memberName ?? 'a member'}`
  return CARD_STATE[row.card.status] ?? row.card.status
}

// The order's cards: printed number, chip ID (UID) and what each is used for.
function CardList({ batchId, count }: { batchId: string; count: number }) {
  const rows = useBatchCards(batchId)
  return (
    <details className="mt-3 border-t border-line pt-3">
      <summary className="min-h-9 cursor-pointer text-sm font-semibold text-primary">
        Show the {count === 1 ? 'card' : `${count} cards`}
      </summary>
      <div className="mt-2 max-h-80 overflow-auto rounded-lg border border-line">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-page text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-semibold">Card number</th>
              <th className="px-3 py-2 font-semibold">Chip ID (UID)</th>
              <th className="px-3 py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.card.card_id}>
                <td className="px-3 py-2 font-medium">{row.card.card_number ?? '—'}</td>
                <td className="px-3 py-2 font-mono text-xs break-all">{row.card.card_uid}</td>
                <td className="px-3 py-2">{cardState(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
