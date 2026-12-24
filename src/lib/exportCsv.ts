// CSV export (#23). The database builds the rows (export_gym_data) and logs
// every export; this file turns them into spreadsheet columns. Never in a
// file: photos, chip UIDs (only the printed card number), anonymized members.

import type { CheckinResult, CheckinSource, MemberStatus, PaymentMethod, Timestamp } from '../types'
import { CHECKIN_STATUS, SOURCE_LABEL } from './status'
import { formatTime } from './format'
import { METHOD_LABEL } from './payments'
import { dayOf } from './reports'

export type ExportKind = 'payments' | 'checkins' | 'members'

export interface PaymentExportRow {
  at: Timestamp
  type: 'membership' | 'walk_in'
  name: string
  member_number: number | null
  plan: string
  amount_centavos: number
  method: PaymentMethod
  reference: string | null
  recorded_by: string | null
  picture?: 'yes' | 'no' // a receipt picture is saved (never the picture itself)
}

export interface CheckinExportRow {
  at: Timestamp
  name: string
  member_number: number | null
  result: CheckinResult
  source: CheckinSource
  scanner: string
  card_number: string
}

export type MemberAccess = 'allowed' | 'expired' | 'frozen'

export interface MemberExportRow {
  member_number: number
  name: string
  phone: string
  email: string
  status: MemberStatus
  access: MemberAccess
  plan: string
  start_date: string | null
  end_date: string | null
  card_number: string
  registered: string
  text_ok: boolean
}

export interface ExportResult {
  kind: ExportKind
  rows: PaymentExportRow[] | CheckinExportRow[] | MemberExportRow[]
}

export const EXPORT_LABEL: Record<ExportKind, string> = {
  payments: 'Payments',
  checkins: 'Check-ins',
  members: 'Members',
}

// What each file holds, for the confirm step.
export const EXPORT_CONTENTS: Record<ExportKind, string> = {
  payments: 'date, time, member or guest name, member number, plan, amount, method, reference, recorded by',
  checkins: 'date, time, member name, member number, result, source, scanner, printed card number',
  members:
    'member number, name, mobile number, email, status, access, plan, start and end date, printed card number, registered date, text reminders yes/no',
}

export const MAX_EXPORT_DAYS = 366

const ACCESS_LABEL: Record<MemberAccess, string> = {
  allowed: 'Can enter',
  expired: 'Expired',
  frozen: 'Frozen',
}

const num = (n: number | null) => (n === null || n === undefined ? '' : String(n))

export function exportTable(result: ExportResult): string[][] {
  if (result.kind === 'payments') {
    return [
      ['Date', 'Time', 'Type', 'Name', 'Member #', 'Plan', 'Amount (PHP)', 'Method', 'Reference', 'Recorded by', 'Picture'],
      ...(result.rows as PaymentExportRow[]).map((r) => [
        dayOf(r.at),
        formatTime(r.at),
        r.type === 'membership' ? 'Membership' : 'Walk-in',
        r.name || (r.type === 'walk_in' ? 'Walk-in guest' : ''),
        num(r.member_number),
        r.plan,
        (r.amount_centavos / 100).toFixed(2),
        METHOD_LABEL[r.method],
        r.reference ?? '',
        r.recorded_by ?? '',
        r.picture ?? 'no',
      ]),
    ]
  }
  if (result.kind === 'checkins') {
    return [
      ['Date', 'Time', 'Member', 'Member #', 'Result', 'Source', 'Scanner', 'Card number'],
      ...(result.rows as CheckinExportRow[]).map((r) => [
        dayOf(r.at),
        formatTime(r.at),
        r.name || 'Unknown card',
        num(r.member_number),
        CHECKIN_STATUS[r.result]?.label ?? r.result,
        SOURCE_LABEL[r.source] ?? r.source,
        r.scanner,
        r.card_number,
      ]),
    ]
  }
  return [
    [
      'Member #',
      'Name',
      'Mobile',
      'Email',
      'Status',
      'Access today',
      'Plan',
      'Start date',
      'End date',
      'Card number',
      'Registered',
      'Text reminders',
    ],
    ...(result.rows as MemberExportRow[]).map((r) => [
      String(r.member_number),
      r.name,
      r.phone,
      r.email,
      r.status === 'archived' ? 'Archived' : 'Active',
      ACCESS_LABEL[r.access] ?? r.access,
      r.plan,
      r.start_date ?? '',
      r.end_date ?? '',
      r.card_number,
      r.registered,
      r.text_ok ? 'Yes' : 'No',
    ]),
  ]
}

export function exportFileName(kind: ExportKind, from: string, to: string): string {
  return kind === 'members' ? `fittap-members-${to}.csv` : `fittap-${kind}-${from}_to_${to}.csv`
}
