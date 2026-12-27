import { useEffect, useMemo, useState } from 'react'
import { Landing } from './components/Landing'
import { Logo } from './components/icons'
import { TrackerApp } from './components/Tracker'
import type { Chrome } from './components/TopBar'
import { useAuth } from './hooks/useAuth'
import { useTheme } from './hooks/useTheme'
import { I18nContext, initialLang, makeI18n, rememberLang } from './lib/i18n'
import { isNative } from './lib/platform'
import type { Lang } from './lib/strings'

export default function App() {
  const auth = useAuth()
  const { theme, toggle } = useTheme()
  const [lang, setLang] = useState<Lang>(initialLang)
  const i18n = useMemo(() => makeI18n(lang), [lang])

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = `${i18n.t('appName')}: ${i18n.t('tagline')}`
  }, [lang, i18n])

  // Android keeps its opening picture up until we know whether someone is signed in, for 2.5 seconds at most
  const ready = auth.status !== 'loading'
  useEffect(() => {
    if (!isNative) return
    const id = window.setTimeout(() => void import('@capacitor/splash-screen').then(({ SplashScreen }) => SplashScreen.hide()).catch(() => {}), ready ? 60 : 2500)
    return () => window.clearTimeout(id)
  }, [ready])

  const chrome: Chrome = {
    theme,
    onToggleTheme: toggle,
    onToggleLang: () => {
      const next = lang === 'bn' ? 'en' : 'bn'
      rememberLang(next)
      setLang(next)
    },
  }

  return (
    <I18nContext value={i18n}>
      {auth.status === 'loading' ? (
        <div className="splash">
          <Logo size={64} />
        </div>
      ) : auth.status === 'signedOut' ? (
        <Landing auth={auth} chrome={chrome} />
      ) : (
        <TrackerApp key={auth.user?.uid ?? 'guest'} auth={auth} chrome={chrome} />
      )}
    </I18nContext>
  )
}
