import { isNative } from './platform'

/**
 * Google blocks sign-in inside many in-app browsers (Facebook, Messenger, Instagram…),
 * which is where shared links often get opened. Detect them so we can tell people
 * to open the link in Chrome or Safari instead of showing a cryptic Google error.
 */
export function isInAppBrowser(ua = navigator.userAgent): boolean {
  // The Android app is a WebView too, but it signs in with Android's own account picker
  if (isNative) return false
  return /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp|\bwv\)/i.test(
    ua,
  )
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** A light tap under the finger. */
export function vibrate(ms = 12) {
  if (isNative) {
    import('@capacitor/haptics').then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Medium })).catch(() => {})
    return
  }
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* unsupported */
  }
}

/** The double buzz when a goal is met. */
export function cheerBuzz() {
  if (isNative) import('@capacitor/haptics').then(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })).catch(() => {})
}
