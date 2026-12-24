import { CreditCard, Receipt } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import Badge from '../components/Badge'
import Button from '../components/Button'
import FitTapReceiptButton from '../components/FitTapReceiptButton'
import PageHeader from '../components/PageHeader'
import Panel from '../components/Panel'
import PayFitTapDialog from '../components/PayFitTapDialog'
import SendFitTapReceiptDialog from '../components/SendFitTapReceiptDialog'
import StatusBadge from '../components/StatusBadge'
import { useFitTapPlan } from '../lib/data'
import { formatDate, formatPeso, formatTime, todayInManila } from '../lib/format'
import { METHOD_LABEL } from '../lib/payments'
import { SUBSCRIPTION_STATUS } from '../lib/status'
import { useOnline } from '../lib/useOnline'

// More > FitTap plan (owner only): what the gym pays FitTap, when, and the
// receipts sent. Works while the gym is paused, so the owner can pay.
export default function FitTapPlanPage() {
  const plan = useFitTapPlan()
  const online = useOnline()
  const [params, setParams] = useSearchParams()
  const [paying, setPaying] = useState(false)
  const sending = params.get('send') === '1'
  const setSending = (open: boolean) => setParams(open ? { send: '1' } : {}, { replace: true })

  if (!plan) return null
  const { gym, price, due, stop, state, waiting } = plan
  const today = todayInManila()
  const lastRejected = plan.receipts.find((r) => r.status !== 'pending')
  const rejected = lastRejected?.status === 'rejected' && !waiting ? lastRejected : null

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader title="FitTap plan" subtitle="What your gym pays FitTap" />

      <Panel title="Your plan" action={<StatusBadge {...SUBSCRIPTION_STATUS[state]} />}>
        <dl className="grid grid-cols-2 gap-3 p-4">
          <div>
            <dt className="text-sm text-ink-muted">Plan</dt>
            <dd className="font-bold">
              {gym.billing_cycle === 'annual' ? `Yearly, ${gym.annual_discount_percent}% off` : 'Monthly'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-muted">Price</dt>
            <dd className="font-bold">
              {formatPeso(price)} {gym.billing_cycle === 'annual' ? 'a year' : 'a month'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-muted">{plan.freeTrial ? 'Free until' : 'Due date'}</dt>
            <dd className="font-bold">{due ? formatDate(due) : 'No end date'}</dd>
          </div>
          {stop && plan.late && (
            <div>
              <dt className="text-sm text-ink-muted">Scanner stops on</dt>
              <dd className="font-bold">{formatDate(stop)}, 8:00 AM</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <p className="text-sm">
            {state === 'suspended'
              ? 'Your scanner is paused: it does not let members in. You can still look up members and let paid members in by hand. Once FitTap confirms your payment, everything works again by itself.'
              : state === 'grace'
                ? `Payment is late. This is your only grace period. The scanner stops on ${formatDate(stop!)} at 8:00 AM.`
                : state === 'overdue'
                  ? 'Payment is late and the stop date has passed. Please pay now.'
                  : plan.freeTrial
                    ? due
                      ? `Free until ${formatDate(due)}. Paying early keeps your free days.`
                      : 'Free trial. FitTap tells you when it ends.'
                    : due && plan.graceUsedBefore
                      ? `Your grace period is used. If this isn’t paid on ${formatDate(due)}, the scanner stops on ${formatDate(stop!)} at 8:00 AM.`
                      : due && due >= today
                        ? `Next payment: ${formatPeso(price)} by ${formatDate(due)}.`
                        : ''}
          </p>
          {waiting && (
            <p role="status" className="rounded-lg border border-line bg-page p-3 text-sm">
              Receipt sent on {formatDate(waiting.sent_at)}. FitTap is checking it; you get a message when it
              is done. Your scanner is not paused while FitTap checks (up to 3 days).
            </p>
          )}
          {rejected && (
            <p role="alert" className="rounded-lg border border-danger bg-card p-3 text-sm">
              FitTap could not find your payment of {formatPeso(rejected.amount_centavos)}: {rejected.reject_reason}
            </p>
          )}
          <Button icon={CreditCard} onClick={() => setPaying(true)} disabled={!online}>
            Pay now
          </Button>
          <Button variant="secondary" icon={Receipt} onClick={() => setSending(true)} disabled={!online || !!waiting}>
            Send receipt
          </Button>
        </div>
      </Panel>

      <Panel title="Receipts sent">
        {plan.receipts.length === 0 ? (
          <p className="p-4 text-sm text-ink-muted">No receipts sent yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {plan.receipts.map((r) => (
              <li key={r.receipt_id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{formatDate(r.sent_at)}</p>
                    <p className="text-sm break-all text-ink-muted">
                      {METHOD_LABEL[r.method]}
                      {r.reference_no && ` · ${r.reference_no}`}
                    </p>
                  </div>
                  <span className="font-semibold">{formatPeso(r.amount_centavos)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.status === 'confirmed' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                    {r.status === 'confirmed' ? 'Confirmed' : r.status === 'rejected' ? 'Not received' : 'Being checked'}
                  </Badge>
                  {r.proof_path && (
                    <FitTapReceiptButton
                      path={r.proof_path}
                      title={gym.gym_name}
                      lines={[`${formatPeso(r.amount_centavos)} · ${METHOD_LABEL[r.method]}`, `${formatDate(r.sent_at)} · ${formatTime(r.sent_at)}`]}
                    />
                  )}
                </div>
                {r.status === 'rejected' && r.reject_reason && <p className="text-sm">{r.reject_reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Past payments to FitTap">
        {plan.payments.length === 0 ? (
          <p className="p-4 text-sm text-ink-muted">No payments yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {plan.payments.map((p) => (
              <li key={p.gym_payment_id} className="flex justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{formatDate(p.paid_at)}</p>
                  <p className="text-sm break-all text-ink-muted">
                    {p.kind === 'setup' ? 'Setup fee' : 'Plan'} · {METHOD_LABEL[p.method]}
                    {p.reference_no && ` · ${p.reference_no}`}
                  </p>
                </div>
                <span className="font-semibold">{formatPeso(p.amount_centavos)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {paying && <PayFitTapDialog onClose={() => setPaying(false)} />}
      {sending && !waiting && <SendFitTapReceiptDialog onClose={() => setSending(false)} />}
    </div>
  )
}
