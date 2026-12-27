import { useId, type ReactNode } from 'react'

/** A goal as a ring. `value` is 0-1; it turns gold when the goal is met. */
export function Ring({ value, size, stroke, label, children }: { value: number; size: number; stroke: number; label: string; children?: ReactNode }) {
  const id = useId()
  const k = Math.min(1, Math.max(0, value))
  const met = value >= 1
  const r = 50 - (stroke / size) * 50 - 3
  const c = 2 * Math.PI * r
  const w = (stroke / size) * 100
  const a = k * Math.PI * 2 - Math.PI / 2
  return (
    <div className={`ring${met ? ' met' : ''}`} style={{ width: size }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)} aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--ring-a)" />
            <stop offset="1" stopColor="var(--ring-b)" />
          </linearGradient>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffd35a" />
            <stop offset="1" stopColor="#f08c0a" />
          </linearGradient>
        </defs>
        <circle className="ring-track" cx="50" cy="50" r={r} strokeWidth={w} />
        <circle className="ring-gloss" cx="50" cy="50" r={r + w * 0.24} strokeWidth={w * 0.16} />
        {k > 0 && (
          <g className="ring-fill">
            <circle cx="50" cy="50" r={r} strokeWidth={w} stroke={`url(#${id}${met ? 'g' : 'w'})`} strokeDasharray={`${k * c} ${c}`} strokeLinecap="round" transform="rotate(-90 50 50)" />
            <circle className="ring-shine" cx="50" cy="50" r={r + w * 0.2} strokeWidth={w * 0.17} strokeDasharray={`${k * 2 * Math.PI * (r + w * 0.2)} 400`} strokeLinecap="round" transform="rotate(-90 50 50)" />
            {!met && <circle className="ring-head" cx={50 + Math.cos(a) * r} cy={50 + Math.sin(a) * r} r={w * 0.24} />}
          </g>
        )}
      </svg>
      <div>{children}</div>
    </div>
  )
}
