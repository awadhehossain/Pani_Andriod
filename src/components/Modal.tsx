import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useBackHandler } from '../hooks/useBackHandler'
import { useI18n } from '../lib/i18n'

/** Built on <dialog>, which handles focus, Escape and the backdrop. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useBackHandler(true, onClose)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="modal-in">
        <header>
          <h2 id="modal-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('close')}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
