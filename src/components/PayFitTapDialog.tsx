import { QrCode } from 'lucide-react'
import { useGym, usePlatformPayment } from '../lib/data'
import { formatPeso } from '../lib/format'
import { formatPhoneInput } from '../lib/members'
import { cyclePrice } from '../lib/platform'
import ButtonLink from './ButtonLink'
import Icon from './Icon'
import Modal from './Modal'
import PictureViewer from './PictureViewer'

// "Pay now" (owners: the banner and More > FitTap plan): FitTap's GCash/Maya
// name, number and QR code from Admin > Settings, then "Send the receipt".
// FitTap never takes the money through the website: the owner pays in their
// own GCash or Maya app.
export default function PayFitTapDialog({ onClose }: { onClose: () => void }) {
  const pay = usePlatformPayment()
  const gym = useGym().data
  const wallets = [
    { name: 'GCash', account: pay.gcash_name, number: pay.gcash_number, qr: pay.qr_gcash_url },
    { name: 'Maya', account: pay.maya_name, number: pay.maya_number, qr: pay.qr_maya_url },
  ].filter((w) => w.number || w.qr)

  return (
    <Modal title="Pay FitTap" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          Amount: <span className="font-bold">{formatPeso(cyclePrice(gym))}</span>
          {gym.billing_cycle === 'annual' ? ' for 1 year' : ' for 1 month'}. Pay in your own GCash
          or Maya app.
        </p>
        {wallets.length === 0 ? (
          <p className="rounded-lg border border-line bg-page p-3 text-sm">
            FitTap has not added payment details yet. Ask in Support &gt; Chat how to pay.
          </p>
        ) : (
          wallets.map((w) => (
            <section key={w.name} className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-4 text-center">
              <h3 className="font-bold text-navy">{w.name}</h3>
              {w.qr ? (
                <PictureViewer
                  src={w.qr}
                  kind="qr"
                  title={w.name}
                  detail={formatPeso(cyclePrice(gym))}
                  label={`Open FitTap’s ${w.name} QR code`}
                  className="max-w-full rounded-lg"
                >
                  <img src={w.qr} alt={`FitTap ${w.name} QR code`} className="size-56 max-w-full rounded-lg border border-line object-contain" />
                </PictureViewer>
              ) : (
                <span className="flex size-20 items-center justify-center rounded-lg border border-dashed border-line text-ink-muted">
                  <Icon icon={QrCode} size={32} />
                </span>
              )}
              {w.number && (
                <p className="text-lg font-semibold tabular-nums">{formatPhoneInput(w.number)}</p>
              )}
              {w.account && <p className="text-sm text-ink-muted">{w.account}</p>}
            </section>
          ))
        )}
        <p className="text-sm">
          After paying, send FitTap a <span className="font-semibold">picture of the receipt</span> or
          the <span className="font-semibold">reference number</span>. When FitTap confirms it, your due
          date moves and a paused scanner works again by itself.
        </p>
        <ButtonLink to="/plan?send=1" onClick={onClose}>
          Send the receipt
        </ButtonLink>
      </div>
    </Modal>
  )
}
