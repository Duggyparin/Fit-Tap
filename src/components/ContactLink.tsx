import { LifeBuoy } from 'lucide-react'
import { Link } from 'react-router'
import { useTickets } from '../lib/data'
import Icon from './Icon'

// Opens Support (tickets, and FitTap's contact details), which replaced
// "Contact FitTap" (decided 2026-12-14). Shows how many tickets wait for the gym.
export default function ContactLink({ className }: { className: string }) {
  const waiting = useTickets().filter((t) => t.status === 'waiting_owner').length
  return (
    <Link to="/support" className={className}>
      <Icon icon={LifeBuoy} />
      <span className="flex-1">Support</span>
      {waiting > 0 && (
        <span className="rounded-full bg-warning px-2 text-xs font-bold text-ink" aria-label={`${waiting} waiting for you`}>
          {waiting}
        </span>
      )}
    </Link>
  )
}
