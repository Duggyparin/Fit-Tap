import { Nfc } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router'
import Button from '../components/Button'
import ErrorNote from '../components/ErrorNote'
import Icon from '../components/Icon'
import OfflineBanner from '../components/OfflineBanner'
import SupabaseStatus from '../components/SupabaseStatus'
import { useSession } from '../lib/data'
import { signInWithGoogle } from '../lib/live'
import { LIVE } from '../lib/supabase'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'

// Google's "G", drawn inline so no outside file is loaded.
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

// One way in: "Continue with Google". New Google accounts wait for the
// platform admin's approval (Access requests). Sample mode: opens the demo.
export default function LoginPage() {
  const navigate = useNavigate()
  const online = useOnline()
  const session = useSession()
  const google = useAction()

  // Already logged in: go straight to the app.
  if (LIVE && session === 'ready') return <Navigate to="/" replace />

  function start() {
    if (!LIVE) {
      void navigate('/')
      return
    }
    void google.run(signInWithGoogle)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-8">
        <div className="text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-navy text-card">
            <Icon icon={Nfc} size={36} />
          </span>
          <h1 className="mt-3 text-3xl font-bold text-navy">FitTap</h1>
          <p className="text-sm text-ink-muted">Gym check-in and membership in one tap.</p>
        </div>
        <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-line bg-card p-5">
          <ErrorNote message={google.error} />
          <Button
            variant="secondary"
            onClick={start}
            loading={google.busy}
            disabled={!online || google.busy}
          >
            {!google.busy && <GoogleMark />}
            {google.busy ? 'Opening Google…' : 'Continue with Google'}
          </Button>
          <p className="text-center text-sm text-ink-muted">
            {LIVE
              ? 'New accounts wait for FitTap to approve them before they can see a gym.'
              : 'Demo version: opens the sample gym.'}
          </p>
        </div>
        <Link
          to="/privacy"
          className="flex min-h-11 items-center px-3 text-sm text-ink-muted underline"
        >
          Privacy policy
        </Link>
        {import.meta.env.DEV && (
          <p className="text-xs">
            <SupabaseStatus />
          </p>
        )}
      </main>
    </div>
  )
}
