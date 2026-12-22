import type { LucideIcon } from 'lucide-react'
import Icon from './Icon'

export type BadgeTone = 'success' | 'danger' | 'warning' | 'muted' | 'primary'

// Full class names, so Tailwind can find them (docs/design-spec.md, badges).
const TONE: Record<BadgeTone, string> = {
  success: 'bg-success-soft text-success-text',
  danger: 'bg-danger-soft text-danger-text',
  warning: 'bg-warning-soft text-warning-text',
  muted: 'bg-neutral-soft text-neutral-text',
  primary: 'bg-primary text-card',
}

// A status pill: always a color, a word and (usually) an icon, so color is
// never the only signal.
export default function Badge({
  tone,
  icon,
  children,
}: {
  tone: BadgeTone
  icon?: LucideIcon
  children: React.ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONE[tone]}`}
    >
      {icon && <Icon icon={icon} size={14} />}
      {children}
    </span>
  )
}
