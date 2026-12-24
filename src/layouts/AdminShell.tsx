import { ShieldCheck } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import Icon from '../components/Icon'
import NotificationBell from '../components/NotificationBell'
import { ADMIN_SIDEBAR_ITEMS, ADMIN_TAB_ITEMS, adminActiveTab } from '../components/nav/adminNav'
import BottomNav from '../components/nav/BottomNav'
import Sidebar from '../components/nav/Sidebar'
import OfflineBanner from '../components/OfflineBanner'
import PageLoading from '../components/PageLoading'
import { stopViewAs, useReceiptsToCheck, useSupportCounts } from '../lib/adminData'
import { useCurrentUser } from '../lib/data'
import { LIVE } from '../lib/supabase'

// Sample mode only (role switch for testing); never in the first download.
const DevRoleSwitch = lazy(() => import('../components/DevRoleSwitch'))

// The platform admin's frame. The navy "FitTap Admin" header on every screen
// makes it impossible to mistake for a gym's view.
export default function AdminShell() {
  const { pathname } = useLocation()
  const user = useCurrentUser().data
  const { urgentTickets, unreadChats } = useSupportCounts()
  const receiptsWaiting = useReceiptsToCheck().data.waiting.length
  // Coming back to the admin area always ends "View as gym". Only on arrival:
  // starting a view happens while this layout is still on screen.
  useEffect(() => {
    stopViewAs()
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar
        title="FitTap Admin"
        subtitle="Platform"
        icon={ShieldCheck}
        items={ADMIN_SIDEBAR_ITEMS}
        home="/admin"
        badges={{ '/admin/tickets': urgentTickets, '/admin/support': unreadChats, '/admin/receipts': receiptsWaiting }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-10">
          {import.meta.env.DEV && !LIVE && (
            <Suspense fallback={null}>
              <DevRoleSwitch />
            </Suspense>
          )}
          <header className="flex min-h-14 items-center justify-between gap-3 bg-navy px-4 text-card lg:px-8">
            <p className="flex items-center gap-2 font-bold">
              <Icon icon={ShieldCheck} />
              FitTap Admin
            </p>
            <div className="flex min-w-0 items-center gap-2">
              <p className="hidden truncate text-sm text-card/70 sm:block">{user.display_name}</p>
              <NotificationBell tone="dark" />
            </div>
          </header>
          <OfflineBanner />
        </div>
        <main className="flex-1 px-4 pt-5 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-8 lg:pb-8">
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <BottomNav items={ADMIN_TAB_ITEMS} active={adminActiveTab(pathname)} badges={{ '/admin/more': urgentTickets + unreadChats + receiptsWaiting }} />
    </div>
  )
}
