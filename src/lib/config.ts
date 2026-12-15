// Contact settings for the whole product. These are public values, never
// secrets: the email shows on /privacy, in the member notice and in Settings.

export const SUPPORT_EMAIL = 'monsanto.bryann@gmail.com'

// Your Messenger page, for example "https://m.me/<your-page>". While empty,
// "Send feedback" writes an email to SUPPORT_EMAIL instead.
export const FEEDBACK_URL: string = ''

// FitTap's own GCash/Maya details are set in the website: Admin > Settings.

export function feedbackLink(): string {
  return FEEDBACK_URL || `mailto:${SUPPORT_EMAIL}?subject=FitTap%20feedback`
}
