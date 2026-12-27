import { describe, expect, it } from 'vitest'
import { MAX_REMINDERS, planReminders } from '../lib/schedule'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
const day = { from: 8 * 60, to: 22 * 60, every: 120, tz }
const hours = (list: number[], d: number) => list.filter((t) => new Date(t).getDate() === d).map((t) => new Date(t).getHours())

describe('planReminders', () => {
  it('is never in the past, never repeated, and always in order', () => {
    const now = at(20, 13, 5)
    const list = planReminders(now, at(20, 12, 50), day, false)
    expect(list.length).toBeGreaterThan(0)
    expect(list.length).toBeLessThanOrEqual(MAX_REMINDERS)
    expect(list.every((t) => t > now)).toBe(true)
    expect([...list].sort((a, b) => a - b)).toEqual(list)
    expect(new Set(list).size).toBe(list.length)
  })

  it('counts from the last drink today', () => {
    expect(planReminders(at(20, 13), at(20, 12, 30), day, false)[0]).toBe(at(20, 14, 30))
  })

  it('stays quiet for the rest of the day once the goal is met', () => {
    const list = planReminders(at(20, 13), at(20, 12, 30), day, true)
    expect(hours(list, 20)).toEqual([])
    expect(hours(list, 21).length).toBeGreaterThan(0)
  })

  it('keeps inside the hours that were chosen', () => {
    for (const t of planReminders(at(20, 23, 30), at(20, 21), day, false)) {
      const min = new Date(t).getHours() * 60 + new Date(t).getMinutes()
      expect(min).toBeGreaterThanOrEqual(day.from)
      expect(min).toBeLessThanOrEqual(day.to)
    }
  })

  it('works for hours that run past midnight', () => {
    const night = { from: 18 * 60, to: 4 * 60, every: 60, tz }
    for (const t of planReminders(at(20, 12), 0, night, false)) {
      const h = new Date(t).getHours() + new Date(t).getMinutes() / 60
      expect(h >= 18 || h <= 4).toBe(true)
    }
  })

  it('never goes over the limit, even for the shortest gap', () => {
    expect(planReminders(at(20, 0), 0, { from: 0, to: 1439, every: 15, tz }, false).length).toBeLessThanOrEqual(MAX_REMINDERS)
  })
})
