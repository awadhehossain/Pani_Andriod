/**
 * Reminder timing, shared by the app (src/) and the sender (api/send-reminders.js),
 * so the phone and the server always agree on when the next reminder is due.
 */

const MIN = 60_000

/** Minutes after midnight in a time zone. */
export function localMinutes(ms, tz) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms)
  const get = (type) => Number(parts.find((p) => p.type === type).value)
  return get('hour') * 60 + get('minute')
}

/** Is a minute inside from..to? The window may cross midnight (iftar to sehri). from === to means all day. */
export function inWindow(min, from, to) {
  if (from === to) return true
  return from < to ? min >= from && min <= to : min >= from || min <= to
}

/** The next time the window opens, strictly after `ms`. */
export function nextOpening(ms, { from, tz }) {
  const wait = (from - localMinutes(ms, tz) + 1440) % 1440 || 1440
  return Math.floor(ms / MIN) * MIN + wait * MIN
}

/** When to remind next, counting from a drink or from the last reminder. */
export function nextReminderAt(ms, cfg, goalMet = false) {
  if (goalMet) return nextOpening(ms, cfg)
  const at = ms + cfg.every * MIN
  return inWindow(localMinutes(at, cfg.tz), cfg.from, cfg.to) ? at : nextOpening(at, cfg)
}

const DAY = 24 * 60 * MIN
export const QUIET_AFTER_DAYS = 7

/**
 * What the server should do with a reminder that has come due.
 * send: notify now. nextAt: when to look again (null = stop, the person hasn't opened the app for a week).
 */
export function decide(doc, ms) {
  if (ms - doc.seenAt > QUIET_AFTER_DAYS * DAY) return { send: false, nextAt: null }
  if (!inWindow(localMinutes(ms, doc.tz), doc.from, doc.to)) return { send: false, nextAt: nextOpening(ms, doc) }
  return { send: true, nextAt: nextReminderAt(ms, doc) }
}

/** Browsers' own push services. The server never sends to any other address. */
export function isPushHost(endpoint) {
  try {
    const u = new URL(endpoint)
    return (
      u.protocol === 'https:' &&
      /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname)
    )
  } catch {
    return false
  }
}
