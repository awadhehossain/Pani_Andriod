import * as THREE from 'three'
import { FLOOR } from './person'
import { cushionTexture, tableTopTexture, vineTextures, woodTexture } from './textures'

/** A carved teak table and chair. Heights are measured from the table top; he sits facing +z. */
export const TABLE = { w: 1.5, d: 0.86, z: 0.885 }
const SEAT = -0.375

const v2 = (x: number, y: number) => new THREE.Vector2(x, y)
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

interface Woods {
  plain: THREE.Material
  dark: THREE.Material
  pale: THREE.Material
  carved: (along: number) => THREE.Material
}

function woods(): Woods {
  const polish = { roughness: 0.38, clearcoat: 0.75, clearcoatRoughness: 0.22, envMapIntensity: 0.85 }
  const map = woodTexture()
  const plain = new THREE.MeshPhysicalMaterial({ map, ...polish })
  const vine = vineTextures()
  return {
    plain,
    dark: new THREE.MeshPhysicalMaterial({ map, color: '#b98a6d', ...polish }),
    pale: new THREE.MeshPhysicalMaterial({ color: '#d79a55', ...polish }),
    carved: (along) => {
      const m = vine.map.clone()
      const b = vine.bump.clone()
      m.repeat.set(along, 1)
      b.repeat.set(along, 1)
      return new THREE.MeshPhysicalMaterial({ map: m, bumpMap: b, bumpScale: 7, ...polish, clearcoat: 0.45 })
    },
  }
}

class Builder {
  readonly group = new THREE.Group()
  add(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, to: THREE.Object3D = this.group) {
    const o = new THREE.Mesh(g, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    to.add(o)
    return o
  }
}

/** A board with rounded corners and a moulded edge. `edge` lists [inset, height] from the top down. */
function board(w: number, d: number, r: number, edge: [number, number][]) {
  const around = (inset: number) => {
    const [a, b, c] = [w / 2 - inset, d / 2 - inset, Math.max(0.004, r - inset)]
    const pts: THREE.Vector2[] = []
    for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
      for (let i = 0; i <= 8; i++) {
        const t = ((from + i / 8) * Math.PI) / 2
        pts.push(v2(sx * (a - c) + Math.cos(t) * c, sz * (b - c) + Math.sin(t) * c))
      }
    pts.push(pts[0].clone())
    return pts
  }
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const n = around(0).length
  edge.forEach(([inset, y], i) => {
    let run = 0
    const ring = around(inset)
    ring.forEach((p, k) => {
      if (k) run += p.distanceTo(ring[k - 1])
      pos.push(p.x, y, p.y)
      uv.push(run / 0.9, i * 0.035)
      if (i && k < n - 1) {
        const a = (i - 1) * n + k
        idx.push(a, a + 1, a + n, a + n, a + 1, a + n + 1)
      }
    })
  })
  const side = new THREE.BufferGeometry()
  side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  side.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  side.setIndex(idx)
  side.computeVertexNormals()
  const cap = (inset: number, y: number, up: boolean) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(around(inset)))
    const p = g.attributes.position
    const t = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getY(i)]
      t.setXY(i, x / w + 0.5, 0.5 - z / d)
      p.setXYZ(i, x, y, z)
    }
    const ix = g.index!
    if (up) for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i)
      ix.setX(i, ix.getX(i + 2))
      ix.setX(i + 2, a)
    }
    g.computeVertexNormals()
    return g
  }
  return { side, top: cap(edge[0][0], edge[0][1], true), under: cap(edge[edge.length - 1][0], edge[edge.length - 1][1], false) }
}

/** Shapes cut from a plank: flat faces get a texture that spans the whole piece. */
function plank(shape: THREE.Shape, depth: number, w: number, y0: number, y1: number, bevel = 0.007) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 })
  g.translate(0, 0, -depth / 2)
  const p = g.attributes.position
  const t = g.attributes.uv
  for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / w + 0.5, (p.getY(i) - y0) / (y1 - y0))
  return g
}

/** Turned on a lathe: a smooth line through [radius, height] points. */
function turned(points: [number, number][], sides = 40) {
  // Doubled points make a crisp ring; everything else flows
  const out: THREE.Vector2[] = []
  let run: THREE.Vector2[] = []
  const flush = () => {
    if (run.length > 2) out.push(...new THREE.SplineCurve(run).getPoints(run.length * 6))
    else out.push(...run)
    run = []
  }
  points.forEach(([r, y], i) => {
    run.push(v2(r, y))
    const next = points[i + 1]
    if (next && next[1] === y) flush()
  })
  flush()
  return new THREE.LatheGeometry(out.reverse(), sides)
}

/** A carved flower that stands out from the wood. */
function rosette(b: Builder, w: Woods, r: number, petals = 8) {
  const g = new THREE.Group()
  const petal = new THREE.SphereGeometry(1, 18, 12)
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2
    const o = b.add(petal, w.pale, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 0, g)
    o.scale.set(r * 0.4, r * 0.215, r * 0.17)
    o.rotation.z = a
  }
  b.add(new THREE.SphereGeometry(r * 0.25, 20, 14), w.dark, 0, 0, r * 0.06, g).scale.z = 0.7
  return g
}

export function buildTable(): THREE.Group {
  const b = new Builder()
  const w = woods()
  const { w: W, d: D } = TABLE
  const top = board(W, D, 0.075, [[0.014, 0], [0.005, -0.003], [0, -0.011], [0.001, -0.02], [0.01, -0.027], [0.021, -0.03], [0.023, -0.036], [0.017, -0.044], [0.02, -0.052], [0.034, -0.057]])
  const face = tableTopTexture()
  face.anisotropy = 8
  b.add(top.top, new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.62, clearcoat: 0.32, clearcoatRoughness: 0.2, specularIntensity: 0.45, envMapIntensity: 0.5 }))
  b.add(top.side, w.plain)
  b.add(top.under, w.dark)

  // Aprons with a scalloped lower edge and a carved vine
  const apron = (len: number, waves: number) => {
    const h = 0.145
    const s = new THREE.Shape()
    s.moveTo(-len / 2, 0)
    s.lineTo(-len / 2, -h)
    const step = len / waves
    for (let i = 0; i < waves; i++) {
      const x = -len / 2 + i * step
      const mid = waves % 2 && i === (waves - 1) / 2 ? 0.026 : 0
      s.bezierCurveTo(x + step * 0.12, -h + 0.042, x + step * 0.3, -h + 0.03 - mid, x + step * 0.5, -h - 0.004 - mid)
      s.bezierCurveTo(x + step * 0.7, -h + 0.03 - mid, x + step * 0.88, -h + 0.042, x + step, -h)
    }
    s.lineTo(len / 2, 0)
    return plank(s, 0.022, len, -h - 0.03, 0)
  }
  const [lx, lz] = [W / 2 - 0.095, D / 2 - 0.095]
  const long = apron(lx * 2 - 0.07, 5)
  const short = apron(lz * 2 - 0.07, 3)
  const [cl, cs] = [w.carved(1), w.carved(0.5)]
  for (const s of [-1, 1]) {
    const a = b.add(long, cl, 0, -0.054, s * (lz + 0.012))
    a.rotation.y = s > 0 ? 0 : Math.PI
    const c = b.add(short, cs, s * (lx + 0.012), -0.054, 0)
    c.rotation.y = (s * Math.PI) / 2
  }

  // Legs: a square block with a flower on each face, then a turned vase, rings and a bun foot
  const leg = turned([
    [0.03, -0.235], [0.043, -0.243], [0.043, -0.243], [0.05, -0.252], [0.043, -0.262], [0.031, -0.268], [0.031, -0.268], [0.029, -0.285], [0.046, -0.325], [0.055, -0.38], [0.047, -0.44], [0.031, -0.482], [0.031, -0.482],
    [0.041, -0.49], [0.046, -0.499], [0.041, -0.508], [0.031, -0.514], [0.031, -0.514], [0.036, -0.535], [0.043, -0.62], [0.04, -0.72], [0.029, -0.815], [0.029, -0.815], [0.04, -0.823], [0.045, -0.833], [0.04, -0.843], [0.029, -0.85], [0.029, -0.85],
    [0.038, -0.868], [0.054, -0.9], [0.055, -0.93], [0.043, -0.968], [0.036, -0.985], [0.036, FLOOR],
  ])
  const block = new THREE.BoxGeometry(0.092, 0.186, 0.092)
  for (const x of [-lx, lx])
    for (const z of [-lz, lz]) {
      b.add(block, w.plain, x, -0.145, z)
      b.add(leg, w.plain, x, 0, z)
      for (const [dx, dz, ry] of [[Math.sign(x), 0, (Math.sign(x) * Math.PI) / 2], [0, Math.sign(z), z > 0 ? 0 : Math.PI]]) {
        const f = rosette(b, w, 0.037)
        f.position.set(x + dx * 0.047, -0.14, z + dz * 0.047)
        f.rotation.y = ry
        b.group.add(f)
      }
      // Fine beads round the vase
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        b.add(new THREE.SphereGeometry(0.0085, 10, 8), w.pale, x + Math.cos(a) * 0.053, -0.38, z + Math.sin(a) * 0.053)
      }
    }
  b.group.position.z = TABLE.z
  return b.group
}

export function buildChair(): THREE.Group {
  const b = new Builder()
  const w = woods()
  const [hw, zf, zb] = [0.33, 0.17, -0.36]

  // Seat frame
  const seat = board(hw * 2 + 0.09, zf - zb + 0.09, 0.06, [[0.01, 0], [0.002, -0.006], [0, -0.016], [0.004, -0.027], [0.016, -0.034]])
  const zc = (zf + zb) / 2
  for (const [g, m] of [[seat.top, w.plain], [seat.side, w.plain], [seat.under, w.dark]] as const) b.add(g, m, 0, SEAT, zc)

  // Cushion: soft edges, a dip where he sits, piping round the seam
  const c = new THREE.SphereGeometry(1, 56, 32)
  const p = c.attributes.position
  const uv = c.attributes.uv
  const sq = (n: number, e: number) => Math.sign(n) * Math.pow(Math.abs(n), e)
  for (let i = 0; i < p.count; i++) {
    const x = sq(p.getX(i), 0.34)
    const z = sq(p.getZ(i), 0.34)
    const y = sq(p.getY(i), 0.7)
    uv.setXY(i, x / 2 + 0.5, z / 2 + 0.5)
    p.setXYZ(i, x * (hw + 0.02), 0.045 + y * 0.045, z * ((zf - zb) / 2 + 0.018))
  }
  c.computeVertexNormals()
  b.add(c, new THREE.MeshPhysicalMaterial({ map: cushionTexture(), roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color('#ff9a8a') }), 0, SEAT, zc)
  const seam = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2
    return v3(sq(Math.cos(a), 0.34) * (hw + 0.024), SEAT + 0.045, zc + sq(Math.sin(a), 0.34) * ((zf - zb) / 2 + 0.022))
  })
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam, true), 160, 0.0075, 8, true), new THREE.MeshStandardMaterial({ color: '#f0c25e', roughness: 0.6 }))

  // Seat rails, carved in front and at the sides
  const rail = (len: number) => {
    const s = new THREE.Shape()
    const h = 0.085
    s.moveTo(-len / 2, 0)
    s.lineTo(-len / 2, -h)
    s.bezierCurveTo(-len * 0.3, -h + 0.05, -len * 0.14, -h + 0.02, 0, -h - 0.014)
    s.bezierCurveTo(len * 0.14, -h + 0.02, len * 0.3, -h + 0.05, len / 2, -h)
    s.lineTo(len / 2, 0)
    return plank(s, 0.018, len, -h - 0.014, 0, 0.005)
  }
  const carved = w.carved(0.375)
  b.add(rail(hw * 2 - 0.06), carved, 0, SEAT - 0.032, zf + 0.006)
  for (const s of [-1, 1]) b.add(rail(zf - zb - 0.06), carved, s * (hw + 0.006), SEAT - 0.032, zc).rotation.y = (s * Math.PI) / 2

  // Front legs
  const f = turned([
    [0.027, -0.475], [0.039, -0.482], [0.039, -0.482], [0.044, -0.492], [0.038, -0.502], [0.026, -0.508], [0.026, -0.508], [0.036, -0.545], [0.043, -0.59], [0.035, -0.64], [0.024, -0.672], [0.024, -0.672], [0.034, -0.68], [0.038, -0.689], [0.034, -0.698], [0.024, -0.704], [0.024, -0.704],
    [0.033, -0.77], [0.031, -0.84], [0.022, -0.9], [0.022, -0.9], [0.034, -0.914], [0.042, -0.942], [0.032, -0.98], [0.028, FLOOR],
  ])
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(0.074, 0.09, 0.074), w.plain, s * (hw - 0.012), SEAT - 0.072, zf - 0.016)
    b.add(f, w.plain, s * (hw - 0.012), 0, zf - 0.016)
    const r = rosette(b, w, 0.028)
    r.position.set(s * (hw - 0.012), SEAT - 0.072, zf + 0.022)
    b.group.add(r)
  }

  // Back posts sweep up and lean away, with a turned finial on each
  const lean = (y: number) => zb - 0.02 - 0.13 * Math.pow(Math.max(0, (y - SEAT) / 1.2), 1.35) - 0.09 * Math.pow(Math.max(0, (SEAT - y) / 0.62), 1.5)
  const postTop = 0.72
  for (const s of [-1, 1]) {
    const line = new THREE.CatmullRomCurve3([FLOOR, -0.8, -0.58, SEAT, -0.1, 0.2, 0.46, postTop].map((y) => v3(s * hw, y, lean(y))))
    const sec = new THREE.Shape()
    sec.absellipse(0, 0, 0.034, 0.029, 0, Math.PI * 2)
    b.add(new THREE.ExtrudeGeometry(sec, { steps: 70, extrudePath: line, curveSegments: 14 }), w.plain)
    for (const y of [-0.24, 0.42]) b.add(new THREE.TorusGeometry(0.033, 0.0095, 12, 32), w.pale, s * hw, y, lean(y)).rotation.x = Math.PI / 2
    b.add(turned([[0.0001, 0.142], [0.013, 0.137], [0.02, 0.12], [0.014, 0.1], [0.014, 0.1], [0.03, 0.09], [0.04, 0.064], [0.034, 0.036], [0.019, 0.02], [0.019, 0.02], [0.037, 0.012], [0.037, 0]]), w.plain, s * hw, postTop - 0.005, lean(postTop))
  }

  // Everything between the posts follows their lean and bows back a little in the middle
  const bow = (g: THREE.BufferGeometry, half: number, depth: number) => {
    const q = g.attributes.position
    for (let i = 0; i < q.count; i++) {
      const y = q.getY(i)
      q.setZ(i, q.getZ(i) + lean(y) - depth * (1 - (q.getX(i) / half) ** 2))
    }
    g.computeVertexNormals()
    return g
  }
  // Crest rail: a double curve rising to a flower
  const crest = new THREE.Shape()
  const cw = hw + 0.012
  crest.moveTo(-cw, 0.5)
  crest.lineTo(-cw, 0.65)
  crest.bezierCurveTo(-cw * 0.8, 0.72, -cw * 0.62, 0.65, -cw * 0.42, 0.7)
  crest.bezierCurveTo(-cw * 0.28, 0.74, -cw * 0.2, 0.83, 0, 0.83)
  crest.bezierCurveTo(cw * 0.2, 0.83, cw * 0.28, 0.74, cw * 0.42, 0.7)
  crest.bezierCurveTo(cw * 0.62, 0.65, cw * 0.8, 0.72, cw, 0.65)
  crest.lineTo(cw, 0.5)
  crest.bezierCurveTo(cw * 0.6, 0.56, cw * 0.3, 0.5, 0, 0.485)
  crest.bezierCurveTo(-cw * 0.3, 0.5, -cw * 0.6, 0.56, -cw, 0.5)
  b.add(bow(plank(crest, 0.024, cw * 2, 0.44, 0.76), cw, 0.045), w.carved(0.25))
  const big = rosette(b, w, 0.068, 10)
  big.position.set(0, 0.725, lean(0.725) - 0.026)
  b.group.add(big)
  for (const s of [-1, 1]) {
    const small = rosette(b, w, 0.034)
    small.position.set(s * 0.205, 0.605, lean(0.605) - 0.012)
    b.group.add(small)
  }

  // Centre splat: a vase outline with petals cut through it
  const splat = new THREE.Shape()
  splat.moveTo(-0.085, -0.33)
  splat.bezierCurveTo(-0.06, -0.24, -0.05, -0.2, -0.1, -0.08)
  splat.bezierCurveTo(-0.17, 0.08, -0.12, 0.22, -0.066, 0.3)
  splat.bezierCurveTo(-0.045, 0.36, -0.06, 0.45, -0.11, 0.52)
  splat.lineTo(0.11, 0.52)
  splat.bezierCurveTo(0.06, 0.45, 0.045, 0.36, 0.066, 0.3)
  splat.bezierCurveTo(0.12, 0.22, 0.17, 0.08, 0.1, -0.08)
  splat.bezierCurveTo(0.05, -0.2, 0.06, -0.24, 0.085, -0.33)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    const hole = new THREE.Path()
    hole.absellipse(Math.cos(a) * 0.057, 0.085 + Math.sin(a) * 0.057, 0.027, 0.0125, 0, Math.PI * 2, false, a)
    splat.holes.push(hole)
  }
  b.add(bow(plank(splat, 0.018, 0.34, -0.33, 0.52, 0.005), cw, 0.04), w.plain)
  const spindle = turned([[0.011, 0.52], [0.012, 0.42], [0.019, 0.36], [0.012, 0.3], [0.012, 0.3], [0.022, 0.292], [0.022, 0.278], [0.012, 0.27], [0.012, 0.27], [0.016, 0.1], [0.012, -0.08], [0.012, -0.08], [0.022, -0.088], [0.022, -0.102], [0.012, -0.11], [0.012, -0.11], [0.018, -0.2], [0.011, -0.31]], 22)
  for (const x of [-0.235, -0.175, 0.175, 0.235]) {
    const g = spindle.clone()
    g.translate(x, 0, 0)
    b.add(bow(g, cw, 0.042), w.plain)
  }
  const low = new THREE.Shape()
  low.moveTo(-hw, -0.29)
  low.bezierCurveTo(-0.15, -0.255, 0.15, -0.255, hw, -0.29)
  low.lineTo(hw, -0.235)
  low.bezierCurveTo(0.15, -0.2, -0.15, -0.2, -hw, -0.235)
  b.add(bow(plank(low, 0.022, hw * 2, -0.29, -0.2, 0.005), cw, 0.04), w.plain)

  // Stretchers between the legs
  const bar = (from: THREE.Vector3, to: THREE.Vector3) => {
    const len = from.distanceTo(to)
    const o = b.add(turned([[0.012, len / 2], [0.013, len * 0.32], [0.021, len * 0.12], [0.024, 0], [0.021, -len * 0.12], [0.013, -len * 0.32], [0.012, -len / 2]], 22), w.plain)
    o.position.lerpVectors(from, to, 0.5)
    o.quaternion.setFromUnitVectors(v3(0, 1, 0), to.clone().sub(from).normalize())
  }
  const y = -0.8
  for (const s of [-1, 1]) bar(v3(s * (hw - 0.012), y, zf - 0.016), v3(s * hw, y, lean(y)))
  bar(v3(-hw + 0.01, y, zc - 0.04), v3(hw - 0.01, y, zc - 0.04))
  bar(v3(-hw + 0.012, -0.69, zf - 0.016), v3(hw - 0.012, -0.69, zf - 0.016))
  return b.group
}
