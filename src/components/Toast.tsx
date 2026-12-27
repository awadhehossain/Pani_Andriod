import { useEffect } from 'react'
import { useI18n } from '../lib/i18n'

export interface ToastMsg {
  id: number
  text: string
  tone?: 'info' | 'error' | 'good'
  undo?: () => void
}

export function Toast({ toast, onDone }: { toast: ToastMsg | null; onDone: () => void }) {
  const { t } = useI18n()
  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(onDone, toast.undo ? 7000 : 4500)
    return () => window.clearTimeout(id)
  }, [toast, onDone])

  return (
    <div className="toast-zone" aria-live="polite" role="status">
      {toast && (
        <div key={toast.id} className={`toast ${toast.tone ?? 'info'}`}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo?.()
                onDone()
              }}
            >
              {t('undo')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
