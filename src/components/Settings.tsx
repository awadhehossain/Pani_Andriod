import { useState, type ReactNode } from 'react'
import type { AuthApi } from '../hooks/useAuth'
import { reminderWindow } from '../hooks/useReminders'
import type { NativeReminders } from '../hooks/useNativeReminders'
import type { Tracker } from '../hooks/useTracker'
import { nextReminderAt } from '../../shared/reminders.js'
import type { CloudStore } from '../lib/cloudStore'
import { isoDay, minToTime, timeToMin, todayYmd } from '../lib/dates'
import type { Profile, ReminderPrefs } from '../lib/goal'
import { useI18n } from '../lib/i18n'
import { askPermission, notifySupport, pushAvailable, subscribePush, unsubscribePush, type NotifySupport } from '../lib/notify'
import { isNative } from '../lib/platform'
import { saveFile } from '../lib/saveFile'
import { clearDeviceData, readDeviceData } from '../lib/store'
import type { Key } from '../lib/strings'
import { GoogleIcon } from './icons'
import { Modal } from './Modal'
import type { Chrome } from './TopBar'

const EVERY: [number, Key][] = [[30, 'e30'], [60, 'e60'], [90, 'e90'], [120, 'e120'], [180, 'e180'], [240, 'e240']]

interface Props {
  tracker: Tracker
  profile: Profile
  cloud: CloudStore | null
  auth: AuthApi
  chrome: Chrome
  canSignIn: boolean
  notify: (key: Key, tone?: 'info' | 'error' | 'good') => void
  native: NativeReminders
}

export function Settings({ tracker, profile, cloud, auth, chrome, canSignIn, notify, native }: Props) {
  const { t, lang, weekdays } = useI18n()
  const [webSupport, setSupport] = useState<NotifySupport>(notifySupport)
  const support: NotifySupport = !isNative ? webSupport : native.permission === 'denied' ? 'blocked' : 'ok'
  const isOn = profile.remind.on && support === 'ok' && (!isNative || native.permission === 'granted')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const r = profile.remind
  const save = (p: Partial<Profile>) => tracker.saveProfile({ ...profile, ...p })
  const setRemind = (p: Partial<ReminderPrefs>) => save({ remind: { ...r, ...p } })

  const toggleReminders = async (on: boolean) => {
    if (!on) {
      setRemind({ on: false })
      if (cloud) await Promise.all([cloud.stopReminders(), unsubscribePush()]).catch((err) => console.warn(err))
      return
    }
    setBusy(true)
    try {
      if (isNative) {
        if (!(await native.allow())) return
        setRemind({ on: true })
        notify('testOn', 'good')
        return
      }
      const ok = await askPermission()
      setSupport(notifySupport())
      if (!ok) return
      if (cloud && pushAvailable()) {
        try {
          const { id, sub } = await subscribePush()
          await cloud.addPushSub(id, sub)
          const win = reminderWindow(profile)
          await cloud.saveReminder(win, nextReminderAt(Date.now(), win), lang)
        } catch (err) {
          console.warn(err)
          setRemind({ on: true })
          notify('pushFail', 'error')
          return
        }
      }
      setRemind({ on: true })
      notify('testOn', 'good')
    } finally {
      setBusy(false)
    }
  }

  const exportAll = async () => {
    try {
      const all = cloud ? await cloud.exportAll() : { profile, years: Object.fromEntries(readDeviceData().years.map((y) => [y.year, y.days])) }
      const about = 'days: MMDD. g: goal in ml. e: one number per drink = minutes after midnight * 10000 + ml.'
      const kept = await saveFile(JSON.stringify({ app: 'Pani', about, ...all }, null, 2), `pani-data-${isoDay(todayYmd())}.json`, 'application/json')
      if (kept) notify('fileKept', 'good')
    } catch (err) {
      console.error(err)
      notify('loadFail', 'error')
    }
  }

  const deleteAll = async () => {
    setBusy(true)
    try {
      if (cloud) {
        await auth.deleteAccount(() => cloud.deleteAll())
      } else {
        clearDeviceData()
        auth.leaveGuest()
      }
    } catch (err) {
      console.error(err)
      setConfirm(false)
      notify('deleteFail', 'error')
    } finally {
      setBusy(false)
    }
  }

  const timeField = (label: string, k: 'from' | 'to' | 'iftar' | 'sehri') => (
    <label className="inline-field">
      {label}
      <input
        type="time"
        value={minToTime(r[k])}
        onChange={(e) => {
          const min = timeToMin(e.target.value)
          if (min !== null) setRemind({ [k]: min })
        }}
      />
    </label>
  )

  return (
    <main className="page settings">
      <h1>{t('settings')}</h1>

      <Section title={t('reminders')}>
        <label className="switch-row">
          <span>
            <b>{t('remindMe')}</b>
            <small>{isNative ? t('remindNative') : cloud && pushAvailable() ? t('remindPush') : canSignIn ? t('remindOpenGuest') : t('remindOpen')}</small>
          </span>
          <input type="checkbox" role="switch" checked={isOn} disabled={busy || support === 'unsupported' || support === 'ios-install'} onChange={(e) => void toggleReminders(e.target.checked)} />
        </label>
        {support !== 'ok' && <p className="notice">{t(support === 'blocked' ? (isNative ? 'blockedNative' : 'blocked') : support === 'ios-install' ? 'remindIos' : 'unsupported')}</p>}
        <div className="fields">
          <label className="inline-field">
            {t('every')}
            <select value={r.every} onChange={(e) => setRemind({ every: Number(e.target.value) })}>
              {EVERY.map(([v, k]) => (
                <option key={v} value={v}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
          {!r.ramadan && timeField(t('from'), 'from')}
          {!r.ramadan && timeField(t('to'), 'to')}
          {r.ramadan && timeField(t('iftar'), 'iftar')}
          {r.ramadan && timeField(t('sehri'), 'sehri')}
        </div>
        <label className="switch-row">
          <span>
            <b>{t('ramadan')}</b>
            <small>{t('ramadanB')}</small>
          </span>
          <input type="checkbox" role="switch" checked={r.ramadan} onChange={(e) => setRemind({ ramadan: e.target.checked })} />
        </label>
        {isNative && isOn && <p className="fine">{t('batteryTip')}</p>}
      </Section>

      <Section title={`${t('language')}, ${t('theme')}`}>
        <div className="set-row">
          <b>{t('language')}</b>
          <div className="seg small" role="group" aria-label={t('language')}>
            <button lang="bn" aria-pressed={lang === 'bn'} onClick={() => lang !== 'bn' && chrome.onToggleLang()}>
              বাংলা
            </button>
            <button lang="en" aria-pressed={lang === 'en'} onClick={() => lang !== 'en' && chrome.onToggleLang()}>
              English
            </button>
          </div>
        </div>
        <div className="set-row">
          <b>{t('theme')}</b>
          <div className="seg small" role="group" aria-label={t('theme')}>
            {(['light', 'dark'] as const).map((v) => (
              <button key={v} aria-pressed={chrome.theme === v} onClick={() => chrome.theme !== v && chrome.onToggleTheme()}>
                {t(v)}
              </button>
            ))}
          </div>
        </div>
        <label className="set-row">
          <b>{t('weekStart')}</b>
          <select value={profile.weekStart} onChange={(e) => save({ weekStart: Number(e.target.value) as Profile['weekStart'] })}>
            {([6, 0, 1] as const).map((d) => (
              <option key={d} value={d}>
                {weekdays[d]}
              </option>
            ))}
          </select>
        </label>
      </Section>

      <Section title={t('data')}>
        {canSignIn && !cloud && (
          <div className="set-row">
            <span>
              <b>{t('footLocal')}</b>
              <small>
                {t('footSignin')} {t('footSignin2')}
              </small>
            </span>
            <button className="btn quiet sm" onClick={auth.signInWithGoogle} disabled={auth.busy}>
              <GoogleIcon size={16} /> {t('signIn')}
            </button>
          </div>
        )}
        <div className="set-row">
          <span>
            <b>{t('exportAll')}</b>
            <small>{t('exportAllB')}</small>
          </span>
          <button className="btn quiet sm" onClick={() => void exportAll()}>
            JSON
          </button>
        </div>
        <div className="set-row">
          <span>
            <b>{t(cloud ? 'deleteAcc' : 'deleteDev')}</b>
            <small>{t(cloud ? 'deleteAccB' : 'deleteDevB')}</small>
          </span>
          <button className="btn danger sm" onClick={() => setConfirm(true)}>
            {t('deleteGo')}
          </button>
        </div>
      </Section>
      <p className="soft foot">{t(cloud ? 'footCloud' : 'footLocal')}</p>

      {confirm && (
        <Modal title={t('deleteAsk')} onClose={() => !busy && setConfirm(false)}>
          <p>{t('deleteAskB')}</p>
          {cloud && <p className="soft">{t('deleteReauth')}</p>}
          <div className="modal-actions">
            <button className="btn quiet" onClick={() => setConfirm(false)} disabled={busy}>
              {t('cancel')}
            </button>
            <button className="btn danger" onClick={() => void deleteAll()} disabled={busy}>
              {t(busy ? 'deleting' : 'deleteGo')}
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="set-sec">
      <h2>{title}</h2>
      <div className="panel">{children}</div>
    </section>
  )
}
