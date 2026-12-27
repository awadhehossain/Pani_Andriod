import { describe, expect, it } from 'vitest'
import { decide, inWindow, isPushHost, nextReminderAt } from '../../shared/reminders.js'

const tz = 'Asia/Dhaka' // UTC+6
const at = (h: number, m = 0, d = 26) => Date.UTC(2026, 11, d, h - 6, m)
const day = { every: 90, from: 8 * 60, to: 22 * 60, tz }
const ramadan = { every: 60, from: 18 * 60, to: 4 * 60 + 30, tz }

describe('reminders', () => {
  it('counts from the last drink', () => expect(nextReminderAt(at(10), day)).toBe(at(11, 30)))
  it('waits for morning when the next one would be too late', () => expect(nextReminderAt(at(21), day)).toBe(at(8, 0, 27)))
  it('goes quiet until the next window once the goal is met', () => {
    expect(nextReminderAt(at(15), day, true)).toBe(at(8, 0, 27))
    expect(nextReminderAt(at(20), ramadan, true)).toBe(at(18, 0, 27))
  })
  it('crosses midnight in Ramadan and stops at sehri', () => {
    expect(inWindow(30, ramadan.from, ramadan.to)).toBe(true)
    expect(inWindow(12 * 60, ramadan.from, ramadan.to)).toBe(false)
    expect(nextReminderAt(at(23, 30), ramadan)).toBe(at(0, 30, 27))
    expect(nextReminderAt(at(4), ramadan)).toBe(at(18))
  })
  it('sends inside the window, reschedules outside it, and stops after a quiet week', () => {
    expect(decide({ ...day, seenAt: at(9) }, at(12))).toEqual({ send: true, nextAt: at(13, 30) })
    expect(decide({ ...day, seenAt: at(9) }, at(23))).toEqual({ send: false, nextAt: at(8, 0, 27) })
    expect(decide({ ...day, seenAt: at(9, 0, 10) }, at(12))).toEqual({ send: false, nextAt: null })
  })
  it('only sends to real push services', () => {
    expect(isPushHost('https://fcm.googleapis.com/fcm/send/x')).toBe(true)
    expect(isPushHost('https://web.push.apple.com/x')).toBe(true)
    expect(isPushHost('https://evil.com/fcm.googleapis.com')).toBe(false)
    expect(isPushHost('https://notfcm.googleapis.com.evil.com/')).toBe(false)
    expect(isPushHost('http://fcm.googleapis.com/x')).toBe(false)
  })
})
