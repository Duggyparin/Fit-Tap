import { ChevronRight, LifeBuoy, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import PageHeader from '../../components/PageHeader'
import SelectField from '../../components/SelectField'
import { SeverityBadge, TicketStatusBadge } from '../../components/support/TicketParts'
import { useAdminTickets } from '../../lib/adminData'
import { useSupportRefresh } from '../../lib/data'
import { ADMIN_STATUS_LABEL, CATEGORY_LABEL, durationWords, isOpenStatus, SEVERITIES, TICKET_STATUSES } from '../../lib/support'
import { useNow } from '../../lib/useNow'

// /admin/tickets (#38): every gym's tickets, open first, by severity, then oldest.
export default function AdminTicketsPage() {
  useSupportRefresh()
  const all = useAdminTickets()
  const now = useNow(60_000)
  const [status, setStatus] = useState('open_all') // every open status
  const [severity, setSeverity] = useState('')
  const [gym, setGym] = useState('')
  const gyms = [...new Map(all.map((t) => [t.gym_id, t.gymName])).entries()].sort((a, b) => a[1].localeCompare(b[1]))

  const rows = all.filter(
    (t) =>
      (status === '' || (status === 'open_all' ? isOpenStatus(t.status) : t.status === status)) &&
      (severity === '' || t.severity === severity) &&
      (gym === '' || t.gym_id === gym),
  )
  const openCount = all.filter((t) => isOpenStatus(t.status)).length
  const late = all.filter((t) => t.overTarget).length

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageHeader
        title="Tickets"
        subtitle={`${openCount} open${late ? ` · ${late} past their target` : ''}`}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'open_all', label: 'Open (all open statuses)' },
            { value: '', label: 'Every status' },
            ...TICKET_STATUSES.map((s) => ({ value: s.value, label: ADMIN_STATUS_LABEL[s.value] })),
          ]}
        />
        <SelectField
          label="Urgency"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          options={[{ value: '', label: 'Every urgency' }, ...SEVERITIES.map((s) => ({ value: s.value, label: s.label }))]}
        />
        <SelectField
          label="Gym"
          value={gym}
          onChange={(e) => setGym(e.target.value)}
          options={[{ value: '', label: 'Every gym' }, ...gyms.map(([id, name]) => ({ value: id, label: name }))]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="No tickets here" text="Nothing matches these filters." />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {rows.map((t) => (
            <li key={t.ticket_id}>
              <Link to={`/admin/tickets/${t.ticket_id}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-muted">{t.gymName}</p>
                  <p className="font-semibold break-words">
                    #{t.ticket_number} {t.title}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {CATEGORY_LABEL[t.category]} · {durationWords(now - Date.parse(t.created_at))} old
                    {!t.created_by && ' · automatic'}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={t.severity} />
                    <TicketStatusBadge status={t.status} admin />
                    {t.overTarget && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
                        <Icon icon={TriangleAlert} size={14} /> Past target
                      </span>
                    )}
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
