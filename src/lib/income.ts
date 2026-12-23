// Admin income dashboard (#42). In LIVE mode the database works out every
// total (admin_income_summary); sample mode uses sampleIncome() below, which
// follows the same rules:
// - Expected this month: subscription payments that covered a due date in
//   this month, plus due dates in this month that are still unpaid.
// - Collected: everything gyms paid FitTap (subscriptions and setup fees),
//   by the Manila day it was paid. Card orders are not included.
// - Overdue: every billing cycle that started before today and is unpaid.
// - Lost gyms are left out of expected, overdue and "due soon".

import type { DateString, Gym, GymLoss, GymPayment, Uuid } from '../types'
import { addMonth, cycleMonths, cyclePrice } from './platform'
import { daysLeft } from './format'
import { dayOf } from './reports'

export interface IncomeDue {
  gym_id: Uuid
  gym_name: string
  due_date: DateString
  amount_centavos: number
}

export interface IncomeOverdue extends IncomeDue {
  days_late: number
  missed_cycles: number
}

export interface IncomeLost {
  gym_id: Uuid
  gym_name: string
  left_on: DateString
  reason: string
}

export interface IncomeSummary {
  today: DateString
  month: DateString // first day of this Manila month
  by_status: { active: number; trial: number; suspended: number; lost: number }
  expected_month_centavos: number
  collected_month_centavos: number
  overdue_centavos: number
  overdue_gyms: number
  lost_month: number
  months: { month: string; collected_centavos: number }[] // 'YYYY-MM', oldest first, 6
  due_soon: IncomeDue[]
  overdue: IncomeOverdue[]
  lost: IncomeLost[]
}

export const DUE_SOON_DAYS = 14

const monthOf = (day: DateString) => day.slice(0, 7)

// Unpaid cycles: the due date and every later cycle start before today.
export function missedCycles(gym: Gym, today: DateString): number {
  if (!gym.next_due_date || gym.next_due_date >= today) return 0
  let count = 0
  for (let k = 0; k <= 600; k++) {
    if (addMonth(gym.next_due_date, k * cycleMonths(gym)) >= today) break
    count++
  }
  return count
}

export function sampleIncome(gyms: Gym[], payments: GymPayment[], losses: GymLoss[], today: DateString): IncomeSummary {
  const lossOf = new Map(losses.map((l) => [l.gym_id, l]))
  const real = gyms.filter((g) => !g.is_test) // test gyms count nowhere
  const realIds = new Set(real.map((g) => g.gym_id))
  payments = payments.filter((p) => realIds.has(p.gym_id))
  gyms = real
  const kept = gyms.filter((g) => !lossOf.has(g.gym_id))
  const month = monthOf(today)
  const paidIn = (m: string) =>
    payments.filter((p) => monthOf(dayOf(p.paid_at)) === m).reduce((sum, p) => sum + p.amount_centavos, 0)
  const byName = (a: { gym_name: string }, b: { gym_name: string }) => a.gym_name.localeCompare(b.gym_name)

  const overdue: IncomeOverdue[] = kept
    .map((g) => ({ g, missed: missedCycles(g, today) }))
    .filter(({ missed }) => missed > 0)
    .map(({ g, missed }) => ({
      gym_id: g.gym_id,
      gym_name: g.gym_name,
      due_date: g.next_due_date!,
      amount_centavos: cyclePrice(g) * missed,
      days_late: -daysLeft(g.next_due_date!, today),
      missed_cycles: missed,
    }))
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || byName(a, b))

  const months = Array.from({ length: 6 }, (_, i) => {
    const m = monthOf(addMonth(`${month}-01`, i - 5))
    return { month: m, collected_centavos: paidIn(m) }
  })

  return {
    today,
    month: `${month}-01`,
    by_status: {
      active: kept.filter((g) => g.status === 'active').length,
      trial: kept.filter((g) => g.status === 'trial').length,
      suspended: kept.filter((g) => g.status === 'suspended').length,
      lost: losses.length,
    },
    expected_month_centavos:
      payments
        .filter((p) => p.kind === 'subscription' && p.covers_due_date && monthOf(p.covers_due_date) === month)
        .reduce((sum, p) => sum + p.amount_centavos, 0) +
      kept
        .filter((g) => g.next_due_date && monthOf(g.next_due_date) === month)
        .reduce((sum, g) => sum + cyclePrice(g), 0),
    collected_month_centavos: paidIn(month),
    overdue_centavos: overdue.reduce((sum, o) => sum + o.amount_centavos, 0),
    overdue_gyms: overdue.length,
    lost_month: losses.filter((l) => monthOf(l.left_on) === month).length,
    months,
    due_soon: kept
      .filter((g) => {
        if (!g.next_due_date) return false
        const left = daysLeft(g.next_due_date, today)
        return left >= 0 && left <= DUE_SOON_DAYS
      })
      .map((g) => ({
        gym_id: g.gym_id,
        gym_name: g.gym_name,
        due_date: g.next_due_date!,
        amount_centavos: cyclePrice(g),
      }))
      .sort((a, b) => a.due_date.localeCompare(b.due_date) || byName(a, b)),
    overdue,
    lost: losses
      .map((l) => ({
        gym_id: l.gym_id,
        gym_name: gyms.find((g) => g.gym_id === l.gym_id)?.gym_name ?? 'Gym',
        left_on: l.left_on,
        reason: l.reason,
      }))
      .sort((a, b) => b.left_on.localeCompare(a.left_on) || byName(a, b)),
  }
}

// "Dec 2026" for a 'YYYY-MM' month.
export function monthLabel(month: string, style: 'short' | 'long' = 'short'): string {
  const [y, m] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: style,
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, 1)))
}
