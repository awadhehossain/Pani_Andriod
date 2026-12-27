import * as THREE from 'three'
import { Tube, followPath } from './tube'

export const ARM_UPPER = 0.53
export const ARM_FORE = 0.5

const bell = (d: number, r: number) => Math.exp(-(d * d) / (r * r))
const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** How the hand is closed: 0 lies relaxed, 1 is wrapped round a glass of radius `r`. */
export interface Hold {
  k: number
  r: number
}

/**
 * A hand with jointed fingers. The wrist is at the origin, fingers point along +z and the back of the hand
 * faces +y. `side` is 1 for the right hand and -1 for the left, whose thumb is on the other side.
 */
export class Hand {
  readonly group = new THREE.Group()
  private fingers: { tube: Tube; nail: THREE.Mesh; tip: THREE.Mesh; i: number }[] = []
  private side: 1 | -1

  constructor(skin: THREE.Material, side: 1 | -1) {
    this.side = side
    const add = <T extends THREE.Object3D>(o: T) => {
      o.castShadow = o.receiveShadow = true
      this.group.add(o)
      return o
    }
    // Palm: a rounded slab, narrow at the wrist, with the thumb's muscle, tendons and knuckles
    const g = new THREE.SphereGeometry(1, 48, 36)
    const p = g.attributes.position
    const sq = (n: number, e: number) => Math.sign(n) * Math.pow(Math.abs(n), e)
    for (let i = 0; i < p.count; i++) {
      const x = sq(p.getX(i), 0.72)
      const y = sq(p.getY(i), 0.85)
      const z = sq(p.getZ(i), 0.72)
      const len = (z + 1) / 2
      const wide = 0.05 + 0.03 * smooth(0, 0.62, len)
      let X = x * wide
      let Y = y * (0.036 - 0.004 * len)
      const Z = -0.012 + len * 0.172
      if (y < 0) {
        Y -= 0.02 * bell(X * side - 0.042, 0.032) * bell(Z - 0.055, 0.045) + 0.011 * bell(X * side + 0.046, 0.03) * bell(Z - 0.06, 0.05)
        Y += 0.012 * bell(X, 0.03) * bell(Z - 0.08, 0.04)
      } else {
        for (const k of [0.051, 0.017, -0.017, -0.05]) {
          Y += 0.009 * bell(X * side - k, 0.012) * bell(Z - 0.146, 0.018)
          Y += 0.0028 * bell(X * side - k * (0.45 + 0.55 * len), 0.005) * smooth(0.3, 0.7, len)
        }
        Y -= 0.003 * smooth(0.4, 0.9, len)
      }
      X += side * 0.016 * bell(Z - 0.05, 0.04) * (x * side > 0 ? 1 : 0)
      p.setXYZ(i, X, Y, Z)
    }
    g.computeVertexNormals()
    add(new THREE.Mesh(g, skin))

    const nail = new THREE.MeshPhysicalMaterial({ color: '#e0ab8b', roughness: 0.24, clearcoat: 0.7 })
    for (let i = 0; i < 5; i++) {
      const tube = new Tube(24, 14)
      add(new THREE.Mesh(tube.geometry, skin)).frustumCulled = false
      const tip = add(new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), skin))
      const n = add(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), nail))
      this.fingers.push({ tube, nail: n, tip, i })
    }
    this.pose({ k: 0, r: 0.16 })
  }

  /** Joint positions for finger i (0 index to 3 little finger, 4 thumb), relaxed or wrapped. */
  private joints(i: number, wrapped: boolean, r: number): THREE.Vector3[] {
    const s = this.side
    if (i === 4) {
      if (!wrapped) return [v3(s * 0.045, -0.006, 0.03), v3(s * 0.082, -0.014, 0.066), v3(s * 0.101, -0.022, 0.112), v3(s * 0.104, -0.034, 0.152)]
      const R = r + 0.021
      const at = (a: number, x: number) => v3(s * x, -(r + 0.034) + Math.cos(a) * R, 0.086 + Math.sin(a) * R)
      return [v3(s * 0.046, -0.01, 0.04), at(-0.34, 0.083), at(-0.62, 0.092), at(-0.98, 0.086)]
    }
    const x = [0.0535, 0.0185, -0.0175, -0.051][i]
    const len = [0.128, 0.145, 0.134, 0.104][i]
    if (!wrapped) {
      const spread = x * 0.24
      return [
        v3(s * x, 0.002, 0.143),
        v3(s * (x + spread * 0.35), 0.0, 0.143 + len * 0.4),
        v3(s * (x + spread * 0.7), -0.013, 0.143 + len * 0.73),
        v3(s * (x + spread), -0.035, 0.143 + len * 0.99),
      ]
    }
    const R = r + 0.0205
    const reach = (len * 1.42) / R
    const a0 = Math.asin(Math.min(0.9, 0.058 / R))
    const at = (t: number, out = 0) => {
      const a = a0 + reach * t
      return v3(s * (x * 1.07 - 0.004), -(r + 0.034) + Math.cos(a) * (R + out), 0.086 + Math.sin(a) * (R + out))
    }
    return [v3(s * x, 0.0, 0.14), at(0.36, 0.007), at(0.7, 0.004), at(1)]
  }

  pose({ k, r }: Hold) {
    for (const { tube, nail, tip, i } of this.fingers) {
      const thumb = i === 4
      const a = this.joints(i, false, r)
      const b = this.joints(i, true, r)
      const pts = a.map((q, j) => q.lerp(b[j], k))
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
      const w = thumb ? 0.0238 : 0.0205 - Math.abs(i - 1.2) * 0.0011
      const rings = Array.from({ length: 24 }, (_, j) => {
        const t = j / 23
        const T = curve.getTangent(t)
        const u = v3(1, 0, 0).addScaledVector(T, -T.x).normalize()
        return { c: curve.getPoint(t), t: T, u, v: new THREE.Vector3().crossVectors(T, u), s: t }
      })
      // Joints stand out, the pads between them are soft, and the finger narrows to the tip
      tube.write(rings, ({ s }, ang) => {
        const joint = bell(s - 0.36, 0.055) + 0.8 * bell(s - 0.7, 0.05)
        const pad = Math.sin(ang) * (this.side > 0 ? 1 : 1)
        return w * (1.04 - 0.17 * s + joint * 0.07 + 0.05 * pad * (bell(s - 0.18, 0.1) + bell(s - 0.53, 0.09)))
      })
      const end = rings[23]
      const wt = w * 0.87
      tip.position.copy(end.c)
      tip.scale.setScalar(wt)
      // Nail on the back of the fingertip
      const back = new THREE.Vector3().crossVectors(end.u, end.t).normalize()
      if (back.dot(k > 0.5 && !thumb ? end.c.clone().sub(v3(end.c.x, -(r + 0.034), 0.086)) : v3(0, 1, 0)) < 0) back.negate()
      if (thumb && k > 0.5) back.copy(end.c.clone().sub(v3(end.c.x, -(r + 0.034), 0.086))).normalize()
      nail.position.copy(end.c).addScaledVector(end.t, -wt * 0.15).addScaledVector(back, wt * 0.62)
      const m = new THREE.Matrix4().makeBasis(end.u.clone(), back, new THREE.Vector3().crossVectors(end.u, back))
      nail.quaternion.setFromRotationMatrix(m)
      nail.scale.set(wt * 0.72, wt * 0.42, wt * 0.98)
    }
  }
}

/** One arm: a single continuous skin from sleeve to hand, so the elbow and wrist bend like flesh, not like a hinge. */
export class Arm {
  readonly group = new THREE.Group()
  readonly hand: Hand
  readonly elbow = new THREE.Vector3()
  private skin = new Tube(56, 26)
  private sleeve = new Tube(40, 44, [5, 3])
  private lining = new Tube(12, 30)
  private cuff = new Tube(6, 44, [4.5, 1])
  private side: 1 | -1
  private watch: THREE.Group | null = null

  constructor(skin: THREE.Material, shirt: THREE.Material, trim: THREE.Material, side: 1 | -1) {
    this.side = side
    this.hand = new Hand(skin, side)
    const mesh = (t: Tube, m: THREE.Material) => {
      const o = new THREE.Mesh(t.geometry, m)
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
      this.group.add(o)
    }
    mesh(this.skin, skin)
    mesh(this.sleeve, shirt)
    mesh(this.cuff, trim)
    mesh(this.lining, new THREE.MeshStandardMaterial({ color: '#8a5208', roughness: 1, side: THREE.DoubleSide }))
    this.group.add(this.hand.group)
    if (side === -1) this.group.add((this.watch = buildWatch()))
  }

  /**
   * Place the arm. `root` is a point inside the chest where the sleeve starts, `wrist` and `turn` are the
   * hand's position and rotation, and `pole` is the way the elbow points.
   */
  solve(root: THREE.Vector3, shoulder: THREE.Vector3, wrist: THREE.Vector3, turn: THREE.Quaternion, pole: THREE.Vector3) {
    const axis = wrist.clone().sub(shoulder)
    const dist = Math.min(axis.length(), (ARM_UPPER + ARM_FORE) * 0.995)
    axis.normalize()
    const along = (ARM_UPPER ** 2 - ARM_FORE ** 2 + dist ** 2) / (2 * dist)
    const out = Math.sqrt(Math.max(0, ARM_UPPER ** 2 - along ** 2))
    const bend = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize()
    const elbow = this.elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, out)
    const W = shoulder.clone().addScaledVector(axis, dist)
    // 0 straight, 1 folded right up
    const flex = Math.min(1, Math.max(0, out / ARM_FORE))
    const forward = v3(0, 0, 1).applyQuaternion(turn)
    const H = W.clone().addScaledVector(forward, 0.045)

    // The bend's plane: `inner` points into the crook of the elbow
    const plane = new THREE.Vector3().crossVectors(elbow.clone().sub(shoulder), W.clone().sub(elbow))
    if (plane.lengthSq() < 1e-6) plane.crossVectors(axis, bend)
    plane.normalize()
    const crook = shoulder.clone().add(W).multiplyScalar(0.5).sub(elbow).normalize()
    const rings = followPath([shoulder, elbow, W, H], [0.105, 0.04], 56, plane)
    const flat = v3(1, 0, 0).applyQuaternion(turn)
    this.skin.write(rings, (r, a) => {
      const inner = Math.cos(a) * r.u.dot(crook) + Math.sin(a) * r.v.dot(crook)
      const s = r.s
      if (s < 1) {
        // Upper arm: the biceps rounds up as the arm folds, the triceps stays flatter
        const base = 0.1 - 0.012 * s
        return base + Math.max(0, inner) * bell(s - 0.56, 0.27) * (0.008 + 0.021 * flex) + Math.max(0, -inner) * bell(s - 0.45, 0.3) * 0.008 + elbowShape(s - 1, inner, flex)
      }
      if (s < 2) {
        const t = s - 1
        // Forearm: full below the elbow, then narrowing to a flat wrist
        const base = 0.088 - 0.034 * smooth(0.18, 0.95, t) + 0.017 * bell(t - 0.24, 0.17)
        const across = Math.cos(a) * r.u.dot(flat) + Math.sin(a) * r.v.dot(flat)
        const wrist = smooth(0.62, 1, t)
        return base * (1 - wrist * 0.13 + wrist * 0.2 * across * across) + elbowShape(t, inner, flex)
      }
      const across = Math.cos(a) * r.u.dot(flat) + Math.sin(a) * r.v.dot(flat)
      return (0.054 - 0.012 * (s - 2)) * (0.8 + 0.3 * across * across)
    })

    // Sleeve: from inside the chest, over the shoulder, to two thirds down the upper arm
    const hem = shoulder.clone().lerp(elbow, 0.66)
    const cloth = followPath([root, shoulder, hem], [0.12], 40, plane)
    const lift = smooth(-0.55, 0.35, elbow.y - shoulder.y)
    this.sleeve.write(cloth, (r, a) => {
      const inner = Math.cos(a) * r.u.dot(crook) + Math.sin(a) * r.v.dot(crook)
      const down = -(Math.cos(a) * r.u.y + Math.sin(a) * r.v.y)
      const s = r.s
      const along2 = smooth(0.5, 2, s)
      const base = 0.156 - 0.032 * smooth(0.4, 1.5, s) + 0.008 * smooth(1.55, 2, s)
      // Folds gather at the armpit and the crook, and deepen as the arm lifts and bends
      const gather = (0.25 + 0.75 * Math.max(0, inner * 0.6 + down * 0.6)) * (0.45 + 0.55 * flex + 0.4 * lift)
      const fold = (Math.sin(s * 15 + Math.sin(a * 2 + 1) * 1.5) * 0.6 + Math.sin(s * 27 - a * 2) * 0.4) * 0.0105 * gather * smooth(0.55, 0.95, s) * (1 - smooth(1.86, 1.98, s))
      return base + fold + Math.max(0, down) * 0.014 * along2
    })
    const last = cloth[39]
    const hang = (a: number) => Math.max(0, -(Math.cos(a) * last.u.y + Math.sin(a) * last.v.y)) * 0.014
    const band = Array.from({ length: 6 }, (_, i) => ({ ...last, c: last.c.clone().addScaledVector(last.t, -0.05 + i * 0.0125) }))
    this.cuff.write(band, (_, a, i) => 0.1385 + hang(a) + (i === 0 || i === 5 ? -0.004 : 0))
    const inside = Array.from({ length: 12 }, (_, i) => ({ ...last, c: last.c.clone().addScaledVector(last.t, 0.01 - i * 0.022) }))
    this.lining.write(inside, (_, a, i) => (0.1345 + hang(a)) * (1 - i * 0.022))

    this.hand.group.position.copy(W)
    this.hand.group.quaternion.copy(turn)
    if (this.watch) {
      const r = rings.reduce((b, q) => (Math.abs(q.s - 1.86) < Math.abs(b.s - 1.86) ? q : b))
      const up = v3(0, 1, 0).applyQuaternion(turn)
      const z = up.addScaledVector(r.t, -up.dot(r.t)).normalize()
      this.watch.position.copy(r.c)
      this.watch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(r.t, z), r.t.clone(), z))
    }
    return this.side
  }
}

/** The point of the elbow, and the crease opposite it. */
function elbowShape(d: number, inner: number, flex: number) {
  const point = Math.pow(Math.max(0, -inner), 3) * bell(d, 0.13) * (0.006 + 0.02 * flex)
  const crease = Math.max(0, inner) * bell(d, 0.1) * 0.016 * flex
  const press = Math.max(0, inner) * (bell(d - 0.2, 0.11) + bell(d + 0.2, 0.11)) * 0.009 * flex
  return point - crease + press
}

/** A steel watch. */
function buildWatch() {
  const g = new THREE.Group()
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = g) => {
    const o = new THREE.Mesh(geo, m)
    o.castShadow = true
    to.add(o)
    return o
  }
  const strap = add(new THREE.TorusGeometry(0.06, 0.014, 12, 44), new THREE.MeshStandardMaterial({ color: '#4a2413', roughness: 0.6 }))
  strap.rotation.x = Math.PI / 2
  strap.scale.z = 1.9
  const steel = new THREE.MeshPhysicalMaterial({ color: '#e6ecef', metalness: 1, roughness: 0.2 })
  const face = new THREE.Group()
  add(new THREE.CylinderGeometry(0.041, 0.043, 0.022, 36), steel, face)
  add(new THREE.CylinderGeometry(0.034, 0.034, 0.005, 36), new THREE.MeshPhysicalMaterial({ color: '#0d4d66', roughness: 0.15, clearcoat: 1 }), face).position.y = 0.011
  const a = add(new THREE.BoxGeometry(0.0035, 0.003, 0.024), steel, face)
  a.position.set(0, 0.0145, -0.01)
  const b = add(new THREE.BoxGeometry(0.0035, 0.003, 0.017), steel, face)
  b.position.set(0.007, 0.0145, 0.003)
  b.rotation.y = 1.2
  face.position.z = 0.066
  face.rotation.x = Math.PI / 2
  g.add(face)
  return g
}
