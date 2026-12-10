import { Lock } from 'lucide-react'
import { Outlet } from 'react-router'
import { useIsOwner } from '../lib/data'
import ButtonLink from './ButtonLink'
import EmptyState from './EmptyState'

// Owner-only pages (Reports, Settings, Staff). Staff who open the address
// directly see this instead. The database also hides old payments from
// staff, so this is about not showing half-empty numbers.
export default function RequireOwner() {
  if (useIsOwner()) return <Outlet />
  return (
    <EmptyState
      icon={Lock}
      title="Only the gym owner can open this page"
      text="Ask the owner if you need this information."
      action={<ButtonLink to="/">Back to the dashboard</ButtonLink>}
    />
  )
}
