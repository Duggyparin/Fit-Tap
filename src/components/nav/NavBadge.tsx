// A small count on a menu item, e.g. unread support chats.
export default function NavBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null
  return (
    <span aria-label={`${count} ${label}`} className="rounded-full bg-warning px-2 text-xs font-bold text-ink">
      {count}
    </span>
  )
}
