import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react'
import type { Tracker } from '../hooks/useTracker'
import { addDays, isoDay, parseIso, sameDay, ymdNum, type Ymd } from '../lib/dates'
import { exportCsv } from '../lib/exportCsv'
import { useI18n } from '../lib/i18n'
import { isNative } from '../lib/platform'
import { buildReport, periodRange, type Range, type RangeMode } from '../lib/report'
import { BarChart, type ChartBar } from './Charts'

const MODES = [['day', 'rDay'], ['week', 'rWeek'], ['month', 'rMonth'], ['year', 'rYear'], ['custom', 'rCustom']] as const
const MAX_DAYS = 366 * 2

interface Props {
  tracker: Tracker
  today: Ymd
  name: string
  mode: RangeMode
  range: Range
  onRange: (mode: RangeMode, range: Range) => void
  onError: () => void
  /** A copy of the file was kept on the phone. */
  onKept: () => void
}

export function Reports({ tracker, today, name, mode, range, onRange, onError, onKept }: Props) {
  const i18n = useI18n()
  const { t, vol, num, plain, days, date, shortDate, longDate, monthYear, monthsShort, hour } = i18n
  const [busy, setBusy] = useState(false)
  const weekStart = tracker.profile?.weekStart ?? 0
  const r = useMemo(() => buildReport(tracker.data, range, today), [tracker.data, range, today])

  const pick = (m: RangeMode) => onRange(m, m === 'custom' ? { start: addDays(today, -29), end: today } : periodRange(m, today, weekStart))
  const shift = (dir: 1 | -1) => {
    if (mode !== 'custom') onRange(mode, periodRange(mode, dir < 0 ? addDays(range.start, -1) : addDays(range.end, 1), weekStart))
  }
  const custom = (edge: 'start' | 'end', v: string) => {
    const day = parseIso(v)
    if (!day || ymdNum(day) > ymdNum(today)) return
    let next = { ...range, [edge]: day }
    if (ymdNum(next.start) > ymdNum(next.end)) next = { start: day, end: day }
    if (ymdNum(addDays(next.start, MAX_DAYS)) < ymdNum(next.end)) next = edge === 'start' ? { ...next, end: addDays(day, MAX_DAYS) } : { ...next, start: addDays(day, -MAX_DAYS) }
    onRange('custom', next)
  }

  const title = mode === 'day' ? longDate(range.start) : mode === 'month' ? monthYear(range.start) : mode === 'year' ? plain(range.start.y) : `${date(range.start)} – ${date(range.end)}`
  const barsByDay: ChartBar[] = r.bars.map((b) => ({
    key: isoDay(b.day),
    label: r.byMonth ? monthsShort[b.day.m] : range.start.m === range.end.m || r.bars.length > 14 ? plain(b.day.d) : shortDate(b.day),
    tip: r.byMonth ? monthYear(b.day) : b.met ? `${shortDate(b.day)}, ${t('goalMet')}` : shortDate(b.day),
    value: b.ml,
    met: b.met,
    mute: b.future,
  }))
  const hourBars: ChartBar[] = r.hours.map((ml, h) => ({ key: h, label: hour(h), tip: `${hour(h)} – ${hour((h + 1) % 24)}`, value: ml }))
  // One goal line only makes sense when every day in view had the same goal.
  const goals = new Set(r.rows.flatMap((x) => (x.goal ? [x.goal] : [])))
  const line = !r.byMonth && goals.size === 1 ? [...goals][0] : null

  const save = async (make: () => Promise<boolean>) => {
    setBusy(true)
    try {
      if (await make()) onKept()
    } catch (err) {
      console.error(err)
      onError()
    } finally {
      setBusy(false)
    }
  }

  const pdf = () => save(async () => (await import('../lib/exportPdf')).exportPdf(r, { i18n, title, name, goal: line }))

  const figures: [string, string][] = [
    [t('total'), vol(r.total)],
    [t('average'), vol(r.average)],
    [t('metDays'), t('metOf', { a: r.met, b: r.elapsed })],
    [t('bestStreak'), days(r.streak)],
    [t('bestDay'), r.best ? `${vol(r.best.ml)}, ${shortDate(r.best.day)}` : t('none')],
    [t('drinks'), num(r.drinks)],
  ]
  const shownFigures = mode === 'day' ? [figures[0], figures[2], figures[5]] : figures

  return (
    <main className="page report">
      <header className="report-head">
        <div>
          <h1>{t('reportTitle')}</h1>
          <p>{title}</p>
        </div>
        <div className="report-actions">
          <button className="btn main sm" onClick={() => void pdf()} disabled={busy || !r.total}>
            <Download size={16} /> {busy ? t('preparing') : 'PDF'}
          </button>
          <button className="btn quiet sm" onClick={() => void save(() => exportCsv(r, i18n))} disabled={busy || !r.total}>
            <Download size={16} /> CSV
          </button>
          {!isNative && (
            <button className="btn quiet sm" onClick={() => window.print()} disabled={!r.total}>
              <Printer size={16} /> {t('print')}
            </button>
          )}
        </div>
      </header>

      <div className="range-bar">
        <div className="seg" role="group" aria-label={t('range')}>
          {MODES.map(([m, k]) => (
            <button key={m} aria-pressed={mode === m} onClick={() => pick(m)}>
              {t(k)}
            </button>
          ))}
        </div>
        {mode === 'custom' ? (
          <div className="range-dates">
            <label>
              {t('from')} <input type="date" value={isoDay(range.start)} max={isoDay(today)} onChange={(e) => custom('start', e.target.value)} />
            </label>
            <label>
              {t('to')} <input type="date" value={isoDay(range.end)} max={isoDay(today)} onChange={(e) => custom('end', e.target.value)} />
            </label>
          </div>
        ) : (
          <div className="range-step">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label={t('prev')}>
              <ChevronLeft size={20} />
            </button>
            <button className="btn quiet sm" onClick={() => pick(mode)} disabled={sameDay(range.start, periodRange(mode, today, weekStart).start)}>
              {t('current')}
            </button>
            <button className="icon-btn" onClick={() => shift(1)} disabled={ymdNum(range.end) >= ymdNum(today)} aria-label={t('next')}>
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </div>

      {r.total === 0 ? (
        <p className="panel empty soft">{t('emptyReport')}</p>
      ) : (
        <>
          <dl className="figures panel">
            {shownFigures.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {mode !== 'day' && (
            <section className="panel" aria-labelledby="c1">
              <header className="panel-head">
                <h2 id="c1">{t(r.byMonth ? 'perMonth' : 'perDay')}</h2>
                <span className="soft">{t('ml')}</span>
              </header>
              <BarChart bars={barsByDay} goal={line} label={`${t(r.byMonth ? 'perMonth' : 'perDay')}, ${title}`} />
              {!r.byMonth && (
                <p className="legend">
                  <span>
                    <i className="k-met" /> {t('legendMet')}
                  </span>
                  <span>
                    <i className="k-part" /> {t('legendNot')}
                  </span>
                </p>
              )}
            </section>
          )}
          <section className="panel" aria-labelledby="c2">
            <header className="panel-head">
              <h2 id="c2">{t('perHour')}</h2>
              <span className="soft">{t('perHourB')}</span>
            </header>
            <BarChart bars={hourBars} label={`${t('perHour')}, ${title}`} />
          </section>
          <section className="panel" aria-labelledby="c3">
            <header className="panel-head">
              <h2 id="c3">{t('table')}</h2>
            </header>
            <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="c3">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('date')}</th>
                    <th scope="col">{t('water')}</th>
                    <th scope="col">{t('goal')}</th>
                    <th scope="col">{t('result')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...r.rows].reverse().map((d) => (
                    <tr key={isoDay(d.day)}>
                      <th scope="row">{date(d.day)}</th>
                      <td>{vol(d.ml)}</td>
                      <td>{d.goal ? vol(d.goal) : '–'}</td>
                      <td>{d.goal ? <span className={d.met ? 'is-met' : ''}>{t(d.met ? 'yes' : d.open ? 'ongoing' : 'no')}</span> : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  )
}
