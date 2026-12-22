import { TriangleAlert } from 'lucide-react'
import { methodNote, type PictureProblemText, type ReadMethod } from '../lib/photo'
import Icon from './Icon'

// Under a picture picker: what went wrong in plain words, plus a small
// "Reason:" line, so a problem can be understood on the phone itself.
// After a successful pick it only says something when the fallback reader
// was needed.
export default function PictureNote({
  problem,
  method = null,
}: {
  problem: PictureProblemText | null
  method?: ReadMethod | null
}) {
  if (problem) {
    return (
      <div role="alert" className="flex flex-col gap-1">
        <p className="flex items-start gap-2 text-sm font-medium">
          <Icon icon={TriangleAlert} size={16} className="mt-0.5 shrink-0 text-danger" />
          {problem.message}
        </p>
        <p className="text-xs break-words text-ink-muted">Reason: {problem.reason}</p>
      </div>
    )
  }
  const note = methodNote(method)
  return note ? <p className="text-xs text-ink-muted">{note}</p> : null
}
