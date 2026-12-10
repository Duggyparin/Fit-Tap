import { Tags } from 'lucide-react'
import { useIsOwner } from '../lib/data'
import ButtonLink from './ButtonLink'
import EmptyState from './EmptyState'

// Shown instead of a sales form while the gym has no plan on sale: a plan
// sets the membership length and price.
export default function NoPlansNote() {
  const isOwner = useIsOwner()
  return (
    <EmptyState
      icon={Tags}
      title="No membership plans yet"
      text={
        isOwner
          ? 'Add at least one plan (for example Monthly, 30 days) before selling a membership.'
          : 'The owner needs to add a membership plan first.'
      }
      action={isOwner ? <ButtonLink to="/plans">Go to Plans</ButtonLink> : undefined}
    />
  )
}
