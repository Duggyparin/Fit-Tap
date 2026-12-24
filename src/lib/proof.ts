// Receipt pictures of member payments (GCash/Maya): how a payment row is
// shown by ProofButton.

import type { PaymentMethod } from '../types'
import { formatDate, formatPeso, formatTime } from './format'
import { METHOD_LABEL } from './payments'

// The receipt picture of one GCash/Maya payment, as the screen should show it.
export interface ProofInfo {
  method: PaymentMethod
  hasProof: boolean
  proofDeleted: boolean // deleted after 90 days (or with the member's data)
  proofPath: string | null // only given to the owner
}

export function proofOf(row: {
  method: PaymentMethod
  proof_path?: string | null
  proof_deleted_at?: string | null
}): ProofInfo {
  return {
    method: row.method,
    hasProof: !!row.proof_path,
    proofDeleted: !row.proof_path && !!row.proof_deleted_at,
    proofPath: row.proof_path ?? null,
  }
}

// The details under the big picture.
export function receiptLines(p: {
  amountCentavos: number
  method: PaymentMethod
  at: string
  recordedBy: string
}): string[] {
  return [
    `${formatPeso(p.amountCentavos)} · ${METHOD_LABEL[p.method]}`,
    `${formatDate(p.at)} · ${formatTime(p.at)}`,
    `Recorded by ${p.recordedBy}`,
  ]
}
