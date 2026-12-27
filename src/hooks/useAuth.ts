import { useCallback, useEffect, useState } from 'react'
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  deleteUser,
  signOut,
  type User,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { isNative } from '../lib/platform'

export type AuthError = 'errDomain' | 'errOff' | 'errNet' | 'errStorage' | 'errSign' | 'errNative'
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'guest'

const GUEST_KEY = 'pani:v1:guest'

function readGuestFlag(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1'
  } catch {
    return false
  }
}

function writeGuestFlag(on: boolean) {
  try {
    if (on) localStorage.setItem(GUEST_KEY, '1')
    else localStorage.removeItem(GUEST_KEY)
  } catch {
    /* ignore */
  }
}

const message = (err: unknown) => String((err as Error)?.message ?? err)

/** Opens Android's own Google account picker. Google blocks its web sign-in inside apps. */
async function nativeCredential() {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
  const { credential } = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
  if (!credential?.idToken) throw new Error('No sign-in token')
  return GoogleAuthProvider.credential(credential.idToken)
}

/** The message to show for a sign-in problem, or null when the person simply closed the window. */
function errorKey(err: unknown): AuthError | null {
  // Android's account picker reports closing it as a message, not a Firebase code
  if (isNative && /cancel/i.test(message(err))) return null
  switch ((err as { code?: string })?.code ?? '') {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null
    case 'auth/unauthorized-domain':
      return 'errDomain'
    case 'auth/operation-not-allowed':
      return 'errOff'
    case 'auth/network-request-failed':
      return 'errNet'
    case 'auth/web-storage-unsupported':
      return 'errStorage'
    default:
      return isNative ? 'errNative' : 'errSign'
  }
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(!isFirebaseConfigured)
  const [guest, setGuest] = useState(readGuestFlag)
  const [error, setError] = useState<AuthError | null>(null)
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!auth) return
    const a = auth
    if (!isNative) getRedirectResult(a).catch((err) => setError(errorKey(err)))
    return onAuthStateChanged(a, (u) => {
      setUser(u)
      setReady(true)
      if (u) {
        writeGuestFlag(false)
        setGuest(false)
      }
    })
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!auth) return
    setError(null)
    setBusy(true)
    if (isNative) {
      try {
        await signInWithCredential(auth, await nativeCredential())
      } catch (err) {
        console.error('Google sign-in failed', err)
        setDetail(message(err).slice(0, 90))
        setError(errorKey(err))
      } finally {
        setBusy(false)
      }
      return
    }
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    try {
      await signInWithPopup(auth, provider)
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-environment') {
        await signInWithRedirect(auth, provider).catch((e) => setError(errorKey(e)))
      } else {
        setError(errorKey(err))
      }
    } finally {
      setBusy(false)
    }
  }, [])

  const signOutUser = useCallback(async () => {
    // Also forget the chosen Google account, so the picker shows next time
    if (isNative) await import('@capacitor-firebase/authentication').then(({ FirebaseAuthentication }) => FirebaseAuthentication.signOut()).catch(() => {})
    if (auth) await signOut(auth)
  }, [])

  /** Firebase wants a fresh sign-in before an account can be deleted. The data goes first, then the account. */
  const deleteAccount = useCallback(async (deleteData: () => Promise<void>) => {
    if (!auth?.currentUser) return
    if (isNative) await reauthenticateWithCredential(auth.currentUser, await nativeCredential())
    else await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider())
    await deleteData()
    await deleteUser(auth.currentUser)
  }, [])

  const continueAsGuest = useCallback(() => {
    writeGuestFlag(true)
    setGuest(true)
    setError(null)
  }, [])

  const leaveGuest = useCallback(() => {
    writeGuestFlag(false)
    setGuest(false)
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const status: AuthStatus = !ready ? 'loading' : user ? 'signedIn' : guest ? 'guest' : 'signedOut'

  return {
    status,
    user,
    error,
    /** What to fill into the error text: the website's name, or Android's own explanation. */
    errorDetail: isNative ? detail : location.hostname,
    busy,
    clearError,
    signInWithGoogle,
    signOutUser,
    deleteAccount,
    continueAsGuest,
    leaveGuest,
  }
}

export type AuthApi = ReturnType<typeof useAuth>
