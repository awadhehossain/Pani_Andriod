import { QUIET_AFTER_DAYS, nextReminderAt, type ReminderWindow } from '../../shared/reminders.js'

const DAY = 86_400_000
/** Android allows an app 500 alarms. This is enough for a week at the usual spacing. */
export const MAX_REMINDERS = 120

/**
 * Every reminder to book from now, so they arrive with the app closed. The first is counted from the last
 * drink; the rest assume nobody answers. Each drink, and each opening of the app, books them all afresh.
 */
export function planReminders(now: number, lastDrink: number, win: ReminderWindow, goalMet: boolean): number[] {
  let at = nextReminderAt(lastDrink || now, win, goalMet)
  if (at < now + 60_000) at = nextReminderAt(now, win, goalMet)
  const out: number[] = []
  while (at <= now + QUIET_AFTER_DAYS * DAY && out.length < MAX_REMINDERS) {
    out.push(at)
    at = nextReminderAt(at, win)
  }
  return out
}
