import * as THREE from 'three'

/** Small painted textures, drawn once at start-up. No image files to download. */

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true, color = true) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv)
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (color) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Same numbers every time, so the scene looks the same on every visit. */
export function random(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** Iris and pupil, placed where a sphere faces the viewer. */
export const irisTexture = () =>
  paint(
    1024,
    512,
    (c) => {
      const g = c.createRadialGradient(256, 256, 60, 256, 256, 250)
      g.addColorStop(0, '#fffdf9')
      g.addColorStop(0.7, '#f6ece6')
      g.addColorStop(1, '#dcb9ad')
      c.fillStyle = '#dcb9ad'
      c.fillRect(0, 0, 1024, 512)
      c.fillStyle = g
      c.fillRect(0, 0, 512, 512)
      const iris = c.createRadialGradient(256, 262, 14, 256, 256, 88)
      iris.addColorStop(0, '#a8672f')
      iris.addColorStop(0.55, '#6d3a18')
      iris.addColorStop(0.88, '#35190a')
      iris.addColorStop(1, '#1a0b05')
      c.fillStyle = iris
      c.beginPath()
      c.arc(256, 256, 88, 0, 7)
      c.fill()
      c.strokeStyle = 'rgba(232,166,96,.34)'
      c.lineWidth = 2
      for (let i = 0; i < 54; i++) {
        const a = (i / 54) * Math.PI * 2
        c.beginPath()
        c.moveTo(256 + Math.cos(a) * 42, 256 + Math.sin(a) * 42)
        c.lineTo(256 + Math.cos(a) * (62 + (i % 4) * 5), 256 + Math.sin(a) * (62 + (i % 4) * 5))
        c.stroke()
      }
      c.fillStyle = '#0a0503'
      c.beginPath()
      c.arc(256, 256, 41, 0, 7)
      c.fill()
    },
    false,
  )

/** Loose cotton weave, used as a bump map. */
export const weaveTexture = () =>
  paint(
    64,
    64,
    (c) => {
      c.fillStyle = '#808080'
      c.fillRect(0, 0, 64, 64)
      for (let y = 0; y < 64; y += 4)
        for (let x = 0; x < 64; x += 4) {
          const over = ((x + y) / 4) % 2 === 0
          c.fillStyle = over ? '#b4b4b4' : '#5a5a5a'
          c.fillRect(x, y, over ? 4 : 3, over ? 3 : 4)
        }
    },
    true,
    false,
  )

/** Hand embroidery for the front placket, collar and cuffs. */
export const embroideryTexture = () =>
  paint(128, 128, (c) => {
    c.fillStyle = '#a8252b'
    c.fillRect(0, 0, 128, 128)
    c.fillStyle = '#f7d27a'
    c.fillRect(0, 5, 128, 4)
    c.fillRect(0, 119, 128, 4)
    c.fillStyle = '#fff2d0'
    for (let x = 4; x < 128; x += 16) {
      c.fillRect(x, 14, 8, 4)
      c.fillRect(x, 110, 8, 4)
    }
    // An eight-petal flower, the way nakshi stitching draws it
    for (const cx of [32, 96]) {
      for (let i = 0; i < 8; i++) {
        c.save()
        c.translate(cx, 64)
        c.rotate((i * Math.PI) / 4)
        c.fillStyle = i % 2 ? '#ffd978' : '#fff6e2'
        c.beginPath()
        c.ellipse(0, -17, 5.5, 12, 0, 0, 7)
        c.fill()
        c.restore()
      }
      c.fillStyle = '#0f7a83'
      c.beginPath()
      c.arc(cx, 64, 6.5, 0, 7)
      c.fill()
    }
    c.fillStyle = '#37b0a9'
    for (const x of [0, 64, 128]) {
      c.beginPath()
      c.moveTo(x, 50)
      c.lineTo(x + 7, 64)
      c.lineTo(x, 78)
      c.lineTo(x - 7, 64)
      c.fill()
    }
  })

/** A gamcha: the red and white checked cotton towel. */
export const gamchaTexture = () =>
  paint(256, 256, (c) => {
    c.fillStyle = '#fbf3e6'
    c.fillRect(0, 0, 256, 256)
    const band = (at: number, w: number, color: string) => {
      c.fillStyle = color
      c.fillRect(at, 0, w, 256)
      c.fillRect(0, at, 256, w)
    }
    for (let i = 0; i < 256; i += 64) {
      band(i, 34, 'rgba(196,18,30,.74)')
      band(i + 44, 4, 'rgba(196,18,30,.7)')
      band(i + 54, 4, 'rgba(24,110,98,.6)')
    }
    c.fillStyle = 'rgba(255,255,255,.16)'
    for (let i = 0; i < 256; i += 4) c.fillRect(0, i, 256, 1.6)
    c.fillStyle = 'rgba(70,0,0,.1)'
    for (let i = 0; i < 256; i += 4) c.fillRect(i, 0, 1.6, 256)
  })

/** Polished teak. The grain runs along the texture's width. */
function grain(c: CanvasRenderingContext2D, w: number, h: number, seed: number, base = '#8a4b22') {
  const r = random(seed)
  c.fillStyle = base
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < h / 1.7; i++) {
    const y = r() * h
    const amp = 2 + r() * 6
    const f = 0.004 + r() * 0.006
    const o = r() * 9
    const dark = r() > 0.42
    c.strokeStyle = dark ? `rgba(58,24,8,${0.05 + r() * 0.17})` : `rgba(226,150,84,${0.04 + r() * 0.12})`
    c.lineWidth = 0.6 + r() ** 3 * 5
    c.beginPath()
    for (let x = -10; x <= w + 10; x += 14) c.lineTo(x, y + Math.sin(x * f + o) * amp + Math.sin(x * f * 2.7 + o) * amp * 0.3)
    c.stroke()
  }
  // Pores
  c.fillStyle = 'rgba(40,16,6,.32)'
  for (let i = 0; i < (w * h) / 900; i++) c.fillRect(r() * w, r() * h, 3 + r() * 11, 0.9)
}
export const woodTexture = (seed = 3) => paint(1024, 256, (c) => grain(c, 1024, 256, seed))

/** One petal of the flowers used everywhere in the carving. */
function flower(c: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number, fill: string, heart: string, turn = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.fillStyle = fill
  for (let i = 0; i < petals; i++) {
    c.rotate((Math.PI * 2) / petals)
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(r * 0.5, -r * 0.35, r * 0.34, -r * 0.92, 0, -r)
    c.bezierCurveTo(-r * 0.34, -r * 0.92, -r * 0.5, -r * 0.35, 0, 0)
    c.fill()
  }
  c.fillStyle = heart
  c.beginPath()
  c.arc(0, 0, r * 0.24, 0, 7)
  c.fill()
  c.restore()
}

function leaf(c: CanvasRenderingContext2D, x: number, y: number, len: number, turn: number, fill: string) {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.fillStyle = fill
  c.beginPath()
  c.moveTo(0, 0)
  c.quadraticCurveTo(len * 0.42, -len * 0.4, len, 0)
  c.quadraticCurveTo(len * 0.42, len * 0.26, 0, 0)
  c.fill()
  c.restore()
}

/** A vine with flowers along a rail, as colour and as height for the relief. */
export function vineTextures(w = 1024, h = 160, seed = 8) {
  const draw = (c: CanvasRenderingContext2D, high: boolean) => {
    if (high) {
      c.fillStyle = '#3c3c3c'
      c.fillRect(0, 0, w, h)
      c.filter = 'blur(1.6px)'
    } else {
      grain(c, w, h, seed, '#6f3a19')
      c.fillStyle = 'rgba(38,14,4,.34)'
      c.fillRect(0, 0, w, h)
    }
    const stem = high ? '#c4c4c4' : '#c98a4a'
    const petal = high ? '#f4f4f4' : '#e2ad69'
    const heart = high ? '#ffffff' : '#f5d08d'
    const green = high ? '#d6d6d6' : '#d1954f'
    c.strokeStyle = stem
    c.lineWidth = 6
    c.lineCap = 'round'
    c.beginPath()
    const mid = h / 2
    const amp = h * 0.21
    for (let x = -20; x <= w + 20; x += 6) c.lineTo(x, mid + Math.sin((x / w) * Math.PI * 8) * amp)
    c.stroke()
    for (let i = 0; i < 8; i++) {
      const x = ((i + 0.5) / 8) * w
      const up = i % 2 ? 1 : -1
      const y = mid - up * amp
      flower(c, x, y + up * h * 0.21, h * 0.2, 8, petal, heart, 0.2)
      // Curling tendrils and leaves either side of each flower
      for (const s of [-1, 1]) {
        c.lineWidth = 4
        c.beginPath()
        c.arc(x + s * w * 0.036, y + up * h * 0.03, h * 0.1, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.4 : -Math.PI * 1.4, s < 0)
        c.stroke()
        leaf(c, x + s * w * 0.02, y - up * 3, h * 0.2, (s > 0 ? -0.5 : Math.PI + 0.5) * up, green)
      }
    }
    c.filter = 'none'
    c.fillStyle = high ? '#e0e0e0' : '#b97a3e'
    c.fillRect(0, 0, w, 7)
    c.fillRect(0, h - 7, w, 7)
    if (!high) {
      c.fillStyle = 'rgba(255,226,170,.4)'
      c.fillRect(0, 1, w, 2)
      c.fillRect(0, h - 6, w, 2)
    }
  }
  return { map: paint(w, h, (c) => draw(c, false)), bump: paint(w, h, (c) => draw(c, true), true, false) }
}

/** The table top: teak with a border and a medallion inlaid in lighter wood. */
export const tableTopTexture = () =>
  paint(
    1536,
    1024,
    (c) => {
      const [w, h] = [1536, 1024]
      grain(c, w, h, 21, '#8f4e24')
      const pale = '#e3b271'
      const deep = '#4a210d'
      const frame = (m: number, line: number, color: string) => {
        c.strokeStyle = color
        c.lineWidth = line
        c.beginPath()
        c.roundRect(m, m, w - 2 * m, h - 2 * m, 46)
        c.stroke()
      }
      frame(62, 5, pale)
      frame(74, 3, deep)
      frame(142, 3, deep)
      frame(153, 5, pale)
      // Flowers and leaves running round between the two lines
      const run = (x0: number, y0: number, x1: number, y1: number, n: number) => {
        for (let i = 0; i <= n; i++) {
          const t = i / n
          const x = x0 + (x1 - x0) * t
          const y = y0 + (y1 - y0) * t
          const a = Math.atan2(y1 - y0, x1 - x0)
          if (i % 2 === 0) flower(c, x, y, 24, 8, pale, '#9c2f22', a)
          else for (const s of [-1, 1]) leaf(c, x, y, 36, a + (s > 0 ? 0 : Math.PI), s > 0 ? '#d09a56' : '#c98f4c')
        }
      }
      run(108, 108, w - 108, 108, 28)
      run(108, h - 108, w - 108, h - 108, 28)
      run(108, 108, 108, h - 108, 18)
      run(w - 108, 108, w - 108, h - 108, 18)
      // Centre medallion
      c.save()
      c.translate(w / 2, h / 2)
      for (const [r, line, color] of [[222, 6, pale], [208, 3, deep], [118, 4, pale]] as const) {
        c.strokeStyle = color
        c.lineWidth = line
        c.beginPath()
        c.arc(0, 0, r, 0, 7)
        c.stroke()
      }
      for (let i = 0; i < 16; i++) {
        c.save()
        c.rotate((i * Math.PI) / 8)
        leaf(c, 0, -122, 78, -Math.PI / 2, i % 2 ? pale : '#b9793a')
        c.restore()
      }
      c.restore()
      flower(c, w / 2, h / 2, 104, 12, pale, '#9c2f22')
      flower(c, w / 2, h / 2, 58, 8, '#b9793a', '#f3d59b', 0.2)
    },
    false,
  )

/** Seat cushion: red cotton stitched in rings, the way a nakshi kantha is. */
export const cushionTexture = () =>
  paint(
    512,
    512,
    (c) => {
      c.fillStyle = '#9d2028'
      c.fillRect(0, 0, 512, 512)
      c.translate(256, 256)
      c.setLineDash([9, 7])
      c.lineWidth = 3
      for (let i = 1; i < 11; i++) {
        c.strokeStyle = i % 3 ? 'rgba(255,240,214,.5)' : '#f3c766'
        c.beginPath()
        c.roundRect(-i * 23, -i * 23, i * 46, i * 46, i * 8)
        c.stroke()
      }
      c.setLineDash([])
      flower(c, 0, 0, 74, 10, '#fff1d6', '#12767a')
      for (let i = 0; i < 4; i++) {
        c.save()
        c.rotate((i * Math.PI) / 2)
        flower(c, 150, 150, 44, 8, '#f3c766', '#fff1d6')
        c.restore()
      }
    },
    false,
  )

/** A soft round glow for sparkles, shadows and light pools. */
export const glowTexture = () =>
  paint(
    64,
    64,
    (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.25, 'rgba(255,255,255,.55)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    },
    false,
  )
