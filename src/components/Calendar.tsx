import { useMemo, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Tracker } from '../hooks/useTracker'
import { cssVars } from '../lib/css'
import { MAX_YEAR, MIN_YEAR, addDays, clampYear, dayKey, daysInMonth, minToTime, nowMinutes, sameDay, timeToMin, weekday, ymdNum, type Ymd } from '../lib/dates'
import { useI18n } from '../lib/i18n'
import { bestStreakInYear, firstLogged, heatLevel, monthStats, pct, recOf } from '../lib/stats'
import { MAX_ML, MIN_ML, dayEntries, dayTotal, isMet, type Entry } from '../lib/water'
import { Entries } from './Entries'

interface Props {
  tracker: Tracker
  today: Ymd
  year: number
  onYear: (y: number) => void
  onRemove: (day: Ymd, e: Entry) => void
}

export function Calendar({ tracker, today, year, onYear, onRemove }: Props) {
  const { t, vol, plain, num, days, months, monthsShort, weekdaysShort, longDate } = useI18n()
  const { data, profile } = tracker
  const [month, setMonth] = useState(today.m)
  const [selected, setSelected] = useState<Ymd>(today)
  const [view, setView] = useState<'cal' | 'list'>('cal')
  const weekStart = profile?.weekStart ?? 0
  const yearDays = data[year]
  const since = useMemo(() => firstLogged(data, today), [data, today])
  const stats = useMemo(() => months.map((_, m) => monthStats(yearDays, year, m, today, since)), [months, yearDays, year, today, since])
  const best = useMemo(() => bestStreakInYear(yearDays, year), [yearDays, year])
  const st = stats[month]
  const todayNum = ymdNum(today)

  const go = (day: Ymd) => {
    setSelected(day)
    setMonth(day.m)
    onYear(day.y)
  }
  const cells = Array.from({ length: daysInMonth(year, month) }, (_, i) => {
    const day = { y: year, m: month, d: i + 1 }
    const rec = yearDays?.[dayKey(month, i + 1)]
    const total = dayTotal(rec)
    return { day, total, met: isMet(rec), fill: Math.min(100, pct(total, rec?.g ?? tracker.base)), future: ymdNum(day) > todayNum }
  })
  const lead = (first: Ymd) => (weekday(first) - weekStart + 7) % 7

  return (
    <main className="page cal-page">
      <h1 className="sr-only">{t('calendar')}</h1>
      <nav className="picker panel" aria-label={t('year')}>
        <div className="year-pick">
          <button className="icon-btn" onClick={() => onYear(clampYear(year - 1))} disabled={year <= MIN_YEAR} aria-label={t('prevYear')}>
            <ChevronLeft size={20} />
          </button>
          <strong aria-live="polite">{plain(year)}</strong>
          <button className="icon-btn" onClick={() => onYear(clampYear(year + 1))} disabled={year >= MAX_YEAR} aria-label={t('nextYear')}>
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="months">
          {monthsShort.map((label, m) => (
            <button key={m} aria-pressed={m === month} aria-label={`${months[m]}, ${num(stats[m].met)}/${num(stats[m].elapsed)}`} onClick={() => setMonth(m)} style={cssVars({ '--f': `${pct(stats[m].met, stats[m].elapsed)}%` })}>
              {label}
            </button>
          ))}
        </div>
        <button className="btn quiet sm" onClick={() => go(today)}>
          {t('goToday')}
        </button>
      </nav>

      <div className="cal-grid-page">
        <section className="panel" aria-labelledby="month-title">
          <header className="panel-head">
            <div>
              <h2 id="month-title">
                {months[month]} {plain(year)}
              </h2>
              <p className="soft">{st.elapsed ? t('monthSum', { met: st.met, n: st.elapsed, x: vol(st.ml) }) : t(ymdNum({ y: year, m: month, d: 1 }) > todayNum ? 'monthAhead' : 'monthBefore')}</p>
            </div>
            <div className="seg small" role="group" aria-label={t('calendar')}>
              <button aria-pressed={view === 'cal'} onClick={() => setView('cal')}>
                {t('viewCal')}
              </button>
              <button aria-pressed={view === 'list'} onClick={() => setView('list')}>
                {t('viewList')}
              </button>
            </div>
          </header>
          {view === 'cal' ? (
            <div className="cal">
              {weekdaysShort.map((_, i) => (
                <span key={i} className="cal-wd" aria-hidden="true">
                  {weekdaysShort[(i + weekStart) % 7]}
                </span>
              ))}
              {cells.map(({ day, total, met, fill, future }, i) => (
                <button
                  key={day.d}
                  className={`cal-day${met ? ' met' : ''}${sameDay(day, today) ? ' today' : ''}`}
                  style={{ ...cssVars({ '--f': `${fill}%` }), gridColumnStart: i === 0 ? lead(day) + 1 : undefined }}
                  disabled={future}
                  aria-current={sameDay(day, selected) ? 'date' : undefined}
                  aria-label={t('dayAria', { d: longDate(day), x: met ? `${vol(total)}, ${t('goalMet')}` : vol(total) })}
                  onClick={() => setSelected(day)}
                >
                  <i aria-hidden="true" />
                  <span>{plain(day.d)}</span>
                </button>
              ))}
            </div>
          ) : (
            <ul className="day-list">
              {cells
                .filter((c) => !c.future)
                .map(({ day, total, met, fill }) => (
                  <li key={day.d}>
                    <button aria-current={sameDay(day, selected) ? 'date' : undefined} onClick={() => setSelected(day)}>
                      <span>
                        {plain(day.d)} <small>{weekdaysShort[weekday(day)]}</small>
                      </span>
                      <span className={`track${met ? ' met' : ''}`} aria-hidden="true">
                        <i style={{ width: `${fill}%` }} />
                      </span>
                      <b>{vol(total)}</b>
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <p className="legend">
            <span>
              <i className="k-met" /> {t('legendMet')}
            </span>
            <span>
              <i className="k-part" /> {t('legendPart')}
            </span>
          </p>
        </section>

        <DayPanel key={ymdNum(selected)} day={selected} today={today} tracker={tracker} onShift={(n) => go(addDays(selected, n))} onRemove={onRemove} />
      </div>

      <section className="panel" aria-labelledby="heat-title">
        <header className="panel-head">
          <h2 id="heat-title">{t('yearGlance', { y: plain(year) })}</h2>
          <p className="soft">
            {t('bestStreak')}: {days(best)}
          </p>
        </header>
        <div className="heat">
          {months.map((name, m) => (
            <button key={m} aria-pressed={m === month} aria-label={name} onClick={() => setMonth(m)}>
              <span>{monthsShort[m]}</span>
              <span className="heat-days" aria-hidden="true">
                {Array.from({ length: daysInMonth(year, m) }, (_, i) => {
                  const day = { y: year, m, d: i + 1 }
                  return (
                    <i
                      key={i}
                      data-l={ymdNum(day) > todayNum ? 'f' : heatLevel(yearDays?.[dayKey(m, i + 1)])}
                      style={i === 0 ? { gridColumnStart: lead(day) + 1 } : undefined}
                    />
                  )
                })}
              </span>
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}

interface DayProps {
  day: Ymd
  today: Ymd
  tracker: Tracker
  onShift: (n: number) => void
  onRemove: (day: Ymd, e: Entry) => void
}

function DayPanel({ day, today, tracker, onShift, onRemove }: DayProps) {
  const { t, vol, longDate } = useI18n()
  const isToday = sameDay(day, today)
  const rec = recOf(tracker.data, day)
  const total = dayTotal(rec)
  const goal = isToday ? tracker.goal : rec?.g
  const [time, setTime] = useState(() => minToTime(isToday ? nowMinutes() : 12 * 60))
  const [ml, setMl] = useState('250')

  const add = (e: FormEvent) => {
    e.preventDefault()
    const min = timeToMin(time)
    const n = Math.round(Number(ml))
    if (min === null || !(n >= MIN_ML && n <= MAX_ML)) return
    tracker.addDrink(day, min, n)
  }

  return (
    <section className="panel day-panel" aria-labelledby="day-title">
      <header className="panel-head">
        <button className="icon-btn" onClick={() => onShift(-1)} aria-label={t('prevDay')}>
          <ChevronLeft size={20} />
        </button>
        <h2 id="day-title">{longDate(day)}</h2>
        <button className="icon-btn" onClick={() => onShift(1)} disabled={isToday} aria-label={t('nextDay')}>
          <ChevronRight size={20} />
        </button>
      </header>
      <p className="day-total">
        <strong>{vol(total)}</strong>
        <span className={isMet(rec) ? 'is-met' : 'soft'}>{isMet(rec) ? t('goalMet') : goal ? t('goalWas', { x: vol(goal) }) : t('noGoal')}</span>
      </p>
      <Entries entries={dayEntries(rec)} empty={t('noDrinksDay')} onRemove={(e) => onRemove(day, e)} />
      <form className="add-form" onSubmit={add}>
        <h3>{t('addDrink')}</h3>
        <label>
          {t('time')}
          <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label>
          {t('ml')}
          <input type="number" required inputMode="numeric" min={MIN_ML} max={MAX_ML} step={10} value={ml} onChange={(e) => setMl(e.target.value)} />
        </label>
        <button className="btn main sm">{t('add')}</button>
      </form>
    </section>
  )
}
