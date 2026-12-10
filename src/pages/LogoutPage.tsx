import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { signOut } from '../lib/live'
import Spinner from '../components/Spinner'
import { LIVE } from '../lib/supabase'

// The "Log out" link opens this page: it ends the login, then shows the
// login page.
export default function LogoutPage() {
  const navigate = useNavigate()

  useEffect(() => {
    const done = () => {
      void navigate('/login', { replace: true })
    }
    if (!LIVE) {
      done()
      return
    }
    signOut()
      .catch((problem) => console.warn('FitTap: log out failed', problem))
      .finally(done)
  }, [navigate])

  return (
    <p
      role="status"
      className="flex min-h-dvh items-center justify-center gap-2 p-6 text-sm text-ink-muted"
    >
      <Spinner size={20} />
      Logging out…
    </p>
  )
}
