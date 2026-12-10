// Counts saves that are running, for the progress bar at the top of the
// screen. useAction() reports every save here.

import { useSyncExternalStore } from 'react'

let running = 0
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

export function startActivity(): () => void {
  running += 1
  notify()
  let ended = false
  return () => {
    if (ended) return
    ended = true
    running -= 1
    notify()
  }
}

export function useBusy(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => running > 0,
  )
}
