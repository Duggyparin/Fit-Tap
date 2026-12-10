import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import Button from './Button'
import ErrorNote from './ErrorNote'
import Modal from './Modal'

// "Are you sure?" before an action that is hard to undo. onConfirm may be
// async: the button waits for it, and a refused save is shown here.
export default function ConfirmDialog({
  title,
  message,
  confirmText,
  preview,
  onConfirm,
  onClose,
}: {
  title: string
  message: string
  confirmText: string
  preview?: string | null // a picture to check before confirming
  onConfirm: () => void | Promise<void>
  onClose: () => void
}) {
  const online = useOnline()
  const action = useAction()
  return (
    <Modal title={title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p>{message}</p>
        {preview && (
          <img src={preview} alt="Preview" className="mx-auto max-h-64 rounded-lg border border-line" />
        )}
        <ErrorNote message={action.error} />
        <Button
          onClick={() => action.run(async () => onConfirm())}
          loading={action.busy}
          disabled={!online}
        >
          {action.busy ? 'Saving…' : confirmText}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  )
}
