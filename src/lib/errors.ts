// Turns what the database or the network says into a message for gym staff.
// The database functions raise short error words (see the migrations); each
// gets plain wording here. Anything unexpected gets a generic message, and the
// details go to the browser console for debugging.

const MESSAGES: Record<string, string> = {
  // Access
  not_allowed: 'You do not have permission to do this.',
  gym_suspended:
    'This gym is paused because FitTap is not paid, so changes cannot be saved. The owner can pay in More › FitTap plan.',
  // Members, memberships and payments
  member_not_found: 'This member was not found. Reload the page and try again.',
  plan_not_found: 'This plan is no longer offered. Choose another plan.',
  last_active_plan: 'Keep at least one active plan, so new members can register.',
  photo_required: 'Take the member’s photo first.',
  consent_required: 'The member must give consent.',
  // Before reference_required: words are matched by what they contain.
  proof_or_reference_required: 'Take a picture of the receipt, or type the reference number.',
  proof_upload_failed: 'The picture could not be uploaded. Try again, or type the reference number.',
  bad_proof_path: 'The picture of the receipt could not be saved. Take it again, or type the reference number.',
  reference_required: 'Enter the GCash or Maya reference number.',
  membership_expired: 'The membership has ended. Renew it first.',
  membership_frozen: 'The membership is frozen. Unfreeze it first.',
  membership_none: 'This member has no membership yet.',
  membership_cancelled: 'The membership was cancelled.',
  cannot_freeze: 'This membership cannot be frozen.',
  not_frozen: 'This membership is not frozen.',
  reason_required: 'Enter a reason.',
  // Card sharing protection (#40)
  checkin_not_found: 'This tap was not found or was not refused. Reload the page.',
  tap_too_old: 'Only today’s refused taps can be allowed. Use Manual check-in instead.',
  already_allowed: 'This member was already let in for this tap.',
  bad_repeat_mode: 'Choose Off, Flag only or Block.',
  bad_repeat_minutes: 'Choose a time from 5 to 120 minutes.',
  // Daily cash closing (#41)
  bad_day: 'Choose today or an earlier day.',
  bad_range: 'Choose a start date on or before the end date, and no later than today.',
  range_too_long: 'Export at most one year at a time.',
  bad_export_kind: 'This export is not available. Reload the page.',
  reason_too_long: 'Keep the reason to 300 characters or less.',
  not_lost: 'This gym is not marked as lost. Reload the page.',
  test_gym: 'This is a test gym: it gets no access notices or bills.',
  no_change: 'Nothing changed. Reload the page.',
  bad_amount: 'Enter the cash you counted, for example 1250 or 1250.50.',
  // Text reminders (#14)
  no_text_consent:
    'This member has not agreed to text reminders. Tick it in the member’s details first.',
  template_placeholders: 'Keep <first name>, <gym name> and <date> in the message.',
  template_too_long: 'Keep the message to 300 characters or less.',
  // Cards and scanners
  member_has_card: 'This member already has a working card. Mark it as lost first.',
  card_required: 'Enter the card number.',
  scanner_busy: 'The scanner is busy linking another card. Try again in a moment.',
  scanner_not_found: 'This scanner is not available. Reload the page and try again.',
  scanner_already_there: 'The scanner is already there. Choose another place.',
  gym_required: 'Choose the gym.',
  bad_hardware_status: 'Choose where the scanner is: at a gym, in stock or in repair.',
  cards_required: 'Add at least one card.',
  batch_not_found: 'This card order was not found.',
  // Settings and QR codes
  bad_method: 'Choose GCash or Maya.',
  bad_path: 'The picture could not be saved. Try again.',
  name_required: 'Enter a name.',
  // Platform admin
  gym_not_found: 'This gym was not found. Reload the page and try again.',
  not_overdue: 'A gym can only be paused from its stop date on.',
  // Billing between FitTap and the gyms
  receipt_needs_proof: 'Add a picture of the receipt, or type the reference number.',
  reference_too_long: 'The reference number is too long (at most 40 characters).',
  receipt_not_waiting: 'This receipt was already checked. Reload the page.',
  receipt_waiting: 'A receipt is already waiting for FitTap to check it. You will get a message when it is checked.',
  grace_not_used: 'This gym has not used its grace period.',
  no_due_date: 'This gym has nothing due (free trial without end date).',
  bad_stop_date: 'Choose a stop date after the current one, at most 30 days from today.',
  not_trial: '“Free until” is only for a gym on its free trial.',
  bad_date: 'Choose a date from today up to one year from today.',
  not_suspended: 'This gym is not suspended.',
  no_end_date: 'This gym has no end date yet (it is on trial). Record a payment first.',
  notice_sent_today: 'A notice was already sent to this gym today. You can send the next one tomorrow.',
  no_owner: 'This gym has no active owner to send the notice to.',
  email_invalid: 'Check the email address.',
  email_taken: 'An account already uses this email.',
  invite_not_pending: 'This owner has already accepted the invite.',
  request_not_pending: 'This request was already handled. Reload the page.',
  already_invited: 'This email was already added. It is waiting for its first sign-in.',
  invite_not_found: 'This invite was already used or removed. Reload the page.',
  staff_not_found: 'This staff member was not found. Reload the page.',
  bad_role: 'Choose owner or staff.',
  bad_subscription: 'This browser could not set up notifications. Try again.',
  bad_quantity: 'Order between 10 and 5,000 cards.',
  bad_kind: 'Choose plain or printed cards.',
  bad_price: 'Enter a price above zero.',
  bad_fee: 'Enter both fees above zero.',
  setup_fee_paid: 'The setup fee is already paid, so it can no longer change.',
  bad_status: 'That status cannot be set here.',
  order_not_cancellable: 'This order can no longer be cancelled. Contact FitTap.',
  order_not_payable: 'This order is not waiting for payment.',
  order_not_shipped: 'This order has not been shipped yet.',
  order_not_quotable: 'This order already has a payment. Change its status instead.',
  proof_required: 'Add a picture of your GCash or Maya receipt.',
  bad_phone: 'Enter an 11-digit mobile number that starts with 09.',
  bad_link: 'Check the links: each must be the full https:// address of that page.',
  // Support tickets and chat (#37, #38)
  too_many_tickets: 'Your gym already sent 5 tickets this hour. Add to an open ticket, or try again later.',
  too_many_comments: 'Too many comments on this ticket this hour. Try again later.',
  too_many_messages: 'Too many messages this hour. Try again later, or call FitTap if it is urgent.',
  too_many_photos: 'Add at most 3 photos.',
  ticket_not_found: 'This ticket was not found. Reload the page.',
  ticket_closed: 'This ticket is closed. Open a new ticket if the problem is back.',
  bad_title: 'Enter a short title (up to 80 characters).',
  bad_text: 'Write a message (up to 2,000 characters).',
  bad_category: 'Choose what the problem is about.',
  bad_severity: 'Choose how urgent it is.',
  bad_ticket_status: 'That status is not allowed.',
  // Scanner Wi-Fi (#35)
  bad_networks: 'The network list could not be read. Reload the page and try again.',
  too_many_networks: 'A scanner can keep at most 3 networks.',
  bad_ssid: 'Enter the network name (up to 32 characters).',
  duplicate_ssid: 'Each network can be in the list only once.',
  bad_wifi_password: 'A Wi-Fi password has 8 to 63 characters.',
  network_not_found: 'This network was already removed. Reload the page.',
  password_required: 'Enter the network’s password, or tick "Open network".',
  no_local_network: 'This scanner has no network set on it.',
  payment_details_required: 'Enter at least one: GCash or Maya.',
  payment_details_missing: 'FitTap has not added its GCash or Maya details yet. Contact FitTap.',
  invite_service_missing:
    'The invite service is not set up yet. Deploy the invite-owner function (see docs/go-live.md).',
  invite_failed:
    'The invite email could not be sent. Check the email settings in Supabase and try again.',
  // Connection
  network: 'Could not reach the server. Check the internet connection and try again.',
}

const FALLBACK = 'Something went wrong. Please try again.'

// An error whose message is already a friendly sentence.
export class FriendlyError extends Error {}

// A picture upload that storage refused or that never arrived: a plain
// sentence plus "Reason:" with storage's own words (never personal data).
export function uploadProblem(storageText: string, what: string): FriendlyError {
  let plain = 'The picture could not be uploaded. Please try again.'
  if (/mime type|invalid_mime/i.test(storageText)) plain = 'The picture could not be uploaded: this kind of picture is not accepted.'
  else if (/maximum allowed size|payload too large|entity too large|413/i.test(storageText)) plain = 'The picture could not be uploaded: it is too large.'
  else if (/row-level security|unauthorized|403|jwt/i.test(storageText)) plain = 'The picture could not be uploaded: you are not allowed to save it here. Log out and in again.'
  else if (/failed to fetch|networkerror|load failed|network request failed/i.test(storageText)) plain = 'The picture could not be uploaded: no internet connection. Try again.'
  return new FriendlyError(`${plain} Reason: ${storageText.slice(0, 160)} (${what}).`)
}

export function friendly(word: string): FriendlyError {
  return new FriendlyError(MESSAGES[word] ?? FALLBACK)
}

// The message to show for anything a save threw.
export function messageFor(error: unknown): string {
  if (error instanceof FriendlyError) return error.message
  const text = errorText(error)
  const word = Object.keys(MESSAGES).find((key) => text.includes(key))
  if (word) return MESSAGES[word]
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(text)) {
    return MESSAGES.network
  }
  console.error('FitTap: unexpected error', error)
  return FALLBACK
}

function errorText(error: unknown): string {
  if (!error) return ''
  if (typeof error === 'string') return error
  if (typeof error === 'object' && 'message' in error) return String(error.message)
  return String(error)
}
