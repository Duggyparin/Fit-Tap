import AccessBanner from '../components/AccessBanner'
import { DESKTOP_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import CheckinsPage from './CheckinsPage'
import DashboardPage from './DashboardPage'

// "/" is the Dashboard on desktop and the Check-ins feed on a phone. FitTap's
// "access ending soon" notice shows above both (owners only).
export default function HomePage() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  return (
    <div className="flex flex-col gap-4">
      <AccessBanner />
      {isDesktop ? <DashboardPage /> : <CheckinsPage />}
    </div>
  )
}
