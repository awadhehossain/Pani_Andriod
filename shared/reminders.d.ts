export interface ReminderWindow {
  every: number
  from: number
  to: number
  tz: string
}
export interface ReminderDoc extends ReminderWindow {
  /** Last time the person used the app, in ms. */
  seenAt: number
}
export const QUIET_AFTER_DAYS: number
export function localMinutes(ms: number, tz: string): number
export function inWindow(min: number, from: number, to: number): boolean
export function nextOpening(ms: number, cfg: Pick<ReminderWindow, 'from' | 'tz'>): number
export function nextReminderAt(ms: number, cfg: ReminderWindow, goalMet?: boolean): number
export function decide(doc: ReminderDoc, ms: number): { send: boolean; nextAt: number | null }
export function isPushHost(endpoint: string): boolean
