import {
  Bell,
  ChevronRight,
  CircleCheck,
  Clock,
  CreditCard,
  LifeBuoy,
  MessageSquare,
  Store,
  UserCheck,
  WifiOff,
} from 'lucide-react'
import { Link } from 'react-router'
import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import KpiCard from '../../components/KpiCard'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import StatusBadge from '../../components/StatusBadge'
import { useOverview, useSupportCounts, type Alert } from '../../lib/adminData'
import { formatDate, todayInManila } from '../../lib/format'
import { GYM_STATUS, LOST_STATUS } from '../../lib/status'

const ALERT_ICON: Record<Alert['kind'], typeof Bell> = {
  scanner: WifiOff,
  quiet: Clock,
  overdue: CreditCard,
  onboarding: Store,
}

export default function AdminOverviewPage() {
  const overview = useOverview().data
  const support = useSupportCounts()
  const supportLines = [
    {
      count: support.urgentTickets,
      to: '/admin/tickets',
      icon: LifeBuoy,
      text: support.urgentTickets === 1 ? '1 urgent ticket is open' : `${support.urgentTickets} urgent tickets are open`,
    },
    {
      count: support.unreadChats,
      to: '/admin/support',
      icon: MessageSquare,
      text: support.unreadChats === 1 ? '1 gym sent you a message' : `${support.unreadChats} gyms sent you messages`,
    },
  ].filter((line) => line.count > 0)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 lg:gap-6">
      <PageHeader title="Overview" subtitle={formatDate(todayInManila())} />

      {overview.pendingAccess > 0 && (
        <Link
          to="/admin/access"
          className="flex min-h-14 items-center gap-3 rounded-xl border border-warning bg-card px-4 py-3 font-semibold hover:bg-page"
        >
          <Icon icon={UserCheck} className="shrink-0 text-warning" />
          <span className="flex-1">
            {overview.pendingAccess === 1
              ? '1 person is waiting for access approval'
              : `${overview.pendingAccess} people are waiting for access approval`}
          </span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
        </Link>
      )}

      {supportLines.map((line) => (
        <Link
          key={line.to}
          to={line.to}
          className="flex min-h-14 items-center gap-3 rounded-xl border border-warning bg-card px-4 py-3 font-semibold hover:bg-page"
        >
          <Icon icon={line.icon} className="shrink-0 text-warning" />
          <span className="flex-1">{line.text}</span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
        </Link>
      ))}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
        <KpiCard label="Active members (all gyms)" value={overview.activeMembers} />
        <KpiCard label="Check-ins today (all gyms)" value={overview.checkinsToday} />
        <KpiCard label="Scanners offline" value={overview.scannersOffline} />
        <KpiCard label="Overdue gyms" value={overview.overdueGyms} />
      </div>

      <Panel title="Gyms by status">
        <ul className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
          {(['active', 'trial', 'suspended'] as const).map((status) => (
            <li key={status} className="flex flex-col items-center gap-2 p-4">
              <span className="text-3xl font-bold text-navy">{overview.byStatus[status]}</span>
              <StatusBadge {...GYM_STATUS[status]} />
            </li>
          ))}
          <li className="flex flex-col items-center gap-2 p-4">
            <span className="text-3xl font-bold text-navy">{overview.byStatus.lost}</span>
            <StatusBadge {...LOST_STATUS} />
          </li>
        </ul>
        {overview.testGyms > 0 && (
          <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">
            {overview.testGyms === 1 ? '1 test gym is' : `${overview.testGyms} test gyms are`} not counted here or in
            any total.
          </p>
        )}
      </Panel>

      <Panel title={`Alerts (${overview.alerts.length})`}>
        {overview.alerts.length === 0 ? (
          <EmptyState icon={CircleCheck} title="All clear" text="Nothing needs your attention." />
        ) : (
          <ul className="divide-y divide-line">
            {overview.alerts.map((alert) => (
              <li key={alert.id}>
                <Link
                  to={`/admin/gyms/${alert.gymId}`}
                  className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-page"
                >
                  <Icon icon={ALERT_ICON[alert.kind]} className="shrink-0 text-warning" />
                  <span className="min-w-0 flex-1 text-sm">{alert.text}</span>
                  <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
