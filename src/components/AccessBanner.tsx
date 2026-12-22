import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { closeAccessBanner, useAccessBanner } from '../lib/data'
import Banner from './Banner'
import Button from './Button'
import ButtonLink from './ButtonLink'
import PayFitTapDialog from './PayFitTapDialog'

// On the owner's home screen: FitTap's "access ending soon" notice. Closing
// it hides it for today; with 7 days or fewer left it comes back tomorrow.
// "Pay now" shows FitTap's GCash/Maya details; "Contact support" opens
// Support. The banner is for owners only (useAccessBanner checks).
export default function AccessBanner() {
  const banner = useAccessBanner()
  const [paying, setPaying] = useState(false)
  if (!banner) return null
  const { notice, daysLeft } = banner
  return (
    <>
      <Banner
        tone={daysLeft <= 3 ? 'danger' : 'warning'}
        icon={CalendarClock}
        title={notice.title}
        label="Notice from FitTap"
        closeLabel="Close this notice for today"
        onClose={() => closeAccessBanner(notice.notice_id)}
        actions={
          <>
            <Button onClick={() => setPaying(true)}>Pay now</Button>
            <ButtonLink variant="secondary" to="/support">
              Contact support
            </ButtonLink>
          </>
        }
      >
        {notice.body}
      </Banner>
      {paying && <PayFitTapDialog onClose={() => setPaying(false)} />}
    </>
  )
}
