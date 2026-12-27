/** Browser notifications and push subscriptions. */
export type NotifySupport = 'ok' | 'blocked' | 'unsupported' | 'ios-install'

const VAPID_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = () => window.matchMedia('(display-mode: standalone)').matches

export function notifySupport(): NotifySupport {
  if (!('Notification' in window)) return isIos() && !installed() ? 'ios-install' : 'unsupported'
  return Notification.permission === 'denied' ? 'blocked' : 'ok'
}

export async function askPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false
  return Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted'
}

export async function showNow(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const options = { body, icon: '/icons/icon-192.png', badge: '/icons/badge.png', tag: 'pani-reminder' }
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(title, options)
  else new Notification(title, options)
}

export const pushAvailable = (): boolean => !!VAPID_KEY && 'PushManager' in window && 'serviceWorker' in navigator

function keyBytes(base64: string) {
  const raw = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Subscribe this browser. The id comes from the endpoint, so the same browser is never listed twice. */
export async function subscribePush() {
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_KEY!) }))
  const { endpoint, keys } = sub.toJSON()
  if (!endpoint || !keys) throw new Error('Incomplete push subscription')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  const id = [...new Uint8Array(hash)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('')
  return { id, sub: { endpoint, p256dh: keys.p256dh, auth: keys.auth } }
}

export async function unsubscribePush() {
  const reg = await navigator.serviceWorker?.getRegistration()
  await (await reg?.pushManager?.getSubscription())?.unsubscribe()
}
