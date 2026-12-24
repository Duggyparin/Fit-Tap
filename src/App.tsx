import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import AuthGate from './components/AuthGate'
import PageLoading from './components/PageLoading'
import ProgressBar from './components/ProgressBar'
import RequireOwner from './components/RequireOwner'
import { RequireAdmin, RequireGym } from './components/RequireRole'
import LoginPage from './pages/LoginPage'
import LogoutPage from './pages/LogoutPage'
import NotFoundPage from './pages/NotFoundPage'
import { hasSavedLogin, LIVE } from './lib/supabase'

// Each screen's code downloads the first time it is opened, so phones only
// load what they use. Only the login stays in the first download (perf fix
// 5); the gym frame, the home screen and the whole admin area are separate.
const loadAppShell = () => import('./layouts/AppShell')
const loadHomePage = () => import('./pages/HomePage')
const AppShell = lazy(loadAppShell)
const HomePage = lazy(loadHomePage)
// Signed in (or sample data): start the gym frame and the home screen now,
// side by side with the start-up, not one after the other.
if (!LIVE || hasSavedLogin()) {
  void loadAppShell()
  if (window.location.pathname === '/') void loadHomePage()
}
const AdminShell = lazy(() => import('./layouts/AdminShell'))
const AdminAccessPage = lazy(() => import('./pages/admin/AdminAccessPage'))
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage'))
const AdminCardOrdersPage = lazy(() => import('./pages/admin/AdminCardOrdersPage'))
const AdminGymPage = lazy(() => import('./pages/admin/AdminGymPage'))
const AdminGymsPage = lazy(() => import('./pages/admin/AdminGymsPage'))
const AdminMorePage = lazy(() => import('./pages/admin/AdminMorePage'))
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'))
const AdminIncomePage = lazy(() => import('./pages/admin/AdminIncomePage'))
const AdminOwnersPage = lazy(() => import('./pages/admin/AdminOwnersPage'))
const AdminScannersPage = lazy(() => import('./pages/admin/AdminScannersPage'))
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'))
const AdminReceiptsPage = lazy(() => import('./pages/admin/AdminReceiptsPage'))
const CardOrdersPage = lazy(() => import('./pages/CardOrdersPage'))
const CheckinsPage = lazy(() => import('./pages/CheckinsPage'))
const SupportPage = lazy(() => import('./pages/SupportPage'))
const NewTicketPage = lazy(() => import('./pages/NewTicketPage'))
const TicketPage = lazy(() => import('./pages/TicketPage'))
const AdminSupportPage = lazy(() => import('./pages/admin/AdminSupportPage'))
const AdminChatPage = lazy(() => import('./pages/admin/AdminChatPage'))
const AdminTicketsPage = lazy(() => import('./pages/admin/AdminTicketsPage'))
const AdminTicketPage = lazy(() => import('./pages/admin/AdminTicketPage'))
const LinkCardPage = lazy(() => import('./pages/LinkCardPage'))
const MemberProfilePage = lazy(() => import('./pages/MemberProfilePage'))
const MembersPage = lazy(() => import('./pages/MembersPage'))
const MorePage = lazy(() => import('./pages/MorePage'))
const PlansPage = lazy(() => import('./pages/PlansPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const RegisterMemberPage = lazy(() => import('./pages/RegisterMemberPage'))
const RenewPage = lazy(() => import('./pages/RenewPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const ScannersPage = lazy(() => import('./pages/ScannersPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const StaffPage = lazy(() => import('./pages/StaffPage'))
const WalkInPage = lazy(() => import('./pages/WalkInPage'))
const CashClosingPage = lazy(() => import('./pages/CashClosingPage'))
const WifiSetupPage = lazy(() => import('./pages/WifiSetupPage'))
const FitTapPlanPage = lazy(() => import('./pages/FitTapPlanPage'))

export default function App() {
  return (
    <>
      <ProgressBar />
      {/* The layouts have their own Suspense around the page, so the sidebar
          stays on screen while a page loads. This one covers the admin frame. */}
      <Suspense fallback={<PageLoading />}>
        <Routes>
          {/* No navigation around these. */}
          <Route path="login" element={<LoginPage />} />
          <Route path="logout" element={<LogoutPage />} />
          <Route path="privacy" element={<PrivacyPage />} />

          {/* Everything below needs a login (and, in LIVE mode, the loaded data). */}
          <Route element={<AuthGate />}>
            {/* The platform admin's separate area. */}
            <Route path="admin" element={<RequireAdmin />}>
              <Route element={<AdminShell />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="income" element={<AdminIncomePage />} />
                <Route path="receipts" element={<AdminReceiptsPage />} />
                <Route path="gyms" element={<AdminGymsPage />} />
                <Route path="gyms/:id" element={<AdminGymPage />} />
                <Route path="owners" element={<AdminOwnersPage />} />
                <Route path="access" element={<AdminAccessPage />} />
                <Route path="scanners" element={<AdminScannersPage />} />
                <Route path="card-orders" element={<AdminCardOrdersPage />} />
                <Route path="audit" element={<AdminAuditPage />} />
                <Route path="support" element={<AdminSupportPage />} />
                <Route path="support/:gymId" element={<AdminChatPage />} />
                <Route path="tickets" element={<AdminTicketsPage />} />
                <Route path="tickets/:id" element={<AdminTicketPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="more" element={<AdminMorePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>

            {/* A gym's screens, inside the sidebar / bottom tab frame. */}
            <Route element={<RequireGym />}>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="checkins" element={<CheckinsPage />} />
                <Route path="members" element={<MembersPage />} />
                <Route path="members/new" element={<RegisterMemberPage />} />
                <Route path="members/:id" element={<MemberProfilePage />} />
                <Route path="members/:id/link-card" element={<LinkCardPage />} />
                <Route path="renew" element={<RenewPage />} />
                <Route path="walk-in" element={<WalkInPage />} />
                {/* Owner and staff: staff see today and their own payments (#41). */}
                <Route path="closing" element={<CashClosingPage />} />

                <Route path="plans" element={<PlansPage />} />
                <Route path="scanners" element={<ScannersPage />} />
                <Route path="scanners/wifi-setup" element={<WifiSetupPage />} />
                <Route path="more" element={<MorePage />} />
                <Route path="card-orders" element={<CardOrdersPage />} />
                <Route path="support" element={<SupportPage />} />
                <Route path="support/tickets/new" element={<NewTicketPage />} />
                <Route path="support/tickets/:id" element={<TicketPage />} />
                {/* The old Contact FitTap address. */}
                <Route path="contact" element={<Navigate to="/support?tab=contact" replace />} />
                {/* Money, settings and staff accounts: the owner only. */}
                <Route element={<RequireOwner />}>
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="staff" element={<StaffPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="plan" element={<FitTapPlanPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </>
  )
}
