import { Copy, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { LIVE } from '../../lib/supabase'
import Button from '../Button'
import Icon from '../Icon'
import Modal from '../Modal'

// Shows a new scanner token exactly once. Closing the dialog forgets it.
export default function TokenDialog({
  scannerName,
  token,
  onClose,
}: {
  scannerName: string
  token: string
  onClose: () => void
}) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(token)
      setCopied('yes')
    } catch {
      setCopied('no') // clipboard needs HTTPS or localhost
    }
  }

  return (
    <Modal title="Scanner token" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="flex items-start gap-2 rounded-xl border border-warning bg-card p-4 text-sm font-semibold">
          <Icon icon={TriangleAlert} className="shrink-0 text-warning" />
          Copy this now. It is shown only once and cannot be recovered. If it is lost, rotate the
          token.
        </p>
        <p className="text-sm">
          Token for <strong>{scannerName}</strong>:
        </p>
        <code className="rounded-lg border border-line bg-card p-3 text-sm break-all select-all">
          {token}
        </code>
        <Button icon={Copy} onClick={() => void copy()}>
          Copy token
        </Button>
        <p role="status" className="text-sm font-medium">
          {copied === 'yes' && 'Copied.'}
          {copied === 'no' && 'Could not copy. Select the text and copy it by hand.'}
        </p>
        <div className="rounded-xl border border-line bg-card p-4 text-sm">
          <h3 className="font-semibold">Scanner with firmware 1.6.0 or newer</h3>
          <p className="mt-1 text-ink-muted">Do this on the phone you will hold next to the scanner.</p>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5">
            <li>Tap Copy token above.</li>
            <li>
              Put the scanner in setup mode: a new scanner starts in it by itself; otherwise hold its
              button for 5 seconds. Its screen shows FitTap-Setup-… and a Wi-Fi code.
            </li>
            <li>
              On the phone, join the Wi-Fi FitTap-Setup-… with that code. The setup page opens (if not,
              open http://192.168.4.1).
            </li>
            <li>In part 1, paste the token and tap Save token.</li>
            <li>
              In part 2, choose the gym’s Wi-Fi, type its password and tap Connect: the scanner tests it
              and restarts. If the Wi-Fi is already set, tap Finish instead.
            </li>
          </ol>
        </div>
        <p className="text-sm text-ink-muted">
          Older firmware (1.4.0 or 1.5.0): put the token in SCANNER_TOKEN in the scanner’s secrets.h
          and upload the program again.
        </p>
        <p className="text-sm text-ink-muted">
          {LIVE
            ? 'The scanner can check members in as soon as this token is saved on it.'
            : 'Demo token: it does not work with a real scanner yet.'}
        </p>
        <Button variant="secondary" onClick={onClose}>
          I have saved it
        </Button>
      </div>
    </Modal>
  )
}
