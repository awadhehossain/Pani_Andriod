import { DEFAULT_PROFILE, sanitizeProfile, type Profile } from './goal'
import { sanitizeDays, type DaysMap } from './water'

export interface SnapshotMeta {
  /** Local changes not yet confirmed by the server. */
  pending: boolean
}
type Unsub = () => void

/** What changes on one day. An entry set to null is removed. */
export interface DayPatch {
  g?: number
  h?: boolean
  e?: Record<string, number | null>
}

export interface WaterStore {
  readonly kind: 'cloud' | 'local'
  subscribeYear(year: number, onData: (days: DaysMap, meta: SnapshotMeta) => void, onError: (err: unknown) => void): Unsub
  patchDay(year: number, key: string, patch: DayPatch): Promise<void>
  subscribeProfile(onData: (p: Profile) => void, onError: (err: unknown) => void): Unsub
  saveProfile(p: Profile): Promise<void>
}

export function applyPatch(days: DaysMap, key: string, patch: DayPatch): DaysMap {
  const old = days[key]
  const e = { ...old?.e }
  for (const [id, v] of Object.entries(patch.e ?? {})) {
    if (v === null) delete e[id]
    else e[id] = v
  }
  const rec = { ...old, e }
  if (patch.g !== undefined) rec.g = patch.g
  if (patch.h !== undefined) {
    if (patch.h) rec.h = 1
    else delete rec.h
  }
  return { ...days, [key]: rec }
}

/* Local store: localStorage, for guest / device-only mode */

const YEAR_PREFIX = 'pani:v1:year:'
const PROFILE_KEY = 'pani:v1:profile'

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
const readYear = (year: number): DaysMap => sanitizeDays(read(YEAR_PREFIX + year))

export class LocalStore implements WaterStore {
  readonly kind = 'local' as const
  private yearSubs = new Map<number, Set<(d: DaysMap, m: SnapshotMeta) => void>>()

  subscribeYear(year: number, onData: (days: DaysMap, meta: SnapshotMeta) => void) {
    const set = this.yearSubs.get(year) ?? new Set()
    set.add(onData)
    this.yearSubs.set(year, set)
    onData(readYear(year), { pending: false })
    // Keep several open tabs in step.
    const onStorage = (e: StorageEvent) => {
      if (e.key === YEAR_PREFIX + year) onData(readYear(year), { pending: false })
    }
    window.addEventListener('storage', onStorage)
    return () => {
      set.delete(onData)
      window.removeEventListener('storage', onStorage)
    }
  }

  async patchDay(year: number, key: string, patch: DayPatch) {
    const days = applyPatch(readYear(year), key, patch)
    localStorage.setItem(YEAR_PREFIX + year, JSON.stringify(days))
    this.yearSubs.get(year)?.forEach((cb) => cb(days, { pending: false }))
  }

  subscribeProfile(onData: (p: Profile) => void) {
    onData(sanitizeProfile(read(PROFILE_KEY)))
    const onStorage = (e: StorageEvent) => e.key === PROFILE_KEY && onData(sanitizeProfile(read(PROFILE_KEY)))
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }

  async saveProfile(p: Profile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p))
  }
}

export interface DeviceData {
  years: { year: number; days: DaysMap }[]
  profile: Profile
  drinks: number
}

/** Everything saved on this device without an account. */
export function readDeviceData(): DeviceData {
  const years: DeviceData['years'] = []
  let drinks = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(YEAR_PREFIX)) continue
      const year = Number(k.slice(YEAR_PREFIX.length))
      const days = readYear(year)
      const n = Object.values(days).reduce((s, r) => s + Object.keys(r.e).length, 0)
      if (Number.isInteger(year) && n > 0) {
        years.push({ year, days })
        drinks += n
      }
    }
    return { years: years.sort((a, b) => a.year - b.year), profile: sanitizeProfile(read(PROFILE_KEY)), drinks }
  } catch {
    return { years: [], profile: DEFAULT_PROFILE, drinks: 0 }
  }
}

export function clearDeviceData() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(YEAR_PREFIX) || k === PROFILE_KEY)
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* storage unavailable */
  }
}
