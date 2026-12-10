import { ChevronRight, Circle, CircleCheck, Rocket } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useGettingStarted, useGym, useIsOwner, useViewingGym } from '../lib/data'
import Icon from './Icon'

const hiddenKey = (gymId: string) => `fittap-getting-started-hidden-${gymId}`

function wasHidden(gymId: string): boolean {
  try {
    return localStorage.getItem(hiddenKey(gymId)) === '1'
  } catch {
    return false // private windows may block storage
  }
}

// The new owner's setup list. It ticks itself off, and disappears when
// every required step is done (or the owner hides it on this device).
export default function GettingStarted() {
  const gym = useGym().data
  const isOwner = useIsOwner()
  const viewing = useViewingGym() !== null
  const steps = useGettingStarted()
  const [hidden, setHidden] = useState(() => wasHidden(gym.gym_id))

  const required = steps.filter((s) => !s.optional)
  const finished = required.filter((s) => s.done).length
  if (!isOwner || viewing || hidden || finished === required.length) return null

  function hide() {
    setHidden(true)
    try {
      localStorage.setItem(hiddenKey(gym.gym_id), '1')
    } catch {
      // not saved: it shows again after a reload
    }
  }

  return (
    <section
      aria-labelledby="getting-started-title"
      className="rounded-xl border border-primary/40 bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="getting-started-title" className="flex items-center gap-2 font-bold text-navy">
          <Icon icon={Rocket} className="text-primary" />
          Getting started ({finished} of {required.length})
        </h2>
        <button type="button" onClick={hide} className="min-h-9 text-sm font-semibold text-ink-muted">
          Hide
        </button>
      </header>
      <div className="h-1.5 bg-page" aria-hidden="true">
        <div
          className="h-full bg-primary"
          style={{ width: `${Math.round((finished / required.length) * 100)}%` }}
        />
      </div>
      <ul className="divide-y divide-line">
        {steps.map((step) => (
          <li key={step.key}>
            <Link
              to={step.to}
              className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-page"
            >
              <Icon
                icon={step.done ? CircleCheck : Circle}
                className={`shrink-0 ${step.done ? 'text-success' : 'text-ink-muted'}`}
              />
              <span className="min-w-0 flex-1">
                <span className={`block font-medium ${step.done ? 'text-ink-muted line-through' : ''}`}>
                  {step.label}
                  {step.optional && <span className="font-normal text-ink-muted"> (optional)</span>}
                  <span className="sr-only">{step.done ? ' (done)' : ' (to do)'}</span>
                </span>
                {!step.done && <span className="block text-sm text-ink-muted">{step.hint}</span>}
              </span>
              {!step.done && <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
