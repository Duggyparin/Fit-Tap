import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  sendOwnerTestEmail,
  setBillingSwitches,
  useBillingPreview,
  useEmailNotifications,
} from '../../lib/adminData'
import { formatDate } from '../../lib/format'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import Button from '../Button'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Switch from '../Switch'

// Admin > Settings: the two billing switches. Both are OFF at go-live.
// - Pause automatically: the 8:00 AM job pauses late gyms. Next to it, the
//   gyms that would be paused at the next run (also while it is off).
// - Email owners: billing emails to gym owners (only after the sending
//   domain is verified in Resend). The bell and the banner work either way.
export default function BillingSettings() {
  const online = useOnline()
  const { setting } = useEmailNotifications()
  const preview = useBillingPreview()
  const switches = useAction()
  const test = useAction()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  function sendTest(event: FormEvent) {
    event.preventDefault()
    setSent(false)
    void test.run(async () => {
      await sendOwnerTestEmail(email)
      setSent(true)
    })
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-card p-5">
      <h2 className="text-lg font-bold text-navy">Billing of the gyms</h2>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">Pause automatically</span>
          <Switch
            checked={!!setting.auto_pause}
            onChange={(on) => void switches.run(() => setBillingSwitches(on, null))}
            label="Pause late gyms automatically"
            onText="On"
            offText="Off"
            disabled={!online || switches.busy}
          />
        </div>
        <p className="text-sm text-ink-muted">
          Every morning at 8:00 AM a late gym is paused on its stop date: its scanners stop letting
          members in until you record the payment. Test gyms, lost gyms and free trials without end date
          are never paused.
        </p>
        <h3 className="pt-1 text-sm font-semibold">
          Would be paused at the next run
          {preview.data[0] ? ` (${formatDate(preview.data[0].run_day)}, 8:00 AM)` : ''}
        </h3>
        {preview.isLoading ? (
          <p className="text-sm text-ink-muted">Loading…</p>
        ) : preview.error ? (
          <ErrorNote message={preview.error} />
        ) : preview.data.length === 0 ? (
          <p className="text-sm text-ink-muted">No gym.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {preview.data.map((g) => (
              <li key={g.gym_id}>
                <Link to={`/admin/gyms/${g.gym_id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                  {g.gym_name}
                </Link>{' '}
                · due {formatDate(g.due_date)}, stop date {formatDate(g.stop_date)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">Email owners</span>
          <Switch
            checked={!!setting.email_owners}
            onChange={(on) => void switches.run(() => setBillingSwitches(null, on))}
            label="Email billing messages to gym owners"
            onText="On"
            offText="Off"
            disabled={!online || switches.busy}
          />
        </div>
        <p className="text-sm text-ink-muted">
          Reminders, paused, payment confirmed or not received, to each gym’s own owner. Turn it on only
          after your sending domain is verified in Resend. While it is off, owners still get the bell and
          the banner.
        </p>
        <ErrorNote message={switches.error} />
        <form onSubmit={sendTest} noValidate className="flex flex-col gap-2">
          <Field
            label="Send a test owner email to"
            type="email"
            autoComplete="off"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" variant="secondary" loading={test.busy} disabled={!online || test.busy}>
            Send test email
          </Button>
          <ErrorNote message={test.error} />
          {sent && (
            <p role="status" className="text-sm">
              Queued. It arrives within a minute or two (see the email log below).
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
