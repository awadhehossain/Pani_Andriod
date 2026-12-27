import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../lib/i18n'

export interface ChartBar {
  key: string | number
  label: string
  tip: string
  value: number
  met?: boolean
  mute?: boolean
}

/** Round tick step, so the axis reads 0, 500, 1,000 and never 0, 437, 874. */
function ticks(max: number): number[] {
  const raw = Math.max(max, 100) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!
  return Array.from({ length: Math.ceil(Math.max(max, 100) / step) + 1 }, (_, i) => i * step)
}

const H = 220
const PAD = { top: 22, bottom: 26, left: 46, right: 6 }

/** Bars in ml with an optional goal line. One tab stop; arrow keys move between bars. */
export function BarChart({ bars, goal, label }: { bars: ChartBar[]; goal?: number | null; label: string }) {
  const { t, vol, num } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [])

  const scale = ticks(Math.max(goal ?? 0, ...bars.map((b) => b.value)) * 1.02)
  const top = scale[scale.length - 1]
  const plotW = Math.max(10, w - PAD.left - PAD.right)
  const plotH = H - PAD.top - PAD.bottom
  const y = (v: number) => PAD.top + plotH * (1 - v / top)
  const band = plotW / bars.length
  const bw = Math.min(24, Math.max(2, band - Math.max(2, band * 0.3)))
  const every = Math.ceil(bars.length / Math.max(1, Math.floor(plotW / Math.max(34, 9 + 7 * Math.max(...bars.map((b) => b.label.length))))))
  const x = (i: number) => PAD.left + band * i + (band - bw) / 2

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    setHover((h) => Math.min(bars.length - 1, Math.max(0, (h ?? (step > 0 ? -1 : bars.length)) + step)))
  }

  const h = hover === null ? null : bars[hover]
  return (
    <div className="chart" ref={box}>
      <svg width={w} height={H} role="img" aria-label={label} tabIndex={0} onKeyDown={onKey} onBlur={() => setHover(null)} onPointerLeave={() => setHover(null)}>
        {scale.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={w - PAD.right} y1={y(v)} y2={y(v)} className="grid" />
            <text x={PAD.left - 7} y={y(v) + 4} textAnchor="end">
              {num(v)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const hgt = Math.max(0, y(0) - y(b.value))
          const r = Math.min(4, bw / 2, hgt)
          const X = x(i)
          return (
            <g key={b.key} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} className={`hit${hover === i ? ' on' : ''}`} />
              {hgt > 0 && (
                <path className={b.met ? 'bar met' : 'bar'} d={`M${X},${y(0)}v${-(hgt - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${hgt - r}z`} />
              )}
              {i % every === 0 && (
                <text x={PAD.left + band * (i + 0.5)} y={H - 7} textAnchor="middle" className={b.mute ? 'mute' : ''}>
                  {b.label}
                </text>
              )}
            </g>
          )
        })}
        {!!goal && (
          <g className="goal-line">
            <line x1={PAD.left} x2={w - PAD.right} y1={y(goal)} y2={y(goal)} />
            <text x={w - PAD.right} y={y(goal) - 6} textAnchor="end">
              {t('goalLine', { x: vol(goal) })}
            </text>
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <p className="chart-tip" style={{ left: Math.min(w - 76, Math.max(76, PAD.left + band * (hover + 0.5))), top: Math.max(0, y(h.value) - 10) }} aria-live="polite">
          <b>{vol(h.value)}</b> {h.tip}
        </p>
      )}
    </div>
  )
}
