import { useState, type FormEvent } from 'react'
import { setFees } from '../../lib/adminData'
import { formatDate, formatPeso } from '../../lib/format'
import { parsePesos } from '../../lib/payments'
import { cyclePrice } from '../../lib/platform'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import type { Gym } from '../../types'
import Button from '../Button'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Modal from '../Modal'

// Admin > Gyms > a gym > "Change fees" (C9). The monthly fee counts from the
// next payment; payments already made keep their amount. The setup fee can't
// change once it is paid. Same limits as Access requests > Approve.
export default function FeesDialog({ gym, onClose }: { gym: Gym; onClose: () => void }) {
  const online = useOnline()
  const action = useAction()
  const setupPaid = gym.setup_fee_paid_at !== null
  const [fee, setFee] = useState(String(gym.monthly_fee_centavos / 100))
  const [setupFee, setSetupFee] = useState(String(gym.setup_fee_centavos / 100))
  const [tried, setTried] = useState(false)
  const feeCentavos = parsePesos(fee)
  const setupCentavos = setupPaid ? gym.setup_fee_centavos : parsePesos(setupFee)
  const errors = {
    fee: feeCentavos === null ? 'Enter a fee above zero.' : null,
    setupFee: setupCentavos === null ? 'Enter a fee above zero.' : null,
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (errors.fee || errors.setupFee) return setTried(true)
    void action.run(async () => {
      await setFees(gym.gym_id, feeCentavos!, setupCentavos!)
      onClose()
    })
  }

  return (
    <Modal title="Change fees" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label="Monthly fee"
          prefix="₱"
          inputMode="decimal"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
          error={tried ? errors.fee : null}
          hint="Counts from the next payment. Payments already made stay the same."
        />
        {setupPaid ? (
          <div>
            <p className="text-sm font-semibold">One-time setup fee</p>
            <p className="text-lg font-bold">{formatPeso(gym.setup_fee_centavos)}</p>
            <p className="text-sm text-ink-muted">
              Paid {formatDate(gym.setup_fee_paid_at!)}, so it can no longer change.
            </p>
          </div>
        ) : (
          <Field
            label="One-time setup fee"
            prefix="₱"
            inputMode="decimal"
            value={setupFee}
            onChange={(e) => setSetupFee(e.target.value)}
            error={tried ? errors.setupFee : null}
            hint="Can change until it is paid."
          />
        )}
        {feeCentavos !== null && (
          <p className="text-sm font-semibold">
            Next payment: {formatPeso(cyclePrice({ ...gym, monthly_fee_centavos: feeCentavos }))} per{' '}
            {gym.billing_cycle === 'annual' ? 'year' : 'month'}
          </p>
        )}
        <p className="text-sm text-ink-muted">The next due date does not change. The change is in the audit log.</p>
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={!online || action.busy}>
          {action.busy ? 'Saving…' : 'Save fees'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
