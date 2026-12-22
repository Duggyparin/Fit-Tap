import type { MembershipState } from '../lib/membership'
import {
  CHECKIN_STATUS,
  MEMBERSHIP_STATUS,
  SOURCE_LABEL,
  type StatusLook,
  type StatusTone,
} from '../lib/status'
import type { CheckinResult, CheckinSource } from '../types'
import Badge from './Badge'

// Always icon + label + color, so color is never the only signal. The words
// and icons live in src/lib/status.ts; Badge draws them.
export default function StatusBadge({ tone, icon, label }: StatusLook & { tone: StatusTone }) {
  return (
    <Badge tone={tone} icon={icon}>
      {label}
    </Badge>
  )
}

export function MembershipBadge({ state }: { state: MembershipState }) {
  return <StatusBadge {...MEMBERSHIP_STATUS[state]} />
}

// Shows e.g. "[Allowed] · Manual" or "[Allowed] · Scanner".
export function CheckinBadge({ result, source }: { result: CheckinResult; source: CheckinSource }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusBadge {...CHECKIN_STATUS[result]} />
      <span className="text-xs text-ink-muted">· {SOURCE_LABEL[source]}</span>
    </span>
  )
}
