import { DENIAL_REASON } from '../lib/checkins'
import type { CheckinView } from '../lib/data'
import { formatTime } from '../lib/format'
import { CHECKIN_STATUS, SOURCE_LABEL } from '../lib/status'
import MemberPhoto from './MemberPhoto'
import RepeatTapNote from './RepeatTapNote'
import StatusBadge, { CheckinBadge } from './StatusBadge'

// One tap in the feed. `featured` is the big version for the newest tap, so
// staff can compare the photo with the person at the door.
export default function CheckinItem({
  view,
  featured = false,
  inPanel = false,
  viewable = false,
}: {
  view: CheckinView
  featured?: boolean
  inPanel?: boolean // inside a box that already has borders (Dashboard)
  viewable?: boolean // a tap on the photo opens it big (Check-ins)
}) {
  const { checkin, member, scannerName } = view
  const name = member?.full_name ?? 'Unknown card'
  const time = formatTime(checkin.scanned_at)
  // Without a member, the scanner name tells staff where the card was tapped.
  const detail = !member && scannerName ? `${time} · ${scannerName}` : time
  const reason = DENIAL_REASON[checkin.result]
  // A second tap soon after a check-in (#40): the photo is shown bigger.
  const repeat = checkin.repeat_minutes != null

  if (featured) {
    return (
      <article className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-5 text-center lg:p-6">
        <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Latest tap</p>
        <MemberPhoto member={member} size="xl" viewable={viewable} />
        <h2 className="text-2xl font-bold">{name}</h2>
        <p className="text-sm text-ink-muted">{detail}</p>
        <CheckinBadge result={checkin.result} source={checkin.source} />
        {reason && !repeat && <p className="text-sm font-medium">{reason}</p>}
        <div className="w-full">
          <RepeatTapNote view={view} />
        </div>
      </article>
    )
  }

  // A row card (docs/design-spec.md): photo, name and time, the result on the right.
  return (
    <article
      className={`flex flex-col gap-2 p-3 ${inPanel ? 'px-4' : 'rounded-xl border border-line bg-card'}`}
    >
      <div className="flex items-center gap-3">
        <MemberPhoto member={member} size={repeat ? 'check' : 'row'} viewable={viewable} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{name}</h3>
          <p className="text-sm text-ink-muted">
            {detail} · {SOURCE_LABEL[checkin.source]}
          </p>
          {reason && !repeat && <p className="mt-0.5 text-sm">{reason}</p>}
        </div>
        <StatusBadge {...CHECKIN_STATUS[checkin.result]} />
      </div>
      <RepeatTapNote view={view} />
    </article>
  )
}
