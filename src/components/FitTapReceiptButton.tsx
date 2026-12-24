import { Image as ImageIcon } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { buttonClasses } from '../lib/buttonStyles'
import { openFitTapReceipt } from '../lib/data'
import { messageFor } from '../lib/errors'
import Icon from './Icon'
import { BigPicture } from './PictureViewer'
import Spinner from './Spinner'

// The picture of a receipt sent to FitTap: only that gym's owner and the
// FitTap admin open it (the private link is made on tap). A span with
// role="button", so it also works on read-only screens.
export default function FitTapReceiptButton({ path, title, lines }: { path: string; title: string; lines: string[] }) {
  const [src, setSrc] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function open() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setSrc(await openFitTapReceipt(path))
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
