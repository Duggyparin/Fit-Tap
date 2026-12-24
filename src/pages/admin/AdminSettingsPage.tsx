import { useState, type FormEvent } from 'react'
import Button from '../../components/Button'
import ErrorNote from '../../components/ErrorNote'
import Field from '../../components/Field'
import PageHeader from '../../components/PageHeader'
import BillingSettings from '../../components/admin/BillingSettings'
import EmailSettings from '../../components/admin/EmailSettings'
import TestErrorButton from '../../components/admin/TestErrorButton'
import QrSettings from '../../components/QrSettings'
import { setContactDetails, setPaymentDetails, setPlatformQr } from '../../lib/adminData'
import { emailError, linkError, SOCIALS, type SocialKey } from '../../lib/contact'
import { usePlatformContact, usePlatformPayment } from '../../lib/data'
import { formatPhoneInput, isValidPhone } from '../../lib/members'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'

// The platform admin's settings: where gyms send money to FitTap (card
// orders). Owners see these numbers when they pay.
export default function AdminSettingsPage() {
  const saved = usePlatformPayment()
  const online = useOnline()
  const action = useAction()
  const [gcashName, setGcashName] = useState(saved.gcash_name)
  const [gcashNumber, setGcashNumber] = useState(formatPhoneInput(saved.gcash_number))
  const [mayaName, setMayaName] = useState(saved.maya_name)
  const [mayaNumber, setMayaNumber] = useState(formatPhoneInput(saved.maya_number))
  const [tried, setTried] = useState(false)
  const [done, setDone] = useState(false)

  const numberError = (n: string) => (n && !isValidPhone(n) ? 'Use 09XX XXX XXXX.' : null)
  const nameError = (number: string, name: string) =>
    number && !name.trim() ? 'Enter the account name shown in the app.' : null
  const errors = [
    numberError(gcashNumber),
    numberError(mayaNumber),
    nameError(gcashNumber, gcashName),
    nameError(mayaNumber, mayaName),
  ]
  const noneGiven = !gcashNumber && !mayaNumber

  function submit(event: FormEvent) {
    event.preventDefault()
    setDone(false)
    if (!online) return
    if (errors.some(Boolean) || noneGiven) return setTried(true)
    void action.run(async () => {
      await setPaymentDetails({
        gcash_name: gcashName,
        gcash_number: gcashNumber,
        maya_name: mayaName,
        maya_number: mayaNumber,
      })
      setDone(true)
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader title="Settings" subtitle="Payments, contact details and your email notifications" />
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-4 rounded-xl border border-line bg-card p-5"
      >
        <h2 className="text-lg font-bold text-navy">Your payment details</h2>
        <p className="text-sm text-ink-muted">
          Gym owners see these when they pay for card orders, and must upload a picture of their
          receipt. Leave a wallet empty if you do not use it.
        </p>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">GCash</legend>
          <Field
            label="GCash number"
            inputMode="tel"
            autoComplete="off"
            placeholder="09XX XXX XXXX"
            value={gcashNumber}
            onChange={(e) => setGcashNumber(formatPhoneInput(e.target.value))}
            error={tried ? errors[0] : null}
          />
          <Field
            label="GCash account name"
            placeholder="As shown in GCash, e.g. JU** D."
            value={gcashName}
            onChange={(e) => setGcashName(e.target.value)}
            error={tried ? errors[2] : null}
          />
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">Maya</legend>
          <Field
            label="Maya number"
            inputMode="tel"
            autoComplete="off"
            placeholder="09XX XXX XXXX"
            value={mayaNumber}
            onChange={(e) => setMayaNumber(formatPhoneInput(e.target.value))}
            error={tried ? errors[1] : null}
          />
          <Field
            label="Maya account name"
            placeholder="As shown in Maya"
            value={mayaName}
            onChange={(e) => setMayaName(e.target.value)}
            error={tried ? errors[3] : null}
          />
        </fieldset>

        {tried && noneGiven && <p className="text-sm font-medium">⚠ Enter at least one: GCash or Maya.</p>}
        <ErrorNote message={action.error} />
        {done && (
          <p role="status" className="text-sm font-medium text-success">
            Saved. Owners see the new details the next time they pay.
          </p>
        )}
        <Button type="submit" loading={action.busy} disabled={!online}>
          {action.busy ? 'Saving…' : 'Save payment details'}
        </Button>
      </form>
      {/* FitTap's own QR codes, shown to owners on "Pay now". Same uploader and checks as a gym's. */}
      <QrSettings
        disabled={!online}
        codes={{ gcash: saved.qr_gcash_url ?? null, maya: saved.qr_maya_url ?? null }}
        save={setPlatformQr}
        intro="FitTap’s own codes. Gym owners see them on “Pay now” when their access is ending. Every change is recorded in the audit log."
        payer="Gym owners"
      />
      <ContactForm />
      <BillingSettings />
      <EmailSettings />
      <TestErrorButton />
    </div>
  )
}

// How gyms reach FitTap. Owners and staff see these on Support > Contact.
function ContactForm() {
  const saved = usePlatformContact()
  const online = useOnline()
  const action = useAction()
  const [phone, setPhone] = useState(formatPhoneInput(saved.contact_phone))
  const [email, setEmail] = useState(saved.contact_email)
  const [links, setLinks] = useState<Record<SocialKey, string>>({
    facebook_url: saved.facebook_url,
    instagram_url: saved.instagram_url,
    tiktok_url: saved.tiktok_url,
  })
  const [tried, setTried] = useState(false)
  const [done, setDone] = useState(false)

  const phoneError = phone && !isValidPhone(phone) ? 'Use 09XX XXX XXXX.' : null
  const mailError = emailError(email)
  const linkErrors = Object.fromEntries(SOCIALS.map((s) => [s.key, linkError(s.key, links[s.key])]))
  const invalid = Boolean(phoneError || mailError || Object.values(linkErrors).some(Boolean))

  function submit(event: FormEvent) {
    event.preventDefault()
    setDone(false)
    if (!online) return
    if (invalid) return setTried(true)
    void action.run(async () => {
      await setContactDetails({ contact_phone: phone, contact_email: email, ...links })
      setDone(true)
    })
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 rounded-xl border border-line bg-card p-5"
    >
      <h2 className="text-lg font-bold text-navy">Contact details for gyms</h2>
      <p className="text-sm text-ink-muted">
        Owners and staff see these under <strong>Support › Contact</strong>. All optional:
        leave empty what you do not use.
      </p>
      <Field
        label="Contact number"
        optional
        inputMode="tel"
        autoComplete="off"
        placeholder="09XX XXX XXXX"
        value={phone}
        onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
        error={tried ? phoneError : null}
      />
      <Field
        label="Email"
        optional
        type="email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={tried ? mailError : null}
      />
      {SOCIALS.map((s) => (
        <Field
          key={s.key}
          label={s.label}
          optional
          inputMode="url"
          autoComplete="off"
          placeholder={s.example}
          value={links[s.key]}
          onChange={(e) => setLinks({ ...links, [s.key]: e.target.value })}
          error={tried ? linkErrors[s.key] : null}
        />
      ))}
      <ErrorNote message={action.error} />
      {done && (
        <p role="status" className="text-sm font-medium text-success">
          Saved. Gyms see the new contact details under Support › Contact.
        </p>
      )}
      <Button type="submit" loading={action.busy} disabled={!online}>
        {action.busy ? 'Saving…' : 'Save contact details'}
      </Button>
    </form>
  )
}
