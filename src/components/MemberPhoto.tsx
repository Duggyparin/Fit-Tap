import { CreditCard } from 'lucide-react'
import type { Member } from '../types'
import Icon from './Icon'
import PictureViewer from './PictureViewer'

const SIZE = {
  sm: { box: 'size-9 text-xs', icon: 18 },
  md: { box: 'size-12 text-sm', icon: 22 },
  lg: { box: 'size-32 text-4xl', icon: 48 },
  // Check-ins (#40): bigger, so staff can compare the face at the door.
  row: { box: 'size-16 text-lg', icon: 28 },
  check: { box: 'size-28 text-3xl', icon: 44 },
  xl: { box: 'size-40 text-5xl', icon: 56 },
}

// "Juan Dela Cruz" -> "JD"
function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

// The member's photo, or their initials. Pass null for an unknown card.
// The photo is decorative here: the name is always written next to it.
// `viewable`: a tap opens the photo big (PictureViewer). Only a real photo
// opens, never the initials. Leave it off in lists where a row opens the
// member (Members, Renew): one tap target per row.
export default function MemberPhoto({
  member,
  size = 'md',
  viewable = false,
}: {
  member: Pick<Member, 'full_name' | 'photo_url'> | null
  size?: keyof typeof SIZE
  viewable?: boolean
}) {
  const base = `flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${SIZE[size].box}`

  if (!member) {
    return (
      <span className={`${base} border border-dashed border-line bg-page text-ink-muted`}>
        <Icon icon={CreditCard} size={SIZE[size].icon} />
      </span>
    )
  }
  if (member.photo_url) {
    const photo = <img src={member.photo_url} alt="" className={`${base} object-cover`} />
    if (!viewable) return photo
    return (
      <PictureViewer
        src={member.photo_url}
        kind="photo"
        title={member.full_name}
        label={`Open photo of ${member.full_name}`}
        className="flex shrink-0 rounded-full"
      >
        {photo}
      </PictureViewer>
    )
  }
  return (
    <span className={`${base} bg-primary-soft text-primary-hover`} aria-hidden="true">
      {initials(member.full_name)}
    </span>
  )
}
