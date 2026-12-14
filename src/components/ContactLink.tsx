import { LifeBuoy } from 'lucide-react'
import { Link } from 'react-router'
import { useSupportChat, useTickets } from '../lib/data'
import Icon from './Icon'
import NavBadge from './nav/NavBadge'

// Opens Support (tickets, chat and FitTap's contact details), which replaced
// "Contact FitTap" (decided 2026-12-14). The count: tickets waiting for the
// gym plus unread messages; with unread messages only, it opens the chat.
export default function ContactLink({ className }: { className: string }) {
  const waiting = useTickets().filter((t) => t.status === 'waiting_owner').length
  const unread = useSupportChat().unread
  return (
    <Link to={unread > 0 && waiting === 0 ? '/support?tab=chat' : '/support'} className={className}>
      <Icon icon={LifeBuoy} />
      <span className="flex-1">Support</span>
      <NavBadge count={waiting + unread} label="waiting for you" />
    </Link>
  )
}
