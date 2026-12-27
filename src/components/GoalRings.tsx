import { Check } from 'lucide-react'
import { GOAL_NAME, type GoalProgress } from '../lib/goals'
import { useI18n } from '../lib/i18n'
import { Ring } from './Ring'

/** Today's goal large, with the week, month and year under it. */
export function GoalRings({ goals, plus }: { goals: GoalProgress[]; plus?: { id: number; ml: number } | null }) {
  const { t, vol, num } = useI18n()
  const [day, ...rest] = goals
  const pct = (g: GoalProgress) => `${num(Math.min(999, Math.floor(g.share * 100)))}%`
  const others = rest.filter((g) => g.on)
  return (
    <div className="goal-rings glass">
      <section className="day-goal" aria-labelledby="day-goal-title">
        <h2 id="day-goal-title">{t('daily')}</h2>
        <Ring value={day.share} size={180} stroke={17} label={t('daily')}>
          <strong>{pct(day)}</strong>
          {plus && (
            <b key={plus.id} className="plus" aria-hidden="true">
              +{num(plus.ml)}
            </b>
          )}
        </Ring>
        <p className="reading">
          <strong>{vol(day.total)}</strong>
          <span>{t('ofTarget', { x: vol(day.target) })}</span>
          <em className={day.met ? 'is-met' : ''}>
            {day.met ? (
              <>
                <Check size={17} strokeWidth={3} aria-hidden="true" /> {t('goalMet')}
              </>
            ) : (
              t('toGo', { x: vol(day.left) })
            )}
          </em>
        </p>
      </section>
      {others.length > 0 && (
        <ul className="other-goals">
          {others.map((g) => (
            <li key={g.kind}>
              <Ring value={g.share} size={56} stroke={7} label={t(GOAL_NAME[g.kind])}>
                {g.met ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : <span>{pct(g)}</span>}
              </Ring>
              <p>
                <b>{t(GOAL_NAME[g.kind])}</b>
                <span>
                  {vol(g.total)} <small>{t('ofTarget', { x: vol(g.target) })}</small>
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
