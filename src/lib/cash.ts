// Daily cash closing (#41): the report's shape (as cash_day_report() in the
// database returns it) and the same calculation for sample data.

import type { DateString, Member, Membership, Payment, PaymentMethod, Timestamp, Uuid, WalkIn } from '../types'
import { todayInManila } from './format'

export type CashKind = 'new' | 'renewal' | 'walk_in'

export const CASH_KIND_LABEL: Record<CashKind, string> = {
  new: 'New members',
  renewal: 'Renewals',
  walk_in: 'Walk-ins',
}

export interface CashItem {
  at: Timestamp
  kind: CashKind
  name: string
  method: PaymentMethod
  amount_centavos: number
  reference: string | null
  recorded_by: string // display name
  after_closing: boolean // added after the day was closed
  has_proof: boolean // a picture of the receipt is saved
  proof_deleted: boolean // the picture was deleted (after 90 days)
  proof_path: string | null // only for the gym's owner (to open the picture)
}

export interface CashClosingInfo {
  expected_cash_centavos: number
  counted_cash_centavos: number
  difference_centavos: number // counted minus expected: below 0 = short
  note: string
  closed_by: string
  closed_at: Timestamp
}

export interface CashDayReport {
  day: DateString
  full_view: boolean // false = staff: only their own payments today
  items: CashItem[]
  by_method: Partial<Record<PaymentMethod, number>>
  by_kind: Partial<Record<CashKind, number>>
  by_staff: { name: string; total: number; count: number }[]
  total_centavos: number
  expected_cash_centavos: number // everyone's cash that day (the whole drawer)
  closing: CashClosingInfo | null
}

// A saved closing (table cash_closing). Sample data keeps them in the store.
export interface CashClosing {
  closing_id: Uuid
  gym_id: Uuid
  day: DateString
  expected_cash_centavos: number
  counted_cash_centavos: number
  note: string
  closed_by: Uuid | null
  closed_at: Timestamp
}

// The count typed by the user: "1,234.50" -> 123450 centavos. Zero is fine.
export function parseCount(text: string): number | null {
  const clean = text.replace(/[₱,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  const centavos = Math.round(Number(clean) * 100)
  return centavos <= 100_000_000 ? centavos : null
}

const dayOfTime = (at: string) => todayInManila(new Date(at))

// SAMPLE DATA ONLY: the same report the database makes.
export function sampleCashReport(input: {
  day: DateString
  full: boolean
  userId: string
  payments: Payment[]
  memberships: Membership[]
  members: Member[]
  walkIns: WalkIn[]
  closing: CashClosing | null
  nameOf: (userId: string | null) => string
  owner: boolean // the gym's own owner: gets the picture paths
}): CashDayReport {
  const { day, full, userId, closing } = input
  const firstOf = new Map<string, string>() // member_id -> first membership_id
  for (const ms of [...input.memberships].sort((a, b) => a.start_date.localeCompare(b.start_date))) {
    if (!firstOf.has(ms.member_id)) firstOf.set(ms.member_id, ms.membership_id)
  }
  const after = (at: string) => !!closing && at > closing.closed_at
  const proof = (row: { proof_path?: string | null; proof_deleted_at?: string | null }) => ({
    has_proof: !!row.proof_path,
    proof_deleted: !row.proof_path && !!row.proof_deleted_at,
    proof_path: input.owner ? (row.proof_path ?? null) : null,
  })
  const items: CashItem[] = []
  for (const p of input.payments) {
    if (dayOfTime(p.paid_at) !== day || (!full && p.recorded_by !== userId)) continue
    const ms = input.memberships.find((m) => m.membership_id === p.membership_id)
    const member = input.members.find((m) => m.member_id === ms?.member_id)
    items.push({
      at: p.paid_at,
      kind: ms && firstOf.get(ms.member_id) === ms.membership_id ? 'new' : 'renewal',
      name: member?.full_name ?? 'Member',
      method: p.method,
      amount_centavos: p.amount_centavos,
      reference: p.reference_no,
      recorded_by: input.nameOf(p.recorded_by),
      after_closing: after(p.paid_at),
      ...proof(p),
    })
  }
  for (const w of input.walkIns) {
    if (dayOfTime(w.visited_at) !== day || (!full && w.recorded_by !== userId)) continue
    items.push({
      at: w.visited_at,
      kind: 'walk_in',
      name: w.guest_name?.trim() || 'Walk-in guest',
      method: w.method,
      amount_centavos: w.amount_centavos,
      reference: w.reference_no,
      recorded_by: input.nameOf(w.recorded_by),
      after_closing: after(w.visited_at),
      ...proof(w),
    })
  }
  items.sort((a, b) => a.at.localeCompare(b.at))

  const sum = (rows: { amount_centavos: number }[]) => rows.reduce((t, r) => t + r.amount_centavos, 0)
  const by_method: CashDayReport['by_method'] = {}
  const by_kind: CashDayReport['by_kind'] = {}
  const staff = new Map<string, { name: string; total: number; count: number }>()
  for (const i of items) {
    by_method[i.method] = (by_method[i.method] ?? 0) + i.amount_centavos
    by_kind[i.kind] = (by_kind[i.kind] ?? 0) + i.amount_centavos
    const row = staff.get(i.recorded_by) ?? { name: i.recorded_by, total: 0, count: 0 }
    row.total += i.amount_centavos
    row.count += 1
    staff.set(i.recorded_by, row)
  }
  const expected =
    sum(input.payments.filter((p) => p.method === 'cash' && dayOfTime(p.paid_at) === day)) +
    sum(input.walkIns.filter((w) => w.method === 'cash' && dayOfTime(w.visited_at) === day))

  return {
    day,
    full_view: full,
    items,
    by_method,
    by_kind,
    by_staff: [...staff.values()].sort((a, b) => b.total - a.total),
    total_centavos: sum(items),
    expected_cash_centavos: expected,
    closing: closing && {
      expected_cash_centavos: closing.expected_cash_centavos,
      counted_cash_centavos: closing.counted_cash_centavos,
      difference_centavos: closing.counted_cash_centavos - closing.expected_cash_centavos,
      note: closing.note,
      closed_by: input.nameOf(closing.closed_by),
      closed_at: closing.closed_at,
    },
  }
}
