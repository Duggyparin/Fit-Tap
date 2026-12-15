import { ExternalLink, Headset, Mail, MessageCircle, MessageSquare, Phone, ShieldCheck, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { feedbackLink, FEEDBACK_URL } from '../lib/config'
import { hasContact, messengerLink, SOCIALS } from '../lib/contact'
import { usePlatformContact } from '../lib/data'
import { formatPhoneInput } from '../lib/members'

// The old /contact address: everything moved into Support (decided 2026-12-14).
export default function ContactPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader title="Contact FitTap" subtitle="Questions, problems with a scanner or cards, or payments" />
      <ContactDetails />
    </div>
  )
}

// How owners and staff reach FitTap: set by the platform admin in Admin >
// Settings. Every row is a link: call, email, Messenger or the social page.
// Shown on Support's Contact tab.
export function ContactDetails() {
  const contact = usePlatformContact()
  const messenger = contact.facebook_url ? messengerLink(contact.facebook_url) : null

  return (
    <div className="flex flex-col gap-4">
      {!hasContact(contact) ? (
        <EmptyState
          icon={Headset}
          title="No contact details yet"
          text="FitTap has not added its contact details yet. Ask the person who set up FitTap at your gym."
        />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {contact.contact_phone && (
            <>
              <Row icon={Phone} label="Call" detail={formatPhoneInput(contact.contact_phone)} href={`tel:${contact.contact_phone}`} />
              <Row icon={MessageCircle} label="Text (SMS)" detail={formatPhoneInput(contact.contact_phone)} href={`sms:${contact.contact_phone}`} />
            </>
          )}
          {contact.contact_email && (
            <Row icon={Mail} label="Email" detail={contact.contact_email} href={`mailto:${contact.contact_email}`} />
          )}
          {messenger && <Row icon={MessageCircle} label="Messenger" detail="Chat with FitTap" href={messenger} external />}
          {SOCIALS.filter((s) => contact[s.key]).map((s) => (
            <Row key={s.key} icon={ExternalLink} label={s.label.replace(' page', '')} detail={shortLink(contact[s.key])} href={contact[s.key]} external />
          ))}
        </ul>
      )}
      <a
        href={feedbackLink()}
        {...(FEEDBACK_URL ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-4 font-medium"
      >
        <Icon icon={MessageSquare} className="text-ink-muted" />
        Send feedback
      </a>
      <Link
        to="/privacy"
        className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-4 font-medium"
      >
        <Icon icon={ShieldCheck} className="text-ink-muted" />
        Privacy policy
      </Link>
    </div>
  )
}

function Row({
  icon,
  label,
  detail,
  href,
  external = false,
}: {
  icon: LucideIcon
  label: string
  detail: string
  href: string
  external?: boolean
}) {
  return (
    <li>
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="flex min-h-16 items-center gap-3 px-4 py-2"
      >
        <Icon icon={icon} className="shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{label}</span>
          <span className="block truncate text-sm text-ink-muted">{detail}</span>
        </span>
      </a>
    </li>
  )
}

// "https://www.facebook.com/fittap" -> "facebook.com/fittap"
function shortLink(url: string): string {
  return url.replace(/^https?:\/\/(www\.|m\.)?/i, '').replace(/\/$/, '')
}
