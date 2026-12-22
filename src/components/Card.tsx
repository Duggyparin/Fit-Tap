import type { HTMLAttributes } from 'react'

// A white box with a thin border (docs/design-spec.md, card). `as` picks the
// element, so a list row can be an <li> or an <article>.
export default function Card({
  as: Tag = 'div',
  className = '',
  ...props
}: HTMLAttributes<HTMLElement> & { as?: 'div' | 'article' | 'section' | 'li' }) {
  return <Tag className={`rounded-xl border border-line bg-card p-3 lg:p-4 ${className}`} {...props} />
}
