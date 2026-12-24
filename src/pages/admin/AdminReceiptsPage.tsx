import { CircleCheck, CircleX, Receipt } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyState from '../../components/EmptyState'
import ErrorNote from '../../components/ErrorNote'
import Field from '../../components/Field'
import FitTapReceiptButton from '../../components/FitTapReceiptButton'
import Modal from '../../components/Modal'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import { confirmReceipt, rejectReceipt, useReceiptsToCheck, type ReceiptView } from '../../lib/adminData'
import { formatDate, formatPeso, formatTime } from '../../lib/format'
import { METHOD_LABEL } from '../../lib/payments'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'

// Admin > Payments to check: receipts gyms sent for FitTap's fee. Confirm
// records the payment, moves the due date and ends a pause in one step.
// "Not received" needs a reason; the owner is told.
export default function AdminReceiptsPage() {
  const { waiting, checked } = useReceiptsToCheck().data
  const online = useOnline()
  const [confirming, setConfirming] = useState<ReceiptView | null>(null)
  const [rejecting, setRejecting] = useState<ReceiptView | null>(null)

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader title="Payments to check" subtitle="Receipts gyms sent for FitTap" />
      {waiting.length === 0 ? (
        <EmptyState icon={Receipt} title="Nothing to check" text="New receipts from gyms show up here (with a bell and an email)." />
      ) : (
        <Panel title={`Waiting (${waiting.length})`}>
          <ul className="divide-y divide-line">
            {waiting.map((r) => (
              <li key={r.receipt_id} className="flex flex-col gap-3 px-4 py-4">
                <ReceiptLine receipt={r} />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button icon={CircleCheck} onClick={() => setConfirming(r)} disabled={!online}>
                    Confirm
                  </Button>
                  <Button variant="secondary" icon={CircleX} onClick={() => setRejecting(r)} disabled={!online}>
                    Not received
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {checked.length > 0 && (
        <Panel title="Checked lately">
          <ul className="divide-y divide-line">
            {checked.map((r) => (
              <li key={r.receipt_id} className="flex flex-col gap-2 px-4 py-3">
                <ReceiptLine receipt={r} />
                <div>
                  <Badge tone={r.status === 'confirmed' ? 'success' : 'danger'}>
                    {r.status === 'confirmed' ? 'Confirmed' : `Not received: ${r.reject_reason ?? ''}`}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {confirming && (
        <ConfirmDialog
          title="Confirm this payment?"
          message={`${formatPeso(confirming.amount_centavos)} from ${confirming.gymName} is recorded, the due date moves on, and a paused scanner works again.`}
          confirmText="Confirm payment"
          onConfirm={async () => {
            await confirmReceipt(confirming.receipt_id)
            setConfirming(null)
          }}
          onClose={() => setConfirming(null)}
        />
      )}
      {rejecting && <RejectDialog receipt={rejecting} onClose={() => setRejecting(null)} />}
    </div>
  )
}

function ReceiptLine({ receipt: r }: { receipt: ReceiptView }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Link to={`/admin/gyms/${r.gym_id}`} className="font-semibold text-primary underline">
          {r.gymName}
        </Link>
        <p className="text-sm break-all text-ink-muted">
          {formatDate(r.sent_at)} {formatTime(r.sent_at)} · {METHOD_LABEL[r.method]}
          {r.reference_no ? ` · Ref ${r.reference_no}` : ' · no reference number'}
          {r.due_date && ` · for the due date ${formatDate(r.due_date)}`}
        </p>
        {r.proof_path ? (
          <div className="pt-2">
            <FitTapReceiptButton
              path={r.proof_path}
              title={r.gymName}
              lines={[`${formatPeso(r.amount_centavos)} · ${METHOD_LABEL[r.method]}`, `Sent by ${r.senderName}`]}
            />
          </div>
        ) : (
          <p className="pt-1 text-sm text-ink-muted">No picture</p>
        )}
      </div>
      <span className="text-lg font-bold">{formatPeso(r.amount_centavos)}</span>
    </div>
  )
}

function RejectDialog({ receipt, onClose }: { receipt: ReceiptView; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const action = useAction()
  const error = !reason.trim() ? 'Write what the owner should know.' : null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (error) return setTried(true)
    void action.run(async () => {
      await rejectReceipt(receipt.receipt_id, reason)
      onClose()
    })
  }

  return (
    <Modal title="Payment not received" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p>
          {receipt.gymName}’s owner gets your reason (bell and email). If the stop date has passed, the
          scanner is paused at once (when “Pause automatically” is on).
        </p>
        <Field label="Reason" data-autofocus maxLength={300} placeholder="No payment with this reference number" value={reason} onChange={(e) => setReason(e.target.value)} error={tried ? error : null} />
        <ErrorNote message={action.error} />
        <Button type="submit" loading={action.busy} disabled={action.busy}>
          Send “Not received”
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </form>
    </Modal>
  )
}
