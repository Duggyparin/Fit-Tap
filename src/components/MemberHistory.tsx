import type { ReactNode } from 'react'
import { useIsOwner, useLatestPayment, useUserName, type MemberDetail } from '../lib/data'
import { formatDate, formatPeso, formatTime, todayInManila } from '../lib/format'
import { membershipState } from '../lib/membership'
import { METHOD_LABEL } from '../lib/payments'
import ProofButton from './ProofButton'
import { proofOf, receiptLines } from '../lib/proof'
import { CheckinBadge, MembershipBadge } from './StatusBadge'
import Tabs from './Tabs'

function List({ empty, rows }: { empty: string; rows: ReactNode[] }) {
  if (rows.length === 0) return <p className="p-4 text-sm text-ink-muted">{empty}</p>
  return <ul className="divide-y divide-line">{rows}</ul>
}

function Row({
  title,
  detail,
  end,
  extra,
}: {
  title: string
  detail: string
  end: ReactNode
  extra?: ReactNode // under the detail, e.g. the receipt picture
}) {
  return (
    <li className="flex items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-col items-start gap-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-ink-muted">{detail}</p>
        {extra}
      </div>
      {end}
    </li>
  )
}

// Staff: only the newest payment, which answers "did I pay?" at the desk.
function LatestPayment({ member }: { member: MemberDetail }) {
  const { data: payment, isLoading } = useLatestPayment(member.member.member_id)
  if (isLoading) return <p className="p-4 text-sm text-ink-muted">Loading the latest payment…</p>
  if (!payment) return <p className="p-4 text-sm text-ink-muted">No payments yet.</p>
  const plan =
    member.memberships.find((m) => m.membership_id === payment.membership_id)?.planName ??
    'Membership'
  return (
    <>
      <ul>
        <Row
          title={`${plan} · ${METHOD_LABEL[payment.method]}`}
          detail={`Latest payment, ${formatDate(payment.paid_at)}${payment.reference_no ? ` · ${payment.reference_no}` : ''}`}
          end={<span className="font-semibold">{formatPeso(payment.amount_centavos)}</span>}
          extra={<ProofButton proof={proofOf(payment)} title={member.member.full_name} lines={[]} />}
        />
      </ul>
      <p className="border-t border-line p-4 text-sm text-ink-muted">
        The full payment history is visible to the gym owner.
      </p>
    </>
  )
}

// A member's memberships, payments and check-ins, newest first.
export default function MemberHistory({ member }: { member: MemberDetail }) {
  const today = todayInManila()
  const isOwner = useIsOwner()
  const nameOf = useUserName()

  return (
    <Tabs
      label="Member history"
      tabs={[
        {
          label: 'Memberships',
          content: (
            <List
              empty="No memberships yet."
              rows={member.memberships.map((m) => (
                <Row
                  key={m.membership_id}
                  title={m.planName}
                  detail={`${formatDate(m.start_date)} – ${formatDate(m.end_date)}`}
                  end={
                    // A renewal paid early has not started yet.
                    m.status === 'active' && m.start_date > today ? (
                      <span className="text-sm text-ink-muted">Starts later</span>
                    ) : (
                      <MembershipBadge state={membershipState(m, today)} />
                    )
                  }
                />
              ))}
            />
          ),
        },
        {
          label: 'Payments',
          content: !isOwner ? (
            <LatestPayment member={member} />
          ) : (
            <List
              empty="No payments yet."
              rows={member.payments.map((p) => (
                <Row
                  key={p.payment_id}
                  title={`${p.planName} · ${METHOD_LABEL[p.method]}`}
                  detail={`${formatDate(p.paid_at)}${p.reference_no ? ` · ${p.reference_no}` : ''}`}
                  end={<span className="font-semibold">{formatPeso(p.amount_centavos)}</span>}
                  extra={
                    <ProofButton
                      proof={proofOf(p)}
                      title={member.member.full_name}
                      lines={receiptLines({
                        amountCentavos: p.amount_centavos,
                        method: p.method,
                        at: p.paid_at,
                        recordedBy: nameOf(p.recorded_by),
                      })}
                    />
                  }
                />
              ))}
            />
          ),
        },
        {
          label: 'Check-ins',
          content: (
            <List
              empty="No check-ins yet."
              rows={member.checkins.map((c) => (
                <Row
                  key={c.checkin_id}
                  title={formatDate(c.scanned_at)}
                  detail={formatTime(c.scanned_at)}
                  end={<CheckinBadge result={c.result} source={c.source} />}
                />
              ))}
            />
          ),
        },
      ]}
    />
  )
}
