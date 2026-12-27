import { useMemo } from 'react'
import { BellRing, TriangleAlert } from 'lucide-react'
import type { Theme } from '../hooks/useTheme'
import type { Tracker } from '../hooks/useTracker'
import { nowMinutes, ymdNum, type Ymd } from '../lib/dates'
import type { GoalKind, GoalProgress } from '../lib/goals'
import { useI18n } from '../lib/i18n'
import { recOf } from '../lib/stats'
import { FACTS } from '../lib/strings'
import { HOT_DAY_ML, dayEntries, lastHour, type Entry } from '../lib/water'
import { Entries } from './Entries'
import { Stage } from './Stage'
import { Streak } from './Streak'

interface Props {
  tracker: Tracker
  goals: GoalProgress[]
  today: Ymd
  now: Date
  theme: Theme
  nextReminder: number | null
  incoming: { id: number; ml: number } | null
  onDrink: (ml: number) => void
  onRemove: (day: Ymd, e: Entry) => void
  onGoalMet: (kind: GoalKind) => void
  onSettings: () => void
}

/** NIOSH's advice is at most 48 US fluid ounces (1.4 L) an hour. We speak up at 1 L. */
const HOUR_NOTICE = 1000
const HOUR_LIMIT = 1400

export function Today({ tracker, goals, today, now, theme, nextReminder, incoming, onDrink, onRemove, onGoalMet, onSettings }: Props) {
  const { t, vol, time, lang } = useI18n()
  const { data, hot, setHot } = tracker
  const rec = recOf(data, today)
  const entries = useMemo(() => dayEntries(rec), [rec])
  const recent = lastHour(rec, nowMinutes(now))
  const fact = FACTS[ymdNum(today) % FACTS.length]
  const next = nextReminder ? new Date(nextReminder) : null

  return (
    <main className="page">
      <Stage
        goals={goals}
        theme={theme}
        onDrink={onDrink}
        onGoalMet={onGoalMet}
        incoming={incoming}
        note={
          recent >= HOUR_NOTICE && (
            <p className="notice warn" role="alert">
              <TriangleAlert size={18} /> <span>{t('slowDown', { x: vol(recent), y: vol(HOUR_LIMIT) })}</span>
            </p>
          )
        }
      />
      <div className="today-grid">
        <section className="panel drinks" aria-labelledby="drinks-title">
          <h2 id="drinks-title">{t('todaysDrinks')}</h2>
          <Entries entries={entries} empty={t('noDrinks')} onRemove={(e) => onRemove(today, e)} />
        </section>
        <div className="today-side">
          <Streak tracker={tracker} today={today} className="panel" />
          <section className="panel day-options">
          <label className="switch-row">
            <span>
              <b>{t('hotDay')}</b>
              <small>{t('hotDayB', { x: vol(HOT_DAY_ML) })}</small>
            </span>
            <input type="checkbox" role="switch" checked={hot} onChange={(e) => setHot(e.target.checked)} />
          </label>
          <p className="remind-row">
            <BellRing size={18} aria-hidden="true" />
            <span>{next ? t('nextReminder', { t: time(nowMinutes(next)) }) : t('remindersOff')}</span>
            <button className="link" onClick={onSettings}>
              {next ? t('change') : t('turnOn')}
            </button>
          </p>
          </section>
        </div>
        <blockquote className="fact">{fact[lang]}</blockquote>
      </div>
    </main>
  )
}
