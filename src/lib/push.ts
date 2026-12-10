// Phone/browser notifications ("push") for this device.
//
// Turning them on: the browser asks permission, the service worker
// (public/sw.js) subscribes, and the subscription is saved for the
// signed-in person. From then on every new notification (the bell) is also
// sent to this device by the send-push Edge Function, even when FitTap is
// closed.
//
// iPhone/iPad: only works after "Add to Home Screen" (iOS 16.4 or newer),
// opened from that icon.

import { call } from './live'
import { LIVE } from './supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() ?? ''

export type PushState =
  | 'unsupported' // this browser cannot do it
  | 'ios_install' // iPhone/iPad: add to Home Screen first
  | 'not_configured' // the website has no VAPID key yet (setup step)
  | 'blocked' // the person said no; only the browser settings can undo it
  | 'off'
  | 'on'

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isInstalled(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export async function pushState(): Promise<PushState> {
  if (!LIVE || !VAPID_PUBLIC_KEY) return 'not_configured'
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!supported) return isIos() && !isInstalled() ? 'ios_install' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const registration = await navigator.serviceWorker.getRegistration('/')
  const subscription = await registration?.pushManager.getSubscription()
  return subscription && Notification.permission === 'granted' ? 'on' : 'off'
}

// The VAPID key is base64url text; the browser wants bytes.
function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'

  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
    }))

  const json = subscription.toJSON()
  await call('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? '',
    p_auth: json.keys?.auth ?? '',
    p_user_agent: navigator.userAgent,
  })
  return 'on'
}

export async function disablePush(): Promise<PushState> {
  const registration = await navigator.serviceWorker.getRegistration('/')
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await call('delete_push_subscription', { p_endpoint: subscription.endpoint }).catch((e) =>
      console.warn('FitTap: could not forget the subscription', e),
    )
    await subscription.unsubscribe()
  }
  return 'off'
}
