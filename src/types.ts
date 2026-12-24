// Types for the website, based on the FULL ERD in the project plan (v1.3).
// The database is supabase/migrations/20261126000000_fittap_schema.sql;
// open items are listed in docs/schema-todo.md.
//
// Conventions:
// - IDs are UUID strings.
// - Money is an integer number of centavos (₱1,500 = 150000).
// - Dates without a time ("2026-11-26") are strings in YYYY-MM-DD form.
// - Timestamps are ISO strings ("2026-11-26T07:42:00.000Z").

export type Uuid = string
export type DateString = string // YYYY-MM-DD, a calendar day in Asia/Manila
export type Timestamp = string // ISO 8601

// ---------- Status and option values ----------

export type GymStatus = 'trial' | 'active' | 'suspended'
export type UserRole = 'owner' | 'staff' | 'platform_admin'
export type ScannerStatus = 'active' | 'disabled' // disabled = revoked
export type HardwareStatus = 'in_stock' | 'at_gym' | 'in_repair'
export type MemberStatus = 'active' | 'archived'
export type CardStatus = 'stock' | 'active' | 'lost' | 'disabled'

// 'expired' is not stored: a membership is expired when end_date < today
// in Manila. See membershipState() in src/lib/membership.ts.
export type MembershipStatus = 'active' | 'frozen' | 'cancelled'

export type PaymentMethod = 'cash' | 'gcash' | 'maya' | 'other'

// What happened on a check-in.
// 'repeat': refused as a repeat tap in Block mode (#40).
export type CheckinResult = 'allowed' | 'expired' | 'frozen' | 'unknown' | 'disabled' | 'repeat'

// Card sharing protection (#40): what a second tap soon after a check-in does.
export type RepeatTapMode = 'off' | 'flag' | 'block'
// online/offline = tapped on a scanner; manual = checked in by staff.
export type CheckinSource = 'online' | 'offline' | 'manual'

export type LinkRequestStatus = 'pending' | 'done' | 'expired' | 'cancelled'
// What the check-in function answers in link mode. 'blocked' = the card was
// marked lost or disabled; it is never turned back on.
export type LinkResult = 'linked' | 'already_linked' | 'other_gym' | 'blocked'

// A card order's life: requested -> quoted -> payment_sent -> paid ->
// printing -> shipped -> received, or cancelled before payment.
// 'ordered' is used by orders made before the owner could order.
export type CardBatchStatus =
  | 'requested'
  | 'quoted'
  | 'payment_sent'
  | 'paid'
  | 'ordered'
  | 'printing'
  | 'shipped'
  | 'received'
  | 'cancelled'

// Everything the platform admin can do; each one is written to the audit log.
export type AuditAction =
  | 'gym_added'
  | 'owner_invited'
  | 'invite_resent'
  | 'payment_recorded'
  | 'gym_suspended'
  | 'gym_reactivated'
  | 'gym_marked_lost'
  | 'data_exported'
  | 'gym_lost_undone'
  | 'gym_marked_test'
  | 'gym_test_undone'
  | 'view_as_started'
  | 'scanner_registered'
  | 'token_rotated'
  | 'scanner_revoked'
  | 'scanner_moved'
  | 'default_scanner_set'
  | 'batch_registered'
  | 'batch_status_changed'
  | 'billing_changed'
  | 'fees_changed'
  | 'access_approved'
  | 'access_rejected'
  | 'payment_details_changed'
  | 'platform_qr_changed'
  | 'contact_details_changed'
  | 'ticket_status_changed'
  | 'spare_scanner_sent'
  | 'notify_email_changed'
  | 'access_notice_sent'
  // Billing between FitTap and the gyms (migration 20261227000000)
  | 'grace_used'
  | 'grace_given_back'
  | 'gym_paused'
  | 'more_time_given'
  | 'free_until_set'
  | 'receipt_confirmed'
  | 'receipt_rejected'
  | 'auto_pause_changed'
  | 'email_owners_changed'
  | 'owner_test_email'

export type BillingCycle = 'monthly' | 'annual'
export type GymPaymentKind = 'subscription' | 'setup'

// What a gym's owner or staff did (separate from the platform admin's log).
export type GymAuditAction =
  | 'qr_added'
  | 'qr_changed'
  | 'qr_removed'
  | 'member_anonymized'
  | 'membership_frozen'
  | 'membership_unfrozen'
  | 'staff_invited'
  | 'staff_invite_cancelled'
  | 'staff_joined'
  | 'staff_disabled'
  | 'staff_enabled'
  | 'cards_requested'
  | 'card_order_cancelled'
  | 'card_payment_sent'
  | 'cards_received'
  | 'wifi_networks_changed'
  | 'wifi_local_forgotten'
  | 'ticket_created'
  | 'ticket_closed'
  | 'repeat_tap_allowed'
  | 'repeat_tap_settings'
  | 'text_consent_on'
  | 'text_consent_off'
  | 'text_template_changed'
  | 'cash_closed'
  | 'data_exported'
  | 'walk_in_price_changed'
  | 'fittap_receipt_sent'

// ---------- Tables ----------

export interface Gym {
  gym_id: Uuid
  gym_name: string
  slug: string
  logo_url: string | null
  brand_color: string | null
  timezone: string
  status: GymStatus
  created_at: Timestamp
  city: string
  // Subscription to FitTap (what the gym pays the platform).
  monthly_fee_centavos: number
  next_due_date: DateString | null // null while on trial
  billing_cycle: BillingCycle
  annual_discount_percent: number // used when billing_cycle is 'annual'
  setup_fee_centavos: number // one-time
  setup_fee_paid_at: Timestamp | null
  wifi_version?: number // goes up on every change of the scanner Wi-Fi list (#35)
  // Card sharing protection (#40). Optional: missing until the migration is live.
  repeat_tap_mode?: RepeatTapMode
  repeat_tap_minutes?: number
  // Text reminders (#14): null = the default text.
  text_template?: string | null
  // Test or demo gym: counts nowhere (income, counts, alerts, notices).
  // Optional: missing until migration 20261223070000 is live.
  is_test?: boolean
  // Billing (migration 20261227000000). Optional: missing until it is live.
  trial_ends_on?: DateString | null // "Free until": the first due date of a trial gym
  grace_used_for?: DateString | null // the due date the one grace week was used for
  stop_override?: DateString | null // "Give more time": a later stop date ...
  stop_override_for?: DateString | null // ... for this due date only
  billing_day?: number | null // the due date's day of the month
  paused_on?: DateString | null // first day of the current pause
  paused_days_owed?: number // paused days added to the next due date
  stop_date?: DateString | null // = gym_stop_date() in the database
}

// A receipt the owner sent for FitTap's fee (owner and admin only).
export interface GymReceipt {
  receipt_id: Uuid
  gym_id: Uuid
  due_date: DateString | null
  amount_centavos: number
  method: 'gcash' | 'maya'
  reference_no: string | null
  proof_path: string | null // fittap-receipts bucket (sample: a picture)
  status: 'pending' | 'confirmed' | 'rejected'
  sent_by: Uuid | null
  sent_at: Timestamp
  sent_on: DateString
  decided_by: Uuid | null
  decided_at: Timestamp | null
  reject_reason: string | null
  gym_payment_id: Uuid | null
}

// Numbers per gym from the database function gym_stats() (light loading).
export interface GymStat {
  gym_id: Uuid
  member_count: number
  active_members: number
  checkins_today: number // unique members allowed in today (Manila)
  last_checkin_at: Timestamp | null
  has_allowed: boolean // at least one allowed check-in ever
}

export interface GymPayment {
  gym_payment_id: Uuid
  gym_id: Uuid
  kind: GymPaymentKind
  amount_centavos: number
  method: PaymentMethod
  reference_no: string | null
  paid_at: Timestamp
  covers_due_date: DateString | null // the due date this payment settled
  recorded_by: Uuid
}

export interface AuditEntry {
  audit_id: Uuid
  actor_user_id: Uuid
  action: AuditAction
  gym_id: Uuid | null
  detail: string // never contains secrets or tokens
  created_at: Timestamp
}

export interface GymAuditEntry {
  gym_audit_id: Uuid
  gym_id: Uuid
  actor_user_id: Uuid | null // null = done automatically by the system
  action: GymAuditAction
  detail: string // never contains a removed member's personal details
  created_at: Timestamp
}

// Someone who signed in with Google and waits for the platform admin.
export type AccessStatus = 'pending' | 'approved' | 'rejected'

export interface AccessRequest {
  user_id: Uuid
  email: string
  display_name: string // from the Google account; may be empty
  status: AccessStatus
  requested_at: Timestamp
  decided_at: Timestamp | null
  decided_by: Uuid | null
}

// A message for one login, shown under the bell. ("AppNotification" because
// the browser already has a "Notification".)
export interface AppNotification {
  notification_id: Uuid
  user_id: Uuid
  kind: string // e.g. access_request, access_approved, memberships_expiring
  title: string
  body: string
  link: string | null // a page in the website
  created_at: Timestamp
  read_at: Timestamp | null
}

// A renewal reminder sent from a staff member's phone (recorded, so it is
// not sent twice).
export interface RenewalReminder {
  reminder_id: Uuid
  gym_id: Uuid
  member_id: Uuid
  membership_end: DateString | null
  sent_by: Uuid | null
  sent_at: Timestamp
}

// "Access ending soon": sent by the platform admin to a gym's owners, at most
// once per gym per Manila day. The owner's dashboard banner reads it.
// A gym that stopped using FitTap (#42). Admin only: owners never see it.
export interface GymLoss {
  gym_id: Uuid
  left_on: DateString
  reason: string
  marked_by: Uuid | null
  marked_at: Timestamp
}

export interface GymAccessNotice {
  notice_id: Uuid
  gym_id: Uuid
  end_date: DateString // the gym's next_due_date when it was sent
  days_left: number // on the day it was sent (negative: already ended)
  title: string
  body: string
  sent_day: DateString
  sent_by: Uuid | null
  sent_at: Timestamp
}

// A staff member the owner added. They get their account the first time
// they sign in with Google using this email.
export interface StaffInvite {
  invite_id: Uuid
  gym_id: Uuid
  email: string // lowercase
  display_name: string
  invited_by: Uuid | null
  created_at: Timestamp
  used_at: Timestamp | null
}

export interface AppUser {
  user_id: Uuid
  gym_id: Uuid | null // null only for the platform admin
  role: UserRole
  display_name: string
  email: string
  is_active: boolean
  invited_at: Timestamp | null
  accepted_at: Timestamp | null // null = invite not accepted yet
}

export interface Scanner {
  scanner_id: Uuid
  gym_id: Uuid | null // null = in stock, not assigned to a gym
  scanner_name: string
  // token_hash is server-only and never sent to the website.
  firmware_version: string | null
  last_seen_at: Timestamp | null
  status: ScannerStatus
  hardware_status: HardwareStatus
  is_default: boolean // the scanner the Link card page uses automatically
  // Wi-Fi status reported by firmware 1.5.0+ (#34-#36); missing on older scanners.
  wifi_version_applied?: number | null // the gym's network list version it has
  wifi_ssid?: string | null // the network it is on
  wifi_rssi?: number | null // signal, dBm (-50 strong, -80 weak)
  local_ssid?: string | null // network typed on the scanner in setup mode
  forget_local?: boolean // the owner asked it to forget local_ssid
  heap_min?: number | null // lowest free memory since start, bytes
  uptime_s?: number | null
}

// ---------- Support (#37 chat, #38 tickets) ----------

export type TicketCategory =
  | 'scanner_not_working'
  | 'scanner_offline'
  | 'card_linking'
  | 'website'
  | 'billing'
  | 'other'
export type TicketSeverity = 'critical' | 'high' | 'medium' | 'low'
export type TicketStatus = 'open' | 'in_progress' | 'waiting_owner' | 'resolved' | 'closed'

// What FitTap knew about the scanner when the ticket was made.
export interface ScannerSnapshot {
  scanner_name: string
  online: boolean
  last_seen_at: Timestamp | null
  offline_minutes: number | null
  firmware_version: string | null
  wifi_ssid: string | null
  wifi_rssi: number | null
}

export interface SupportTicket {
  ticket_id: Uuid
  ticket_number: number // per gym: #1, #2, ...
  gym_id: Uuid
  created_by: Uuid | null // null = made automatically (scanner offline)
  category: TicketCategory
  severity: TicketSeverity
  title: string
  description: string
  status: TicketStatus
  scanner_id: Uuid | null
  scanner_snapshot: ScannerSnapshot | null
  attachment_paths: string[]
  attachment_urls?: string[] // signed links (LIVE) or the pictures (sample)
  spare_sent_at: Timestamp | null
  back_online_at: Timestamp | null // automatic tickets: when the scanner returned
  created_at: Timestamp
  updated_at: Timestamp
  closed_at: Timestamp | null
}

export type TicketEventKind = 'created' | 'comment' | 'status' | 'severity' | 'spare_sent' | 'back_online'

export interface TicketEvent {
  event_id: Uuid
  ticket_id: Uuid
  gym_id: Uuid
  actor_id: Uuid | null // null = FitTap (automatic)
  actor_role: 'gym' | 'admin' | 'system'
  kind: TicketEventKind
  from_value: string | null
  to_value: string | null
  body: string
  attachment_paths: string[]
  attachment_urls?: string[]
  created_at: Timestamp
}

// The support chat (#37): one conversation per gym.
export interface SupportConversation {
  gym_id: Uuid
  last_message_at: Timestamp
  last_message_preview: string
  gym_read_at: Timestamp | null // read up to here by the gym (owner or staff)
  admin_read_at: Timestamp | null
}

export interface SupportMessage {
  message_id: Uuid
  gym_id: Uuid
  sender_id: Uuid | null
  sender_role: 'gym' | 'admin'
  body: string
  attachment_paths: string[]
  attachment_urls?: string[]
  created_at: Timestamp
}

// Emails to the platform admin (#39): the queue and log. Admin only.
export interface EmailLogRow {
  email_id: number
  kind:
    | 'ticket_new'
    | 'ticket_owner_update'
    | 'chat_digest'
    | 'cap_notice'
    | 'test'
    | 'owner_test'
    | 'bill_reminder'
    | 'bill_late'
    | 'bill_paused'
    | 'bill_confirmed'
    | 'bill_rejected'
    | 'bill_receipt'
    | 'bill_stops_tomorrow'
    | 'bill_gym_paused'
  audience?: 'admin' | 'owner'
  gym_id: Uuid | null
  message_count: number
  subject: string
  body_text: string
  link: string
  send_after: Timestamp
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped'
  attempts: number
  last_error: string | null
  created_at: Timestamp
  sent_at: Timestamp | null
}

// Where those emails go. Only the platform admin can read it.
export interface NotifySetting {
  notify_email: string // empty = no emails
  notify_paused: boolean
  auto_pause?: boolean // "Pause automatically" (missing until 20261227000000)
  email_owners?: boolean // "Email owners"
}

// One of up to 3 Wi-Fi networks a gym's scanners try, in order (#35). The
// password is never sent to the website; has_password says whether one is saved.
export interface GymWifiNetwork {
  network_id: Uuid
  gym_id: Uuid
  position: number // 1 = tried first
  ssid: string
  has_password: boolean
  updated_at: Timestamp
}

export interface Member {
  member_id: Uuid
  gym_id: Uuid
  full_name: string
  phone: string
  email: string | null
  photo_url: string | null // required for new members; null only in old/mock data
  consent_at: Timestamp
  consent_version: string | null // the privacy notice version they accepted
  anonymized_at: Timestamp | null // personal details removed
  text_consent_at?: Timestamp | null // agreed to text reminders (#14); null = no
  status: MemberStatus
  created_at: Timestamp
}

export interface NfcCard {
  card_id: Uuid
  gym_id: Uuid
  member_id: Uuid | null // null = in stock, not linked
  batch_id: Uuid | null // null = plain card bought by the gym
  card_uid: string // factory ID read by the scanner, e.g. "04A1B2C3D4E5F6"
  card_number: string | null // short number printed on branded cards
  status: CardStatus
  assigned_at: Timestamp | null
}

export interface LinkRequest {
  request_id: Uuid
  gym_id: Uuid
  scanner_id: Uuid
  member_id: Uuid
  requested_by: Uuid
  status: LinkRequestStatus
  card_uid: string | null // filled in when a card is tapped
  // What happened to the tapped card, saved by the scanner tap so the
  // website can show "already linked", "other gym" or "blocked".
  result: LinkResult | null
  expires_at: Timestamp
}

export interface CardBatch {
  batch_id: Uuid
  gym_id: Uuid
  quantity: number
  chip_type: string
  design_url: string | null
  price_centavos: number // 0 until FitTap sends a quote
  status: CardBatchStatus
  ordered_at: Timestamp
  kind: 'plain' | 'branded'
  notes: string
  logo_path: string | null // file in the card-designs bucket
  logo_url?: string | null // signed link to show it (LIVE)
  requested_by: Uuid | null
  quote_note: string
  payment_method: PaymentMethod | null
  payment_reference: string | null
  payment_sent_at: Timestamp | null
  payment_proof_path: string | null // receipt picture in the payment-proofs bucket
  proof_url?: string | null // signed link to show it (LIVE), or the picture (sample)
}

// Where gyms pay FitTap (set by the platform admin). Empty number = that
// wallet is not offered.
export interface PlatformPaymentDetails {
  gcash_name: string
  gcash_number: string
  maya_name: string
  maya_number: string
}

// How gyms reach FitTap (set by the platform admin). Empty = not shown.
export interface PlatformContact {
  contact_phone: string
  contact_email: string
  facebook_url: string
  instagram_url: string
  tiktok_url: string
}

// FitTap's own GCash/Maya QR pictures (signed links; null = not added).
// Only owners and the admin can open them.
export interface PlatformQrCodes {
  qr_gcash_url?: string | null
  qr_maya_url?: string | null
}

export type PlatformSettings = PlatformPaymentDetails & PlatformContact & PlatformQrCodes

// One step in a card order's timeline.
export interface CardBatchEvent {
  event_id: Uuid
  batch_id: Uuid
  gym_id: Uuid
  status: CardBatchStatus
  note: string
  actor: Uuid | null
  created_at: Timestamp
}

export interface Plan {
  plan_id: Uuid
  gym_id: Uuid
  plan_name: string
  duration_days: number
  price_centavos: number
  is_active: boolean // retired plans stay for history
}

export interface Membership {
  membership_id: Uuid
  gym_id: Uuid
  member_id: Uuid
  plan_id: Uuid
  start_date: DateString
  end_date: DateString // the source of truth for access
  status: MembershipStatus
  frozen_on?: DateString | null // set while frozen (#15)
  frozen_reason?: string | null
  created_by: Uuid
}

export interface Payment {
  payment_id: Uuid
  membership_id: Uuid
  amount_centavos: number
  method: PaymentMethod
  reference_no: string | null // for GCash / Maya
  // Picture of the member's GCash/Maya receipt: storage path in
  // member-payment-proofs (sample data: the picture itself). Deleted after 90
  // days; then proof_deleted_at is set.
  proof_path?: string | null
  proof_deleted_at?: Timestamp | null
  paid_at: Timestamp
  recorded_by: Uuid
}

export interface WalkIn {
  walkin_id: Uuid
  gym_id: Uuid
  guest_name: string | null
  amount_centavos: number
  method: PaymentMethod
  reference_no: string | null
  proof_path?: string | null // receipt picture, as in Payment
  proof_deleted_at?: Timestamp | null
  visited_at: Timestamp // filled in automatically
  recorded_by: Uuid
}

export interface Checkin {
  checkin_id: Uuid
  gym_id: Uuid
  member_id: Uuid | null // null for unknown cards
  scanner_id: Uuid | null // null for manual check-ins
  card_uid: string | null // null for manual check-ins
  result: CheckinResult
  source: CheckinSource
  scanned_at: Timestamp // device time (or browser time for manual)
  synced_at: Timestamp | null // server time
  // Card sharing protection (#40). Optional: missing until the migration is live.
  repeat_minutes?: number | null // minutes since the last check-in (flagged or refused tap)
  allowed_by?: Uuid | null // "Allow anyway": who let the member in
  override_of?: Uuid | null // "Allow anyway": the refused tap
}
