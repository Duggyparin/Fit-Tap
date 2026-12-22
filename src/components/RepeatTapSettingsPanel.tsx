import { CircleCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { repeatTapSettings, saveRepeatTapSettings, useGym } from '../lib/data'
import { useAction } from '../lib/useAction'
import type { RepeatTapMode } from '../types'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Field from './Field'
import Icon from './Icon'
import Panel from './Panel'

const MODES: { value: RepeatTapMode; label: string; text: string }[] = [
  { value: 'off', label: 'Off', text: 'Every tap is a normal check-in.' },
  {
    value: 'flag',
    label: 'Flag only (recommended)',
    text: 'The member gets in. Check-ins shows an amber “Second tap” note with the photo.',
  },
  {
    value: 'block',
    label: 'Block',
    text: 'The scanner shows red. Staff can tap “Allow anyway” after checking the face.',
  },
]

// Card sharing protection (#40), owner only. A tap under 2 minutes after a
// check-in is always "already checked in" (green); scanner errors never block.
export default function RepeatTapSettingsPanel({ disabled }: { disabled: boolean }) {
  const gym = useGym().data
  const current = repeatTapSettings(gym)
  const [mode, setMode] = useState<RepeatTapMode>(current.mode)
  const [minutes, setMinutes] = useState(String(current.minutes))
  const [saved, setSaved] = useState(false)
  const action = useAction()

  const value = Number(minutes)
  const minutesError =
    Number.isInteger(value) && value >= 5 && value <= 120 ? null : 'Choose 5 to 120 minutes.'

  function submit(event: FormEvent) {
    event.preventDefault()
    if (disabled || minutesError) return
    void action.run(async () => {
      await saveRepeatTapSettings(mode, value)
      setSaved(true)
    })
  }

  return (
    <Panel title="Card sharing protection">
      <form onSubmit={submit} onChange={() => setSaved(false)} noValidate className="flex flex-col gap-4 p-4">
        <p className="text-sm text-ink-muted">
          Stops members lending their card. A second tap within 2 minutes is “already checked in”
          and is fine. Taps that fail (no internet, scanner error) never count.
        </p>
        <fieldset className="flex flex-col gap-2" disabled={disabled}>
          <legend className="mb-1 text-sm font-semibold">A second tap after 2 minutes</legend>
          {MODES.map((m) => (
            <label
              key={m.value}
              className={`flex min-h-12 items-start gap-3 rounded-xl border p-3 ${
                mode === m.value ? 'border-primary bg-primary-soft' : 'border-line bg-card'
              }`}
            >
              <input
                type="radio"
                name="repeat-mode"
                value={m.value}
                checked={mode === m.value}
                onChange={() => setMode(m.value)}
                className="mt-0.5 size-5 shrink-0 accent-primary"
              />
              <span className="text-sm">
                <span className="block font-semibold">{m.label}</span>
                {m.text}
              </span>
            </label>
          ))}
        </fieldset>
        <Field
          label="Counts as a second tap for (minutes)"
          inputMode="numeric"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          error={minutesError}
          hint="From 5 to 120. After this, a tap is normal again."
          disabled={disabled || mode === 'off'}
        />
        <ErrorNote message={action.error} />
        <Button type="submit" variant="secondary" loading={action.busy} disabled={disabled || action.busy}>
          Save card sharing setting
        </Button>
        <div role="status">
          {saved && (
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon icon={CircleCheck} className="text-success" /> Saved
            </p>
          )}
        </div>
      </form>
    </Panel>
  )
}
