import { CreditCard, PackageCheck, PackagePlus, TriangleAlert, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import BatchCard from '../components/BatchCard'
import Button from '../components/Button'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import ErrorNote from '../components/ErrorNote'
import Field from '../components/Field'
import Icon from '../components/Icon'
import KpiCard from '../components/KpiCard'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import SelectField from '../components/SelectField'
import {
  cancelCardOrder,
  LOW_CARD_STOCK,
  markCardsReceived,
  requestCards,
  sendCardPayment,
  useCardBatches,
  useCardStock,
  useIsOwner,
  usePlatformPayment,
  useViewingGym,
} from '../lib/data'
import { formatPeso } from '../lib/format'
import { formatPhoneInput } from '../lib/members'
import { NEW_PAYMENT } from '../lib/payments'
import {
  IMAGE_ACCEPT,
  logoFromFile,
  pictureProblem,
  receiptFromFile,
  type PictureProblemText,
  type ReadMethod,
} from '../lib/photo'
import PictureNote from '../components/PictureNote'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { CardBatch } from '../types'


// The gym's NFC cards: what is in stock, and ordering more from FitTap.
export default function CardOrdersPage() {
  const batches = useCardBatches().data
  const stock = useCardStock()
  const isOwner = useIsOwner()
  const viewing = useViewingGym()
  const canOrder = isOwner && viewing === null
  const online = useOnline()
  const [ordering, setOrdering] = useState(false)
  const [paying, setPaying] = useState<CardBatch | null>(null)
  const [cancelling, setCancelling] = useState<CardBatch | null>(null)
  const [receiving, setReceiving] = useState<CardBatch | null>(null)
  const low = stock.available < LOW_CARD_STOCK

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageHeader
        title="Cards"
        subtitle="Cards in stock, and ordering more from FitTap"
        action={
          canOrder && (
            <Button icon={PackagePlus} onClick={() => setOrdering(true)} disabled={!online}>
              Order cards
            </Button>
          )
        }
      />

      <div className="grid grid-cols-3 gap-2 lg:gap-4">
        <KpiCard label="Ready to link" value={stock.available} hint="Cards in stock" />
        <KpiCard label="In use" value={stock.inUse} hint="Linked to members" />
        <KpiCard label="Lost or disabled" value={stock.blocked} />
      </div>
      {low && stock.total > 0 && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl border border-warning bg-card p-4 text-sm"
        >
          <Icon icon={TriangleAlert} size={20} className="shrink-0 text-warning" />
          Only {stock.available} {stock.available === 1 ? 'card is' : 'cards are'} left to link.
          {canOrder ? ' Order more before you run out.' : ' Tell the owner to order more.'}
        </p>
      )}

      <h2 className="text-lg font-bold text-navy">Orders</h2>
      {batches.length === 0 ? (
        <EmptyState
          icon={PackagePlus}
          title="No card orders yet"
          text="Order cards printed with your gym's logo from FitTap. You can also buy blank 13.56 MHz NFC cards (NTAG215 or MIFARE 1K) and link them with Tap on scanner."
          action={
            canOrder ? (
              <Button icon={PackagePlus} onClick={() => setOrdering(true)} disabled={!online}>
                Order cards
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {batches.map((counts) => {
            const b = counts.batch
            return (
              <BatchCard key={b.batch_id} counts={counts} showPrice={canOrder}>
                {canOrder && (
                  <OwnerActions
                    batch={b}
                    waitingForCards={b.status === 'received' && counts.registered < b.quantity}
                    onPay={setPaying}
                    onCancel={setCancelling}
                    onReceived={setReceiving}
                  />
                )}
              </BatchCard>
            )
          })}
        </ul>
      )}

      {ordering && <OrderDialog onClose={() => setOrdering(false)} />}
      {paying && <PayDialog batch={paying} onClose={() => setPaying(null)} />}
      {cancelling && (
        <ConfirmDialog
          title="Cancel this order?"
          message={`Your order of ${cancelling.quantity} cards will be cancelled.`}
          confirmText="Cancel order"
          onClose={() => setCancelling(null)}
          onConfirm={async () => {
            await cancelCardOrder(cancelling.batch_id)
            setCancelling(null)
          }}
        />
      )}
      {receiving && (
        <ConfirmDialog
          title="Did the cards arrive?"
          message={`Confirm you received ${receiving.quantity} cards. FitTap then registers them, and they appear as ready to link.`}
          confirmText="Yes, received"
          onClose={() => setReceiving(null)}
          onConfirm={async () => {
            await markCardsReceived(receiving.batch_id)
            setReceiving(null)
          }}
        />
      )}
    </div>
  )
}

// What the owner can do with an order right now.
function OwnerActions({
  batch,
  waitingForCards,
  onPay,
  onCancel,
  onReceived,
}: {
  batch: CardBatch
  waitingForCards: boolean // received, but FitTap has not registered the cards yet
  onPay: (b: CardBatch) => void
  onCancel: (b: CardBatch) => void
  onReceived: (b: CardBatch) => void
}) {
  const online = useOnline()
  const { status } = batch
  let hint: string | null = null
  if (status === 'requested') hint = 'FitTap will send you a price.'
  if (status === 'payment_sent') hint = 'FitTap is checking your payment.'
  if (status === 'paid' || status === 'printing') hint = 'Your cards are being made.'
  if (waitingForCards) hint = 'FitTap is registering these cards. They appear under Ready to link soon.'

  const canPay = status === 'quoted'
  const canCancel = status === 'requested' || status === 'quoted'
  const canReceive = status === 'shipped'
  if (!hint && !canPay && !canCancel && !canReceive) return null

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
      {hint && <p className="text-sm text-ink-muted">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {canPay && (
          <Button icon={CreditCard} onClick={() => onPay(batch)} disabled={!online}>
            Pay {formatPeso(batch.price_centavos)}
          </Button>
        )}
        {canReceive && (
          <Button icon={PackageCheck} onClick={() => onReceived(batch)} disabled={!online}>
            Mark as received
          </Button>
        )}
        {canCancel && (
          <Button variant="secondary" icon={X} onClick={() => onCancel(batch)} disabled={!online}>
            Cancel order
          </Button>
        )}
      </div>
    </div>
  )
}

function OrderDialog({ onClose }: { onClose: () => void }) {
  const online = useOnline()
  const action = useAction()
  const [quantity, setQuantity] = useState('50')
  const [kind, setKind] = useState<'branded' | 'plain'>('branded')
  const [logo, setLogo] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<PictureProblemText | null>(null)
  const [logoMethod, setLogoMethod] = useState<ReadMethod | null>(null)
  const [notes, setNotes] = useState('')
  const [tried, setTried] = useState(false)

  const count = /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0
  const quantityError = count < 10 || count > 5000 ? 'Order between 10 and 5,000 cards.' : null

  async function pickLogo(file: File | undefined) {
    setLogoError(null)
    setLogoMethod(null)
    setLogo(null)
    if (!file) return
    try {
      const picture = await logoFromFile(file)
      setLogo(picture.url)
      setLogoMethod(picture.method)
    } catch (e) {
      setLogoError(pictureProblem(e))
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (quantityError || logoError) return setTried(true)
    void action.run(async () => {
      await requestCards({ quantity: count, kind, logo: kind === 'branded' ? logo : null, notes })
      onClose()
    })
  }

  return (
    <Modal title="Order cards" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label="How many cards"
          inputMode="numeric"
          data-autofocus
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          error={tried ? quantityError : null}
          hint="10 to 5,000. Each new member needs one card."
        />
        <SelectField
          label="Type"
          value={kind}
          onChange={(e) => setKind(e.target.value as 'branded' | 'plain')}
          options={[
            { value: 'branded', label: 'Printed with my gym’s logo and a card number' },
            { value: 'plain', label: 'Plain white cards' },
          ]}
        />
        {kind === 'branded' && (
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold" htmlFor="card-logo">
              Your logo <span className="font-normal text-ink-muted">(optional, a photo or picture; it is made smaller for you)</span>
            </label>
            <input
              id="card-logo"
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => void pickLogo(e.target.files?.[0])}
              className="min-h-11 text-sm"
            />
            {logo && <img src={logo} alt="Logo preview" className="max-h-24 self-start rounded border border-line" />}
            <PictureNote problem={logoError} method={logoMethod} />
          </div>
        )}
        <Field
          label="Notes"
          optional
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Colors, wording, when you need them"
        />
        <p className="text-sm text-ink-muted">
          FitTap sends you a price. You pay after you agree to it.
        </p>
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online}>
          {action.busy ? 'Sending…' : 'Send order'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}

function PayDialog({ batch, onClose }: { batch: CardBatch; onClose: () => void }) {
  const online = useOnline()
  const action = useAction()
  const details = usePlatformPayment()
  const wallets = (
    [
      { method: 'gcash', label: 'GCash', number: details.gcash_number, name: details.gcash_name },
      { method: 'maya', label: 'Maya', number: details.maya_number, name: details.maya_name },
    ] as const
  ).filter((w) => w.number)
  const [method, setMethod] = useState<'gcash' | 'maya' | null>(wallets[0]?.method ?? null)
  const [reference, setReference] = useState('')
  const [proof, setProof] = useState<string | null>(null)
  const [proofError, setProofError] = useState<PictureProblemText | null>(null)
  const [proofMethod, setProofMethod] = useState<ReadMethod | null>(null)
  const [tried, setTried] = useState(false)
  const wallet = wallets.find((w) => w.method === method) ?? null
  const referenceMissing = !reference.trim()

  async function pickProof(file: File | undefined) {
    setProofError(null)
    setProofMethod(null)
    setProof(null)
    if (!file) return
    try {
      const picture = await receiptFromFile(file)
      setProof(picture.url)
      setProofMethod(picture.method)
    } catch (e) {
      setProofError(pictureProblem(e))
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online || !method) return
    if (referenceMissing || !proof) return setTried(true)
    void action.run(async () => {
      await sendCardPayment(batch.batch_id, { ...NEW_PAYMENT, method, referenceNo: reference }, proof)
      onClose()
    })
  }

  return (
    <Modal title="Pay for your cards" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p className="text-lg font-bold text-navy">
          {formatPeso(batch.price_centavos)} · {batch.quantity} cards
        </p>
        {batch.quote_note && <p className="text-sm">FitTap: {batch.quote_note}</p>}

        {wallets.length === 0 ? (
          <p role="alert" className="rounded-xl border border-warning bg-card p-3 text-sm">
            FitTap has not added its GCash or Maya details yet.{' '}
            <Link to="/contact" className="font-semibold text-primary underline">
              Contact FitTap
            </Link>{' '}
            before paying.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Pay with">
              <p className="text-sm font-semibold">1. Send {formatPeso(batch.price_centavos)} to FitTap</p>
              {wallets.map((w) => (
                <button
                  key={w.method}
                  type="button"
                  role="radio"
                  aria-checked={method === w.method}
                  onClick={() => setMethod(w.method)}
                  className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border p-3 text-left ${
                    method === w.method ? 'border-primary bg-page' : 'border-line bg-card'
                  }`}
                >
                  <span>
                    <span className="block font-semibold">{w.label}</span>
                    <span className="text-sm text-ink-muted">{w.name}</span>
                  </span>
                  <span className="font-mono text-lg font-bold">{formatPhoneInput(w.number)}</span>
                </button>
              ))}
            </div>
            <p className="text-sm font-semibold">2. Tell FitTap you paid</p>
            <Field
              label={`${wallet?.label ?? 'GCash'} reference number`}
              autoComplete="off"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              error={tried && referenceMissing ? 'Enter the reference number from the receipt.' : null}
            />
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold" htmlFor="payment-proof">
                Picture of the receipt
              </label>
              <input
                id="payment-proof"
                type="file"
                accept={IMAGE_ACCEPT}
                onChange={(e) => void pickProof(e.target.files?.[0])}
                className="min-h-11 text-sm"
              />
              <p className="text-sm text-ink-muted">
                A screenshot of the {wallet?.label ?? 'GCash'} receipt showing the amount and reference number.
              </p>
              {proof && (
                <img src={proof} alt="Receipt preview" className="max-h-64 self-start rounded-lg border border-line" />
              )}
              <PictureNote problem={proofError} method={proofMethod} />
              {!proofError && tried && !proof && (
                <p className="text-sm font-medium">⚠ Add a picture of the receipt.</p>
              )}
            </div>
          </>
        )}
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || wallets.length === 0}
        >
          {action.busy ? 'Sending…' : 'I have paid'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
