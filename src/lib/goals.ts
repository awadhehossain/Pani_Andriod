import { addDays, diffDays, ymdNum, type Ymd } from './dates'
import { PERIODS, type Period, type Profile } from './goal'
import { periodRange, type Range } from './report'
import { firstLogged, recOf } from './stats'
import type { Key } from './strings'
import { dayTotal, type YearData } from './water'

export type GoalKind = 'day' | Period
export const GOAL_NAME: Record<GoalKind, Key> = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' }

export interface GoalProgress {
  kind: GoalKind
  on: boolean
  range: Range
  total: number
  target: number
  /** 0-1 and beyond. */
  share: number
  met: boolean
  left: number
  /** What each remaining day needs, today included. */
  perDay: number
}

const ymd = (n: number): Ymd => ({ y: Math.floor(n / 10000), m: (Math.floor(n / 100) % 100) - 1, d: n % 100 })

/** Work out what is left and what each remaining day needs. */
export const measure = (g: Pick<GoalProgress, 'kind' | 'on' | 'range' | 'total' | 'target'>, today: Ymd): GoalProgress => {
  const left = Math.max(0, g.target - g.total)
  const days = Math.max(1, diffDays(today, g.range.end) + 1)
  return { ...g, share: g.target ? g.total / g.target : 0, met: g.total >= g.target, left, perDay: Math.ceil(left / days / 10) * 10 }
}

/**
 * Progress of every goal. A week, month or year that follows the daily goal asks for one daily goal per
 * day, counting from the first day anything was logged, so starting mid-year never leaves a person behind.
 */
export function goalProgress(data: YearData, profile: Profile, today: Ymd, todayGoal: number, base: number): GoalProgress[] {
  const day = measure({ kind: 'day', on: true, range: { start: today, end: today }, total: dayTotal(recOf(data, today)), target: todayGoal }, today)
  const since = firstLogged(data, today)
  return [
    day,
    ...PERIODS.map((kind) => {
      const range = periodRange(kind, today, profile.weekStart)
      const from = ymdNum(range.start) < since ? ymd(since) : range.start
      let total = 0
      for (let d = from; ymdNum(d) <= ymdNum(today); d = addDays(d, 1)) total += dayTotal(recOf(data, d))
      const { on, ml } = profile.goals[kind]
      return measure({ kind, on, range, total, target: ml ?? base * (diffDays(from, range.end) + 1) }, today)
    }),
  ]
}

/** The same goal with some water taken off, for a drink still being swallowed. */
export function without(g: GoalProgress, ml: number): GoalProgress {
  if (!ml) return g
  const total = Math.max(0, g.total - ml)
  return { ...g, total, share: g.target ? total / g.target : 0, met: total >= g.target, left: Math.max(0, g.target - total) }
}

/** The biggest goal that this much water completes, if any. */
export function completes(goals: GoalProgress[], ml: number): GoalKind | null {
  return goals.filter((g) => g.on && !g.met && g.total + ml >= g.target).at(-1)?.kind ?? null
}
