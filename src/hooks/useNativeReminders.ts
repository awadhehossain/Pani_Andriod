import { useCallback, useEffect, useState } from 'react'
import type { ReminderWindow } from '../../shared/reminders.js'
import type { Profile } from '../lib/goal'
import { useI18n } from '../lib/i18n'
import { bookReminders, getPermission, requestPermission, type Permission } from '../lib/nativeNotify'
import { planReminders } from '../lib/schedule'
import { savedAmount } from '../lib/water'
import { reminderWindow } from './useReminders'

/** Keeps Android's booked reminders in step with the settings, the drinks and the goal. */
export function useNativeReminders(profile: Profile | null, lastDrink: number, goalMet: boolean, clock: Date) {
  const { t, vol } = useI18n()
  const [permission, setPermission] = useState<Permission>('ask')
  const [opened, setOpened] = useState(0)
  const [times, setTimes] = useState<number[]>([])

  // Again each time the app comes to the front: a new day, or permission changed in Android's settings
  useEffect(() => {
    let stop: (() => void) | undefined
    let alive = true
    const refresh = () => {
      getPermission()
        .then((p) => {
          if (!alive) return
          setPermission(p)
          setOpened((n) => n + 1)
        })
        .catch((err) => console.warn(err))
    }
    refresh()
    import('@capacitor/app')
      .then(({ App }) => App.addListener('resume', refresh))
      .then((h) => {
        if (alive) stop = () => void h.remove()
        else void h.remove()
      })
      .catch((err) => console.warn(err))
    return () => {
      alive = false
      stop?.()
    }
  }, [])

  const ready = !!profile && opened > 0
  const windowKey = profile?.remind.on ? JSON.stringify(reminderWindow(profile)) : ''
  useEffect(() => {
    if (!ready) return
    const id = window.setTimeout(() => {
      const plan = windowKey && permission === 'granted' ? planReminders(Date.now(), lastDrink, JSON.parse(windowKey) as ReminderWindow, goalMet) : []
      const ml = savedAmount()
      setTimes(plan)
      void bookReminders(plan, { title: t('nTitle'), body: t('nBody'), button: t('nDrank', { x: vol(ml) }), channel: t('reminders') }, ml)
    }, 300)
    return () => window.clearTimeout(id)
  }, [ready, opened, windowKey, permission, lastDrink, goalMet, t, vol])

  /** Ask Android for permission. Returns whether reminders can now be shown. */
  const allow = useCallback(async () => {
    const p = await requestPermission()
    setPermission(p)
    return p === 'granted'
  }, [])

  return { nextAt: times.find((at) => at > clock.getTime()) ?? null, permission, allow }
}
export type NativeReminders = ReturnType<typeof useNativeReminders>
