import { addDays, dayKey, daysInMonth, ymdNum, type Ymd } from './dates'
import { dayTotal, isMet, type DayRec, type DaysMap, type YearData } from './water'

export const recOf = (data: YearData, day: Ymd): DayRec | undefined => data[day.y]?.[dayKey(day.m, day.d)]

/** The first day with anything logged, as a sortable number. Days before it are not held against anyone. */
export function firstLogged(data: YearData, today: Ymd): number {
  for (const y of Object.keys(data).map(Number).sort((a, b) => a - b)) {
    const key = Object.keys(data[y] ?? {}).filter((k) => dayTotal(data[y]![k]) > 0).sort()[0]
    if (key) return y * 10000 + Number(key)
  }
  return ymdNum(today)
}

/** How many days of this month have already started. */
export function elapsedDays(y: number, m: number, today: Ymd): number {
  const total = daysInMonth(y, m)
  if (ymdNum(today) < ymdNum({ y, m, d: 1 })) return 0
  return y === today.y && m === today.m ? today.d : total
}

export interface MonthStats {
  ml: number
  met: number
  logged: number
  elapsed: number
}

export function monthStats(days: DaysMap | undefined, y: number, m: number, today: Ymd, since = 0): MonthStats {
  const last = elapsedDays(y, m, today)
  let elapsed = 0
  let ml = 0
  let met = 0
  let logged = 0
  for (let d = 1; d <= last; d++) {
    if (ymdNum({ y, m, d }) < since) continue
    elapsed++
    const rec = days?.[dayKey(m, d)]
    const t = dayTotal(rec)
    ml += t
    if (t > 0) logged++
    if (isMet(rec)) met++
  }
  return { ml, met, logged, elapsed }
}

/** Days in a row the goal was met. An unfinished today doesn't break the streak. */
export function currentStreak(data: YearData, today: Ymd): number {
  let day = isMet(recOf(data, today)) ? today : addDays(today, -1)
  let streak = 0
  while (data[day.y] !== undefined && isMet(recOf(data, day))) {
    streak++
    day = addDays(day, -1)
  }
  return streak
}

export function bestStreak(recs: Iterable<DayRec | undefined>): number {
  let best = 0
  let run = 0
  for (const r of recs) {
    run = isMet(r) ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}

export function bestStreakInYear(days: DaysMap | undefined, y: number): number {
  const list: (DayRec | undefined)[] = []
  for (let m = 0; m < 12; m++) for (let d = 1; d <= daysInMonth(y, m); d++) list.push(days?.[dayKey(m, d)])
  return bestStreak(list)
}

export const pct = (a: number, b: number): number => (b > 0 ? Math.round((a / b) * 100) : 0)

/** Heatmap step 0-5. 5 is reserved for a met goal. */
export function heatLevel(rec: DayRec | undefined): number {
  const t = dayTotal(rec)
  if (t === 0) return 0
  if (isMet(rec)) return 5
  return Math.min(4, 1 + Math.floor((t / (rec?.g ?? 2000)) * 4))
}
