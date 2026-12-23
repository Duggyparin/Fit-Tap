import { QrCode } from 'lucide-react'
import { useSettings } from '../lib/data'
import { formatPeso } from '../lib/format'
import { METHOD_LABEL } from '../lib/payments'
import type { QrMethod } from '../lib/store'
import Icon from './Icon'
import PictureViewer from './PictureViewer'

// The gym owner's own QR code, shown large with the amount. The money goes
// straight to the owner's account; FitTap never handles it.
export default function QrPayment({
  method,
  amountCentavos,
  withProof = false,
}: {
  method: QrMethod
  amountCentavos: number | null
  withProof?: boolean // the form also takes a picture of the receipt
}) {
  const image = useSettings().data.qrCodes[method]
  const name = METHOD_LABEL[method]

  if (!image) {
    return (
      <p className="flex items-start gap-2 rounded-xl border border-line bg-card p-4 text-sm">
        <Icon icon={QrCode} className="shrink-0 text-ink-muted" />
        No {name} QR code yet. The owner can add it in Settings.
      </p>
    )
  }

  return (
    <figure className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-4 text-center">
      {/* A tap shows it big on white, so the member's phone scans it easily. */}
      <PictureViewer
        src={image}
        kind="qr"
        title={name}
        detail={amountCentavos !== null ? formatPeso(amountCentavos) : undefined}
        label={`Open ${name} QR code`}
        className="block w-full max-w-80 rounded-lg"
      >
        <img src={image} alt={`The gym’s ${name} QR code`} className="w-full rounded-lg" />
      </PictureViewer>
      <figcaption>
        <p className="text-lg font-bold">
          Scan to pay{amountCentavos !== null && ` ${formatPeso(amountCentavos)}`} with {name}
        </p>
        <p className="text-sm text-ink-muted">
          {withProof
            ? 'Confirm the payment arrived on the owner’s phone, then take a picture of the receipt or type the reference number.'
            : 'Confirm the payment arrived on the owner’s phone, then type the reference number.'}
        </p>
      </figcaption>
    </figure>
  )
}
