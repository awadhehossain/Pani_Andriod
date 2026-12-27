/** A calendar day with a 0-based month, like JavaScript's Date. */
export interface Ymd {
  y: number
  m: number
  d: number
}

export const MIN_YEAR = 2020
export const MAX_YEAR = 2100

export const todayYmd = (now = new Date()): Ymd => ({ y: now.getFullYear(), m: now.getMonth(), d: now.getDate() })
export const toDate = ({ y, m, d }: Ymd): Date => new Date(y, m, d)
export const daysInMonth = (y: number, m: number): number => new Date(y, m + 1, 0).getDate()
/** Sortable number, e.g. 2027-03-05 -> 20270305. */
export const ymdNum = ({ y, m, d }: Ymd): number => y * 10000 + (m + 1) * 100 + d
export const sameDay = (a: Ymd, b: Ymd): boolean => ymdNum(a) === ymdNum(b)
const pad = (n: number) => String(n).padStart(2, '0')
/** Storage key for a day inside its year document: "MMDD". */
export const dayKey = (m: number, d: number): string => pad(m + 1) + pad(d)
export const isoDay = ({ y, m, d }: Ymd): string => `${y}-${pad(m + 1)}-${pad(d)}`
export function parseIso(s: string): Ymd | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!x) return null
  const day = { y: +x[1], m: +x[2] - 1, d: +x[3] }
  return sameDay(todayYmd(toDate(day)), day) ? day : null
}
export const addDays = (day: Ymd, delta: number): Ymd => todayYmd(new Date(day.y, day.m, day.d + delta))
export const weekday = (day: Ymd): number => toDate(day).getDay()
/** Days from a to b (b - a). Noon-based so daylight saving never shifts the count. */
export const diffDays = (a: Ymd, b: Ymd): number => Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 864e5)
export const clampYear = (y: number): number => Math.min(MAX_YEAR, Math.max(MIN_YEAR, y))
export const nowMinutes = (now = new Date()): number => now.getHours() * 60 + now.getMinutes()
/** "HH:MM" for <input type="time">. */
export const minToTime = (min: number): string => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
export function timeToMin(s: string): number | null {
  const x = /^(\d{2}):(\d{2})/.exec(s)
  return x ? Math.min(1439, +x[1] * 60 + +x[2]) : null
}
