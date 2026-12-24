import { CircleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { useBillingBanner } from '../lib/data'
import { formatDate } from '../lib/format'
import Icon from './Icon'

// On every owner screen while FitTap's payment is late (not for staff): the
// stop date and "Pay now". A paused gym gets the paused text in AppShell.
export default function BillingBanner() {
  const plan = useBillingBanner()
  if (!plan || plan.state === 'suspended') return null
  const text = plan.waiting
    ? 'Your receipt is being checked by FitTap.'
    : plan.state === 'grace' && plan.stop
      ? `FitTap payment is late. The scanner stops on ${formatDate(plan.stop)} at 8:00 AM.`
      : 'FitTap payment is late. Please pay now.'
  return (
    <p
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning bg-card px-4 py-2 text-sm font-semibold lg:px-8"
    >
      <Icon icon={CircleAlert} size={18} className="shrink-0 text-warning" />
      <span className="min-w-0 flex-1">{text}</span>
      {!plan.waiting && (
        <Link to="/plan" className="inline-flex min-h-11 items-center text-primary underline">
          Pay now
        </Link>
      )}
    </p>
  )
}
