import type { BillingCycle } from '../types'
import { addDays, todayInManila } from './format'
import { DEFAULT_FREE_DAYS } from './platform'

export interface Billing {
  cycle: BillingCycle
  discount: string // percent, only used for annual prepay
}

export function discountError({ cycle, discount }: Billing): string | null {
  if (cycle !== 'annual') return null
  return /^\d{1,2}$/.test(discount.trim()) && Number(discount) <= 50
    ? null
    : 'Enter a whole number from 0 to 50.'
}

// "Free until" for a new gym: today + 30 days by default; empty = no end date.
export function defaultFreeUntil(today: string = todayInManila()): string {
  return addDays(today, DEFAULT_FREE_DAYS)
}

export function freeUntilError(value: string, today: string = todayInManila()): string | null {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Choose a date.'
  if (value < today) return 'Choose today or a later day.'
  if (value > addDays(today, 365)) return 'At most one year from today.'
  return null
}
