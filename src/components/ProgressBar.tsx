import { useBusy } from '../lib/activity'

// A thin moving bar along the top of the screen while something is saving.
// It becomes visible only after 200 ms (CSS), so quick saves do not flash it.
export default function ProgressBar() {
  const busy = useBusy()
  if (!busy) return null
  return (
    <div
      role="progressbar"
      aria-label="Saving"
      className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-primary/20 opacity-0 [animation:fittap-appear_0s_linear_200ms_forwards]"
    >
      <div className="h-full w-1/3 bg-primary motion-safe:[animation:fittap-progress_1.1s_ease-in-out_infinite]" />
    </div>
  )
}
