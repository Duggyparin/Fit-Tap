import { ArrowLeft, LifeBuoy, Package } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Button from '../../components/Button'
import ButtonLink from '../../components/ButtonLink'
import EmptyState from '../../components/EmptyState'
import ErrorNote from '../../components/ErrorNote'
import Field from '../../components/Field'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import PageHeader from '../../components/PageHeader'
import SelectField from '../../components/SelectField'
import {
  Attachments,
  CommentBox,
  ScannerSnapshotBox,
  SeverityBadge,
  TicketStatusBadge,
  TicketTimeline
} from '../../components/support/TicketParts'
import {
  adminCommentTicket,
  adminMarkSpareSent,
  adminSetTicketSeverity,
  adminSetTicketStatus,
  useAdminTicket,
} from '../../lib/adminData'
import { useSupportRefresh } from '../../lib/data'
import { ADMIN_STATUS_LABEL, CATEGORY_LABEL, SEVERITIES, SEVERITY_INFO, TICKET_STATUSES, targetAt, when } from '../../lib/support'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import type { TicketSeverity, TicketStatus } from '../../types'

// /admin/tickets/:id (#38): reply, change status (also reopen), urgency, and
// "Spare scanner sent".
export default function AdminTicketPage() {
  const { id } = useParams()
  useSupportRefresh()
  const data = useAdminTicket(id)
  const online = useOnline()
  const change = useAction()
  const [spare, setSpare] = useState(false)

  if (!data) {
    return (
      <EmptyState
        icon={LifeBuoy}
        title="Ticket not found"
        text="It may have been deleted (tickets are kept 2 years)."
        action={<ButtonLink to="/admin/tickets">Back to Tickets</ButtonLink>}
      />
    )
  }
  const { ticket, gymName, ownerName, createdByName, events } = data

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link to="/admin/tickets" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary">
        <Icon icon={ArrowLeft} size={18} />
        Tickets
      </Link>
      <PageHeader
        title={`#${ticket.ticket_number} ${ticket.title}`}
        subtitle={`${gymName}${ownerName ? ` (owner ${ownerName})` : ''} · ${CATEGORY_LABEL[ticket.category]} · by ${createdByName} · ${when(ticket.created_at)}`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={ticket.severity} />
        <TicketStatusBadge status={ticket.status} admin />
        <span className="text-sm text-ink-muted">
          Target ({SEVERITY_INFO[ticket.severity].target}): {when(new Date(targetAt(ticket.created_at, ticket.severity)).toISOString())}
        </span>
      </div>

      <section className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-2">
        <SelectField
          label="Status"
          value={ticket.status}
          disabled={!online || change.busy}
          onChange={(e) => change.run(() => adminSetTicketStatus(ticket.ticket_id, e.target.value as TicketStatus))}
          options={TICKET_STATUSES.map((s) => ({ value: s.value, label: ADMIN_STATUS_LABEL[s.value] }))}
        />
        <SelectField
          label="Urgency"
          value={ticket.severity}
          disabled={!online || change.busy}
          onChange={(e) => change.run(() => adminSetTicketSeverity(ticket.ticket_id, e.target.value as TicketSeverity))}
          options={SEVERITIES.map((s) => ({ value: s.value, label: `${s.label} (${s.target})` }))}
        />
        <div className="sm:col-span-2">
          <ErrorNote message={change.error} />
          {ticket.spare_sent_at ? (
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon icon={Package} className="text-primary" /> Spare scanner sent {when(ticket.spare_sent_at)}
            </p>
          ) : (
            <Button variant="secondary" icon={Package} disabled={!online} onClick={() => setSpare(true)}>
              Mark spare scanner sent
            </Button>
          )}
        </div>
      </section>

      {ticket.description && (
        <p className="rounded-xl border border-line bg-card p-4 text-sm break-words whitespace-pre-wrap">{ticket.description}</p>
      )}
      <Attachments urls={ticket.attachment_urls} />
      {ticket.scanner_snapshot && <ScannerSnapshotBox snapshot={ticket.scanner_snapshot} />}
      {ticket.back_online_at && (
        <p className="text-sm">Scanner back online at {when(ticket.back_online_at)} (the ticket stays open until you close it).</p>
      )}

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
        <h2 className="font-bold text-navy">History</h2>
        <TicketTimeline events={events} admin />
      </section>

      <section className="rounded-xl border border-line bg-card p-4">
        <CommentBox label="Reply to the gym" onSend={(body, photos) => adminCommentTicket(ticket.ticket_id, body, photos)} />
      </section>

      {spare && <SpareDialog ticketId={ticket.ticket_id} onClose={() => setSpare(false)} />}
    </div>
  )
}

function SpareDialog({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const action = useAction()
  const [note, setNote] = useState('')
  return (
    <Modal title="Spare scanner sent" onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void action.run(async () => {
            await adminMarkSpareSent(ticketId, note)
            onClose()
          })
        }}
      >
        <Field
          label="Note for the gym"
          optional
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="LBC, tracking 1234 5678, arrives Thursday"
        />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy}>
          Save
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
