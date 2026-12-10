import { Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState, type PushState } from '../lib/push'
import { useAction } from '../lib/useAction'
import Button from './Button'
import Icon from './Icon'

const EXPLAIN: Partial<Record<PushState, string>> = {
  ios_install:
    'On iPhone: tap Share, then “Add to Home Screen”, open FitTap from that icon, and turn this on there.',
  unsupported: 'This browser cannot show FitTap notifications. Try Chrome.',
  blocked:
    'Notifications are blocked for FitTap. Allow them in the browser’s site settings, then come back.',
  not_configured: 'Phone notifications are not set up yet.',
}

// The footer of the bell panel: turn phone notifications on or off for
// this device.
export default function PushToggle() {
  const [state, setState] = useState<PushState | null>(null)
  const action = useAction()

  useEffect(() => {
    let active = true
    pushState()
      .then((s) => {
        if (active) setState(s)
      })
      .catch(() => {
        if (active) setState('unsupported')
      })
    return () => {
      active = false
    }
  }, [])

  // Nothing to show until FitTap has set up phone notifications (the public
  // key is missing): an owner could not do anything about it.
  if (state === null || state === 'not_configured') return null
  const canToggle = state === 'on' || state === 'off'

  return (
    <div className="flex flex-col gap-2 border-t border-line px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Icon icon={Smartphone} size={18} className="text-ink-muted" />
        Phone notifications: {state === 'on' ? 'on' : 'off'}
      </p>
      {canToggle ? (
        <>
          <p className="text-xs text-ink-muted">
            {state === 'on'
              ? 'This device gets a pop-up for each notification, even when FitTap is closed.'
              : 'Get a pop-up on this device for each notification, even when FitTap is closed.'}
          </p>
          <Button
            variant="secondary"
            loading={action.busy}
            onClick={() =>
              action.run(async () => setState(state === 'on' ? await disablePush() : await enablePush()))
            }
          >
            {state === 'on' ? 'Turn off on this device' : 'Turn on for this device'}
          </Button>
        </>
      ) : (
        <p className="text-xs text-ink-muted">{EXPLAIN[state]}</p>
      )}
      {action.error && <p className="text-xs font-semibold">{action.error}</p>}
    </div>
  )
}
