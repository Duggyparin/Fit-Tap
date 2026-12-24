import { Ban, Nfc } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import BillingBanner from '../components/BillingBanner'
import ContactLink from '../components/ContactLink'
import BottomNav from '../components/nav/BottomNav'
import { forRole, gymActiveTab, SIDEBAR_ITEMS, TAB_ITEMS } from '../components/nav/navItems'
import Sidebar from '../components/nav/Sidebar'
import TopBar from '../components/nav/TopBar'
import OfflineBanner from '../components/OfflineBanner'
import PageLoading from '../components/PageLoading'
import Icon from '../components/Icon'
import NotificationBell from '../components/NotificationBell'
import ViewAsBanner from '../components/ViewAsBanner'
import { useGym, useGymReady, useIsOwner, useSupportChat, useTickets, useViewingGym } from '../lib/data'
import { LIVE } from '../lib/supabase'

// Sample mode only (role switch for testing); never in the first download.
const DevRoleSwitch = lazy(() => import('../components/DevRoleSwitch'))

// The frame around every signed-in page. Below lg: page + bottom tabs.
// From lg: navy sidebar + top bar + page.
export default function AppShell() {
  // A new page starts at the top.
  const { pathname } = useLocation()
  const gym = useGym().data
  const viewing = useViewingGym()
  const isOwner = useIsOwner()
  const unreadMessages = useSupportChat().unread
  const supportWaiting = unreadMessages + useTickets().filter((t) => t.status === 'waiting_owner').length
  // A paused gym (FitTap not paid) can still look at everything but change
  // nothing (the database refuses its saves too); its scanners do not let
  // members in.
  const suspended = !viewing && gym.status === 'suspended'
  // Support stays usable while paused (the gym may need to ask about it), and
  // so does FitTap plan (to pay) and the member search (the front desk looks
  // members up to let paid ones in by hand). Reports locks itself, except
  // Export CSV: owners may take their own data.
  const inSupport = pathname === '/support' || pathname.startsWith('/support/')
  const ownLock = pathname === '/reports' || pathname === '/plan' || pathname === '/members'
  const readOnly = viewing !== null || (suspended && !inSupport && !ownLock)
  // The gym's rows are still loading (View as gym just opened): wait, so the
  // previous gym never shows.
  const ready = useGymReady()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar
        title="FitTap"
        subtitle={gym.gym_name}
        icon={Nfc}
        items={forRole(SIDEBAR_ITEMS, isOwner)}
        home="/"
        extra={
          <ContactLink className="flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium text-card/70 hover:bg-card/10 hover:text-card" />
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Stays visible while scrolling. */}
        <div className="sticky top-0 z-10">
          {import.meta.env.DEV && !LIVE && (
            <Suspense fallback={null}>
              <DevRoleSwitch />
            </Suspense>
          )}
          <TopBar />
          {/* Phones have no top bar: the gym's name and the bell. */}
          <div className="flex min-h-14 items-center justify-between gap-3 bg-navy px-4 text-card lg:hidden">
            <p className="truncate text-lg font-semibold">{gym.gym_name}</p>
            <NotificationBell tone="dark" />
          </div>
          {viewing && <ViewAsBanner gym={viewing} />}
          {suspended && (
            <p
              role="status"
              className="flex items-center gap-2 border-b border-danger bg-card px-4 py-2 text-sm font-semibold lg:px-8"
            >
              <Icon icon={Ban} size={18} className="shrink-0 text-danger" />
              <span>
                Your gym is paused: the scanners do not let members in, and changes cannot be saved.
                You can still look up members and let paid members in by hand.{' '}
                {isOwner ? (
                  <Link to="/plan" className="text-primary underline">
                    Pay now
                  </Link>
                ) : (
                  'Please tell the owner.'
                )}
              </span>
            </p>
          )}
          {!viewing && <BillingBanner />}
          <OfflineBanner />
        </div>
        {/* The bottom padding keeps content clear of the fixed tab bar. */}
        <main className="flex-1 px-4 pt-5 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-8 lg:pb-8">
          {/* Read-only (View as gym, or suspended): a disabled fieldset turns
              off every button and field inside it. Links still work. */}
          <Suspense fallback={<PageLoading />}>
            {!ready ? (
              <PageLoading />
            ) : readOnly ? (
              <fieldset disabled className="min-w-0">
                <Outlet />
              </fieldset>
            ) : (
              <Outlet />
            )}
          </Suspense>
        </main>
      </div>
      <BottomNav items={TAB_ITEMS} active={gymActiveTab(pathname)} badges={{ '/more': supportWaiting }} />
    </div>
  )
}
