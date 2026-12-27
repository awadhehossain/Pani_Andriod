import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import type { Tracker } from '../hooks/useTracker'
import { sameDay, type Ymd } from '../lib/dates'
import { PERIOD_LIMITS, type Period, type PeriodGoal } from '../lib/goal'
import { GOAL_NAME, type GoalProgress } from '../lib/goals'
import { parseNumber, useI18n } from '../lib/i18n'
import { Ring } from './Ring'
import { Streak } from './Streak'

interface Props {
  tracker: Tracker
  goals: GoalProgress[]
  today: Ymd
  onEditDaily: () => void
  onSaved: (text: string) => void
}

/** One goal for the day, week, month and year, each with its own switch and target. */
export function Goals({ tracker, goals, today, onEditDaily, onSaved }: Props) {
  const { t, vol } = useI18n()
  const profile = tracker.profile!
  const [day, ...periods] = goals

  const save = (kind: Period, g: PeriodGoal, message?: string) => {
    tracker.saveProfile({ ...profile, goals: { ...profile.goals, [kind]: g } })
    if (message) onSaved(message)
  }

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>{t('goals')}</h1>
          <p className="soft">{t('goalsLead')}</p>
        </div>
      </header>
      <div className="goal-cards">
        <section className={`panel goal-card main${day.met ? ' met' : ''}`} aria-labelledby="g-day">
          <Ring value={day.share} size={172} stroke={17} label={t('daily')}>
            <strong>
              <Percent g={day} />
            </strong>
          </Ring>
          <div className="goal-body">
            <h2 id="g-day">{t('daily')}</h2>
            <p className="goal-num">
              <strong>{vol(day.total)}</strong> <span>{t('ofTarget', { x: vol(day.target) })}</span>
            </p>
            <Left g={day} daily={tracker.base} />
            <p className="soft">
              {profile.goalMode === 'custom' ? t('yourOwn') : profile.age && profile.weight ? t('fromBody', { a: profile.age, w: profile.weight }) : t('starting')}
            </p>
            <button className="btn quiet sm" onClick={onEditDaily}>
              {t('editGoal')}
            </button>
          </div>
          <Streak tracker={tracker} today={today} />
        </section>
        {periods.map((g) => (
          <PeriodCard key={g.kind} g={g} saved={profile.goals[g.kind as Period]} daily={tracker.base} onSave={(v, m) => save(g.kind as Period, v, m)} />
        ))}
      </div>
    </main>
  )
}

function Percent({ g }: { g: GoalProgress }) {
  const { num } = useI18n()
  return <>{num(Math.min(999, Math.floor(g.share * 100)))}%</>
}

function Left({ g, daily }: { g: GoalProgress; daily: number }) {
  const { t, vol } = useI18n()
  if (g.met)
    return (
      <p className="is-met">
        <Check size={17} strokeWidth={3} aria-hidden="true" /> {t('goalMet')}
      </p>
    )
  if (g.kind === 'day') return <p>{t('toGo', { x: vol(g.left) })}</p>
  // Someone who has fallen behind is never told to drink more than a day's goal to catch up
  return <p>{g.perDay <= daily * 1.05 ? t('perDayLeft', { x: vol(g.left), y: vol(g.perDay) }) : t('noCatchUp', { x: vol(g.left) })}</p>
}

function PeriodCard({ g, saved, daily, onSave }: { g: GoalProgress; saved: PeriodGoal; daily: number; onSave: (v: PeriodGoal, message?: string) => void }) {
  const { t, vol, num, plain, date } = useI18n()
  const kind = g.kind as Period
  const [lo, hi] = PERIOD_LIMITS[kind]
  const [own, setOwn] = useState(saved.ml !== null)
  const [text, setText] = useState(() => plain(Math.round((saved.ml ?? g.target) / 1000)))
  const ml = Math.round(parseNumber(text) * 1000)
  const ok = ml >= lo && ml <= hi
  const name = t(GOAL_NAME[kind])
  const id = `g-${kind}`

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (ok) onSave({ on: true, ml }, t('goalSaved', { x: vol(ml) }))
  }
  return (
    <section className={`panel goal-card${g.met && g.on ? ' met' : ''}${g.on ? '' : ' off'}`} aria-labelledby={id}>
      <header>
        <div>
          <h2 id={id}>{name}</h2>
          <small>
            {date(g.range.start)}
            {!sameDay(g.range.start, g.range.end) && ` – ${date(g.range.end)}`}
          </small>
        </div>
        <input type="checkbox" role="switch" checked={saved.on} onChange={(e) => onSave({ ...saved, on: e.target.checked })} aria-label={`${t('turnGoal')}: ${name}`} />
      </header>
      {g.on ? (
        <>
          <div className="goal-row">
            <Ring value={g.share} size={104} stroke={11} label={name}>
              <strong>
                <Percent g={g} />
              </strong>
            </Ring>
            <div>
              <p className="goal-num">
                <strong>{vol(g.total)}</strong> <span>{t('ofTarget', { x: vol(g.target) })}</span>
              </p>
              <Left g={g} daily={daily} />
            </div>
          </div>
          <div className="seg small" role="group" aria-label={name}>
            <button
              aria-pressed={!own}
              onClick={() => {
                setOwn(false)
                if (saved.ml !== null) onSave({ on: true, ml: null })
              }}
            >
              {t('autoTarget')}
            </button>
            <button aria-pressed={own} onClick={() => setOwn(true)}>
              {t('ownTarget')}
            </button>
          </div>
          {own && (
            <form className="target" onSubmit={submit} noValidate>
              <label htmlFor={`${id}-t`}>{t('targetL')}</label>
              <input id={`${id}-t`} inputMode="decimal" autoComplete="off" maxLength={7} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!ok} aria-describedby={`${id}-e`} />
              <button className="btn main sm" disabled={!ok || ml === saved.ml}>
                {t('save')}
              </button>
              <p id={`${id}-e`} className="field-err">
                {ok ? '' : t('targetRange', { a: num(lo / 1000), b: num(hi / 1000) })}
              </p>
            </form>
          )}
        </>
      ) : (
        <p className="soft">{t('goalOff')}</p>
      )}
    </section>
  )
}
