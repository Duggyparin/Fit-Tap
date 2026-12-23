import type { Payment, PaymentMethod } from '../types'
import { OWNER_ID, STAFF_ID } from './appUsers'
import { mockId } from './helpers'
import { memberships } from './memberships'
import { plans } from './plans'
import { sampleReceipt } from './receipts'

// One payment per membership, for the plan's full price, paid on the start
// date. The method rotates so the reports show a mix. Some GCash/Maya
// payments have a receipt picture: picture and number, or picture only.
// Pictures older than 90 days are deleted (as the daily job does).
const methods: PaymentMethod[] = ['cash', 'gcash', 'cash', 'maya']

const NINETY_DAYS = 90 * 24 * 3600_000

export const payments: Payment[] = memberships.map((m, i) => {
  const plan = plans.find((p) => p.plan_id === m.plan_id)!
  const method = methods[i % methods.length]
  const reference = `REF${String(784512 + i * 137)}`
  const paidAt = `${m.start_date}T02:30:00.000Z`
  const withPicture = method !== 'cash' && i % 3 !== 0
  const old = Date.now() - Date.parse(paidAt) > NINETY_DAYS
  const picture = withPicture && !old
    ? sampleReceipt({ amountCentavos: plan.price_centavos, method, reference, at: paidAt })
    : null
  return {
    payment_id: mockId(400 + i),
    membership_id: m.membership_id,
    amount_centavos: plan.price_centavos,
    method,
    // Picture only (no number) on every other payment with a picture.
    reference_no: method === 'cash' || (withPicture && !old && i % 2 === 0) ? null : reference,
    proof_path: picture,
    proof_deleted_at: withPicture && old ? new Date(Date.parse(paidAt) + NINETY_DAYS).toISOString() : null,
    paid_at: paidAt,
    recorded_by: i % 2 === 0 ? OWNER_ID : STAFF_ID,
  }
})
