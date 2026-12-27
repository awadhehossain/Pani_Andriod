export const MIN_GOAL = 500
export const MAX_GOAL = 6000
export const DEFAULT_GOAL = 2000
export const AGE_RANGE = [4, 110] as const
export const WEIGHT_RANGE = [10, 250] as const

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/**
 * Suggested water per day from age and weight, in ml.
 * The limits sit around EFSA's reference intakes for drinks: about 1.3 L at ages 4-8,
 * 1.5-1.7 L at 9-13, then 1.6 L (women) and 2.0 L (men), with room for heavier bodies.
 */
export function suggestGoal(age: number, weight: number): number {
  const [perKg, lo, hi] = age < 9 ? [60, 1100, 1400] : age < 14 ? [45, 1400, 1800] : [30, 1500, 3000]
  return Math.round(clamp(weight * perKg, lo, hi) / 50) * 50
}

export interface ReminderPrefs {
  on: boolean
  every: number
  from: number
  to: number
  ramadan: boolean
  iftar: number
  sehri: number
}

/** A goal longer than a day. `ml` is null when it follows the daily goal. */
export interface PeriodGoal {
  on: boolean
  ml: number | null
}
export const PERIODS = ['week', 'month', 'year'] as const
export type Period = (typeof PERIODS)[number]
/** Smallest and largest targets a person can set, in ml. */
export const PERIOD_LIMITS: Record<Period, readonly [number, number]> = {
  week: [1000, 42000],
  month: [5000, 190000],
  year: [10000, 2200000],
}

export interface Profile {
  age: number | null
  weight: number | null
  goalMode: 'auto' | 'custom'
  customGoal: number
  goals: Record<Period, PeriodGoal>
  weekStart: 0 | 1 | 6
  /** False until the person has set or skipped their goal. */
  ready: boolean
  remind: ReminderPrefs
}

export const DEFAULT_PROFILE: Profile = {
  age: null,
  weight: null,
  goalMode: 'auto',
  customGoal: DEFAULT_GOAL,
  goals: { week: { on: true, ml: null }, month: { on: true, ml: null }, year: { on: true, ml: null } },
  weekStart: 0,
  ready: false,
  remind: { on: false, every: 90, from: 8 * 60, to: 22 * 60, ramadan: false, iftar: 18 * 60, sehri: 4 * 60 + 30 },
}

export const goalOf = (p: Profile): number =>
  p.goalMode === 'custom' ? p.customGoal : p.age && p.weight ? suggestGoal(p.age, p.weight) : DEFAULT_GOAL

const num = (v: unknown, lo: number, hi: number, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : dflt

export function sanitizeProfile(raw: unknown): Profile {
  const d = DEFAULT_PROFILE
  if (!raw || typeof raw !== 'object') return d
  const s = raw as Record<string, unknown>
  const g = (s.goals && typeof s.goals === 'object' ? s.goals : {}) as Record<string, { on?: unknown; ml?: unknown } | undefined>
  const period = (p: Period): PeriodGoal => ({ on: g[p]?.on !== false, ml: typeof g[p]?.ml === 'number' ? num(g[p]!.ml, ...PERIOD_LIMITS[p], d.customGoal) : null })
  const r = (s.remind && typeof s.remind === 'object' ? s.remind : {}) as Record<string, unknown>
  return {
    age: typeof s.age === 'number' ? num(s.age, ...AGE_RANGE, 25) : null,
    weight: typeof s.weight === 'number' ? num(s.weight, ...WEIGHT_RANGE, 60) : null,
    goalMode: s.goalMode === 'custom' ? 'custom' : 'auto',
    customGoal: num(s.customGoal, MIN_GOAL, MAX_GOAL, d.customGoal),
    goals: { week: period('week'), month: period('month'), year: period('year') },
    weekStart: s.weekStart === 1 || s.weekStart === 6 ? s.weekStart : 0,
    ready: s.ready === true,
    remind: {
      on: r.on === true,
      every: num(r.every, 30, 240, d.remind.every),
      from: num(r.from, 0, 1439, d.remind.from),
      to: num(r.to, 0, 1439, d.remind.to),
      ramadan: r.ramadan === true,
      iftar: num(r.iftar, 0, 1439, d.remind.iftar),
      sehri: num(r.sehri, 0, 1439, d.remind.sehri),
    },
  }
}
