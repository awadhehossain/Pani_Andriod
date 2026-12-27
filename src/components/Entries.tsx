import { Trash2 } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import type { Entry } from '../lib/water'

export function Entries({ entries, empty, onRemove }: { entries: Entry[]; empty: string; onRemove: (e: Entry) => void }) {
  const { t, vol, time } = useI18n()
  if (!entries.length) return <p className="soft empty">{empty}</p>
  return (
    <ul className="entries">
      {[...entries].reverse().map((e) => (
        <li key={e.id}>
          <time>{time(e.min)}</time>
          <b>{vol(e.ml)}</b>
          <button className="icon-btn" onClick={() => onRemove(e)} aria-label={t('remove', { x: vol(e.ml), t: time(e.min) })}>
            <Trash2 size={17} />
          </button>
        </li>
      ))}
    </ul>
  )
}
