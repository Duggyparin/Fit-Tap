import { ArrowLeft, CircleCheck, LifeBuoy, Package } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import ButtonLink from '../components/ButtonLink'
import Button from '../components/Button'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import {
  Attachments,
  CommentBox,
  ScannerSnapshotBox,
  SeverityBadge,
  TicketStatusBadge,
  TicketTimeline
} from '../components/support/TicketParts'
import {
  commentTicket,
  ownerCloseTicket,
  useIsOwner,
  useSupportRefresh,
  useTicket,
  useViewingGym,
} from '../lib/data'
import { CATEGORY_LABEL, SEVERITY_INFO, when } from '../lib/support'
import { useOnline } from '../lib/useOnline'

// One ticket for the gym (#38): details, timeline, comments, and "Solved,
// thanks" for the owner.
export default function TicketPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  useSupportRefresh()
  const { ticket, events } = useTicket(id)
  const isOwner = useIsOwner()
  const viewing = useViewingGym() !== null
  const online = useOnline()
  const [closing, setClosing] = useState(false)

  if (!ticket) {
    return (
      <EmptyState
        icon={LifeBuoy}
        title="Ticket not found"
        text="It may belong to another gym, or the page is out of date."
        action={<ButtonLink to="/support">Back to Support</ButtonLink>}
      />
    )
  }
  const closed = ticket.status === 'closed'

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link to="/support" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary">
        <Icon icon={ArrowLeft} size={18} />
        Support
      </Link>
      {params.get('new') && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success bg-card p-4 text-sm font-semibold">
          <Icon icon={CircleCheck} className="text-success" />
          Ticket #{ticket.ticket_number} sent. FitTap’s target: {SEVERITY_INFO[ticket.severity].target}.
        </p>
      )}
      <PageHeader title={`#${ticket.ticket_number} ${ticket.title}`} subtitle={`${CATEGORY_LABEL[ticket.category]} · by ${ticket.createdByName} · ${when(ticket.created_at)}`} />
      <div className="flex flex-wrap gap-2">
        <TicketStatusBadge status={ticket.status} />
        <SeverityBadge severity={ticket.severity} />
      </div>
      <p className="text-sm text-ink-muted">FitTap’s target for {SEVERITY_INFO[ticket.severity].label}: {SEVERITY_INFO[ticket.severity].target}.</p>

      {ticket.spare_sent_at && (
        <p className="flex items-center gap-2 rounded-xl border border-primary bg-card p-3 text-sm font-semibold">
          <Icon icon={Package} className="text-primary" />
          A spare scanner was sent on {when(ticket.spare_sent_at)}.
        </p>
      )}
      {ticket.description && (
        <p className="rounded-xl border border-line bg-card p-4 text-sm break-words whitespace-pre-wrap">{ticket.description}</p>
      )}
      <Attachments urls={ticket.attachment_urls} />
      {ticket.scanner_snapshot && <ScannerSnapshotBox snapshot={ticket.scanner_snapshot} />}

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
        <h2 className="font-bold text-navy">History</h2>
        <TicketTimeline events={events} />
      </section>

      {closed ? (
        <p className="rounded-xl border border-line bg-page p-4 text-sm">
          This ticket is closed. If the problem is back, open a new ticket.
        </p>
      ) : (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
          <CommentBox
            label={ticket.status === 'waiting_owner' ? 'FitTap is waiting for your answer' : 'Add a comment'}
            disabled={viewing}
            onSend={(body, photos) => commentTicket(ticket.ticket_id, body, photos)}
          />
          {isOwner && (
            <Button variant="secondary" icon={CircleCheck} disabled={!online || viewing} onClick={() => setClosing(true)}>
              Solved, thanks: close the ticket
            </Button>
          )}
        </section>
      )}

      {closing && (
        <ConfirmDialog
          title="Close this ticket?"
          message="Only close it if the problem is solved. FitTap can open it again if needed."
          confirmText="Close ticket"
          onClose={() => setClosing(false)}
          onConfirm={async () => {
            await ownerCloseTicket(ticket.ticket_id)
            setClosing(false)
          }}
        />
      )}
    </div>
  )
}
