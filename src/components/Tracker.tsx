import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChartColumn, GlassWater, Settings2, Target, UploadCloud } from 'lucide-react'
import type { AuthApi } from '../hooks/useAuth'
import { useClock, useToday } from '../hooks/useClock'
import { useBackHandler } from '../hooks/useBackHandler'
import { useNativeReminders } from '../hooks/useNativeReminders'
import { useReminders } from '../hooks/useReminders'
import { useTracker, type TrackerError } from '../hooks/useTracker'
import type { CloudStore } from '../lib/cloudStore'
import { nowMinutes, type Ymd } from '../lib/dates'
import { goalOf, type Profile } from '../lib/goal'
import { GOAL_NAME, goalProgress, type GoalKind } from '../lib/goals'
import { isFirebaseConfigured } from '../lib/firebase'
import { setLevel } from '../lib/fx'
import { cssVars } from '../lib/css'
import { useI18n } from '../lib/i18n'
import { periodRange, yearsIn, type Range, type RangeMode } from '../lib/report'
import { recOf } from '../lib/stats'
import { LocalStore, clearDeviceData, readDeviceData, type WaterStore } from '../lib/store'
import type { Key } from '../lib/strings'
import { onReminderTap } from '../lib/nativeNotify'
import { isNative } from '../lib/platform'
import { dayEntries, isMet, type Entry } from '../lib/water'
import { Calendar } from './Calendar'
import { GoalDialog } from './GoalDialog'
import { Goals } from './Goals'
import { Logo } from './icons'
import { Reports } from './Reports'
import { Settings } from './Settings'
import { Toast, type ToastMsg } from './Toast'
import { Today } from './Today'
import { TopBar, type Chrome } from './TopBar'

type Tab = 'today' | 'goals' | 'calendar' | 'reports' | 'settings'
const TABS = [['today', GlassWater], ['goals', Target], ['calendar', CalendarDays], ['reports', ChartColumn], ['settings', Settings2]] as const
const hashOf = (k: Tab) => (k === 'settings' ? '#my-settings' : `#${k}`)
const tabFromHash = (): Tab => TABS.map(([k]) => k).find((k) => location.hash === hashOf(k)) ?? 'today'

interface Props {
  auth: AuthApi
  chrome: Chrome
}

/** Picks where data lives: Firestore when signed in, this browser otherwise. */
export function TrackerApp(props: Props) {
  const { t } = useI18n()
  const uid = props.auth.user?.uid
  const [store, setStore] = useState<WaterStore | null>(() => (uid ? null : new LocalStore()))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!uid) return
    let alive = true
    import('../lib/cloudStore')
      .then(({ CloudStore }) => alive && setStore(new CloudStore(uid)))
      .catch((err) => {
        console.error(err)
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [uid])
  if (!store) return <div className="splash">{failed ? <p>{t('loadFail')}</p> : <Logo size={64} />}</div>
  return <Tracker {...props} store={store} />
}

function Tracker({ auth, chrome, store }: Props & { store: WaterStore }) {
  const i18n = useI18n()
  const { t, vol } = i18n
  const now = useClock()
  const today = useToday(now)
  const [tab, setTabState] = useState<Tab>(tabFromHash)
  const [calYear, setCalYear] = useState(today.y)
  const [report, setReport] = useState<{ mode: RangeMode; range: Range } | null>(null)
  const [toast, setToast] = useState<ToastMsg | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)

  const say = useCallback((text: string, tone: ToastMsg['tone'] = 'info', undo?: () => void) => setToast({ id: Date.now(), text, tone, undo }), [])
  const notify = useCallback((key: Key, tone?: ToastMsg['tone']) => say(t(key), tone), [say, t])
  const onError = useCallback((e: TrackerError) => notify(e, 'error'), [notify])

  const reportYears = report ? yearsIn(report.range) : []
  const tracker = useTracker(store, today, [calYear, ...reportYears], onError)
  const { data, profile, addDrink, removeDrink, restoreDrink, saveProfile } = tracker
  const cloud = store.kind === 'cloud' ? (store as CloudStore) : null
  const canSignIn = isFirebaseConfigured && !auth.user

  const rec = recOf(data, today)
  const lastDrink = useMemo(() => {
    const last = dayEntries(rec).filter((e) => e.min <= nowMinutes()).at(-1)
    return last ? new Date(today.y, today.m, today.d, 0, last.min).getTime() : 0
  }, [rec, today])
  // In the app Android keeps the reminders; in a browser the page or the server does
  const web = useReminders(isNative ? null : profile, lastDrink, isMet(rec), cloud)
  const native = useNativeReminders(isNative ? profile : null, lastDrink, isMet(rec), now)
  const nextAt = isNative ? native.nextAt : web.nextAt

  const setTab = (k: Tab) => {
    if (isNative) history.replaceState(null, '', hashOf(k))
    else history.pushState(null, '', hashOf(k))
    setTabState(k)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const back = () => setTabState(tabFromHash())
    window.addEventListener('popstate', back)
    window.addEventListener('hashchange', back)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('hashchange', back)
    }
  }, [])

  // Android's back button goes to Today first, and only from there leaves the app
  useBackHandler(tab !== 'today', () => setTab('today'))

  // A tap on a reminder. Android holds it until this listens, so it also works when it starts the app.
  const [incoming, setIncoming] = useState<{ id: number; ml: number } | null>(null)
  const loaded = !!profile
  useEffect(() => {
    if (!isNative || !loaded) return
    let stop: (() => void) | undefined
    let alive = true
    void onReminderTap((ml) => {
      history.replaceState(null, '', hashOf('today'))
      setTabState('today')
      window.scrollTo(0, 0)
      if (ml) setIncoming({ id: Date.now(), ml })
    }).then((off) => {
      if (alive) stop = off
      else off()
    })
    return () => {
      alive = false
      stop?.()
    }
  }, [loaded])

  const drink = useCallback(
    (ml: number) => {
      const id = addDrink(today, nowMinutes(), ml)
      say(t('logged', { x: vol(ml) }), 'info', () => removeDrink(today, id))
    },
    [addDrink, removeDrink, today, say, t, vol],
  )
  const remove = useCallback(
    (day: Ymd, e: Entry) => {
      removeDrink(day, e.id)
      say(t('removed', { x: vol(e.ml) }), 'info', () => restoreDrink(day, e.id, e.min, e.ml))
    },
    [removeDrink, restoreDrink, say, t, vol],
  )
  const onGoalMet = useCallback((kind: GoalKind) => say(kind === 'day' ? t('metToast') : t('metPeriod', { x: t(GOAL_NAME[kind]) }), 'good'), [say, t])
  const goals = useMemo(() => (profile ? goalProgress(data, profile, today, tracker.goal, tracker.base) : null), [data, profile, today, tracker.goal, tracker.base])
  // On the Today tab the stage sets this itself, in step with his drinking
  useEffect(() => {
    if (goals && tab !== 'today') setLevel(goals[0].share)
  }, [goals, tab])

  if (!profile || !goals) return <div className="splash"><Logo size={64} /></div>

  const first = !profile.ready
  const closeGoal = () => {
    setGoalOpen(false)
    if (first) saveProfile({ ...profile, ready: true })
  }
  const saveGoal = (p: Profile) => {
    saveProfile(p)
    setGoalOpen(false)
    say(t('goalSaved', { x: vol(goalOf(p)) }), 'good')
  }
  const shownToast: ToastMsg | null = toast ?? (auth.error ? { id: 0, text: t(auth.error, { x: auth.errorDetail }), tone: 'error' } : null)
  const rep = report ?? { mode: 'week' as const, range: periodRange('week', today, profile.weekStart) }

  return (
    <div className="shell">
      <TopBar {...chrome} user={auth.user} mode={store.kind} pending={tracker.pending} signInBusy={auth.busy} onSignIn={canSignIn ? auth.signInWithGoogle : undefined} onSignOut={auth.signOutUser}>
        <nav className="tabs" aria-label={t('appName')} style={cssVars({ '--i': TABS.findIndex(([k]) => k === tab) })}>
          <i className="lens" aria-hidden="true" />
          {TABS.map(([k, Icon]) => (
            <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
              <Icon size={21} aria-hidden="true" />
              <span>{t(k)}</span>
            </button>
          ))}
        </nav>
      </TopBar>

      {cloud && <ImportBanner cloud={cloud} say={say} />}

      {tab === 'today' && (
        <Today tracker={tracker} goals={goals} today={today} now={now} theme={chrome.theme} nextReminder={nextAt} incoming={incoming} onDrink={drink} onRemove={remove} onGoalMet={onGoalMet} onSettings={() => setTab('settings')} />
      )}
      {tab === 'goals' && <Goals tracker={tracker} goals={goals} today={today} onEditDaily={() => setGoalOpen(true)} onSaved={(text) => say(text, 'good')} />}
      {tab === 'calendar' && <Calendar tracker={tracker} today={today} year={calYear} onYear={setCalYear} onRemove={remove} />}
      {tab === 'reports' && (
        <Reports tracker={tracker} today={today} name={auth.user?.displayName ?? ''} mode={rep.mode} range={rep.range} onRange={(mode, range) => setReport({ mode, range })} onError={() => notify('pdfFail', 'error')} onKept={() => notify('fileKept', 'good')} />
      )}
      {tab === 'settings' && (
        <Settings tracker={tracker} profile={profile} cloud={cloud} auth={auth} chrome={chrome} canSignIn={canSignIn} notify={notify} native={native} />
      )}

      {(first || goalOpen) && <GoalDialog profile={profile} first={first} onSave={saveGoal} onClose={closeGoal} />}
      <Toast
        toast={shownToast}
        onDone={() => {
          setToast(null)
          auth.clearError()
        }}
      />
    </div>
  )
}

const DISMISS_KEY = 'pani:v1:import-dismissed'

/** After signing in, offer to move drinks logged on this device into the account. */
function ImportBanner({ cloud, say }: { cloud: CloudStore; say: (text: string, tone?: ToastMsg['tone']) => void }) {
  const { t } = useI18n()
  const [device] = useState(readDeviceData)
  const [hidden, setHidden] = useState(() => device.drinks === 0 || sessionStorage.getItem(DISMISS_KEY) === '1')
  const [busy, setBusy] = useState(false)
  if (hidden) return null
  const run = async () => {
    setBusy(true)
    try {
      await cloud.importDevice(device)
      clearDeviceData()
      setHidden(true)
      say(t('importOk', { n: device.drinks }), 'good')
    } catch (err) {
      console.error(err)
      say(t('importFail'), 'error')
      setBusy(false)
    }
  }
  return (
    <div className="banner panel" role="region" aria-label={t('importGo')}>
      <UploadCloud size={22} aria-hidden="true" />
      <p>{t('importAsk', { n: device.drinks })}</p>
      <button className="btn main sm" onClick={() => void run()} disabled={busy}>
        {t('importGo')}
      </button>
      <button
        className="btn quiet sm"
        onClick={() => {
          sessionStorage.setItem(DISMISS_KEY, '1')
          setHidden(true)
        }}
      >
        {t('importNo')}
      </button>
    </div>
  )
}
