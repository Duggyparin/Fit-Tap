import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import Icon from '../components/Icon'
import { SUPPORT_EMAIL } from '../lib/config'
import { SITE_PRIVACY_UPDATED, sitePrivacyPolicy } from '../lib/privacy'

// FitTap's public privacy policy, open to everyone without a login. Google
// sign-in links to this address (/privacy), so keep the address the same.
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <Link
        to="/"
        className="flex min-h-11 items-center gap-2 self-start font-medium text-primary"
      >
        <Icon icon={ArrowLeft} size={20} />
        Back to FitTap
      </Link>
      <header>
        <h1 className="text-2xl font-bold text-navy">FitTap privacy policy</h1>
        <p className="text-sm text-ink-muted">Last updated: {SITE_PRIVACY_UPDATED}</p>
      </header>
      {sitePrivacyPolicy().map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{section.title}</h2>
          {section.text.map((paragraph) => (
            <p key={paragraph} className="break-words">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Contact</h2>
        <p>Questions or requests about your data? Write to FitTap:</p>
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="flex min-h-11 items-center self-start font-medium break-all text-primary underline"
        >
          {SUPPORT_EMAIL}
        </a>
      </section>
    </main>
  )
}
