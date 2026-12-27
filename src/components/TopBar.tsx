import { useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { Cloud, CloudOff, HardDrive, Languages, LogOut, Moon, RefreshCw, Sun } from 'lucide-react'
import { useBackHandler } from '../hooks/useBackHandler'
import type { Theme } from '../hooks/useTheme'
import { useI18n } from '../lib/i18n'
import { GoogleIcon, Logo } from './icons'

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

export interface Chrome {
  theme: Theme
  onToggleTheme: () => void
  onToggleLang: () => void
}
interface Props extends Chrome {
  user?: User | null
  mode?: 'cloud' | 'local'
  pending?: boolean
  signInBusy?: boolean
  onSignIn?: () => void
  onSignOut?: () => void
  children?: React.ReactNode
}

export function TopBar({ theme, onToggleTheme, onToggleLang, user, mode, pending, signInBusy, onSignIn, onSignOut, children }: Props) {
  const { t, lang } = useI18n()
  const online = useOnline()
  const [Icon, label, tip] =
    mode === 'local'
      ? [HardDrive, t('onDevice'), t('onDeviceTip')]
      : !online
        ? [CloudOff, t('offline'), t('offlineTip')]
        : pending
          ? [RefreshCw, t('saving'), t('saving')]
          : [Cloud, t('synced'), t('syncedTip')]
  return (
    <header className="topbar">
      <a className="brand" href="/">
        <Logo />
        <span>{t('appName')}</span>
      </a>
      {children}
      <div className="topbar-right">
        {mode && (
          <span className="sync" title={tip}>
            <Icon size={16} aria-hidden="true" /> <span>{label}</span>
          </span>
        )}
        <button className="icon-btn lang-btn" onClick={onToggleLang} aria-label={t('toLang')} title={t('toLang')}>
          <Languages size={18} aria-hidden="true" />
          <span lang={lang === 'bn' ? 'en' : 'bn'}>{lang === 'bn' ? 'EN' : 'বাং'}</span>
        </button>
        <button className="icon-btn" onClick={onToggleTheme} aria-label={t(theme === 'dark' ? 'toLight' : 'toDark')} title={t(theme === 'dark' ? 'toLight' : 'toDark')}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {user && onSignOut ? (
          <AccountMenu user={user} onSignOut={onSignOut} />
        ) : (
          onSignIn && (
            <button className="btn quiet sm" onClick={onSignIn} disabled={signInBusy} aria-label={t('signIn')}>
              <GoogleIcon size={16} />
              <span className="wide-only">{t('signIn')}</span>
            </button>
          )
        )}
      </div>
    </header>
  )
}

function AccountMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  useBackHandler(open, () => setOpen(false))
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const name = user.displayName ?? user.email ?? ''
  return (
    <div className="account" ref={ref}>
      <button className="avatar" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t('account')}>
        {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : <span>{name.trim().charAt(0).toUpperCase() || '?'}</span>}
      </button>
      {open && (
        <div className="menu">
          <b>{name}</b>
          <span>{user.email}</span>
          <button onClick={onSignOut}>
            <LogOut size={16} /> {t('signOut')}
          </button>
        </div>
      )}
    </div>
  )
}
