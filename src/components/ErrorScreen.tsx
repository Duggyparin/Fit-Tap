import { Component, type ErrorInfo, type ReactNode } from 'react'
import { captureError } from '../lib/monitoring'

// Catches a crash anywhere in the website and shows a friendly screen instead
// of a blank page. The error goes to Sentry (when it is on), scrubbed of
// personal details. "Try again" reloads the page; saved data is not lost.
export default class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureError(error, info.componentStack ?? undefined)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="flex min-h-dvh items-center justify-center bg-page p-4">
        <div role="alert" className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-line bg-card p-6 text-center">
          <h1 className="text-xl font-bold text-navy">Something went wrong</h1>
          <p className="text-ink-muted">
            Sorry, this screen stopped working. Your saved data is safe. Please try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-12 rounded-lg bg-primary px-4 font-semibold text-white hover:bg-primary-hover"
          >
            Try again
          </button>
          <a href="/" className="flex min-h-11 items-center justify-center font-semibold text-primary">
            Go to the start screen
          </a>
          <p className="text-xs text-ink-muted">If it keeps happening, tell FitTap support what you were doing.</p>
        </div>
      </main>
    )
  }
}
