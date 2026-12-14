import { ChevronRight, LifeBuoy, Plus, ScanLine } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import ButtonLink from '../components/ButtonLink'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { SeverityBadge, TicketStatusBadge } from '../components/support/TicketParts'
import ChatPanel from '../components/support/ChatPanel'
import NavBadge from '../components/nav/NavBadge'
import {
  markSupportRead,
  sendSupportMessage,
  useSupportChat,
  useSupportRefresh,
  useTickets,
  useViewingGym,
} from '../lib/data'
import { CATEGORY_LABEL, isOpenStatus, when } from '../lib/support'
import { ContactDetails } from './ContactPage'

type Tab = 'tickets' | 'chat' | 'contact'

// Support (replaces "Contact FitTap", decided 2026-12-14): the gym's tickets
// (#38), the chat with FitTap (#37) and FitTap's contact details. Owners and
// staff.
export default function SupportPage() {
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab')
  const tab: Tab = wanted === 'contact' || wanted === 'chat' ? wanted : 'tickets'
  useSupportRefresh()
  const chat = useSupportChat()
  const viewing = useViewingGym() !== null

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <PageHeader title="Support" subtitle="Report a problem or reach FitTap" />
      <div role="tablist" aria-label="Support" className="grid grid-cols-3 gap-2">
        {(
          [
            ['tickets', 'Tickets'],
            ['chat', 'Chat'],
            ['contact', 'Contact'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setParams(value === 'tickets' ? {} : { tab: value }, { replace: true })}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border font-semibold ${
              tab === value ? 'border-primary bg-primary text-card' : 'border-line bg-card'
            }`}
          >
            {label}
            {value === 'chat' && <NavBadge count={chat.unread} label="unread messages" />}
          </button>
        ))}
      </div>
      {tab === 'tickets' && <TicketsTab />}
      {tab === 'chat' && (
        <>
          <p className="text-sm text-ink-muted">
            For questions. If a scanner is not working, open a ticket instead: FitTap sees its urgency
            and the scanner’s details.
          </p>
          <ChatPanel
            chat={chat}
            side="gym"
            emptyText="Ask FitTap anything. The owner and staff share this conversation."
            onSend={sendSupportMessage}
            onRead={markSupportRead}
            disabled={viewing}
          />
        </>
      )}
      {tab === 'contact' && <ContactDetails />}
    </div>
  )
}

function TicketsTab() {
  const tickets = useTickets()
  const open = tickets.filter((t) => isOpenStatus(t.status)).length
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">
          {open === 0 ? 'No open tickets.' : `${open} open ${open === 1 ? 'ticket' : 'tickets'}.`}
        </p>
        <ButtonLink icon={Plus} to="/support/tickets/new">
          New ticket
        </ButtonLink>
      </div>
      {tickets.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="No tickets yet"
          text="Something not working? Open a ticket and FitTap gets it right away. For a scanner, use “Report a problem” on the Scanners page."
        />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {tickets.map((t) => (
            <li key={t.ticket_id}>
              <Link to={`/support/tickets/${t.ticket_id}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">
                    #{t.ticket_number} {t.title}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {CATEGORY_LABEL[t.category]}
                    {t.scanner_snapshot && (
                      <>
                        {' · '}
                        <Icon icon={ScanLine} size={14} className="inline" /> {t.scanner_snapshot.scanner_name}
                      </>
                    )}
                    {' · '}
                    {when(t.updated_at)}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <TicketStatusBadge status={t.status} />
                    <SeverityBadge severity={t.severity} />
                  </div>
                </div>
                <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
