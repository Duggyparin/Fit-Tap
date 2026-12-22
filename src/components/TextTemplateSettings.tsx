import { CircleCheck } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { saveTextTemplate, useGym } from '../lib/data'
import { addDays, todayInManila } from '../lib/format'
import {
  DEFAULT_TEXT_TEMPLATE,
  missingPlaceholders,
  reminderText,
  TEXT_TEMPLATE_MAX,
} from '../lib/reminders'
import { useAction } from '../lib/useAction'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Icon from './Icon'
import Panel from './Panel'

// The reminder text behind the "Text" button (#14), owner only.
export default function TextTemplateSettings({ disabled }: { disabled: boolean }) {
  const gym = useGym().data
  const [text, setText] = useState(gym.text_template ?? DEFAULT_TEXT_TEMPLATE)
  const [saved, setSaved] = useState(false)
  const action = useAction()
  const id = useId()

  const trimmed = text.trim()
  const missing = missingPlaceholders(trimmed)
  const error =
    trimmed.length > TEXT_TEMPLATE_MAX
      ? `Too long: ${trimmed.length} of ${TEXT_TEMPLATE_MAX} characters.`
      : trimmed && missing.length > 0
        ? `Keep ${missing.join(', ')} in the message.`
        : null
  const today = todayInManila()
  const sample = (date: string) => reminderText(trimmed, 'Juan Dela Cruz', gym.gym_name, date, today)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (disabled || error) return
    // The default text is saved as "no template", so later default changes apply.
    const value = trimmed === DEFAULT_TEXT_TEMPLATE ? '' : trimmed
    void action.run(async () => {
      await saveTextTemplate(value)
      setSaved(true)
    })
  }

  return (
    <Panel title="Reminder text">
      <form onSubmit={submit} noValidate className="flex flex-col gap-3 p-4">
        <p className="text-sm text-ink-muted">
          Used by the “Text” button. It opens your own phone’s Messages app; FitTap sends nothing.
          Keep &lt;first name&gt;, &lt;gym name&gt; and &lt;date&gt;. FitTap writes “ends on” or
          “ended on” before the date for you.
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-sm font-semibold">
            Message
          </label>
          <textarea
            id={id}
            rows={4}
            value={text}
            disabled={disabled}
            onChange={(e) => {
              setText(e.target.value)
              setSaved(false)
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-note`}
            className={`rounded-lg border bg-card p-3 text-base focus:border-primary focus:outline-none ${
              error ? 'border-danger' : 'border-line'
            }`}
          />
          <p id={`${id}-note`} className={`text-sm ${error ? 'font-medium' : 'text-ink-muted'}`}>
            {error ? `⚠ ${error}` : `${trimmed.length} of ${TEXT_TEMPLATE_MAX} characters. Over 160 may cost 2 texts.`}
          </p>
        </div>
        {!error && (
          <div className="rounded-lg border border-line bg-page p-3 text-sm">
            <p className="font-semibold">Preview</p>
            <p className="mt-1">{sample(addDays(today, 5))}</p>
            <p className="mt-2 text-ink-muted">After the date: {sample(addDays(today, -3))}</p>
          </div>
        )}
        <ErrorNote message={action.error} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" variant="secondary" loading={action.busy} disabled={disabled || action.busy || !!error}>
            Save reminder text
          </Button>
          <Button
            variant="secondary"
            disabled={disabled}
            onClick={() => {
              setText(DEFAULT_TEXT_TEMPLATE)
              setSaved(false)
            }}
          >
            Use the default text
          </Button>
        </div>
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
