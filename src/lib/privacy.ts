// The member privacy notice and the data retention rule, in one place.
//
// DRAFT - to be reviewed. This wording has not been checked by a lawyer or a
// data protection officer. When the text changes, raise PRIVACY_VERSION: each
// member keeps the version they accepted.

import type { DateString, Member, Membership } from '../types'
import { SUPPORT_EMAIL } from './config'
import { todayInManila } from './format'
import { addMonth } from './platform'

// draft3: real support email (2026-12-15). draft4: text reminders (2026-12-23).
// draft5: receipt pictures of GCash/Maya payments (2026-12-26).
export const PRIVACY_VERSION = '2026-12-draft5'
export const PRIVACY_STATUS = 'DRAFT - to be reviewed'
export const RETENTION_MONTHS = 12 // after the last membership ends

export interface PrivacyContact {
  name: string // the gym owner
  detail: string // phone number or email
}

export function privacyNotice(
  gymName: string,
  contact: PrivacyContact,
): { title: string; text: string }[] {
  return [
    {
      title: 'Who is responsible',
      text: `${gymName} is responsible for your personal data. FitTap provides the system the gym uses and handles the data for the gym.`,
    },
    {
      title: 'What is stored',
      text: 'Your name, phone number, email address (if you give one), photo, NFC card number, memberships, payment records, check-in times, and whether you agreed to text reminders. When you pay by GCash or Maya, the gym may also keep a picture of your payment receipt (amount, date and reference number).',
    },
    {
      title: 'Why',
      text: 'To manage your membership, check you in at the door, confirm that the person using a card is you, and keep payment and attendance records.',
    },
    {
      title: 'Text reminders',
      text: 'Only if you agree: the gym may text you about your membership, for example before it ends. The text comes from the phone of the gym’s owner or staff; FitTap does not send texts and does not keep the messages, only who tapped “Text” and when. You can say no, or stop at any time, by telling the front desk.',
    },
    {
      title: 'Who can see it',
      text: 'The gym’s owner and staff, and FitTap when it is needed to run or support the system. It is not sold.',
    },
    {
      title: 'How long it is kept',
      text: 'Your name, contact details and photo are kept until 1 year after your last membership ends, then removed. Payment and attendance records stay without your personal details. A picture of a GCash or Maya receipt can only be opened by the gym’s owner and is deleted 90 days after the payment (or earlier, when your details are removed).',
    },
    {
      title: 'Support messages',
      text: 'When the gym asks FitTap for help (support chat or a ticket, for example with a photo of the scanner’s screen), FitTap sees what is needed to solve the problem. Gym staff are asked not to include members’ names, phone numbers or photos. Support chats and tickets are kept for 2 years; their photos are deleted 1 year after the ticket is closed or the message was sent.',
    },
    {
      title: 'Your rights',
      text: 'Under the Data Privacy Act of 2012 (RA 10173) you may ask to see, correct or delete your personal data, and you may withdraw your consent.',
    },
    {
      title: 'Contact',
      text: `Ask the gym: ${contact.name} (${contact.detail}). If you cannot reach the gym, write to FitTap support: ${SUPPORT_EMAIL}.`,
    },
  ]
}

// The public privacy policy of the website (/privacy): for owners, staff and
// anyone who signs in with Google. DRAFT, not yet checked by a lawyer. Keep it
// true: when FitTap stores or shares something new, change it here too.
export const SITE_PRIVACY_UPDATED = 'December 26, 2026'

export function sitePrivacyPolicy(): { title: string; text: string[] }[] {
  return [
    {
      title: 'What FitTap is',
      text: [
        'FitTap is a check-in and membership system for gyms in the Philippines. Gym owners and staff use this website to manage members, payments and the card scanner at the door.',
        'This policy covers the people who sign in here (gym owners and staff) and the gym members whose details a gym stores in FitTap.',
      ],
    },
    {
      title: 'What we get when you sign in with Google',
      text: [
        'FitTap receives only your basic Google profile: your name, email address, profile picture link and Google account ID. FitTap cannot read your Gmail, files, contacts or calendar, and never sees your Google password.',
        'We use it only to log you in, to show FitTap who is asking for access, and to connect you to the right gym. We do not sell it, use it for advertising, or use it to train AI.',
      ],
    },
    {
      title: 'What we store about gym owners and staff',
      text: [
        'Your name, email address, role and gym, a record of important actions you take in FitTap, and the support messages and photos you send us.',
        'If you turn on phone notifications, we also store the address your browser gives us to reach that phone.',
      ],
    },
    {
      title: 'What gyms store about their members',
      text: [
        'Name, phone number, email address (if given), photo, card number, memberships, payment records and check-in times. The gym uses these to manage memberships and to confirm who is at the door.',
        'For GCash and Maya payments, the gym may keep a picture of the member’s payment receipt (amount, date and reference number) as proof of payment. Staff can add it; only the gym’s owner can open it. FitTap staff do not open these pictures.',
        'If a member agrees to text reminders, the gym stores that choice. The gym texts from its own phone; FitTap sends no texts and keeps no message text, only who tapped “Text” and when.',
        'The gym is responsible for this data, and FitTap handles it for the gym. Members should ask their gym first about their data.',
      ],
    },
    {
      title: 'Who can see the data',
      text: [
        'Each gym sees only its own data. FitTap sees it when that is needed to run or support the system.',
        // LAWYER REVIEW (M16): Sentry (USA) added 2026-12-22, a transfer of
        // technical data to the USA. Check the wording and the cross-border rules.
        'We use these companies to run FitTap: Supabase (database, login and pictures, stored in India), Vercel (this website), Google (sign-in), Resend (notification emails) and Sentry (error reports, USA). Phone notifications also pass through the notification service of your browser or phone. This means data is processed outside the Philippines.',
        'When this website hits an error, it sends Sentry a technical report: what went wrong, on which screen, your role, the browser and phone type, and a code for the gym that does not show which gym it is. Names, phone numbers, email addresses and other personal details are removed before the report is sent.',
        'We do not sell personal data.',
      ],
    },
    {
      title: 'How long we keep it',
      text: [
        'Gym members: name, contact details and photo are removed 1 year after the last membership ends. Payment and attendance records stay without those details.',
        'Receipt pictures of GCash and Maya payments: deleted 90 days after the payment, or earlier when the member’s details are removed. The payment record stays.',
        'Support chats and tickets: 2 years. Their photos are deleted 1 year after the ticket is closed or the message was sent.',
        'Owner and staff accounts: while the account is in use. Write to us to have your account deleted. We may need to keep some records, for example of payments.',
        'Backup copies may hold older data for a while after it is removed here.',
      ],
    },
    {
      title: 'Cookies',
      text: [
        'FitTap keeps you logged in by saving your login in your browser. FitTap has no advertising and no visitor tracking. Error reports (see above) are sent only when something breaks.',
      ],
    },
    {
      title: 'Your rights',
      text: [
        'Under the Data Privacy Act of 2012 (RA 10173) you may ask to see, correct or delete your personal data, object to its use, and withdraw your consent. You may also complain to the National Privacy Commission.',
        'You can disconnect FitTap from your Google account at any time in your Google account settings.',
      ],
    },
    {
      title: 'Changes',
      text: ['When this policy changes, we update this page and the date at the top.'],
    },
  ]
}

// True when a member's personal details are due to be removed: their last
// membership ended more than RETENTION_MONTHS ago.
export function retentionDue(
  member: Pick<Member, 'member_id' | 'created_at' | 'anonymized_at'>,
  memberships: Pick<Membership, 'member_id' | 'end_date'>[],
  today: DateString = todayInManila(),
): boolean {
  if (member.anonymized_at) return false
  const lastEnd =
    memberships
      .filter((m) => m.member_id === member.member_id)
      .map((m) => m.end_date)
      .sort()
      .at(-1) ?? todayInManila(new Date(member.created_at))
  return addMonth(lastEnd, RETENTION_MONTHS) < today
}
