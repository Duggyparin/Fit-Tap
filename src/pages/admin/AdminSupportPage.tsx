import { ChevronRight, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import PageHeader from '../../components/PageHeader'
import SelectField from '../../components/SelectField'
import { useAdminGyms, useConversations } from '../../lib/adminData'
import { useSupportRefresh } from '../../lib/data'
import { when } from '../../lib/support'

// /admin/support (#37): every gym's conversation, unread first.
export default function AdminSupportPage() {
  useSupportRefresh()
  const conversations = useConversations()
  const gyms = useAdminGyms().data
  const [gym, setGym] = useState('')
  const unread = conversations.filter((c) => c.unread > 0).length
  const without = gyms.filter((g) => !conversations.some((c) => c.gym_id === g.gym.gym_id))

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader
        title="Support chat"
        subtitle={unread === 0 ? 'All read' : `${unread} unread ${unread === 1 ? 'conversation' : 'conversations'}`}
      />
      {conversations.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No messages yet" text="Messages from gyms appear here." />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {conversations.map((c) => (
            <li key={c.gym_id}>
              <Link to={`/admin/support/${c.gym_id}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className={c.unread > 0 ? 'font-bold' : 'font-semibold'}>{c.gymName}</p>
                  <p className={`truncate text-sm ${c.unread > 0 ? 'font-medium' : 'text-ink-muted'}`}>
                    {c.last_message_preview}
                  </p>
                  <p className="text-xs text-ink-muted">{when(c.last_message_at)}</p>
                </div>
                {c.unread > 0 && (
                  <span
                    aria-label={`${c.unread} unread`}
                    className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-card"
                  >
                    {c.unread}
                  </span>
                )}
                <Icon icon={ChevronRight} size={18} className="shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {without.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
          <SelectField
            label="Write to another gym"
            value={gym}
            onChange={(e) => setGym(e.target.value)}
            options={[
              { value: '', label: 'Choose a gym…' },
              ...without.map((g) => ({ value: g.gym.gym_id, label: g.gym.gym_name })),
            ]}
          />
          {gym && (
            <Link to={`/admin/support/${gym}`} className="min-h-11 content-center font-semibold text-primary underline">
              Open the chat
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
