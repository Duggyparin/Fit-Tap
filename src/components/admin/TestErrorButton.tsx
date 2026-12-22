import { Bug } from 'lucide-react'
import { useState } from 'react'
import { MONITORING_ON, sendTestError } from '../../lib/monitoring'
import { useAction } from '../../lib/useAction'
import Button from '../Button'
import ErrorNote from '../ErrorNote'

// Admin Settings, folded away under "For testing": sends one test error to
// Sentry so you can check that alerts arrive. The page is admin only.
export default function TestErrorButton() {
  const action = useAction()
  const [result, setResult] = useState<string | null>(null)

  return (
    <details className="rounded-xl border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold text-ink-muted">
        For testing
      </summary>
      <div className="flex flex-col gap-3 border-t border-line p-4">
        <p className="text-sm text-ink-muted">
          {MONITORING_ON
            ? 'Sends one test error to Sentry. It should show in Sentry within a minute, and an email arrives if you set an alert rule.'
            : 'Error alerts are off: VITE_SENTRY_DSN is not set for this website (sample data or local copy).'}
        </p>
        <ErrorNote message={action.error} />
        {result && (
          <p role="status" className="text-sm font-medium text-success">
            {result}
          </p>
        )}
        <Button
          variant="secondary"
          icon={Bug}
          disabled={!MONITORING_ON || action.busy}
          loading={action.busy}
          onClick={() =>
            action.run(async () => {
              setResult(null)
              const id = await sendTestError()
              setResult(id ? `Test error sent (Sentry event ${id.slice(0, 8)}).` : 'Sentry did not load. Check the DSN.')
            })
          }
        >
          Send test error
        </Button>
      </div>
    </details>
  )
}
