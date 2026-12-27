import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dayKey, sameDay, type Ymd } from '../lib/dates'
import { DEFAULT_PROFILE, goalOf, type Profile } from '../lib/goal'
import { applyPatch, type DayPatch, type WaterStore } from '../lib/store'
import { recOf } from '../lib/stats'
import { HOT_DAY_ML, newEntryId, packEntry, type YearData } from '../lib/water'

export type TrackerError = 'loadFail' | 'saveFail'

/** Live data for the given years plus the profile, with changes shown before the server confirms them. */
export function useTracker(store: WaterStore, today: Ymd, extraYears: number[], onError: (e: TrackerError) => void) {
  const [data, setData] = useState<YearData>({})
  const [profile, setProfile] = useState<Profile | null>(null)
  const [pendingYears, setPendingYears] = useState<Record<number, boolean>>({})
  const latest = useRef<YearData>({})
  const report = useRef(onError)
  useEffect(() => {
    report.current = onError
  })

  const publish = useCallback((next: YearData) => {
    latest.current = next
    setData(next)
  }, [])

  const yearsKey = [...new Set([today.y - 1, today.y, ...extraYears])].sort().join(',')
  useEffect(() => {
    const years = yearsKey.split(',').map(Number)
    const stops = years.map((y) =>
      store.subscribeYear(
        y,
        (days, meta) => {
          publish({ ...latest.current, [y]: days })
          setPendingYears((p) => (p[y] === meta.pending ? p : { ...p, [y]: meta.pending }))
        },
        (err) => {
          console.error(err)
          report.current('loadFail')
        },
      ),
    )
    return () => {
      stops.forEach((s) => s())
      setPendingYears((p) => Object.fromEntries(Object.entries(p).filter(([y]) => !years.includes(Number(y)))))
    }
  }, [store, yearsKey, publish])

  useEffect(
    () =>
      store.subscribeProfile(setProfile, (err) => {
        console.error(err)
        setProfile((p) => p ?? { ...DEFAULT_PROFILE, ready: true })
        report.current('loadFail')
      }),
    [store],
  )

  const base = goalOf(profile ?? DEFAULT_PROFILE)
  const todayRec = recOf(data, today)
  const goal = base + (todayRec?.h ? HOT_DAY_ML : 0)

  const patch = useCallback(
    (day: Ymd, change: DayPatch) => {
      const key = dayKey(day.m, day.d)
      publish({ ...latest.current, [day.y]: applyPatch(latest.current[day.y] ?? {}, key, change) })
      store.patchDay(day.y, key, change).catch((err) => {
        console.error(err)
        // Take back only the entries this change touched, so later drinks stay.
        if (change.e) {
          const undo = Object.fromEntries(Object.entries(change.e).map(([id, v]) => [id, v === null ? undefined : null]))
          const e = Object.fromEntries(Object.entries(undo).filter(([, v]) => v === null)) as Record<string, null>
          publish({ ...latest.current, [day.y]: applyPatch(latest.current[day.y] ?? {}, key, { e }) })
        }
        report.current('saveFail')
      })
    },
    [store, publish],
  )

  /** The goal travels with the day: today follows the current goal, a past day keeps its own. */
  const addDrink = useCallback(
    (day: Ymd, min: number, ml: number): string => {
      const id = newEntryId()
      const g = sameDay(day, today) ? goal : (recOf(latest.current, day)?.g ?? base)
      patch(day, { g, e: { [id]: packEntry(min, ml) } })
      return id
    },
    [patch, today, goal, base],
  )
  const removeDrink = useCallback((day: Ymd, id: string) => patch(day, { e: { [id]: null } }), [patch])
  const restoreDrink = useCallback((day: Ymd, id: string, min: number, ml: number) => patch(day, { e: { [id]: packEntry(min, ml) } }), [patch])
  const setHot = useCallback((h: boolean) => patch(today, { h, g: base + (h ? HOT_DAY_ML : 0) }), [patch, today, base])

  const saveProfile = useCallback(
    (p: Profile) => {
      setProfile(p)
      store.saveProfile(p).catch((err) => {
        console.error(err)
        report.current('saveFail')
      })
      const rec = recOf(latest.current, today)
      const g = goalOf(p) + (rec?.h ? HOT_DAY_ML : 0)
      if (rec?.g && rec.g !== g) patch(today, { g })
    },
    [store, today, patch],
  )

  const pending = useMemo(() => Object.values(pendingYears).some(Boolean), [pendingYears])
  return { data, profile, goal, base, hot: !!todayRec?.h, pending, addDrink, removeDrink, restoreDrink, setHot, saveProfile }
}
export type Tracker = ReturnType<typeof useTracker>
