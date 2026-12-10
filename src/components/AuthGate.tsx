import { Clock, Nfc, UserX } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router'
import { useAll } from '../lib/store'
import { checkApproval, retryLoading } from '../lib/live'
import { LIVE } from '../lib/supabase'
import Button from './Button'
import ButtonLink from './ButtonLink'
import Icon from './Icon'
import Spinner from './Spinner'

// Every signed-in screen sits behind this. In LIVE mode it waits for the
// login and the data; without a login it sends people to the login page.
// (The database's Row Level Security protects the data either way.)
export default function AuthGate() {
  const { session, noAccountReason } = useAll()
  const waiting = LIVE && session === 'no_account' && noAccountReason === 'pending'

  // While waiting for approval, check every 30 s; the app opens by itself.
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => {
      checkApproval().catch((e) => console.warn('FitTap: approval check failed', e))
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [waiting])

  if (!LIVE) return <Outlet />

  switch (session) {
    case 'ready':
      return <Outlet />
    case 'signed_out':
      return <Navigate to="/login" replace />
    case 'no_account':
      if (noAccountReason === 'pending') {
        return (
          <Screen icon={Clock} title="Waiting for approval">
            <p className="text-sm text-ink-muted">
              FitTap will check your account and connect it to your gym. This page opens your gym
              by itself once you are approved, or you can come back later.
            </p>
            <Button onClick={() => void checkApproval()}>Check now</Button>
            <ButtonLink to="/logout" variant="secondary">
              Log out
            </ButtonLink>
          </Screen>
        )
      }
      return (
        <Screen icon={UserX} title="No access to FitTap">
          <p className="text-sm text-ink-muted">
            {noAccountReason === 'rejected'
              ? 'Your request was not approved. If you think this is a mistake, contact FitTap support.'
              : 'This account was turned off. Ask the gym owner or FitTap support.'}
          </p>
          <ButtonLink to="/logout" variant="secondary">
            Log out
          </ButtonLink>
        </Screen>
      )
    case 'error':
      return (
        <Screen icon={Nfc} title="Could not load FitTap">
          <p className="text-sm text-ink-muted">
            Check the internet connection, then try again.
          </p>
          <Button onClick={retryLoading}>Try again</Button>
          <ButtonLink to="/logout" variant="secondary">
            Log out
          </ButtonLink>
        </Screen>
      )
    default:
      return (
        <Screen icon={Nfc} title="Loading your gym…">
          <span role="status" className="flex items-center justify-center gap-2 text-sm text-ink-muted">
            <Spinner size={20} />
            Getting members, check-ins and payments ready
          </span>
        </Screen>
      )
  }
}

function Screen({
  icon,
  title,
  children,
}: {
  icon: typeof Nfc
  title: string
  children: ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-navy text-card">
        <Icon icon={icon} size={32} />
      </span>
      <h1 className="text-xl font-bold text-navy">{title}</h1>
      <div className="flex w-full max-w-sm flex-col gap-3">{children}</div>
    </main>
  )
}
