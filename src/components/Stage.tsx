import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Droplet, Minus, Plus } from 'lucide-react'
import type { Theme } from '../hooks/useTheme'
import { cssVars } from '../lib/css'
import { cheerBuzz, vibrate } from '../lib/env'
import { setLevel } from '../lib/fx'
import { completes, without, type GoalKind, type GoalProgress } from '../lib/goals'
import { useI18n } from '../lib/i18n'
import { MAX_ML, MIN_ML, PRESETS, rememberAmount, savedAmount } from '../lib/water'
import type { Insets } from '../scene/DrinkEngine'
import DrinkScene, { type SceneHandle } from '../scene/DrinkScene'
import { GoalRings } from './GoalRings'

interface Props {
  /** Today's goal first, then the week, month and year. */
  goals: GoalProgress[]
  theme: Theme
  onDrink: (ml: number) => void
  onGoalMet?: (kind: GoalKind) => void
  note?: ReactNode
  /** A glass logged from a notification: he drinks it as if the button had been pressed. */
  incoming?: { id: number; ml: number } | null
  /** Front page: this text stands beside him, and the controls shrink to a small dock. */
  intro?: ReactNode
}

/** Height of the strip where the floor fades out (.scene-canvas in styles.css). */
const FLOOR_FADE = 30
/** Notification taps already logged. Kept outside the component, so changing tabs can't log one twice. */
const answered = new Set<number>()
const NO_INSETS: Insets = { left: 0, right: 0, top: 0, bottom: 0 }

/** The man at his table, with the goals on one side and the controls that fill his glass on the other. */
export function Stage({ goals, theme, onDrink, onGoalMet, note, incoming, intro }: Props) {
  const { t, vol, num } = useI18n()
  const scene = useRef<SceneHandle>(null)
  const stage = useRef<HTMLElement>(null)
  const [insets, setInsets] = useState(NO_INSETS)
  const [ml, setMlState] = useState(savedAmount)
  // Logged but not swallowed yet. The goals rise as he drinks, not when the button is pressed.
  const [remaining, setRemaining] = useState(0)
  const [plus, setPlus] = useState<{ id: number; ml: number } | null>(null)
  const cheer = useRef<{ kind: GoalKind; at: number } | null>(null)
  const demo = !!intro
  const { total, target: goal } = goals[0]

  // He is framed in the space the panels leave free
  useLayoutEffect(() => {
    const at = (q: string) => stage.current?.querySelector(q)?.getBoundingClientRect()
    const measure = () => {
      const v = at('.stage-view')
      if (!v) return
      const wide = matchMedia('(min-width: 1024px)').matches
      const left = wide ? at(demo ? '.intro' : '.goal-rings') : undefined
      const right = wide ? at(demo ? '.goal-rings' : '.pour') : at('.day-goal')
      const under = wide && demo ? at('.pour') : undefined
      const next: Insets = {
        left: left ? left.right - v.left : 0,
        // On a phone his table may reach under the goal card: only his glass passes near it
        right: right ? (v.right - right.left) * (wide ? 1 : 0.62) : 0,
        top: 0,
        bottom: under ? v.bottom - under.top : FLOOR_FADE,
      }
      setInsets((o) => ((Object.keys(next) as (keyof Insets)[]).every((k) => Math.abs(o[k] - next[k]) < 1) ? o : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    for (const q of ['.stage-view', '.intro', '.goal-rings', '.day-goal', '.pour']) {
      const el = stage.current?.querySelector(q)
      if (el) ro.observe(el)
    }
    return () => ro.disconnect()
  }, [demo])

  const setMl = (n: number) => {
    const v = Math.min(MAX_ML, Math.max(MIN_ML, Math.round(n / 10) * 10))
    setMlState(v)
    rememberAmount(v)
  }

  const shown = useMemo(() => goals.map((g) => without(g, remaining)), [goals, remaining])
  useEffect(() => setLevel(shown[0].share), [shown])

  const drink = (ml: number) => {
    vibrate()
    const kind = completes(goals, ml)
    if (kind) cheer.current = { kind, at: total + ml }
    if (scene.current?.drink(ml)) setRemaining((r) => r + ml)
    setPlus({ id: Date.now(), ml })
    onDrink(ml)
  }
  const drinkNow = useRef(drink)
  useEffect(() => {
    drinkNow.current = drink
  })
  useEffect(() => {
    if (!incoming || answered.has(incoming.id)) return
    answered.add(incoming.id)
    drinkNow.current(incoming.ml)
  }, [incoming])

  // Celebrate once the last mouthful is down and the glass is back on the table
  useEffect(() => {
    const c = cheer.current
    if (c && remaining === 0 && total >= c.at) {
      cheer.current = null
      scene.current?.celebrate()
      cheerBuzz()
      onGoalMet?.(c.kind)
    }
  }, [remaining, total, onGoalMet])

  const lastTotal = useRef(total)
  useEffect(() => {
    if (total < lastTotal.current) {
      cheer.current = null
      scene.current?.forget()
    }
    lastTotal.current = total
  }, [total])

  const onRemaining = useCallback((n: number) => setRemaining(n), [])

  const amount = (
    <output className="pour-amount" htmlFor="pour-range">
      {vol(ml)}
    </output>
  )
  const step = (by: number) => (
    <button className="icon-btn bead" onClick={() => setMl(ml + by)} disabled={by < 0 ? ml <= MIN_ML : ml >= MAX_ML} aria-label={t(by < 0 ? 'less' : 'more')}>
      {by < 0 ? <Minus size={19} /> : <Plus size={19} />}
    </button>
  )
  const button = (
    <button className="btn main drink-btn" onClick={() => drink(ml)}>
      <i className="swell" aria-hidden="true" />
      <Droplet size={22} aria-hidden="true" />
      <span>{t('drink', { x: vol(ml) })}</span>
    </button>
  )

  return (
    <section className={`stage${demo ? ' demo' : ''}`} ref={stage}>
      <div className="stage-view">
        <DrinkScene ref={scene} ml={ml} total={total} shown={shown[0].total} goal={goal} theme={theme} insets={insets} onRemaining={onRemaining} />
      </div>
      {intro && <div className="intro">{intro}</div>}
      <GoalRings goals={shown} plus={plus} />
      <div className="pour glass">
        {demo ? (
          <div className="dock">
            {step(-50)}
            {amount}
            {step(50)}
            {button}
          </div>
        ) : (
          <>
            <div className="pour-head">
              <h2 id="pour-title">{t('howMuch')}</h2>
              {amount}
            </div>
            <div className="presets" role="group" aria-labelledby="pour-title">
              {PRESETS.map((p) => (
                <button key={p} aria-pressed={p === ml} onClick={() => setMl(p)} style={cssVars({ '--f': `${12 + (p / 500) * 70}%` })} aria-label={vol(p)}>
                  <i aria-hidden="true">
                    <b />
                  </i>
                  <span>{num(p)}</span>
                </button>
              ))}
            </div>
            <div className="pour-slide">
              {step(-50)}
              <input
                id="pour-range"
                type="range"
                min={MIN_ML}
                max={MAX_ML}
                step={10}
                value={ml}
                onChange={(e) => setMl(Number(e.target.value))}
                aria-label={t('amount')}
                aria-valuetext={vol(ml)}
                style={cssVars({ '--p': `${((ml - MIN_ML) / (MAX_ML - MIN_ML)) * 100}%` })}
              />
              {step(50)}
            </div>
            {button}
          </>
        )}
        {note}
      </div>
    </section>
  )
}
