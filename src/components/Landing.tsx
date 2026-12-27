import { useMemo, useState } from 'react'
import { BellRing, Bone, Brain, CalendarDays, Candy, FileText, Info, Recycle, ShieldCheck, Target, ThermometerSun, Utensils } from 'lucide-react'
import type { AuthApi } from '../hooks/useAuth'
import { todayYmd } from '../lib/dates'
import { isInAppBrowser } from '../lib/env'
import { isFirebaseConfigured } from '../lib/firebase'
import { measure } from '../lib/goals'
import { useI18n } from '../lib/i18n'
import { FACTS } from '../lib/strings'
import { GoogleIcon } from './icons'
import { Stage } from './Stage'
import { TopBar, type Chrome } from './TopBar'

const SOURCES = {
  CDC: { name: 'CDC', url: 'https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/' },
  Harvard: { name: 'Harvard T.H. Chan School of Public Health', url: 'https://nutritionsource.hsph.harvard.edu/water/' },
}
/** One picture for each fact, in the order of FACTS. */
const WHY = [ThermometerSun, Bone, Brain, Recycle, Utensils, ShieldCheck, Candy]
const HOW = [['how1', Target], ['how2', CalendarDays], ['how3', FileText], ['how4', BellRing]] as const
function WhyIcon({ i }: { i: number }) {
  const Icon = WHY[i]
  return <Icon size={30} aria-hidden="true" />
}

/** Sample goals for the front page. */
const today = todayYmd()
const SAMPLE = [
  ['day', 0, 2000],
  ['week', 8650, 14000],
  ['month', 37400, 62000],
  ['year', 512000, 730000],
] as const

export function Landing({ auth, chrome }: { auth: AuthApi; chrome: Chrome }) {
  const { t, lang } = useI18n()
  // The scene is live before sign-in. These sips are only for trying it, and are never saved.
  const [sips, setSips] = useState(750)
  const goals = useMemo(() => SAMPLE.map(([kind, before, target]) => measure({ kind, on: true, range: { start: today, end: today }, total: before + sips, target }, today)), [sips])

  const actions = (
    <div className="cta">
      {isFirebaseConfigured && (
        <button className="btn main" onClick={auth.signInWithGoogle} disabled={auth.busy}>
          <span className="g-chip">
            <GoogleIcon />
          </span>
          {auth.busy ? t('opening') : t('google')}
        </button>
      )}
      <button className={`btn ${isFirebaseConfigured ? 'quiet' : 'main'}`} onClick={auth.continueAsGuest}>
        {isFirebaseConfigured ? t('guest') : t('start')}
      </button>
    </div>
  )

  const intro = (
    <>
      <h1>{t('heroTitle')}</h1>
      <p>{t('heroLead')}</p>
      {actions}
      {isInAppBrowser() && isFirebaseConfigured && (
        <p className="notice" role="note">
          <Info size={18} /> <span>{t('inApp')}</span>
        </p>
      )}
      {auth.error && (
        <p className="notice bad" role="alert">
          <Info size={18} /> <span>{t(auth.error, { x: auth.errorDetail })}</span>
        </p>
      )}
      {!isFirebaseConfigured && (
        <p className="notice" role="note">
          <Info size={18} /> <span>{t('noFirebase')}</span>
        </p>
      )}
    </>
  )

  return (
    <div className="shell">
      <TopBar {...chrome} />
      <main className="landing">
        <Stage goals={goals} theme={chrome.theme} onDrink={(ml) => setSips((s) => s + ml)} intro={intro} note={<p className="try-note">{t('tryIt')}</p>} />

        <section className="why" aria-labelledby="why-title">
          <h2 id="why-title">{t('whyTitle')}</h2>
          <ul>
            {FACTS.map((f, i) => (
              <li key={f.en} className="panel">
                <WhyIcon i={i} />
                <q>{f[lang]}</q>
                <a href={SOURCES[f.source].url} target="_blank" rel="noreferrer">
                  {t('source', { x: SOURCES[f.source].name })}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="how panel" aria-labelledby="how-title">
          <h2 id="how-title">{t('howTitle')}</h2>
          <dl>
            {HOW.map(([k, Icon]) => (
              <div key={k}>
                <Icon size={26} aria-hidden="true" />
                <dt>{t(k)}</dt>
                <dd>{t(`${k}b`)}</dd>
              </div>
            ))}
          </dl>
          {actions}
          <p className="soft">{t('privacy')}</p>
        </section>
      </main>
    </div>
  )
}
