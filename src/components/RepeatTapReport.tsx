import { useRepeatTapReport } from '../lib/data'
import { formatAgo } from '../lib/format'
import MemberPhoto from './MemberPhoto'
import Panel from './Panel'

// "Repeat taps" per card, last 30 days (#40). Owner and admin (View as gym)
// only: it is on the owner-only Reports page.
export default function RepeatTapReport() {
  const rows = useRepeatTapReport(30)
  return (
    <Panel title="Repeat taps (last 30 days)">
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-ink-muted">
          No second taps soon after a check-in. A card that shows up here often may be shared.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row.cardUid} className="flex items-center gap-3 px-4 py-3">
              <MemberPhoto member={row.member} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{row.member?.full_name ?? 'Unknown member'}</p>
                <p className="text-sm text-ink-muted">
                  Card {row.cardNumber ?? row.cardUid} · last {formatAgo(row.last)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-navy">{row.count}×</p>
                {row.refused > 0 && <p className="text-xs text-danger-text">{row.refused} refused</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
