import { useState, type FormEvent } from 'react'
import { AGE_RANGE, MAX_GOAL, MIN_GOAL, WEIGHT_RANGE, suggestGoal, type Profile } from '../lib/goal'
import { parseNumber, useI18n } from '../lib/i18n'
import { Modal } from './Modal'

const within = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi

interface Props {
  profile: Profile
  first: boolean
  onSave: (p: Profile) => void
  onClose: () => void
}

export function GoalDialog({ profile, first, onSave, onClose }: Props) {
  const { t, vol, num, plain } = useI18n()
  const [mode, setMode] = useState(profile.goalMode)
  const [age, setAge] = useState(profile.age ? plain(profile.age) : '')
  const [weight, setWeight] = useState(profile.weight ? plain(profile.weight) : '')
  const [own, setOwn] = useState(plain(profile.customGoal))
  const [tried, setTried] = useState(false)

  const a = parseNumber(age)
  const w = parseNumber(weight)
  const g = Math.round(parseNumber(own))
  const ageOk = within(a, AGE_RANGE)
  const weightOk = within(w, WEIGHT_RANGE)
  const ownOk = within(g, [MIN_GOAL, MAX_GOAL])
  const goal = mode === 'auto' ? (ageOk && weightOk ? suggestGoal(a, w) : null) : ownOk ? g : null

  const save = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (goal === null) return
    onSave({
      ...profile,
      age: ageOk ? Math.round(a) : profile.age,
      weight: weightOk ? Math.round(w) : profile.weight,
      goalMode: mode,
      customGoal: mode === 'custom' ? g : profile.customGoal,
      ready: true,
    })
  }

  const field = (id: string, label: string, unit: string, value: string, set: (s: string) => void, ok: boolean, error: string) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="with-unit">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          value={value}
          onChange={(e) => set(e.target.value)}
          aria-invalid={(tried || value.length > 2) && !ok}
          aria-describedby={`${id}-err`}
        />
        <i>{unit}</i>
      </span>
      <p id={`${id}-err`} className="field-err">
        {(tried || value.length > 2) && !ok ? error : ''}
      </p>
    </div>
  )

  return (
    <Modal title={t('goalTitle')} onClose={onClose}>
      <form onSubmit={save} noValidate className="goal-form">
        <p className="soft">{t('goalLead')}</p>
        <div className="seg" role="group" aria-label={t('goalTitle')}>
          <button type="button" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>
            {t('byBody')}
          </button>
          <button type="button" aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>
            {t('own')}
          </button>
        </div>
        {mode === 'auto' ? (
          <div className="two">
            {field('age', t('age'), t('years'), age, setAge, ageOk, t('ageRange', { a: AGE_RANGE[0], b: AGE_RANGE[1] }))}
            {field('weight', t('weight'), t('kg'), weight, setWeight, weightOk, t('weightRange', { a: WEIGHT_RANGE[0], b: WEIGHT_RANGE[1] }))}
          </div>
        ) : (
          field('own', t('ownGoal'), t('ml'), own, setOwn, ownOk, t('goalRange', { a: MIN_GOAL, b: MAX_GOAL }))
        )}
        <p className="goal-result" aria-live="polite">
          {goal === null ? (
            <span>{mode === 'auto' ? t('enterBoth') : t('goalRange', { a: MIN_GOAL, b: MAX_GOAL })}</span>
          ) : (
            <>
              {mode === 'auto' && <span>{t('suggested')}</span>}
              <strong>{vol(goal)}</strong>
              <span>{t('glasses', { n: num(Math.round(goal / 250)) })}</span>
            </>
          )}
        </p>
        <p className="fine">{t('goalNote')}</p>
        <div className="modal-actions">
          <button type="button" className="btn quiet" onClick={onClose}>
            {first ? t('skip') : t('cancel')}
          </button>
          <button type="submit" className="btn main">
            {t('saveGoal')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
