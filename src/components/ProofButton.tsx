import { Image as ImageIcon, ImageOff } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { buttonClasses } from '../lib/buttonStyles'
import { openPaymentProof, useCanOpenProofs } from '../lib/data'
import { messageFor } from '../lib/errors'
import { needsReference } from '../lib/payments'
import type { ProofInfo } from '../lib/proof'
import Badge from './Badge'
import Icon from './Icon'
import { BigPicture } from './PictureViewer'
import Spinner from './Spinner'

// Owner: a "Picture" button that opens the receipt big, with the payment's
// details. The private link is made only on tap. Staff (and the admin in View
// as gym): only "Picture added". GCash/Maya without a picture: grey
// "No picture". Cash: nothing.
//
// The button is a span with role="button" (like PictureViewer), so it also
// works on read-only screens whose buttons are switched off.
export default function ProofButton({
  proof,
  title,
  lines,
}: {
  proof: ProofInfo
  title: string // the member's or guest's name
  lines: string[] // amount and method, date and time, who recorded it
}) {
  const canOpen = useCanOpenProofs()
  const [src, setSrc] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!needsReference(proof.method)) return null
  if (proof.proofDeleted) return <Badge tone="muted" icon={ImageOff}>Picture deleted after 90 days</Badge>
  if (!proof.hasProof) return <Badge tone="muted" icon={ImageOff}>No picture</Badge>
  if (!canOpen || !proof.proofPath) return <Badge tone="success" icon={ImageIcon}>Picture added</Badge>

  const path = proof.proofPath
  async function open() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setSrc(await openPaymentProof(path))
    } catch (problem) {
      setError(messageFor(problem))
    } finally {
      setBusy(false)
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      void open()
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-busy={busy || undefined}
        aria-label={`Open the receipt picture of ${title}`}
        onClick={() => void open()}
        onKeyDown={onKeyDown}
        className={buttonClasses('secondary', 'cursor-pointer focus-visible:outline-2 focus-visible:outline-primary')}
      >
        {busy ? <Spinner /> : <Icon icon={ImageIcon} size={18} />}
        Picture
      </span>
      {error && (
        <span role="alert" className="text-sm">
          {error}
        </span>
      )}
      {src && <BigPicture src={src} kind="receipt" title={title} lines={lines} onClose={() => setSrc(null)} />}
    </span>
  )
}
