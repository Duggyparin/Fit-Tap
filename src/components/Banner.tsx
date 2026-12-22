import { X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import Icon from './Icon'

export type BannerTone = 'warning' | 'danger' | 'info'

const TONE: Record<BannerTone, string> = {
  warning: 'border-warning bg-warning-soft text-warning-text',
  danger: 'border-danger bg-danger-soft text-danger-text',
  info: 'border-primary bg-primary-soft text-navy',
}

// A notice at the top of a screen (docs/design-spec.md, banner): icon and a
// bold title, a short text, optional buttons, and an optional close button.
export default function Banner({
  tone = 'warning',
  icon,
  title,
  children,
  actions,
  onClose,
  closeLabel = 'Close',
  label,
}: {
  tone?: BannerTone
  icon: LucideIcon
  title: string
  children?: ReactNode
  actions?: ReactNode
  onClose?: () => void
  closeLabel?: string
  label?: string // aria-label of the whole banner
}) {
  return (
    <section role="status" aria-label={label} className={`flex items-start gap-3 rounded-xl border p-3 ${TONE[tone]}`}>
      <Icon icon={icon} size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 text-sm break-words">{children}</div>}
        {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {onClose && (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-lg"
        >
          <Icon icon={X} size={20} />
        </button>
      )}
    </section>
  )
}
