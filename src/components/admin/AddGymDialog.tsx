import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { addGym, emailTaken } from '../../lib/adminData'
import { defaultFreeUntil, discountError, freeUntilError, type Billing } from '../../lib/billing'
import { messageFor } from '../../lib/errors'
import { parsePesos } from '../../lib/payments'
import { DEFAULT_ANNUAL_DISCOUNT, DEFAULT_MONTHLY_FEE_CENTAVOS, DEFAULT_SETUP_FEE_CENTAVOS } from '../../lib/platform'
import { LIVE } from '../../lib/supabase'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import Button from '../Button'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Modal from '../Modal'
import BillingFields from './BillingFields'

export default function AddGymDialog({ onClose }: { onClose: () => void }) {
  const online = useOnline()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [fee, setFee] = useState(String(DEFAULT_MONTHLY_FEE_CENTAVOS / 100))
  const [freeUntil, setFreeUntil] = useState(defaultFreeUntil())
  const [setupFee, setSetupFee] = useState(String(DEFAULT_SETUP_FEE_CENTAVOS / 100))
  const [billing, setBilling] = useState<Billing>({
    cycle: 'monthly',
    discount: String(DEFAULT_ANNUAL_DISCOUNT),
  })
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [tried, setTried] = useState(false)
  const action = useAction()
  // The gym was saved but its owner's invite failed: say so, then open it.
  const [saved, setSaved] = useState<{ gymId: string; problem: string } | null>(null)

  const feeCentavos = parsePesos(fee)
  const setupCentavos = parsePesos(setupFee)
  const errors = {
    name: !name.trim() ? 'Enter the gym’s name.' : null,
    city: !city.trim() ? 'Enter the city or town.' : null,
    fee: feeCentavos === null ? 'Enter a fee above zero.' : null,
    setupFee: setupCentavos === null ? 'Enter a fee above zero.' : null,
    discount: discountError(billing),
    freeUntil: freeUntilError(freeUntil),
    ownerName: !ownerName.trim() ? 'Enter the owner’s name.' : null,
    ownerEmail: !/^\S+@\S+\.\S+$/.test(ownerEmail.trim())
      ? 'Check the email address.'
      : emailTaken(ownerEmail)
        ? 'An account already uses this email.'
        : null,
  }
  const show = (error: string | null) => (tried ? error : null)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (Object.values(errors).some(Boolean)) return setTried(true)
    void action.run(async () => {
      const { gymId, inviteProblem } = await addGym({
        name,
        city,
        feeCentavos: feeCentavos!,
        setupFeeCentavos: setupCentavos!,
        billingCycle: billing.cycle,
        discountPercent:
          billing.cycle === 'annual' ? Number(billing.discount) : DEFAULT_ANNUAL_DISCOUNT,
        ownerName,
        ownerEmail,
        freeUntil: freeUntil || null,
      })
      if (inviteProblem) setSaved({ gymId, problem: messageFor(inviteProblem) })
      else navigate(`/admin/gyms/${gymId}`)
    })
  }

  if (saved) {
    return (
      <Modal title="Gym added" onClose={() => navigate(`/admin/gyms/${saved.gymId}`)}>
        <div className="flex flex-col gap-4">
          <p>
            {name.trim()} was added, but the owner invite was not sent: {saved.problem} You can
            invite the owner again from the Owners page.
          </p>
          <Button onClick={() => navigate(`/admin/gyms/${saved.gymId}`)}>Open the gym</Button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Add gym" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Gym name" data-autofocus value={name} onChange={(e) => setName(e.target.value)} error={show(errors.name)} />
        <Field label="City or town" value={city} onChange={(e) => setCity(e.target.value)} error={show(errors.city)} />
        <Field label="Monthly fee" prefix="₱" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} error={show(errors.fee)} />
        <Field label="One-time setup fee" prefix="₱" inputMode="decimal" value={setupFee} onChange={(e) => setSetupFee(e.target.value)} error={show(errors.setupFee)} />
        <BillingFields value={billing} onChange={setBilling} error={show(errors.discount)} />
        <Field
          label="Free until"
          type="date"
          value={freeUntil}
          onChange={(e) => setFreeUntil(e.target.value)}
          error={show(errors.freeUntil)}
          hint="The first due date. Reminders start 7 days before. Empty = free trial without end date."
        />
        <Field label="Owner name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} error={show(errors.ownerName)} />
        <Field label="Owner email" type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} error={show(errors.ownerEmail)} />
        <p className="text-sm text-ink-muted">
          {LIVE
            ? 'The gym starts on trial. The owner gets an invite email, then logs in with Google using that same address.'
            : 'The gym starts on trial and the owner gets an invite (not really sent in this demo).'}
        </p>
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || action.busy}
        >
          {action.busy ? 'Saving…' : 'Add gym and invite owner'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
