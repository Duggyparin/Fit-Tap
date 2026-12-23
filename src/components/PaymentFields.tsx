import { METHOD_LABEL, needsReference, PAYMENT_CHOICES, type PaymentInput } from '../lib/payments'
import Field from './Field'
import QrPayment from './QrPayment'
import ReceiptCapture from './ReceiptCapture'

// Cash / GCash / Maya, plus the reference number for e-wallets.
//
// Shared with FitTap's own billing (GymPaymentDialog): there the reference
// number is required and there is no receipt picture. A gym's own payments
// (Register, Renew, Walk-in) pass `proof`: then GCash/Maya show "Picture of
// the receipt" and the reference number becomes optional (one of the two).
export default function PaymentFields({
  value,
  onChange,
  error,
  qrAmount,
  proof,
}: {
  value: PaymentInput
  onChange: (value: PaymentInput) => void
  error?: string | null // problem with the reference number (or the picture)
  // Given on a gym's own payments (Register, Renew, Walk-in): show the gym's
  // QR code for GCash and Maya. Leave out for FitTap's own billing.
  qrAmount?: number | null
  proof?: { value: string | null; onChange: (picture: string | null) => void }
}) {
  const eWallet = needsReference(value.method)
  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Payment method</legend>
        <div className="grid grid-cols-3 gap-2">
          {PAYMENT_CHOICES.map((method) => (
            <label
              key={method}
              className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                value.method === method
                  ? 'border-primary bg-primary text-card'
                  : 'border-line bg-card'
              }`}
            >
              <input
                type="radio"
                name="method"
                className="sr-only"
                checked={value.method === method}
                onChange={() => onChange({ ...value, method })}
              />
              {METHOD_LABEL[method]}
            </label>
          ))}
        </div>
      </fieldset>
      {qrAmount !== undefined && (value.method === 'gcash' || value.method === 'maya') && (
        <QrPayment method={value.method} amountCentavos={qrAmount} withProof={!!proof} />
      )}
      {eWallet && proof && (
        <ReceiptCapture value={proof.value} onChange={proof.onChange} invalid={!!error} />
      )}
      {eWallet && (
        <Field
          label={proof ? 'Reference number (optional)' : 'Reference number'}
          value={value.referenceNo}
          onChange={(e) => onChange({ ...value, referenceNo: e.target.value })}
          error={error}
          autoComplete="off"
        />
      )}
    </div>
  )
}
