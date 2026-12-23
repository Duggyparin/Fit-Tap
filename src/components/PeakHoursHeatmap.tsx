import { Fragment, useState } from 'react'
import { usePeakHours } from '../lib/data'
import { formatRange } from '../lib/format'
import { hourSpan, summarizePeak, WEEKDAY_NAMES, WEEKDAYS, type PeakDays } from '../lib/peakHours'
import { hourLabel } from '../lib/reports'
import ErrorNote from './ErrorNote'
import FilterChips from './FilterChips'
import Panel from './Panel'

const RANGES: { value: '30' | '90'; label: string }[] = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
]

// One hue, light to dark (sequential). Step 0 = no check-ins.
const STEPS = [
  'var(--color-neutral-soft)',
  'color-mix(in oklab, var(--color-primary) 18%, var(--color-card))',
  'color-mix(in oklab, var(--color-primary) 40%, var(--color-card))',
  'color-mix(in oklab, var(--color-primary) 65%, var(--color-card))',
  'var(--color-primary)',
  'var(--color-navy)',
]

function step(count: number, max: number): number {
  if (count === 0) return 0
  return Math.min(5, Math.ceil((count / max) * 5))
}

const checkins = (n: number) => `${n} ${n === 1 ? 'check-in' : 'check-ins'}`

// Peak hours: hours down the side, Monday to Sunday across, so it fits a
// phone. Tap a square to read it; the busiest and quietest hour are in words.
export default function PeakHoursHeatmap() {
  const [days, setDays] = useState<PeakDays>(30)
  const [active, setActive] = useState<string | null>(null)
  const peak = usePeakHours(days)
  const s = peak.data ? summarizePeak(peak.data) : null

  const readout = (() => {
    if (!s || !active) return null
    const [weekday, hour] = active.split('-').map(Number)
    return `${WEEKDAY_NAMES[weekday - 1]}, ${hourSpan(hour)}: ${checkins(s.countOf(weekday, hour))}`
  })()

  return (
    <Panel title="Peak hours">
      <div className="flex flex-col gap-3 p-4">
        <FilterChips
          label="Peak hours range"
          options={RANGES}
          value={String(days) as '30' | '90'}
          onChange={(v) => setDays(Number(v) as PeakDays)}
        />
        {peak.isLoading && <p className="text-sm text-ink-muted">Loading…</p>}
        <ErrorNote message={peak.error} />
        {peak.data && s && (
          <>
            <p className="text-sm text-ink-muted">
              {formatRange(peak.data.from, peak.data.to)} · {checkins(s.total)} (allowed entries)
            </p>
            {s.busiest ? (
              <ul className="flex flex-col gap-1 text-sm">
                <li>
                  <span className="font-semibold">Busiest:</span> {WEEKDAY_NAMES[s.busiest.weekday - 1]},{' '}
                  {hourSpan(s.busiest.hour)} ({checkins(s.busiest.count)})
                </li>
                {s.quietestHour && (
                  <li>
                    <span className="font-semibold">Quietest:</span> {hourSpan(s.quietestHour.hour)} (
                    {checkins(s.quietestHour.count)}, all days together)
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">No check-ins in this period yet.</p>
            )}
            <p className="min-h-5 text-sm font-semibold" aria-live="polite">
              {readout ?? 'Tap a square to see the number.'}
            </p>
            <div aria-hidden="true" onPointerLeave={() => setActive(null)}>
              <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] gap-0.5 text-xs text-ink-muted">
                <span />
                {WEEKDAYS.map((d) => (
                  <span key={d} className="pb-1 text-center">
                    {d}
                  </span>
                ))}
                {s.hours.map((hour) => row(hour))}
              </div>
            </div>
            <div aria-hidden="true" className="flex items-center gap-1 text-xs text-ink-muted">
              <span>Fewer</span>
              {STEPS.map((color) => (
                <span key={color} className="size-4 rounded-sm" style={{ background: color }} />
              ))}
              <span>More</span>
            </div>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">Show as table</summary>
              <div className="overflow-x-auto">
                <table className="w-full text-right">
                  <thead>
                    <tr>
                      <th scope="col" className="py-1.5 text-left font-semibold">
                        Hour
                      </th>
                      {WEEKDAYS.map((d) => (
                        <th key={d} scope="col" className="py-1.5 font-semibold">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.hours.map((hour) => (
                      <tr key={hour}>
                        <th scope="row" className="py-1.5 text-left font-normal whitespace-nowrap">
                          {hourLabel(hour)}
                        </th>
                        {WEEKDAYS.map((d, i) => (
                          <td key={d} className="py-1.5">
                            {s.countOf(i + 1, hour)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>
    </Panel>
  )

  function row(hour: number) {
    return (
      <Fragment key={hour}>
        <span className="flex items-center justify-end pr-1 whitespace-nowrap">{hourLabel(hour)}</span>
        {WEEKDAYS.map((d, i) => {
          const key = `${i + 1}-${hour}`
          const count = s!.countOf(i + 1, hour)
          return (
            <span
              key={d}
              data-cell={key}
              data-count={count}
              onPointerEnter={() => setActive(key)}
              onClick={() => setActive(key)}
              className={`h-7 rounded-sm ${active === key ? 'ring-2 ring-ink ring-offset-1' : ''}`}
              style={{ background: STEPS[step(count, s!.max)] }}
            />
          )
        })}
      </Fragment>
    )
  }
}
