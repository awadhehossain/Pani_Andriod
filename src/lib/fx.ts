/** How full the logo in the top bar stands: today's share of the goal. */
export const setLevel = (share: number) => document.documentElement.style.setProperty('--level', String(Math.min(1, Math.max(0.06, share))))

/** Two small touches shared by every screen: light that follows the pointer across glass, and ripples on press. */
export function startEffects(): () => void {
  let frame = 0
  let last: PointerEvent | null = null
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    last = e
    frame ||= requestAnimationFrame(() => {
      frame = 0
      const el = (last!.target as Element | null)?.closest?.<HTMLElement>('.glass, .panel')
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${last!.clientX - r.left}px`)
      el.style.setProperty('--my', `${last!.clientY - r.top}px`)
    })
  }
  const press = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>('.btn, .icon-btn, .presets button')
    if (!el || (el as HTMLButtonElement).disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const r = el.getBoundingClientRect()
    const dot = document.createElement('i')
    dot.className = 'ripple'
    dot.style.left = `${e.clientX - r.left}px`
    dot.style.top = `${e.clientY - r.top}px`
    dot.style.width = dot.style.height = `${Math.max(r.width, r.height) * 2.1}px`
    el.append(dot)
    dot.addEventListener('animationend', () => dot.remove())
    setTimeout(() => dot.remove(), 900)
  }
  document.addEventListener('pointermove', move, { passive: true })
  document.addEventListener('pointerdown', press, { passive: true })
  return () => {
    document.removeEventListener('pointermove', move)
    document.removeEventListener('pointerdown', press)
    cancelAnimationFrame(frame)
  }
}
