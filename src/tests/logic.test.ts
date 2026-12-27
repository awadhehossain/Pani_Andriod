import { describe, expect, it } from 'vitest'
import { goalOf, sanitizeProfile, suggestGoal, DEFAULT_PROFILE } from '../lib/goal'
import { applyPatch } from '../lib/store'
import { dayEntries, dayTotal, isMet, lastHour, packEntry, sanitizeDays, type YearData } from '../lib/water'
import { bestStreakInYear, currentStreak, heatLevel, monthStats } from '../lib/stats'
import { buildReport, periodRange } from '../lib/report'
import { completes, goalProgress, without } from '../lib/goals'
import { parseIso } from '../lib/dates'
import { toCsv } from '../lib/exportCsv'
import { STRINGS } from '../lib/strings'
import { makeI18n } from '../lib/i18n'

const day = (g: number, ...mls: number[]) => ({ g, e: Object.fromEntries(mls.map((ml, i) => [`i${i}`, packEntry(480 + i * 60, ml)])) })

describe('goal', () => {
  it('follows age and weight, inside the safe range', () => {
    expect(suggestGoal(25, 60)).toBe(1800)
    expect(suggestGoal(25, 72)).toBe(2150)
    expect(suggestGoal(25, 40)).toBe(1500)
    expect(suggestGoal(40, 160)).toBe(3000)
    expect(suggestGoal(6, 20)).toBe(1200)
    expect(suggestGoal(11, 35)).toBe(1600)
  })
  it('prefers a custom goal and falls back to 2 litres', () => {
    expect(goalOf(DEFAULT_PROFILE)).toBe(2000)
    expect(goalOf({ ...DEFAULT_PROFILE, age: 25, weight: 60 })).toBe(1800)
    expect(goalOf({ ...DEFAULT_PROFILE, age: 25, weight: 60, goalMode: 'custom', customGoal: 2600 })).toBe(2600)
  })
  it('repairs a broken profile', () => {
    const p = sanitizeProfile({ customGoal: 99999, weekStart: 4, remind: { every: 1 }, age: 'x' })
    expect([p.customGoal, p.weekStart, p.remind.every, p.age]).toEqual([6000, 0, 30, null])
  })
})

describe('water', () => {
  it('packs, sorts and totals entries', () => {
    const rec = { g: 2000, e: { b: packEntry(700, 250), a: packEntry(5, 1000) } }
    expect(dayEntries(rec).map((e) => [e.min, e.ml])).toEqual([[5, 1000], [700, 250]])
    expect(dayTotal(rec)).toBe(1250)
  })
  it('judges a day by the goal saved with it', () => {
    expect(isMet(day(1000, 500, 500))).toBe(true)
    expect(isMet(day(1001, 500, 500))).toBe(false)
    expect(isMet({ e: { a: packEntry(1, 1000) } })).toBe(false)
  })
  it('adds up the last hour only', () => {
    const rec = { e: { a: packEntry(600, 500), b: packEntry(640, 300), c: packEntry(661, 400) } }
    expect(lastHour(rec, 661)).toBe(700)
  })
  it('drops malformed data', () => {
    expect(sanitizeDays({ '0101': { g: -4, e: { a: 'x', b: 14500250, c: 100250 } }, bad: {}, '0102': 5 })).toEqual({ '0101': { e: { c: 100250 } } })
  })
  it('merges patches without touching other entries', () => {
    let d = applyPatch({}, '0101', { g: 2000, e: { a: 10250 } })
    d = applyPatch(d, '0101', { e: { b: 20250 }, h: true })
    d = applyPatch(d, '0101', { e: { a: null } })
    expect(d['0101']).toEqual({ g: 2000, h: 1, e: { b: 20250 } })
  })
})

describe('stats', () => {
  const data: YearData = {
    2026: { '1229': day(500, 500), '1230': day(500, 500), '1231': day(500, 600) },
    2027: { '0101': day(500, 500), '0102': day(500, 100) },
  }
  it('keeps the streak through new year and an unfinished today', () => {
    expect(currentStreak(data, { y: 2027, m: 0, d: 2 })).toBe(4)
    expect(currentStreak(data, { y: 2027, m: 0, d: 3 })).toBe(0)
    expect(bestStreakInYear(data[2026], 2026)).toBe(3)
  })
  it('counts only days that have started', () => {
    expect(monthStats(data[2027], 2027, 0, { y: 2027, m: 0, d: 2 })).toEqual({ ml: 600, met: 1, logged: 2, elapsed: 2 })
    expect(monthStats(data[2027], 2027, 1, { y: 2027, m: 0, d: 2 }).elapsed).toBe(0)
  })
  it('keeps the gold step for met days', () => {
    expect([heatLevel(undefined), heatLevel(day(1000, 100)), heatLevel(day(1000, 990)), heatLevel(day(1000, 1000))]).toEqual([0, 1, 4, 5])
  })
})

describe('report', () => {
  const today = { y: 2026, m: 11, d: 26 }
  const data: YearData = { 2026: { '1224': day(1000, 500, 600), '1225': day(1000, 300), '1226': day(1000, 1000) } }
  it('finds week boundaries for each week start', () => {
    expect(periodRange('week', today, 0).start.d).toBe(20)
    expect(periodRange('week', today, 6).start.d).toBe(26)
    expect(periodRange('week', today, 1).start.d).toBe(21)
  })
  it('summarises a week and ignores future days', () => {
    const r = buildReport(data, periodRange('week', today, 1), today)
    expect([r.elapsed, r.total, r.average, r.met, r.streak, r.drinks]).toEqual([3, 2400, 800, 2, 1, 4])
    expect(r.best?.day.d).toBe(24)
    expect(r.bars).toHaveLength(7)
    expect(r.bars[6].future).toBe(true)
    expect([r.hours[8], r.hours[9]]).toEqual([1800, 600])
  })
  it('does not count days before the first drink', () => {
    const r = buildReport(data, periodRange('month', today, 0), today)
    expect([r.elapsed, r.average, r.met]).toEqual([3, 800, 2])
    expect(r.bars).toHaveLength(31)
    expect([r.bars[22].ml, r.bars[23].ml, r.bars[26].future]).toEqual([0, 1100, true])
    expect(monthStats(data[2026], 2026, 11, today, 20261224).elapsed).toBe(3)
  })
  it('groups long ranges by month', () => {
    const r = buildReport(data, periodRange('year', today, 0), today)
    expect(r.byMonth).toBe(true)
    expect(r.bars).toHaveLength(12)
    expect(r.bars[11].ml).toBe(800)
  })
  it('exports one CSV line per day', () => {
    const csv = toCsv(buildReport(data, periodRange('day', today, 0), today), makeI18n('en'))
    expect(csv.split('\r\n')).toEqual(['"Date","Water (ml)","Goal (ml)","Result","Drinks"', '"2026-12-26","1000","1000","Met","1"'])
  })
})

describe('dates and strings', () => {
  it('rejects impossible dates', () => {
    expect(parseIso('2026-02-30')).toBeNull()
    expect(parseIso('2026-12-26')).toEqual({ y: 2026, m: 11, d: 26 })
  })
  it('has the same placeholders in both languages', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    for (const k of Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[]) expect([k, vars(STRINGS.bn[k])]).toEqual([k, vars(STRINGS.en[k])])
  })
  it('tells time the Bangla way', () => {
    const { time, hour } = makeI18n('bn')
    expect([time(9 * 60 + 5), time(0), time(13 * 60 + 30), hour(20)]).toEqual(['সকাল ৯:০৫', 'রাত ১২:০০', 'দুপুর ১:৩০', 'রাত ৮টা'])
    expect(makeI18n('en').hour(0)).toBe('12 am')
  })
  it('writes Bangla digits', () => {
    expect(makeI18n('bn').vol(250)).toBe('২৫০ মি.লি.')
    expect(makeI18n('bn').vol(1250)).toBe('১.২৫ লিটার')
    expect(makeI18n('en').vol(1250)).toBe('1.25 L')
  })
})

describe('goals for the day, week, month and year', () => {
  const today = { y: 2026, m: 11, d: 26 } // Saturday
  const profile = { ...DEFAULT_PROFILE, age: 25, weight: 60 } // 1800 ml a day
  const long: YearData = { 2025: {}, 2026: { '0101': day(1800, 1000), '1221': day(1800, 1000, 800), '1225': day(1800, 500), '1226': day(1800, 700) } }
  it('follows the daily goal by default', () => {
    const [d, w, m, y] = goalProgress(long, profile, today, 1800, 1800)
    expect([d.total, d.target, d.left, d.perDay]).toEqual([700, 1800, 1100, 1100])
    expect([w.total, w.target]).toEqual([3000, 7 * 1800])
    expect([m.total, m.target]).toEqual([3000, 31 * 1800])
    expect([y.total, y.target]).toEqual([4000, 365 * 1800])
    // Saturday ends a week that starts on Sunday, so all that is left is for today
    expect(w.perDay).toBe(w.left)
  })
  it('starts counting on the first day of use', () => {
    const [, w, m, y] = goalProgress({ 2025: {}, 2026: { '1225': day(1800, 500), '1226': day(1800, 700) } }, profile, today, 1800, 1800)
    expect([w.target, m.target, y.target]).toEqual([2 * 1800, 7 * 1800, 7 * 1800])
  })
  it('uses an own target, and finds the biggest goal a drink completes', () => {
    const p = { ...profile, goals: { ...profile.goals, week: { on: true, ml: 3500 }, month: { on: false, ml: 3500 } } }
    const goals = goalProgress(long, p, today, 1800, 1800)
    expect(goals[1].target).toBe(3500)
    expect(completes(goals, 400)).toBeNull()
    expect(completes(goals, 500)).toBe('week')
    expect(completes(goals, 1100)).toBe('week')
    expect(without(goals[0], 700)).toMatchObject({ total: 0, share: 0, met: false })
  })
  it('repairs stored targets', () => {
    const { goals } = sanitizeProfile({ goals: { week: { on: false, ml: 5 }, month: 'x' } })
    expect(goals).toEqual({ week: { on: false, ml: 1000 }, month: { on: true, ml: null }, year: { on: true, ml: null } })
  })
})
