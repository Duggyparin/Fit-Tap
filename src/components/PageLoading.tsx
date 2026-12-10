import Spinner from './Spinner'

// Shown for a moment while a screen's code downloads (the website loads each
// screen only when it is first opened).
export default function PageLoading() {
  return (
    <div role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-ink-muted">
      <Spinner />
      Loading…
    </div>
  )
}
