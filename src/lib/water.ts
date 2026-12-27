/** One day of water. `e` maps an entry id to minute*10000+ml; `g` is the goal that applied that day. */
export interface DayRec {
  g?: number
  /** 1 when the person marked the day as hot or active (+500 ml). */
  h?: 1
  e: Record<string, number>
}
/** One year: "MMDD" -> day. */
export type DaysMap = Record<string, DayRec>
export type YearData = Record<number, DaysMap | undefined>

export interface Entry {
  id: string
  /** Minutes after midnight. */
  min: number
  ml: number
}

export const MIN_ML = 50
export const MAX_ML = 1000
export const HOT_DAY_ML = 500
export const PRESETS = [100, 200, 250, 300, 500] as const

export const packEntry = (min: number, ml: number): number => min * 10000 + ml
export const unpackEntry = (id: string, v: number): Entry => ({ id, min: Math.floor(v / 10000), ml: v % 10000 })

const validEntry = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 1440 * 10000 && v % 10000 > 0

/** Time-ordered, collision-safe id, so two phones logging offline never overwrite each other. */
export const newEntryId = (now = Date.now()): string => now.toString(36) + Math.random().toString(36).slice(2, 6)

export const dayEntries = (rec: DayRec | undefined): Entry[] =>
  rec ? Object.entries(rec.e).map(([id, v]) => unpackEntry(id, v)).sort((a, b) => a.min - b.min || (a.id < b.id ? -1 : 1)) : []

export function dayTotal(rec: DayRec | undefined): number {
  let sum = 0
  if (rec) for (const v of Object.values(rec.e)) sum += v % 10000
  return sum
}

/** A day counts as met against the goal saved with that day, never today's goal. */
export const isMet = (rec: DayRec | undefined): boolean => !!rec?.g && dayTotal(rec) >= rec.g

/** Water logged in the hour up to `nowMin`, for the "slow down" notice. */
export const lastHour = (rec: DayRec | undefined, nowMin: number): number =>
  dayEntries(rec).reduce((n, e) => (e.min <= nowMin && e.min > nowMin - 60 ? n + e.ml : n), 0)

/** Keep only well-formed data, whatever was in storage. */
export function sanitizeDays(raw: unknown): DaysMap {
  const out: DaysMap = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}$/.test(k) || !v || typeof v !== 'object') continue
    const src = v as { g?: unknown; h?: unknown; e?: unknown }
    const rec: DayRec = { e: {} }
    if (typeof src.g === 'number' && src.g > 0) rec.g = src.g
    if (src.h === 1) rec.h = 1
    if (src.e && typeof src.e === 'object')
      for (const [id, n] of Object.entries(src.e as Record<string, unknown>)) if (validEntry(n)) rec.e[id] = n
    out[k] = rec
  }
  return out
}

const AMOUNT_KEY = 'pani:v1:amount'
/** The last amount chosen on this device. */
export function savedAmount(): number {
  try {
    const n = Number(localStorage.getItem(AMOUNT_KEY))
    return n >= MIN_ML && n <= MAX_ML ? n : 250
  } catch {
    return 250
  }
}
export function rememberAmount(ml: number) {
  try {
    localStorage.setItem(AMOUNT_KEY, String(ml))
  } catch {
    /* storage unavailable */
  }
}
