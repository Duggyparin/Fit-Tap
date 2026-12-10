// Contact settings for the whole product. Replace the placeholders before a
// real gym uses the app. These are public values, never secrets.

export const SUPPORT_EMAIL = 'support@fittap.example' // placeholder

// Your Messenger page, for example "https://m.me/<your-page>". While empty,
// "Send feedback" writes an email to SUPPORT_EMAIL instead.
export const FEEDBACK_URL: string = ''

// How gyms pay FitTap for card orders (shown when they pay a quote).
// Placeholder: put FitTap's real GCash/Maya name and number here.
export const FITTAP_PAYMENT_INFO =
  'Pay FitTap by GCash or Maya to 09XX XXX XXXX (FitTap), then type the reference number below.'

export function feedbackLink(): string {
  return FEEDBACK_URL || `mailto:${SUPPORT_EMAIL}?subject=FitTap%20feedback`
}
