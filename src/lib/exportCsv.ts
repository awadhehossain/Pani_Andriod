import { isoDay } from './dates'
import type { I18n } from './i18n'
import type { Report } from './report'
import { saveFile } from './saveFile'

export function toCsv(r: Report, { t }: I18n): string {
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const head = [t('date'), `${t('water')} (${t('ml')})`, `${t('goal')} (${t('ml')})`, t('result'), t('drinks')]
  const rows = r.rows.map((d) => [isoDay(d.day), d.ml, d.goal ?? '', d.goal === null ? '' : t(d.met ? 'yes' : d.open ? 'ongoing' : 'no'), d.drinks])
  return [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
}

export const reportName = (r: Report, ext: string) => `pani-${isoDay(r.start)}_${isoDay(r.end)}.${ext}`

/** The leading BOM makes Excel read Bangla correctly. */
export const exportCsv = (r: Report, i18n: I18n) => saveFile('\uFEFF' + toCsv(r, i18n), reportName(r, 'csv'), 'text/csv;charset=utf-8')
