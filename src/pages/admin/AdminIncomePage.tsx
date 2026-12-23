import { ChevronRight, CircleCheck } from 'lucide-react'
import { Link } from 'react-router'
import AccessNoticeButton from '../../components/admin/AccessNoticeButton'
import BarChart from '../../components/BarChart'
import EmptyState from '../../components/EmptyState'
import ErrorNote from '../../components/ErrorNote'
import Icon from '../../components/Icon'
import KpiCard from '../../components/KpiCard'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import StatusBadge from '../../components/StatusBadge'
import { useAdminGyms, useIncome } from '../../lib/adminData'
import { formatDate, formatPeso } from '../../lib/format'
import { DUE_SOON_DAYS, monthLabel } from '../../lib/income'
import { GYM_STATUS, LOST_STATUS } from '../../lib/status'

// What gyms pay FitTap (#42). Every total comes from the database
// (admin_income_summary); card orders are not included.
export default function AdminIncomePage() {
  const income = useIncome()
  const gyms = useAdminGyms().data
  const s = income.data
  const month = s ? monthLabel(s.month.slice(0, 7), 'long') : ''

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 lg:gap-6">
      <PageHeader title="Income" subtitle={s ? `${month} · subscriptions and setup fees` : undefined} />
      {income.isLoading && <p className="text-sm text-ink-muted">Loading…</p>}
      <ErrorNote message={income.error} />

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
            <KpiCard label="Expected this month" value={formatPeso(s.expected_month_centavos)} hint="Due dates in this month" />
            <KpiCard label="Collected this month" value={formatPeso(s.collected_month_centavos)} />
            <KpiCard
              label="Overdue"
              value={formatPeso(s.overdue_centavos)}
              hint={s.overdue_gyms === 1 ? '1 gym, counted from the due date' : `${s.overdue_gyms} gyms, counted from the due date`}
            />
            <KpiCard label="Gyms lost this month" value={s.lost_month} />
          </div>

          <Panel title="Gyms by status">
            <ul className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
              {(['active', 'trial', 'suspended'] as const).map((status) => (
                <li key={status} className="flex flex-col items-center gap-2 p-4">
                  <span className="text-3xl font-bold text-navy">{s.by_status[status]}</span>
                  <StatusBadge {...GYM_STATUS[status]} />
                </li>
              ))}
              <li className="flex flex-col items-center gap-2 p-4">
                <span className="text-3xl font-bold text-navy">{s.by_status.lost}</span>
                <StatusBadge {...LOST_STATUS} />
              </li>
            </ul>
          </Panel>

          <Panel title="Collected, last 6 months">
            <div className="p-4">
              <BarChart
                peakLabel="Best month"
                unit={(v) => formatPeso(v)}
                bars={s.months.map((m) => ({
                  key: m.month,
                  axis: monthLabel(m.month).split(' ')[0],
                  name: monthLabel(m.month, 'long'),
                  value: m.collected_centavos,
                }))}
              />
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
            <Panel title={`Due in the next ${DUE_SOON_DAYS} days (${s.due_soon.length})`}>
              {s.due_soon.length === 0 ? (
                <EmptyState icon={CircleCheck} title="Nothing due soon" text={`No gym is due in the next ${DUE_SOON_DAYS} days.`} />
              ) : (
                <ul className="divide-y divide-line">
                  {s.due_soon.map((d) => {
                    const summary = gyms.find((g) => g.gym.gym_id === d.gym_id)
                    return (
                      <li key={d.gym_id} className="flex flex-col gap-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <Link to={`/admin/gyms/${d.gym_id}`} className="min-h-11 font-semibold text-primary">
                            {d.gym_name}
                          </Link>
                          <span className="font-semibold">{formatPeso(d.amount_centavos)}</span>
                        </div>
                        {summary && <AccessNoticeButton summary={summary} />}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Panel>

            <Panel title={`Overdue (${s.overdue.length})`}>
              {s.overdue.length === 0 ? (
                <EmptyState icon={CircleCheck} title="No overdue gyms" text="Every gym has paid." />
              ) : (
                <ul className="divide-y divide-line">
                  {s.overdue.map((o) => (
                    <li key={o.gym_id}>
                      <Link to={`/admin/gyms/${o.gym_id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-page">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{o.gym_name}</span>
                          <span className="block text-sm text-ink-muted">
                            Due {formatDate(o.due_date)}, {o.days_late} {o.days_late === 1 ? 'day' : 'days'} late
                            {o.missed_cycles > 1 && ` · ${o.missed_cycles} payments missed`}
                          </span>
                        </span>
                        <span className="font-semibold">{formatPeso(o.amount_centavos)}</span>
                        <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title={`Lost gyms (${s.lost.length})`}>
            {s.lost.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">No gym has stopped using FitTap.</p>
            ) : (
              <ul className="divide-y divide-line">
                {s.lost.map((l) => (
                  <li key={l.gym_id}>
                    <Link to={`/admin/gyms/${l.gym_id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-page">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{l.gym_name}</span>
                        <span className="block text-sm break-words text-ink-muted">
                          {formatDate(l.left_on)} · {l.reason}
                        </span>
                      </span>
                      <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <p className="text-sm text-ink-muted">
            Collected = subscriptions and setup fees recorded on each gym's page. Card orders are not included.
          </p>
        </>
      )}
    </div>
  )
}
