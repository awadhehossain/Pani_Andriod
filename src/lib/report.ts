import { addDays, daysInMonth, diffDays, weekday, ymdNum, type Ymd } from './dates'
import { bestStreak, firstLogged, recOf } from './stats'
import { dayEntries, dayTotal, isMet, type YearData } from './water'

export type RangeMode = 'day' | 'week' | 'month' | 'year' | 'custom'
export interface Range {
  start: Ymd
  end: Ymd
}

export function periodRange(mode: Exclude<RangeMode, 'custom'>, a: Ymd, weekStart: number): Range {
  switch (mode) {
    case 'day':
      return { start: a, end: a }
    case 'week': {
      const start = addDays(a, -((weekday(a) - weekStart + 7) % 7))
      return { start, end: addDays(start, 6) }
    }
    case 'month':
      return { start: { ...a, d: 1 }, end: { ...a, d: daysInMonth(a.y, a.m) } }
    case 'year':
      return { start: { y: a.y, m: 0, d: 1 }, end: { y: a.y, m: 11, d: 31 } }
  }
}

export interface DayRow {
  day: Ymd
  ml: number
  goal: number | null
  met: boolean
  /** Today, with the goal still ahead. */
  open: boolean
  drinks: number
}
export interface Bar {
  day: Ymd
  /** Total for a day, or the average per elapsed day for a month. */
  ml: number
  met: boolean
  future: boolean
}
export interface Report extends Range {
  rows: DayRow[]
  total: number
  elapsed: number
  average: number
  met: number
  streak: number
  best: DayRow | null
  drinks: number
  /** ml logged in each hour of the day. */
  hours: number[]
  byMonth: boolean
  bars: Bar[]
}

export const yearsIn = ({ start, end }: Range): number[] =>
  Array.from({ length: end.y - start.y + 1 }, (_, i) => start.y + i)

export function buildReport(data: YearData, { start, end }: Range, today: Ymd): Report {
  const n = diffDays(start, end) + 1
  const rows: DayRow[] = []
  const recs = []
  const hours = new Array<number>(24).fill(0)
  let drinks = 0
  const t = ymdNum(today)
  const since = firstLogged(data, today)
  for (let i = 0; i < n; i++) {
    const day = addDays(start, i)
    if (ymdNum(day) > t) break
    if (ymdNum(day) < since) continue
    const rec = recOf(data, day)
    const entries = dayEntries(rec)
    for (const e of entries) hours[Math.floor(e.min / 60)] += e.ml
    drinks += entries.length
    recs.push(rec)
    rows.push({ day, ml: dayTotal(rec), goal: rec?.g ?? null, met: isMet(rec), open: ymdNum(day) === t && !isMet(rec), drinks: entries.length })
  }
  const total = rows.reduce((s, r) => s + r.ml, 0)
  const byMonth = n > 62
  const bars: Bar[] = []
  if (!byMonth) {
    const byDay = new Map(rows.map((r) => [ymdNum(r.day), r]))
    for (let i = 0; i < n; i++) {
      const day = addDays(start, i)
      const row = byDay.get(ymdNum(day))
      bars.push({ day, ml: row?.ml ?? 0, met: row?.met ?? false, future: ymdNum(day) > t })
    }
  } else {
    for (let m = { ...start, d: 1 }; ymdNum(m) <= ymdNum(end); m = m.m === 11 ? { y: m.y + 1, m: 0, d: 1 } : { ...m, m: m.m + 1 }) {
      const own = rows.filter((r) => r.day.y === m.y && r.day.m === m.m)
      bars.push({
        day: m,
        ml: own.length ? Math.round(own.reduce((s, r) => s + r.ml, 0) / own.length) : 0,
        met: false,
        future: ymdNum(m) > t,
      })
    }
  }
  return {
    start,
    end,
    rows,
    total,
    elapsed: rows.length,
    average: rows.length ? Math.round(total / rows.length) : 0,
    met: rows.filter((r) => r.met).length,
    streak: bestStreak(recs),
    best: rows.reduce<DayRow | null>((b, r) => (r.ml > (b?.ml ?? 0) ? r : b), null),
    drinks,
    hours,
    byMonth,
    bars,
  }
}
