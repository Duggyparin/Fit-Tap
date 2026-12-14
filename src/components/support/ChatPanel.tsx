import { MessageSquare } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ChatView } from '../../lib/data'
import { when } from '../../lib/support'
import EmptyState from '../EmptyState'
import { Attachments, CommentBox } from './TicketParts'

// The support chat (#37), used by both sides: bubbles (own messages on the
// right), read mark, and the message box. Reading it marks it as read.
export default function ChatPanel({
  chat,
  side,
  emptyText,
  onSend,
  onRead,
  disabled = false,
}: {
  chat: ChatView
  side: 'gym' | 'admin'
  emptyText: string
  onSend: (body: string, photos: string[]) => Promise<void>
  onRead: () => Promise<void>
  disabled?: boolean
}) {
  const list = useRef<HTMLDivElement>(null)
  const { messages, unread, seenUntil } = chat
  const last = messages.at(-1)
  const lastOwn = messages.findLast((m) => m.sender_role === side)

  // Newest message in view, also when one arrives.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [last?.message_id])

  useEffect(() => {
    if (unread === 0 || disabled) return
    const markRead = () => {
      if (document.visibilityState !== 'visible') return
      onRead().catch((e) => console.warn('FitTap: could not mark the chat as read', e))
    }
    markRead()
    document.addEventListener('visibilitychange', markRead)
    return () => document.removeEventListener('visibilitychange', markRead)
  }, [unread, disabled, onRead])

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-card p-4">
      {messages.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No messages yet" text={emptyText} />
      ) : (
        <div
          ref={list}
          tabIndex={0}
          role="log"
          aria-label="Messages"
          className="flex max-h-[55dvh] flex-col gap-3 overflow-y-auto pr-1"
        >
          {messages.map((m) => {
            const own = m.sender_role === side
            return (
              <div key={m.message_id} className={`flex max-w-[85%] flex-col ${own ? 'items-end self-end' : 'items-start self-start'}`}>
                <p className="text-xs text-ink-muted">
                  {m.senderName} · {when(m.created_at)}
                </p>
                {m.body && (
                  <p
                    className={`mt-1 rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap ${
                      own ? 'bg-primary text-card' : 'bg-page'
                    }`}
                  >
                    {m.body}
                  </p>
                )}
                <Attachments urls={m.attachment_urls} />
                {m === lastOwn && (
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {seenUntil && seenUntil >= m.created_at ? 'Seen' : 'Sent'}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
      <CommentBox label="Message" onSend={onSend} disabled={disabled} />
    </section>
  )
}
