import { X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

// Tap a picture to see it big and whole (never cropped): a member's photo or
// a GCash/Maya QR code. (A payment's receipt picture uses BigPicture through
// ProofButton, which makes its private link only on tap.) One shared part for every such picture.
//
// The small picture is wrapped in a span with role="button", not a <button>:
// read-only screens (View as gym, a suspended gym) switch off every button
// inside their disabled <fieldset>, and looking at a picture must still work
// there. The big view goes at the end of <body>, outside that fieldset, so its
// X works too. X, Esc and a tap outside the picture close it.
export default function PictureViewer({
  src,
  kind,
  title,
  detail,
  label,
  className = '',
  children,
}: {
  src: string
  kind: 'photo' | 'qr'
  title: string // photo: the member's name; QR: GCash or Maya
  detail?: string // QR: the amount to pay, when there is one
  label: string // for screen readers, e.g. "Open photo of Juan Dela Cruz"
  className?: string
  children: ReactNode // the small picture
}) {
  const [open, setOpen] = useState(false)

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault() // Space would scroll the page
      setOpen(true)
    }
  }

  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={`cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
      >
        {children}
      </span>
      {open && (
        <BigPicture src={src} kind={kind} title={title} detail={detail} onClose={() => setOpen(false)} />
      )}
    </>
  )
}

export function BigPicture({
  src,
  kind,
  title,
  detail,
  lines = [],
  onClose,
}: {
  src: string
  kind: 'photo' | 'qr' | 'receipt'
  title: string
  detail?: string
  lines?: string[] // receipt: amount and method, date and time, who recorded it
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const name =
    kind === 'qr' ? `${title} QR code` : kind === 'receipt' ? `Receipt of ${title}` : `Photo of ${title}`

  // Like Modal: the browser's <dialog> keeps focus inside and closes on Esc.
  // It opens above any other open window (for example Manual check-in).
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => dialog.close()
  }, [])

  // A tap anywhere except on the picture closes it. For a QR code the white
  // card counts as the picture.
  function onClick(event: MouseEvent) {
    if (!(event.target as Element).closest('[data-picture]')) onClose()
  }

  return createPortal(
    <dialog
      ref={ref}
      aria-label={name}
      // Ignore close events that arrive after the dialog was reopened.
      onClose={() => {
        if (!ref.current?.open) onClose()
      }}
      onClick={onClick}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-navy/90 open:flex"
    >
      <div className="flex size-full flex-col items-center justify-center overflow-y-auto overscroll-contain px-3 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {kind === 'qr' ? (
          // White card with space around the code, so another phone can scan
          // it: as wide as the screen allows, never cut off.
          <figure
            data-picture
            className="flex w-full max-w-xl flex-col items-center gap-3 rounded-2xl bg-white p-4 text-center text-ink sm:p-6"
          >
            <img
              src={src}
              alt={name}
              className="block h-auto max-h-[calc(100dvh_-_14rem_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] w-full object-contain"
            />
            <figcaption>
              <p className="text-lg font-bold">{title}</p>
              {detail && <p className="text-2xl font-bold tabular-nums">{detail}</p>}
            </figcaption>
          </figure>
        ) : (
          <figure className="flex w-full max-w-xl flex-col items-center gap-3 text-center">
            <img
              data-picture
              src={src}
              alt={name}
              className={`block h-auto ${kind === 'receipt' ? 'max-h-[calc(100dvh_-_14rem_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] bg-white' : 'max-h-[calc(100dvh_-_9rem_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))]'} w-full rounded-2xl object-contain`}
            />
            <figcaption className="text-card">
              <p className="text-lg font-semibold">{title}</p>
              {lines.map((line) => (
                <p key={line} className="text-sm">
                  {line}
                </p>
              ))}
            </figcaption>
          </figure>
        )}
      </div>
      <button
        type="button"
        data-autofocus
        aria-label="Close"
        onClick={(event) => {
          event.stopPropagation()
          onClose()
        }}
        className="absolute top-[calc(0.5rem+env(safe-area-inset-top))] right-2 flex size-12 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"
      >
        <Icon icon={X} size={24} />
      </button>
    </dialog>,
    document.body,
  )
}
