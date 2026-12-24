import { useState, type FormEvent } from 'react'
import { sendFitTapReceipt, useFitTapPlan } from '../lib/data'
import { formatPeso } from '../lib/format'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Field from './Field'
import FilterChips from './FilterChips'
import Modal from './Modal'
import ReceiptCapture from './ReceiptCapture'

// The owner sends FitTap the receipt: GCash or Maya, a picture and/or the
// reference number (at least one). Works while the gym is paused.
export default function SendFitTapReceiptDialog({ onClose }: { onClose: () => void }) {
  const online = useOnline()
  const plan = useFitTapPlan()
  const [method, setMethod] = useState<'gcash' | 'maya'>('gcash')
  const [reference, setReference] = useState('')
  const [picture, setPicture] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const action = useAction()
  const missing = !picture && !reference.trim()

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (missing) return setTried(true)
    void action.run(async () => {
      await sendFitTapReceipt({ method, reference, picture })
      onClose()
    })
  }

  return (
    <Modal title="Send the receipt" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {plan && (
          <p className="text-sm">
            Amount: <span className="font-bold">{formatPeso(plan.price)}</span>. FitTap checks it and
            tells you here.
          </p>
        )}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Paid with</span>
          <FilterChips
            label="Paid with"
            options={[
              { value: 'gcash', label: 'GCash' },
              { value: 'maya', label: 'Maya' },
            ]}
            value={method}
            onChange={setMethod}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Picture of the receipt</span>
          <ReceiptCapture value={picture} onChange={setPicture} invalid={tried && missing} />
        </div>
        <Field
          label="Reference number"
          optional
          inputMode="numeric"
          maxLength={40}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          error={tried && missing ? 'Add a picture of the receipt, or type the reference number.' : null}
        />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online || action.busy}>
          {action.busy ? 'Sending…' : 'Send to FitTap'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
