import { CircleCheck, Clock, DoorOpen, Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import Button from '../components/Button'
import EmptyState from '../components/EmptyState'
import Field from '../components/Field'
import ErrorNote from '../components/ErrorNote'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import PaymentFields from '../components/PaymentFields'
import ProofButton from '../components/ProofButton'
import { proofOf, receiptLines } from '../lib/proof'
import {
  addWalkIn,
  setWalkInPrice,
  useIsRealOwner,
  useSettings,
  useTodayWalkIns,
  useUserName,
} from '../lib/data'
import { formatPeso, formatTime } from '../lib/format'
import { memberPaymentError, METHOD_LABEL, NEW_MEMBER_PAYMENT, parsePesos } from '../lib/payments'
import { useNow } from '../lib/useNow'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { WalkIn } from '../types'

export default function WalkInPage() {
  const online = useOnline()
  const now = useNow(5_000)
  const settings = useSettings().data
  const today = useTodayWalkIns().data
  const isOwner = useIsRealOwner()
  const nameOf = useUserName()
  const [changingPrice, setChangingPrice] = useState(false)

  const [name, setName] = useState('')
  // null = use the gym's default price.
  const [typed, setTyped] = useState<string | null>(null)
  const [payment, setPayment] = useState(NEW_MEMBER_PAYMENT)
  const [tried, setTried] = useState(false)
  const [last, setLast] = useState<WalkIn | null>(null)
  const record = useAction()

  const amountText = typed ?? String(settings.walkInCentavos / 100)
  const amount = parsePesos(amountText)
  const errors = {
    amount: amount === null ? 'Enter an amount above zero.' : null,
    reference: memberPaymentError(payment),
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (errors.amount || errors.reference) return setTried(true)
    void record.run(async () => {
      setLast(await addWalkIn({ guestName: name, amountCentavos: amount!, payment }))
      // Ready for the next guest.
      setName('')
      setTyped(null)
      setPayment(NEW_MEMBER_PAYMENT)
      setTried(false)
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <h1 className="text-2xl font-bold text-navy">Walk-in</h1>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-4">
        <p className="text-lg">
          Price: <strong className="tabular-nums">{formatPeso(settings.walkInCentavos)}</strong>
        </p>
        {isOwner && (
          <Button variant="secondary" icon={Pencil} className="ml-auto" onClick={() => setChangingPrice(true)}>
            Change price
          </Button>
        )}
      </div>
      {changingPrice && (
        <PriceDialog
          centavos={settings.walkInCentavos}
          onClose={() => setChangingPrice(false)}
          onSaved={() => {
            setTyped(null) // the form shows the new price at once
            setChangingPrice(false)
          }}
        />
      )}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field
            label="Guest name"
            optional
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
          <Field
            label="Amount"
            prefix="₱"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setTyped(e.target.value)}
            error={tried ? errors.amount : null}
          />
          <PaymentFields
            value={payment}
            onChange={(value) => setPayment({ ...payment, ...value })}
            error={tried ? errors.reference : null}
            qrAmount={amount}
            proof={{ value: payment.proof, onChange: (proof) => setPayment({ ...payment, proof }) }}
          />
          <p className="flex items-center gap-3 rounded-xl border border-line bg-card p-4 text-sm">
            <Icon icon={Clock} className="text-ink-muted" />
            <span className="text-ink-muted">Time, recorded automatically</span>
            <strong className="ml-auto">{formatTime(new Date(now).toISOString())}</strong>
          </p>
          {record.error && (
            <p role="alert" className="rounded-xl border border-danger bg-card p-4 text-sm font-semibold">
              {record.error}
            </p>
          )}
          <Button
            type="submit"
            loading={record.busy}
            disabled={!online || record.busy}
          >
            {record.busy ? 'Saving…' : 'Record walk-in'}
            {!record.busy && amount !== null && ` · ${formatPeso(amount)}`}
          </Button>
          {!online && <p className="text-sm text-ink-muted">Reconnect to the internet to save.</p>}
          <div role="status">
            {last && (
              <p className="flex items-center gap-2 rounded-xl border border-success bg-card p-4 text-sm font-semibold">
                <Icon icon={CircleCheck} className="text-success" />
                Walk-in recorded: {formatPeso(last.amount_centavos)} at{' '}
                {formatTime(last.visited_at)}
              </p>
            )}
          </div>
        </form>

        <section aria-label="Today’s walk-ins" className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="text-sm text-ink-muted">Walk-ins today</p>
              <p className="text-2xl font-bold text-navy">{today.walkIns.length}</p>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="text-sm text-ink-muted">Today’s total</p>
              <p className="text-2xl font-bold text-navy">{formatPeso(today.totalCentavos)}</p>
            </div>
          </div>
          {today.walkIns.length === 0 ? (
            <EmptyState icon={DoorOpen} title="No walk-ins yet today" text="Record the first one." />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-card">
              {today.walkIns.map((w) => (
                <li key={w.walkin_id} className="flex items-start justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-col items-start gap-1">
                    <p className="font-semibold">{w.guest_name ?? 'Walk-in guest'}</p>
                    <p className="text-sm text-ink-muted">
                      {formatTime(w.visited_at)} · {METHOD_LABEL[w.method]}
                    </p>
                    <ProofButton
                      proof={proofOf(w)}
                      title={w.guest_name ?? 'Walk-in guest'}
                      lines={receiptLines({
                        amountCentavos: w.amount_centavos,
                        method: w.method,
                        at: w.visited_at,
                        recordedBy: nameOf(w.recorded_by),
                      })}
                    />
                  </div>
                  <span className="font-semibold">{formatPeso(w.amount_centavos)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

// "Change price": the owner sets the walk-in price (also in Settings).
function PriceDialog({
  centavos,
  onClose,
  onSaved,
}: {
  centavos: number
  onClose: () => void
  onSaved: () => void
}) {
  const online = useOnline()
  const action = useAction()
  const [text, setText] = useState(String(centavos / 100))
  const [tried, setTried] = useState(false)
  const value = parsePesos(text)
  const error = value === null ? 'Enter a price above zero.' : null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (value === null) return setTried(true)
    void action.run(async () => {
      await setWalkInPrice(value)
      onSaved()
    })
  }

  return (
    <Modal title="Walk-in price" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label="Walk-in price"
          prefix="₱"
          inputMode="decimal"
          data-autofocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={tried ? error : null}
          hint="Staff can still type another amount for one guest."
        />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online || action.busy}>
          {action.busy ? 'Saving…' : 'Save price'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
