import { useEffect, useMemo, useState } from 'react'
import { inWindow, localMinutes, nextReminderAt, type ReminderWindow } from '../../shared/reminders.js'
import type { CloudStore } from '../lib/cloudStore'
import type { Profile } from '../lib/goal'
import { useI18n } from '../lib/i18n'
import { pushAvailable, showNow, subscribePush } from '../lib/notify'

export function reminderWindow({ remind: r }: Profile): ReminderWindow {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  return { every: r.every, from: r.ramadan ? r.iftar : r.from, to: r.ramadan ? r.sehri : r.to, tz }
}

const allowed = () => 'Notification' in window && Notification.permission === 'granted'

/**
 * Works out the next reminder, counted from the last drink. Signed in, the time goes to the server,
 * which can notify a closed app. Otherwise this page keeps its own timer.
 */
export function useReminders(profile: Profile | null, lastDrink: number, goalMet: boolean, cloud: CloudStore | null) {
  const { t, lang } = useI18n()
  const on = !!profile?.remind.on && allowed()
  const [from, setFrom] = useState(() => Date.now())
  const [subscribed, setSubscribed] = useState(false)
  const pushed = on && !!cloud && subscribed
  const windowKey = profile ? JSON.stringify(reminderWindow(profile)) : ''

  const nextAt = useMemo(() => {
    if (!on || !windowKey) return null
    const win = JSON.parse(windowKey) as ReminderWindow
    return nextReminderAt(Math.max(lastDrink, from), win, goalMet)
  }, [on, windowKey, lastDrink, from, goalMet])

  // This browser's push subscription, for reminders while the app is closed
  useEffect(() => {
    if (!on || !cloud || !pushAvailable()) return
    let alive = true
    subscribePush()
      .then(({ id, sub }) => cloud.addPushSub(id, sub))
      .then(() => alive && setSubscribed(true))
      .catch((err) => console.warn('Push is unavailable', err))
    return () => {
      alive = false
    }
  }, [on, cloud])

  useEffect(() => {
    if (!nextAt || !windowKey) return
    if (cloud && pushed) {
      const id = window.setTimeout(() => {
        cloud.saveReminder(JSON.parse(windowKey) as ReminderWindow, nextAt, lang).catch((err) => console.warn(err))
      }, 1200)
      return () => window.clearTimeout(id)
    }
    const id = window.setTimeout(
      () => {
        const win = JSON.parse(windowKey) as ReminderWindow
        if (inWindow(localMinutes(Date.now(), win.tz), win.from, win.to)) void showNow(t('nTitle'), t('nBody'))
        setFrom(Date.now())
      },
      Math.max(1000, nextAt - Date.now()),
    )
    return () => window.clearTimeout(id)
  }, [nextAt, windowKey, cloud, pushed, lang, t])

  return { nextAt, pushed }
}
