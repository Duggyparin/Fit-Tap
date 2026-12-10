// FitTap's contact details for gyms: checking what the admin types, and the
// links owners tap. Same rules as admin_set_contact_details().

import type { PlatformContact } from '../types'

export type SocialKey = 'facebook_url' | 'instagram_url' | 'tiktok_url'

export const SOCIALS: { key: SocialKey; label: string; host: RegExp; example: string }[] = [
  { key: 'facebook_url', label: 'Facebook page', host: /^([a-z0-9-]+\.)?(facebook\.com|fb\.com)$/i, example: 'https://www.facebook.com/yourpage' },
  { key: 'instagram_url', label: 'Instagram', host: /^([a-z0-9-]+\.)?instagram\.com$/i, example: 'https://www.instagram.com/yourname' },
  { key: 'tiktok_url', label: 'TikTok', host: /^([a-z0-9-]+\.)?tiktok\.com$/i, example: 'https://www.tiktok.com/@yourname' },
]

// "facebook.com/fittap" -> "https://facebook.com/fittap". Empty stays empty.
export function normalizeLink(value: string): string {
  const text = value.trim()
  if (!text) return ''
  return /^https?:\/\//i.test(text) ? text.replace(/^http:\/\//i, 'https://') : `https://${text}`
}

// null when fine (or empty), else a message.
export function linkError(key: SocialKey, value: string): string | null {
  const link = normalizeLink(value)
  if (!link) return null
  const social = SOCIALS.find((s) => s.key === key)!
  try {
    const url = new URL(link)
    if (social.host.test(url.hostname) && url.pathname.length > 1) return null
  } catch {
    // not a web address
  }
  return `Paste the full ${social.label} address, for example ${social.example}`
}

export function emailError(value: string): string | null {
  const email = value.trim()
  return email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Check the email address.' : null
}

// A Messenger link for a Facebook page with a simple name
// (facebook.com/fittap -> m.me/fittap). null for other page addresses.
export function messengerLink(facebookUrl: string): string | null {
  try {
    const url = new URL(facebookUrl)
    const name = url.pathname.replace(/^\/|\/$/g, '')
    return /^[A-Za-z0-9.]{5,}$/.test(name) && name !== 'profile.php' ? `https://m.me/${name}` : null
  } catch {
    return null
  }
}

export function hasContact(c: PlatformContact): boolean {
  return Boolean(c.contact_phone || c.contact_email || c.facebook_url || c.instagram_url || c.tiktok_url)
}
