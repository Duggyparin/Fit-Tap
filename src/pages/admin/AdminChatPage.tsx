import { ArrowLeft, MessageSquare } from 'lucide-react'
import { useCallback } from 'react'
import { Link, useParams } from 'react-router'
import ButtonLink from '../../components/ButtonLink'
import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import PageHeader from '../../components/PageHeader'
import ChatPanel from '../../components/support/ChatPanel'
import { adminMarkSupportRead, adminSendSupportMessage, useAdminChat } from '../../lib/adminData'
import { useSupportRefresh } from '../../lib/data'

// /admin/support/:gymId (#37): one gym's conversation.
export default function AdminChatPage() {
  const { gymId } = useParams()
  useSupportRefresh()
  const data = useAdminChat(gymId)
  const markRead = useCallback(() => adminMarkSupportRead(gymId!), [gymId])

  if (!data) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="Gym not found"
        text="Open the conversation from the list."
        action={<ButtonLink to="/admin/support">Back to Support chat</ButtonLink>}
      />
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link to="/admin/support" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary">
        <Icon icon={ArrowLeft} size={18} />
        Support chat
      </Link>
      <PageHeader title={data.gym.gym_name} subtitle="The owner and staff share this conversation" />
      <Link to={`/admin/gyms/${data.gym.gym_id}`} className="min-h-11 content-center self-start text-sm font-semibold text-primary underline">
        Open the gym
      </Link>
      <ChatPanel
        key={data.gym.gym_id}
        chat={data.chat}
        side="admin"
        emptyText="Write the first message to this gym."
        onSend={(body, photos) => adminSendSupportMessage(data.gym.gym_id, body, photos)}
        onRead={markRead}
      />
    </div>
  )
}
