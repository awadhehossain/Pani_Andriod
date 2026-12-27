import { useMemo } from 'react'
import { Flame } from 'lucide-react'
import type { Tracker } from '../hooks/useTracker'
import { cssVars } from '../lib/css'
import { addDays, weekday, ymdNum, type Ymd } from '../lib/dates'
import { useI18n } from '../lib/i18n'
import { bestStreakInYear, currentStreak, pct, recOf } from '../lib/stats'
import { dayTotal, isMet } from '../lib/water'

/** Days in a row with the goal met, and the last seven days as small glasses. */
export function Streak({ tracker: { data, base }, today, className = '' }: { tracker: Tracker; today: Ymd; className?: string }) {
  const { t, days, weekdaysShort } = useI18n()
  const streak = useMemo(() => currentStreak(data, today), [data, today])
  const best = useMemo(() => bestStreakInYear(data[today.y], today.y), [data, today.y])
  return (
    <section className={`streak ${className}${streak ? ' lit' : ''}`} aria-labelledby="streak-title">
      <Flame size={34} aria-hidden="true" />
      <div>
        <h2 id="streak-title">{t('streak')}</h2>
        <strong>{days(streak)}</strong>
        <span className="soft">{streak === 0 ? t('streakZero') : t('bestThisYear', { x: days(best) })}</span>
      </div>
      <ul className="seven" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(today, i - 6)
          const rec = recOf(data, day)
          return (
            <li key={ymdNum(day)} className={isMet(rec) ? 'met' : ''} style={cssVars({ '--f': `${Math.min(88, 0.88 * pct(dayTotal(rec), rec?.g ?? base))}%` })}>
              <i>
                <b />
              </i>
              <span>{weekdaysShort[weekday(day)]}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
