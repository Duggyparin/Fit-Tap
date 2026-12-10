import { Bell, BellOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { markNotificationsRead, useNotifications } from '../lib/data'
import { formatAgo } from '../lib/format'
import type { AppNotification } from '../types'
import Icon from './Icon'
import PushToggle from './PushToggle'

// The bell in the top bar: unread count, and the newest notifications.
// tone 'dark' is for the navy admin header.
export default function NotificationBell({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const { items, unread } = useNotifications().data
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function openItem(item: AppNotification) {
    setOpen(false)
    markNotificationsRead([item.notification_id]).catch((e) =>
      console.warn('FitTap: could not mark as read', e),
    )
    if (item.link) navigate(item.link)
  }

  function readAll() {
    markNotificationsRead(null).catch((e) => console.warn('FitTap: could not mark as read', e))
  }

  const buttonTone =
    tone === 'dark' ? 'text-card hover:bg-card/10' : 'text-ink hover:bg-page'

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className={`relative flex size-11 items-center justify-center rounded-full ${buttonTone}`}
      >
        <Icon icon={Bell} size={22} />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs leading-5 font-bold text-card">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-3 top-16 z-40 flex max-h-[70vh] flex-col overflow-hidden rounded-xl border border-line bg-card text-ink shadow-lg sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="font-bold text-navy">Notifications</h2>
            {unread > 0 && (
              <button
                type="button"
                onClick={readAll}
                className="min-h-9 text-sm font-semibold text-primary"
              >
                Mark all as read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-ink-muted">
              <Icon icon={BellOff} size={28} />
              No notifications yet.
            </div>
          ) : (
            <ul className="divide-y divide-line overflow-y-auto">
              {items.map((item) => (
                <li key={item.notification_id}>
                  <button
                    type="button"
                    onClick={() => openItem(item)}
                    className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-page ${item.read_at ? '' : 'bg-primary/5'}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${item.read_at ? 'bg-transparent' : 'bg-primary'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${item.read_at ? 'font-medium' : 'font-bold'}`}>
                        {item.title}
                        {!item.read_at && <span className="sr-only"> (unread)</span>}
                      </span>
                      {item.body && (
                        <span className="block text-sm text-ink-muted">{item.body}</span>
                      )}
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {formatAgo(item.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <PushToggle />
        </div>
      )}
    </div>
  )
}
