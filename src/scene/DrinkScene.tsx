import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { Theme } from '../hooks/useTheme'
import { prefersReducedMotion } from '../lib/env'
import { useI18n } from '../lib/i18n'
import type { DrinkEngine, Insets } from './DrinkEngine'

export interface SceneHandle {
  /** Play one drink. Returns false when nothing will move, so the page should show the new total at once. */
  drink: (ml: number) => boolean
  celebrate: () => void
  /** Stop counting drinks still being animated, after an undo. */
  forget: () => void
}

interface Props {
  ref?: Ref<SceneHandle>
  ml: number
  /** The saved total, including any drink still being animated. */
  total: number
  /** The total the page is showing right now. */
  shown: number
  goal: number
  theme: Theme
  /** Space covered by the page's own panels. */
  insets: Insets
  onRemaining: (ml: number) => void
}

export default function DrinkScene({ ref, ml, total, shown, goal, theme, insets, onRemaining }: Props) {
  const { t, vol } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<DrinkEngine | null>(null)
  const visible = useRef(false)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const latest = useRef({ ml, total, goal, theme, insets, onRemaining })
  useEffect(() => {
    latest.current = { ml, total, goal, theme, insets, onRemaining }
  })

  useEffect(() => {
    let alive = true
    let cleanup = () => {}
    import('./DrinkEngine')
      .then(({ DrinkEngine }) => {
        const el = box.current
        if (!alive || !el) return
        // A fresh canvas each time: a canvas whose WebGL context was released can't be used again.
        const cv = document.createElement('canvas')
        el.querySelector('.scene-canvas')!.replaceChildren(cv)
        const e = new DrinkEngine(cv, { onRemaining: (n) => latest.current.onRemaining(n) })
        engine.current = e
        const now = latest.current
        e.setAmount(now.ml)
        e.setTotal(now.total, now.goal)
        e.snap()
        e.setTheme(now.theme)
        const fit = () => e.resize(el.clientWidth, el.clientHeight, latest.current.insets)
        fit()
        setState('ready')
        const sync = () => (visible.current && !document.hidden && !prefersReducedMotion() ? e.start() : e.pause())
        const ro = new ResizeObserver(fit)
        ro.observe(el)
        const io = new IntersectionObserver(([x]) => {
          visible.current = x.isIntersecting
          sync()
        })
        io.observe(el)
        const look = (p: PointerEvent) => {
          if (p.pointerType === 'touch') return
          const r = el.getBoundingClientRect()
          const clamp = (v: number) => Math.min(1, Math.max(-1, v))
          e.look(clamp(((p.clientX - r.left) / r.width) * 2 - 1), clamp(1 - ((p.clientY - r.top) / r.height) * 2))
        }
        window.addEventListener('pointermove', look, { passive: true })
        document.addEventListener('visibilitychange', sync)
        cleanup = () => {
          ro.disconnect()
          io.disconnect()
          window.removeEventListener('pointermove', look)
          document.removeEventListener('visibilitychange', sync)
          engine.current = null
          e.dispose()
        }
      })
      .catch((err) => {
        console.warn('3D scene unavailable', err)
        if (alive) setState('failed')
      })
    return () => {
      alive = false
      cleanup()
    }
  }, [])

  useEffect(() => {
    const el = box.current
    if (el) engine.current?.resize(el.clientWidth, el.clientHeight, insets)
  }, [insets])

  // Without movement, each change is drawn as one settled still.
  const settle = () => {
    const e = engine.current
    if (!e || !prefersReducedMotion()) return
    e.snap()
    e.step(0.4)
  }
  useEffect(() => {
    engine.current?.setTheme(theme)
    settle()
  }, [theme])
  useEffect(() => {
    engine.current?.setAmount(ml)
    settle()
  }, [ml])
  useEffect(() => {
    engine.current?.setTotal(total, goal)
    settle()
  }, [total, goal])

  useImperativeHandle(ref, () => ({
    drink: (n) => {
      const e = engine.current
      if (!e || !visible.current || document.hidden || prefersReducedMotion()) return false
      e.drink(n)
      return true
    },
    forget: () => engine.current?.forget(),
    celebrate: () => {
      if (!prefersReducedMotion()) engine.current?.celebrate()
    },
  }))

  const pct = Math.round((shown / goal) * 100)
  return (
    <div ref={box} className={`scene ${state}`} role="img" aria-label={t('sceneLabel', { ml: vol(ml), pct })}>
      <div className="scene-canvas" />
      {state === 'failed' && (
        <div className="scene-flat" aria-hidden="true">
          <span className="flat-glass">
            <i style={{ height: `${Math.min(100, ml / 10)}%` }} />
          </span>
          <p>{t('noWebgl')}</p>
        </div>
      )}
    </div>
  )
}
