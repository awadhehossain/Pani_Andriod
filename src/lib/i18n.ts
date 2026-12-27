import { createContext, useContext } from 'react'
import { toDate, type Ymd } from './dates'
import { STRINGS, type Key, type Lang } from './strings'

const KEY = 'pani:v1:lang'

export function initialLang(): Lang {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'en' || v === 'bn') return v
  } catch {
    /* storage unavailable */
  }
  const dhaka = Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Dhaka'
  return dhaka || navigator.language.toLowerCase().startsWith('bn') ? 'bn' : 'en'
}

export function rememberLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    /* storage unavailable */
  }
}

export function makeI18n(lang: Lang) {
  const loc = lang === 'bn' ? 'bn-BD' : 'en-GB'
  const dict = STRINGS[lang]
  const int = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 })
  const plain = new Intl.NumberFormat(loc, { maximumFractionDigits: 0, useGrouping: false })
  const dec = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 })
  const fmt = (o: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(loc, o)
    return (d: Ymd) => f.format(toDate(d))
  }
  const timeF = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
  /** Bangla names the part of the day before the hour. AM and PM are not used. */
  const part = (h: number) =>
    h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত'
  const h12 = (h: number) => h % 12 || 12
  const monthLong = fmt({ month: 'long' })
  const monthShort = fmt({ month: 'short' })
  const wdShort = fmt({ weekday: 'short' })
  const wdLong = fmt({ weekday: 'long' })
  const list = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i))

  return {
    lang,
    t: (key: Key, vars?: Record<string, string | number>) =>
      dict[key].replace(/\{(\w+)\}/g, (_, k: string) => {
        const v = vars?.[k]
        return v === undefined ? '' : typeof v === 'number' ? int.format(v) : v
      }),
    num: (n: number) => int.format(n),
    /** A year or a day of the month: no thousands separator. */
    plain: (n: number) => plain.format(n),
    /** 250 ml, 1.25 L */
    vol: (ml: number) =>
      ml < 1000
        ? `${int.format(ml)} ${lang === 'bn' ? 'মি.লি.' : 'ml'}`
        : `${dec.format(ml / 1000)} ${lang === 'bn' ? 'লিটার' : 'L'}`,
    days: (n: number) => (n === 1 ? dict.day1 : dict.days.replace('{n}', int.format(n))),
    time: (min: number) => {
      const h = Math.floor(min / 60)
      const m = min % 60
      return lang === 'bn' ? `${part(h)} ${plain.format(h12(h))}:${m < 10 ? '০' : ''}${plain.format(m)}` : timeF.format(new Date(2026, 0, 1, h, m))
    },
    /** A whole hour: 8 am, সকাল ৮টা */
    hour: (h: number) => (lang === 'bn' ? `${part(h)} ${plain.format(h12(h))}টা` : `${h12(h)} ${h < 12 ? 'am' : 'pm'}`),
    longDate: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    date: fmt({ day: 'numeric', month: 'short', year: 'numeric' }),
    shortDate: fmt({ day: 'numeric', month: 'short' }),
    monthYear: fmt({ month: 'long', year: 'numeric' }),
    months: list(12, (m) => monthLong({ y: 2026, m, d: 1 })),
    monthsShort: list(12, (m) => monthShort({ y: 2026, m, d: 1 })),
    /** Sunday first. 4 January 2026 is a Sunday. */
    weekdaysShort: list(7, (i) => wdShort({ y: 2026, m: 0, d: 4 + i })),
    weekdays: list(7, (i) => wdLong({ y: 2026, m: 0, d: 4 + i })),
  }
}

/** Accept Bangla digits too, since a Bangla keyboard types them. */
export const parseNumber = (s: string): number => Number(s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(',', '.').trim() || NaN)

export type I18n = ReturnType<typeof makeI18n>
export const I18nContext = createContext<I18n>(null as unknown as I18n)
export const useI18n = () => useContext(I18nContext)
