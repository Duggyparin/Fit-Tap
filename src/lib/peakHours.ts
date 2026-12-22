// Peak hours (Reports): allowed check-ins per Manila weekday and hour over
// the last 30 or 90 days. LIVE: the database counts (peak_hours); sample
// mode counts the same way here. Only counts, never names.

import type { Checkin, DateString } from '../types'
import { addDays } from './format'
import { dayOf, hourLabel, hourOf } from './reports'

export type PeakDays = 30 | 90

export interface PeakCell {
  weekday: number // 1 = Monday ... 7 = Sunday
  hour: number // 0-23
  count: number
}

export interface PeakHours {
  days: PeakDays
  from: DateString
  to: DateString
  cells: PeakCell[] // only cells with check-ins
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const WEEKDAY_NAMES = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']

// 1 = Monday for a Manila date.
export function isoWeekday(day: DateString): number {
  return ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
}

export function samplePeakHours(checkins: Checkin[], days: PeakDays, today: DateString): PeakHours {
  const from = addDays(today, -(days - 1))
  const counts = new Map<string, PeakCell>()
  for (const c of checkins) {
    if (c.result !== 'allowed') continue
    const day = dayOf(c.scanned_at)
    if (day < from || day > today) continue
    const weekday = isoWeekday(day)
    const hour = hourOf(c.scanned_at)
    const key = `${weekday}-${hour}`
    const cell = counts.get(key) ?? { weekday, hour, count: 0 }
    cell.count++
    counts.set(key, cell)
  }
  const cells = [...counts.values()].sort((a, b) => a.weekday - b.weekday || a.hour - b.hour)
  return { days, from, to: today, cells }
}

export interface PeakSummary {
  hours: number[] // rows to show: 5 AM-10 PM, wider if there are check-ins outside
  max: number
  total: number
  busiest: PeakCell | null
  quietestHour: { hour: number; count: number } | null // all days together, within opening hours
  countOf: (weekday: number, hour: number) => number
}

export function summarizePeak(peak: PeakHours): PeakSummary {
  const map = new Map(peak.cells.map((c) => [`${c.weekday}-${c.hour}`, c.count]))
  const used = peak.cells.map((c) => c.hour)
  const first = Math.min(5, ...used)
  const last = Math.max(22, ...used)
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const busiest = peak.cells.reduce<PeakCell | null>((best, c) => (!best || c.count > best.count ? c : best), null)
  // Opening hours = from the first to the last hour with any check-in.
  const byHour = hours.map((hour) => ({
    hour,
    count: peak.cells.filter((c) => c.hour === hour).reduce((s, c) => s + c.count, 0),
  }))
  const open = byHour.filter((h) => h.hour >= Math.min(...used) && h.hour <= Math.max(...used))
  const quietestHour = open.length > 1 ? open.reduce((q, h) => (h.count < q.count ? h : q)) : null
  return {
    hours,
    max: Math.max(1, ...peak.cells.map((c) => c.count)),
    total: peak.cells.reduce((s, c) => s + c.count, 0),
    busiest,
    quietestHour,
    countOf: (weekday, hour) => map.get(`${weekday}-${hour}`) ?? 0,
  }
}

// "6 PM-7 PM"
export function hourSpan(hour: number): string {
  return `${hourLabel(hour)}-${hourLabel((hour + 1) % 24)}`
}
