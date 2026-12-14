import { Mail, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { sendTestEmail, setNotifyEmail, useEmailNotifications } from '../../lib/adminData'
import { emailError } from '../../lib/contact'
import { LIVE } from '../../lib/supabase'
import { when } from '../../lib/support'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import type { EmailLogRow } from '../../types'
import Button from '../Button'
import ErrorNote from '../ErrorNote'
import Field from '../Field'
import Icon from '../Icon'

const STATUS: Record<EmailLogRow['status'], string> = {
  pending: 'Waiting',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Failed',
  skipped: 'Not sent',
}

// Admin > Settings (#39): where new tickets and messages are emailed, a test
// button, and the newest emails (with sample data: what would be sent).
export default function EmailSettings() {
  const { setting, log } = useEmailNotifications()
  const online = useOnline()
  const action = useAction()
  const test = useAction()
  const [email, setEmail] = useState(setting.notify_email)
  const [paused, setPaused] = useState(setting.notify_paused)
  const [tried, setTried] = useState(false)
  const [done, setDone] = useState<'saved' | 'test' | null>(null)
  const error = emailError(email)

  function submit(event: FormEvent) {
    event.preventDefault()
    setDone(null)
    if (!online) return
    if (error) return setTried(true)
    void action.run(async () => {
      await setNotifyEmail(email, paused)
      setDone('saved')
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-xl border border-line bg-card p-5">
      <h2 className="text-lg font-bold text-navy">Your email notifications</h2>
      <p className="text-sm text-ink-muted">
        New tickets and replies from gyms are emailed at once; chat messages at most every 10 minutes
        per gym. Only you can see this address. With Resend’s free plan and no domain, use the same
        address as your Resend account.
      </p>
      <Field
        label="Send them to"
        optional
        type="email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        hint="Leave empty for no emails."
        error={tried ? error : null}
      />
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          className="size-5 accent-primary"
          checked={paused}
          onChange={(e) => setPaused(e.target.checked)}
        />
        Pause emails (they wait until you turn this off)
      </label>
      <ErrorNote message={action.error ?? test.error} />
      {done && (
        <p role="status" className="text-sm font-medium text-success">
          {done === 'saved' ? 'Saved.' : 'Test email queued. It arrives within about 2 minutes; check Spam too.'}
        </p>
      )}
      <Button type="submit" loading={action.busy} disabled={!online}>
        {action.busy ? 'Saving…' : 'Save email settings'}
      </Button>
      <Button
        variant="secondary"
        icon={Send}
        loading={test.busy}
        disabled={!online || !setting.notify_email}
        onClick={() => {
          setDone(null)
          void test.run(async () => {
            await sendTestEmail()
            setDone('test')
          })
        }}
      >
        Send test email
      </Button>

      <h3 className="mt-2 font-bold text-navy">{LIVE ? 'Latest emails' : 'Latest emails (sample: nothing is really sent)'}</h3>
      {log.length === 0 ? (
        <p className="text-sm text-ink-muted">No emails yet.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {log.slice(0, 20).map((e) => (
            <li key={e.email_id} className="flex gap-3 p-3 text-sm">
              <Icon icon={Mail} size={18} className="mt-0.5 shrink-0 text-ink-muted" />
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{e.subject}</p>
                <p className="text-ink-muted">
                  {STATUS[e.status]}
                  {e.status === 'sent' && e.sent_at
                    ? ` ${when(e.sent_at)}`
                    : e.status === 'pending'
                      ? `, goes out ${when(e.send_after)}`
                      : ` · ${when(e.created_at)}`}
                </p>
                {e.last_error && e.status !== 'sent' && <p className="break-words">⚠ {e.last_error}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
