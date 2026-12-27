import * as THREE from 'three'

/** One cross-section of a limb. */
export interface Ring {
  /** Centre, direction of travel, and two axes across it. */
  c: THREE.Vector3
  t: THREE.Vector3
  u: THREE.Vector3
  v: THREE.Vector3
  /** Which corner-to-corner stretch this is on, plus how far along it: 1.25 is a quarter into the second. */
  s: number
}

/**
 * Follow a bent line with rounded corners and return evenly spaced cross-sections. `u` starts as `side`
 * and is carried along without twisting, so skin and cloth don't spin around the bone. With no radii, the
 * points are taken as they are.
 */
export function followPath(points: THREE.Vector3[], round: number[], count: number, side: THREE.Vector3): Ring[] {
  interface Piece {
    a: THREE.Vector3
    m: THREE.Vector3 | null
    b: THREE.Vector3
    len: number
    s0: number
    s1: number
  }
  const pieces: Piece[] = []
  let from = points[0].clone()
  let sFrom = 0
  const bend = round.length > 0
  const line = (a: THREE.Vector3, b: THREE.Vector3, s0: number, s1: number) => {
    const len = a.distanceTo(b)
    if (len > 1e-5) pieces.push({ a, m: null, b, len, s0, s1 })
  }
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    const before = points[i - 1].distanceTo(p)
    const after = p.distanceTo(points[i + 1])
    if (!bend) {
      line(from, p, sFrom, i)
      from = p
      sFrom = i
      continue
    }
    const r = Math.min(round[i - 1] ?? 0, before * 0.48, after * 0.48)
    const a = p.clone().lerp(points[i - 1], r / before)
    const b = p.clone().lerp(points[i + 1], r / after)
    line(from, a, sFrom, i - r / before)
    const chord = a.distanceTo(b)
    pieces.push({ a, m: p.clone(), b, len: (chord + 2 * r) / 2, s0: i - r / before, s1: i + r / after })
    from = b
    sFrom = i + r / after
  }
  line(from, points[points.length - 1], sFrom, points.length - 1)

  const total = pieces.reduce((n, p) => n + p.len, 0)
  const rings: Ring[] = []
  let u = side.clone()
  let k = 0
  let done = 0
  for (let i = 0; i < count; i++) {
    const d = (i / (count - 1)) * total
    while (k < pieces.length - 1 && d > done + pieces[k].len) done += pieces[k++].len
    const p = pieces[k]
    const x = Math.min(1, Math.max(0, (d - done) / p.len))
    const c = new THREE.Vector3()
    const t = new THREE.Vector3()
    if (p.m) {
      const y = 1 - x
      c.addScaledVector(p.a, y * y).addScaledVector(p.m, 2 * x * y).addScaledVector(p.b, x * x)
      t.addScaledVector(p.a, -2 * y).addScaledVector(p.m, 2 * (y - x)).addScaledVector(p.b, 2 * x)
    } else {
      c.lerpVectors(p.a, p.b, x)
      t.subVectors(p.b, p.a)
    }
    t.normalize()
    u = u.clone().addScaledVector(t, -u.dot(t)).normalize()
    rings.push({ c, t, u, v: new THREE.Vector3().crossVectors(t, u), s: p.s0 + (p.s1 - p.s0) * x })
  }
  return rings
}

/** A tube whose shape is rewritten as it moves. */
export class Tube {
  readonly geometry = new THREE.BufferGeometry()
  private pos: THREE.BufferAttribute
  private rows: number
  private sides: number

  constructor(rows: number, sides: number, repeat: [number, number] = [1, 1]) {
    this.rows = rows
    this.sides = sides
    this.pos = new THREE.BufferAttribute(new Float32Array(rows * (sides + 1) * 3), 3)
    this.pos.setUsage(THREE.DynamicDrawUsage)
    const uv = new Float32Array(rows * (sides + 1) * 2)
    const idx: number[] = []
    for (let i = 0; i < rows; i++)
      for (let k = 0; k <= sides; k++) {
        uv.set([(k / sides) * repeat[0], (i / (rows - 1)) * repeat[1]], (i * (sides + 1) + k) * 2)
        if (i < rows - 1 && k < sides) {
          const a = i * (sides + 1) + k
          const b = a + sides + 1
          idx.push(a, a + 1, b, b, a + 1, b + 1)
        }
      }
    this.geometry.setAttribute('position', this.pos)
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    this.geometry.setIndex(idx)
  }

  /** `radius(ring, angle, index)` gives the distance from the centre line; angle 0 points along the ring's u axis. */
  write(rings: Ring[], radius: (r: Ring, a: number, i: number) => number) {
    const { rows, sides, pos } = this
    for (let i = 0; i < rows; i++) {
      const r = rings[i]
      for (let k = 0; k <= sides; k++) {
        const a = ((k % sides) / sides) * Math.PI * 2
        const d = radius(r, a, i)
        const x = Math.cos(a) * d
        const y = Math.sin(a) * d
        pos.setXYZ(i * (sides + 1) + k, r.c.x + r.u.x * x + r.v.x * y, r.c.y + r.u.y * x + r.v.y * y, r.c.z + r.u.z * x + r.v.z * y)
      }
    }
    pos.needsUpdate = true
    this.geometry.computeVertexNormals()
    // The first and last columns are the same points, so give them the same normal
    const n = this.geometry.attributes.normal as THREE.BufferAttribute
    const v = new THREE.Vector3()
    for (let i = 0; i < rows; i++) {
      const a = i * (sides + 1)
      const b = a + sides
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
      n.setXYZ(a, v.x, v.y, v.z)
      n.setXYZ(b, v.x, v.y, v.z)
    }
    n.needsUpdate = true
  }
}
