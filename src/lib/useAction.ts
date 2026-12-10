import { useCallback, useRef, useState } from 'react'
import { startActivity } from './activity'
import { messageFor } from './errors'

// Runs a save and keeps track of it for the screen:
//   const save = useAction()
//   save.run(async () => { await addWalkIn(...); ...after success... })
//   <Button disabled={save.busy}>   {save.error && <p role="alert">{save.error}</p>}
// A second click while a save is running is ignored, so nothing is saved twice.
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)

  const run = useCallback(async (work: () => Promise<void>) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError(null)
    const done = startActivity()
    try {
      await work()
    } catch (problem) {
      setError(messageFor(problem))
    } finally {
      done()
      running.current = false
      setBusy(false)
    }
  }, [])

  return { run, busy, error, setError }
}
