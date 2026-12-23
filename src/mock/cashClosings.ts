import type { CashClosing } from '../lib/cash'
import { todayInManila } from '../lib/format'
import { STAFF_ID } from './appUsers'
import { GYM_ID } from './gym'
import { daysFromToday, mockId, pesos } from './helpers'
import { pastWalkIns } from './history'
import { payments } from './payments'

// Yesterday's closing (#41): staff counted the drawer 50 pesos short.
const yesterday = daysFromToday(-1)
const onYesterday = (at: string) => todayInManila(new Date(at)) === yesterday
const expected =
  payments.filter((p) => p.method === 'cash' && onYesterday(p.paid_at)).reduce((t, p) => t + p.amount_centavos, 0) +
  pastWalkIns.filter((w) => w.method === 'cash' && onYesterday(w.visited_at)).reduce((t, w) => t + w.amount_centavos, 0)

export const cashClosings: CashClosing[] = [
  {
    closing_id: mockId(951),
    gym_id: GYM_ID,
    day: yesterday,
    expected_cash_centavos: expected,
    counted_cash_centavos: Math.max(0, expected - pesos(50)),
    note: 'Sample closing',
    closed_by: STAFF_ID,
    closed_at: `${yesterday}T13:30:00.000Z`, // 9:30 PM in Manila
  },
]
