import { Route, Routes } from 'react-router'
import AuthGate from './components/AuthGate'
import ProgressBar from './components/ProgressBar'
import RequireOwner from './components/RequireOwner'
import { RequireAdmin, RequireGym } from './components/RequireRole'
import AdminShell from './layouts/AdminShell'
import AppShell from './layouts/AppShell'
import AdminAccessPage from './pages/admin/AdminAccessPage'
import AdminAuditPage from './pages/admin/AdminAuditPage'
import AdminCardOrdersPage from './pages/admin/AdminCardOrdersPage'
import AdminGymPage from './pages/admin/AdminGymPage'
import AdminGymsPage from './pages/admin/AdminGymsPage'
import AdminMorePage from './pages/admin/AdminMorePage'
import AdminOverviewPage from './pages/admin/AdminOverviewPage'
import AdminOwnersPage from './pages/admin/AdminOwnersPage'
import AdminScannersPage from './pages/admin/AdminScannersPage'
import AdminSettingsPage from './pages/admin/AdminSettingsPage'
import CardOrdersPage from './pages/CardOrdersPage'
import CheckinsPage from './pages/CheckinsPage'
import HomePage from './pages/HomePage'
import LinkCardPage from './pages/LinkCardPage'
import LoginPage from './pages/LoginPage'
import LogoutPage from './pages/LogoutPage'
import MemberProfilePage from './pages/MemberProfilePage'
import MembersPage from './pages/MembersPage'
import MorePage from './pages/MorePage'
import NotFoundPage from './pages/NotFoundPage'
import PlansPage from './pages/PlansPage'
import RegisterMemberPage from './pages/RegisterMemberPage'
import RenewPage from './pages/RenewPage'
import ReportsPage from './pages/ReportsPage'
import ScannersPage from './pages/ScannersPage'
import SettingsPage from './pages/SettingsPage'
import StaffPage from './pages/StaffPage'
import WalkInPage from './pages/WalkInPage'

export default function App() {
  return (
    <>
      <ProgressBar />
      <Routes>
        {/* No navigation around these. */}
        <Route path="login" element={<LoginPage />} />
        <Route path="logout" element={<LogoutPage />} />

        {/* Everything below needs a login (and, in LIVE mode, the loaded data). */}
        <Route element={<AuthGate />}>
          {/* The platform admin's separate area. */}
          <Route path="admin" element={<RequireAdmin />}>
            <Route element={<AdminShell />}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="gyms" element={<AdminGymsPage />} />
              <Route path="gyms/:id" element={<AdminGymPage />} />
              <Route path="owners" element={<AdminOwnersPage />} />
              <Route path="access" element={<AdminAccessPage />} />
              <Route path="scanners" element={<AdminScannersPage />} />
              <Route path="card-orders" element={<AdminCardOrdersPage />} />
              <Route path="audit" element={<AdminAuditPage />} />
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

              <Route path="plans" element={<PlansPage />} />
              <Route path="scanners" element={<ScannersPage />} />
              <Route path="more" element={<MorePage />} />
              <Route path="card-orders" element={<CardOrdersPage />} />
              {/* Money, settings and staff accounts: the owner only. */}
              <Route element={<RequireOwner />}>
                <Route path="reports" element={<ReportsPage />} />
                <Route path="staff" element={<StaffPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </>
  )
}
