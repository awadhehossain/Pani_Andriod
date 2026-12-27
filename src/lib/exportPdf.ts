import { reportName } from './exportCsv'
import { saveFile } from './saveFile'
import type { I18n } from './i18n'
import type { Report } from './report'

/**
 * jsPDF's own fonts have no Bangla, and it can't join Bangla letters. The browser can, so each
 * page is drawn on a canvas with the app's fonts and placed in the PDF as an image.
 */
const W = 1240
const H = 1754
const M = 90
const INK = '#0d2f3a'
const SOFT = '#47656f'
const LINE = '#cfdfe3'
const TEAL = '#0f4c5c'
const BLUE = '#1c86b8'
const GOLD = '#e39a10'
const display = (px: number) => `700 ${px}px "Baloo Da 2"`
const text = (px: number, weight = 400) => `${weight} ${px}px "Hind Siliguri"`

interface Options {
  i18n: I18n
  title: string
  name: string
  goal: number | null
}

export async function exportPdf(r: Report, { i18n, title, name, goal }: Options) {
  const sample = 'পানি Water 0১'
  const [{ jsPDF }] = await Promise.all([import('jspdf'), ...[display(40), text(24), text(24, 600)].map((f) => document.fonts.load(f, sample))])
  const { t, vol, num, plain, days, date, shortDate, monthsShort, hour } = i18n
  const pages: HTMLCanvasElement[] = []
  let c!: CanvasRenderingContext2D
  let y = 0

  const newPage = () => {
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    c = cv.getContext('2d')!
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, H)
    pages.push(cv)
    y = M
  }
  const put = (s: string, x: number, yy: number, font: string, color = INK, align: CanvasTextAlign = 'left') => {
    c.font = font
    c.fillStyle = color
    c.textAlign = align
    c.fillText(s, x, yy)
  }

  // Header: the report's water level is its share of days met
  newPage()
  c.fillStyle = TEAL
  c.fillRect(0, 0, W, 230)
  put(t('appName'), M, 105, display(58), '#fff')
  put(`${t('reportTitle')}, ${title}`, M, 165, text(30, 500), '#d8edf3')
  if (name) put(name, W - M, 105, text(28, 500), '#d8edf3', 'right')
  y = 300

  const figures: [string, string][] = [
    [t('total'), vol(r.total)],
    [t('average'), vol(r.average)],
    [t('metDays'), t('metOf', { a: r.met, b: r.elapsed })],
    [t('bestStreak'), days(r.streak)],
    [t('bestDay'), r.best ? `${vol(r.best.ml)}, ${shortDate(r.best.day)}` : t('none')],
    [t('drinks'), num(r.drinks)],
  ]
  figures.forEach(([k, v], i) => {
    const x = M + (i % 3) * ((W - 2 * M) / 3)
    const yy = y + Math.floor(i / 3) * 110
    put(k, x, yy, text(23), SOFT)
    put(v, x, yy + 46, display(37))
  })
  y += 260

  const chart = (heading: string, bars: { label: string; ml: number; met?: boolean }[], line: number | null) => {
    // A week fits on one page
    const ch = r.rows.length <= 7 ? 210 : 260
    put(heading, M, y, display(30))
    const top = y + 40
    const x0 = M + 78
    const width = W - M - x0
    const max = Math.max(line ?? 0, ...bars.map((b) => b.ml), 100) * 1.08
    const Y = (v: number) => top + ch * (1 - v / max)
    const step = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000, 200000].find((s) => max / s <= 5) ?? 500000
    for (let v = 0; v <= max; v += step) {
      c.fillStyle = LINE
      c.fillRect(x0, Y(v), width, 1.5)
      put(num(v), x0 - 12, Y(v) + 7, text(19), SOFT, 'right')
    }
    const band = width / bars.length
    const bw = Math.min(40, band * 0.68)
    const every = Math.ceil(bars.length / Math.floor(width / 62))
    bars.forEach((b, i) => {
      c.fillStyle = b.met ? GOLD : BLUE
      const h = Y(0) - Y(b.ml)
      if (h > 0) {
        c.beginPath()
        c.roundRect(x0 + band * i + (band - bw) / 2, Y(b.ml), bw, h, [Math.min(6, h, bw / 2), Math.min(6, h, bw / 2), 0, 0])
        c.fill()
      }
      if (i % every === 0) put(b.label, x0 + band * (i + 0.5), top + ch + 30, text(19), SOFT, 'center')
    })
    if (line) {
      c.strokeStyle = SOFT
      c.lineWidth = 2
      c.setLineDash([10, 7])
      c.beginPath()
      c.moveTo(x0, Y(line))
      c.lineTo(x0 + width, Y(line))
      c.stroke()
      c.setLineDash([])
      put(t('goalLine', { x: vol(line) }), x0 + width, Y(line) - 9, text(19, 600), SOFT, 'right')
    }
    y = top + ch + 92
  }
  const key = (x: number, color: string, label: string) => {
    c.fillStyle = color
    c.fillRect(x, y - 78 + 14, 18, 18)
    put(label, x + 28, y - 48, text(20), SOFT)
    return x + 28 + c.measureText(label).width + 36
  }

  if (r.bars.length > 1) {
    chart(
      `${t(r.byMonth ? 'perMonth' : 'perDay')} (${t('ml')})`,
      r.bars.map((b) => ({ label: r.byMonth ? monthsShort[b.day.m] : plain(b.day.d), ml: b.ml, met: b.met })),
      goal,
    )
    if (!r.byMonth) {
      y += 18
      key(key(M + 78, GOLD, t('legendMet')), BLUE, t('legendNot'))
      y += 22
    }
  }
  chart(`${t('perHour')} (${t('ml')})`, r.hours.map((ml, h) => ({ label: hour(h), ml })), null)

  // Table, newest first, days with water only on long reports
  const rows = [...r.rows].reverse().filter((d) => r.rows.length <= 62 || d.ml > 0)
  const cols = [M + 14, M + 440, M + 680, M + 890]
  const head = () => {
    c.fillStyle = TEAL
    c.fillRect(M, y - 32, W - 2 * M, 46)
    ;[t('date'), t('water'), t('goal'), t('result')].forEach((s, i) => put(s, cols[i], y, text(22, 600), '#fff'))
    y += 48
  }
  if (y > H - 260) newPage()
  put(t('table'), M, y, display(30))
  y += 56
  head()
  rows.forEach((d, i) => {
    if (y > H - 95) {
      newPage()
      y += 20
      head()
    }
    if (i % 2) {
      c.fillStyle = '#f1f7f8'
      c.fillRect(M, y - 29, W - 2 * M, 41)
    }
    put(date(d.day), cols[0], y, text(22))
    put(vol(d.ml), cols[1], y, text(22, 600))
    put(d.goal ? vol(d.goal) : '–', cols[2], y, text(22))
    if (d.met) {
      c.fillStyle = GOLD
      c.fillRect(cols[3], y - 17, 18, 18)
    }
    put(d.goal ? t(d.met ? 'yes' : d.open ? 'ongoing' : 'no') : '–', cols[3] + 30, y, text(22), d.met ? INK : SOFT)
    y += 41
  })

  const now = new Date()
  const made = t('madeOn', { x: date({ y: now.getFullYear(), m: now.getMonth(), d: now.getDate() }) })
  const doc = new jsPDF({ unit: 'px', format: [W, H], hotfixes: ['px_scaling'], compress: true })
  pages.forEach((cv, i) => {
    c = cv.getContext('2d')!
    put(made, M, H - 50, text(19), SOFT)
    put(`${plain(i + 1)} / ${plain(pages.length)}`, W - M, H - 50, text(19), SOFT, 'right')
    if (i) doc.addPage([W, H])
    doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, H)
  })
  doc.setProperties({ title: `${t('reportTitle')}, ${title}` })
  return saveFile(doc.output('blob'), reportName(r, 'pdf'), 'application/pdf')
}
