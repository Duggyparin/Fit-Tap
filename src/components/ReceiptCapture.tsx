import { Camera, Images, RefreshCw, SwitchCamera, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  IMAGE_ACCEPT,
  paymentProofFromFile,
  pictureProblem,
  toPaymentProof,
  type PictureProblemText,
  type ReadMethod,
} from '../lib/photo'
import { useLiveCamera, type Facing } from '../lib/useCamera'
import Button from './Button'
import Icon from './Icon'
import PictureNote from './PictureNote'

// The picture of a member's GCash/Maya receipt (Register, Renew, Walk-in).
// Like the member photo, but the whole picture is kept (no square), so the
// amount, date and reference number stay readable. Back camera first. When
// the live camera is refused or not available, "Take picture" opens the
// phone's own camera app instead.
const PICK_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-primary'

export default function ReceiptCapture({
  value,
  onChange,
  invalid = false,
}: {
  value: string | null // the picture as a data: URL
  onChange: (picture: string | null) => void
  invalid?: boolean // neither a picture nor a reference number yet
}) {
  const supported = Boolean(navigator.mediaDevices?.getUserMedia)
  const [live, setLive] = useState(false)
  const [ready, setReady] = useState(false)
  const [facing, setFacing] = useState<Facing>('environment')
  const [problem, setProblem] = useState<string | null>(null) // the live camera
  const [picked, setPicked] = useState<PictureProblemText | null>(null) // reading a picture
  const [method, setMethod] = useState<ReadMethod | null>(null)
  const video = useRef<HTMLVideoElement>(null)

  useLiveCamera(
    live,
    facing,
    video,
    () => {
      setProblem('The camera could not be opened. Allow camera access, or use Take picture or Choose from photos below.')
      setLive(false)
    },
    1920, // sharper text; the saved picture is at most 1280 px
  )

  function open() {
    setProblem(null)
    setPicked(null)
    setMethod(null)
    setReady(false)
    setLive(true)
  }

  function take() {
    const v = video.current!
    try {
      onChange(toPaymentProof(v, v.videoWidth, v.videoHeight))
      setPicked(null)
      setMethod(null)
      setLive(false)
    } catch (e) {
      setPicked(pictureProblem(e))
    }
  }

  async function fromFile(file: File | undefined) {
    if (!file) return
    try {
      const picture = await paymentProofFromFile(file)
      onChange(picture.url)
      setMethod(picture.method)
      setPicked(null)
    } catch (e) {
      setPicked(pictureProblem(e))
      setMethod(null)
    }
  }

  function fileInput(withCamera: boolean) {
    return (
      <input
        type="file"
        accept={IMAGE_ACCEPT}
        {...(withCamera ? { capture: 'environment' as const } : {})}
        className="sr-only"
        onChange={(e) => {
          void fromFile(e.target.files?.[0])
          e.target.value = '' // allow picking again
        }}
      />
    )
  }

  // The live camera, or (refused / not available) the phone's camera app.
  const cameraApp = !supported || problem !== null
  function takeButton(text: string, primary: boolean) {
    if (cameraApp) {
      return (
        <label className={`${PICK_BUTTON} ${primary ? 'border-primary bg-primary text-card' : 'border-line bg-card'}`}>
          <Icon icon={text === 'Retake' ? RefreshCw : Camera} size={18} />
          {text}
          {fileInput(true)}
        </label>
      )
    }
    return (
      <Button variant={primary ? 'primary' : 'secondary'} icon={text === 'Retake' ? RefreshCw : Camera} onClick={open}>
        {text}
      </Button>
    )
  }

  return (
    <div
      data-invalid={invalid || undefined}
      className={`flex flex-col gap-3 rounded-xl border bg-card p-4 ${invalid ? 'border-danger' : 'border-line'}`}
    >
      <div>
        <p className="text-sm font-semibold">Picture of the receipt</p>
        <p className="text-sm text-ink-muted">Show only the receipt: amount, date and reference number.</p>
      </div>

      {value && !live && (
        <img
          src={value}
          alt="Picture of the receipt"
          className="max-h-96 w-full rounded-lg border border-line bg-page object-contain"
        />
      )}
      {live && (
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          onPlaying={() => setReady(true)}
          className="max-h-96 w-full rounded-lg bg-navy object-contain"
        />
      )}

      {problem && <p className="text-sm">{problem}</p>}
      <PictureNote problem={picked} method={method} />

      <div className="flex flex-wrap gap-2">
        {live ? (
          <>
            <Button icon={Camera} onClick={take} disabled={!ready}>
              Take picture
            </Button>
            <Button
              variant="secondary"
              icon={SwitchCamera}
              onClick={() => {
                setReady(false)
                setFacing(facing === 'user' ? 'environment' : 'user')
              }}
            >
              Switch camera
            </Button>
            <Button variant="secondary" onClick={() => setLive(false)}>
              Cancel
            </Button>
          </>
        ) : value ? (
          <>
            {takeButton('Retake', false)}
            <Button
              variant="secondary"
              icon={Trash2}
              onClick={() => {
                onChange(null)
                setPicked(null)
                setMethod(null)
              }}
            >
              Remove
            </Button>
          </>
        ) : (
          <>
            {takeButton('Take picture', true)}
            <label className={`${PICK_BUTTON} border-line bg-card`}>
              <Icon icon={Images} size={18} />
              Choose from photos
              {fileInput(false)}
            </label>
          </>
        )}
      </div>
    </div>
  )
}
