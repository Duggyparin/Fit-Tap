import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { buttonClasses, type ButtonVariant } from '../lib/buttonStyles'
import Icon from './Icon'
import Spinner from './Spinner'

// loading: a spinner replaces the icon and the button cannot be clicked.
export default function Button({
  variant = 'primary',
  icon,
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  icon?: LucideIcon
  loading?: boolean
}) {
  return (
    <button
      type="button"
      className={buttonClasses(variant, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : icon && <Icon icon={icon} size={18} />}
      {children}
    </button>
  )
}
