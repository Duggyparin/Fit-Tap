import { useState, type FormEvent } from 'react'
import { savePlan, usePlans } from '../lib/data'
import { parsePesos } from '../lib/payments'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import type { Plan } from '../types'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Field from './Field'
import Modal from './Modal'
import SelectField from './SelectField'

// The usual plan lengths, so most plans are one choice plus a price. The last
// day counts: 30 days starting today ends on day 30.
const PRESETS = [
  { name: 'Daily', days: 1 },
  { name: 'Weekly', days: 7 },
  { name: 'Monthly', days: 30 },
  { name: '3 months', days: 90 },
  { name: '6 months', days: 180 },
  { name: 'Annual', days: 365 },
] as const

const CUSTOM = 'custom'

function presetOf(plan: Plan | null): string {
  if (!plan) return ''
  const match = PRESETS.find(
    (p) => p.name.toLowerCase() === plan.plan_name.toLowerCase() && p.days === plan.duration_days,
  )
  return match ? match.name : CUSTOM
}

// Add a plan, or edit the one passed in.
export default function PlanDialog({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const online = useOnline()
  const plans = usePlans().data
  const action = useAction()
  const [choice, setChoice] = useState(presetOf(plan))
  const [name, setName] = useState(plan?.plan_name ?? '')
  const [days, setDays] = useState(plan ? String(plan.duration_days) : '')
  const [price, setPrice] = useState(plan ? String(plan.price_centavos / 100) : '')
  const [tried, setTried] = useState(false)

  const taken = (planName: string) =>
    plans.some(
      (p) => p.plan_id !== plan?.plan_id && p.plan_name.toLowerCase() === planName.toLowerCase(),
    )
  // Presets this gym already has are left out of the list (except the one being edited).
  const options = PRESETS.filter((p) => !taken(p.name)).map((p) => ({
    value: p.name,
    label: `${p.name} (${p.days === 1 ? '1 day' : `${p.days} days`})`,
  }))

  const preset = PRESETS.find((p) => p.name === choice)
  const planName = preset ? preset.name : name.trim()
  const durationDays = preset ? preset.days : /^\d+$/.test(days.trim()) ? Number(days) : 0
  const priceCentavos = parsePesos(price)
  const errors = {
    choice: !choice ? 'Choose a plan length.' : null,
    name:
      choice === CUSTOM && !planName
        ? 'Enter a plan name.'
        : planName && taken(planName)
          ? 'Another plan already has this name.'
          : null,
    days:
      choice === CUSTOM && (durationDays < 1 || durationDays > 3650)
        ? 'Enter whole days, from 1 to 3650.'
        : null,
    price: priceCentavos === null ? 'Enter a price above zero.' : null,
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (Object.values(errors).some(Boolean)) return setTried(true)
    void action.run(async () => {
      await savePlan(
        { name: planName, durationDays, priceCentavos: priceCentavos! },
        plan?.plan_id,
      )
      onClose()
    })
  }

  return (
    <Modal title={plan ? 'Edit plan' : 'Add plan'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <SelectField
          label="Plan"
          data-autofocus
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          aria-invalid={tried && errors.choice ? true : undefined}
          options={[
            { value: '', label: 'Choose a plan length…' },
            ...options,
            { value: CUSTOM, label: 'Custom (type a name and number of days)' },
          ]}
        />
        {tried && errors.choice && <p className="text-sm font-medium">⚠ {errors.choice}</p>}
        {tried && choice !== CUSTOM && errors.name && (
          <p className="text-sm font-medium">⚠ {errors.name}</p>
        )}
        {choice === CUSTOM && (
          <>
            <Field
              label="Plan name"
              placeholder="Student monthly"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={tried ? errors.name : null}
            />
            <Field
              label="Duration in days"
              inputMode="numeric"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              error={tried ? errors.days : null}
              hint="The last day counts: 1 day means today only."
            />
          </>
        )}
        <Field
          label="Price"
          prefix="₱"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={tried ? errors.price : null}
        />
        {plan && (
          <p className="text-sm text-ink-muted">
            Changes apply to new sales. Existing memberships keep their dates.
          </p>
        )}
        <ErrorNote message={action.error} />
        <Button
          type="submit"
          loading={action.busy}
          disabled={!online || action.busy}
        >
          {action.busy ? 'Saving…' : 'Save plan'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
