import { CalendarClock } from 'lucide-react'
import { closeAccessBanner, useAccessBanner } from '../lib/data'
import Banner from './Banner'

// On the owner's home screen: FitTap's "access ending soon" notice. Closing
// it hides it for today; with 7 days or fewer left it comes back tomorrow.
export default function AccessBanner() {
  const banner = useAccessBanner()
  if (!banner) return null
  const { notice, daysLeft } = banner
  return (
    <Banner
      tone={daysLeft <= 3 ? 'danger' : 'warning'}
      icon={CalendarClock}
      title={notice.title}
      label="Notice from FitTap"
      closeLabel="Close this notice for today"
      onClose={() => closeAccessBanner(notice.notice_id)}
    >
      {notice.body}
    </Banner>
  )
}
