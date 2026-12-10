import { BadgeCheck, FileText, Package, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import RegisterBatchDialog from '../../components/admin/RegisterBatchDialog'
import BatchCard from '../../components/BatchCard'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorNote from '../../components/ErrorNote'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import PageHeader from '../../components/PageHeader'
import SelectField from '../../components/SelectField'
import { quoteCardOrder, setBatchStatus, useAdminBatches } from '../../lib/adminData'
import { formatPeso } from '../../lib/format'
import { parsePesos } from '../../lib/payments'
import { BATCH_STATUS } from '../../lib/status'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import type { CardBatch, CardBatchStatus } from '../../types'

// Where an order can go next from the admin's side. Quoting and the owner's
// payment have their own buttons.
const NEXT: Partial<Record<CardBatchStatus, CardBatchStatus[]>> = {
  requested: ['cancelled'],
  quoted: ['cancelled'],
  payment_sent: ['paid', 'cancelled'],
  paid: ['printing', 'shipped', 'received'],
  ordered: ['printing', 'shipped', 'received'],
  printing: ['shipped', 'received'],
  shipped: ['received'],
}

export default function AdminCardOrdersPage() {
  const batches = useAdminBatches().data
  const online = useOnline()
  const [registering, setRegistering] = useState(false)
  const [quoting, setQuoting] = useState<CardBatch | null>(null)
  const change = useAction()
  const waiting = batches.filter((b) =>
    ['requested', 'payment_sent'].includes(b.batch.status),
  ).length

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageHeader
        title="Card orders"
        subtitle={
          waiting > 0
            ? `${waiting} ${waiting === 1 ? 'order needs' : 'orders need'} your action`
            : 'Orders from all gyms'
        }
        action={
          <Button icon={Plus} onClick={() => setRegistering(true)}>
            Register batch
          </Button>
        }
      />
      <ErrorNote message={change.error} />
      {batches.length === 0 ? (
        <EmptyState icon={Package} title="No card orders yet" text="Orders from gyms appear here." />
      ) : (
        <ul className="flex flex-col gap-3">
          {batches.map((b) => {
            const { status } = b.batch
            const next = NEXT[status] ?? []
            return (
              <BatchCard key={b.batch.batch_id} counts={b} gymName={b.gymName} showPrice>
                {(status === 'requested' || status === 'quoted' || status === 'payment_sent' || next.length > 0) && (
                  <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 lg:flex-row lg:items-end">
                    {(status === 'requested' || status === 'quoted') && (
                      <Button icon={FileText} onClick={() => setQuoting(b.batch)} disabled={!online}>
                        {status === 'requested' ? 'Send quote' : 'Change quote'}
                      </Button>
                    )}
                    {status === 'payment_sent' && (
                      <Button
                        icon={BadgeCheck}
                        loading={change.busy}
                        disabled={!online}
                        onClick={() => change.run(() => setBatchStatus(b.batch.batch_id, 'paid'))}
                      >
                        Confirm payment of {formatPeso(b.batch.price_centavos)}
                      </Button>
                    )}
                    {next.length > 0 && (
                      <div className="lg:w-64">
                        <SelectField
                          label="Move to"
                          value=""
                          disabled={!online || change.busy}
                          onChange={(e) =>
                            e.target.value &&
                            change.run(() =>
                              setBatchStatus(b.batch.batch_id, e.target.value as CardBatchStatus),
                            )
                          }
                          options={[
                            { value: '', label: 'Choose a status…' },
                            ...next.map((value) => ({ value, label: BATCH_STATUS[value].label })),
                          ]}
                        />
                      </div>
                    )}
                  </div>
                )}
                {status === 'received' && b.registered < b.batch.quantity && (
                  <p className="mt-3 border-t border-line pt-3 text-sm">
                    {b.batch.quantity - b.registered} of {b.batch.quantity} cards still need their UIDs:
                    use <strong>Register batch</strong> and choose this order.
                  </p>
                )}
              </BatchCard>
            )
          })}
        </ul>
      )}
      {registering && <RegisterBatchDialog onClose={() => setRegistering(false)} />}
      {quoting && <QuoteDialog batch={quoting} onClose={() => setQuoting(null)} />}
    </div>
  )
}

function QuoteDialog({ batch, onClose }: { batch: CardBatch; onClose: () => void }) {
  const online = useOnline()
  const action = useAction()
  const [price, setPrice] = useState(batch.price_centavos > 0 ? String(batch.price_centavos / 100) : '')
  const [note, setNote] = useState(batch.quote_note)
  const [tried, setTried] = useState(false)
  const centavos = parsePesos(price)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (centavos === null) return setTried(true)
    void action.run(async () => {
      await quoteCardOrder(batch.batch_id, centavos, note)
      onClose()
    })
  }

  return (
    <Modal title="Send quote" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p className="font-semibold">
          {batch.quantity} {batch.kind === 'plain' ? 'plain' : 'printed'} cards
        </p>
        {batch.notes && <p className="text-sm">Their notes: “{batch.notes}”</p>}
        <Field
          label="Total price"
          prefix="₱"
          inputMode="decimal"
          data-autofocus
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={tried && centavos === null ? 'Enter a price above zero.' : null}
        />
        <Field
          label="Note for the gym"
          optional
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Delivery in about 2 weeks"
        />
        <p className="text-sm text-ink-muted">The owner gets a notification and can pay from their Cards page.</p>
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online}>
          {action.busy ? 'Sending…' : 'Send quote'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
