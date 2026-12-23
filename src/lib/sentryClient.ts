// Only the Sentry parts FitTap uses, so the separate Sentry file stays small
// (importing the whole package would also download Session Replay code).
export { captureException, flush, init } from '@sentry/react'
