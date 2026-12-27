import * as THREE from 'three'
import { Arm } from './arm'
import { Tube, followPath } from './tube'
import { embroideryTexture, gamchaTexture, irisTexture, random, weaveTexture } from './textures'

const SKIN = new THREE.Color('#ab6b42')
const SKIN_DEEP = new THREE.Color('#7c4526')
const BLUSH = new THREE.Color('#c25c42')
const LIP = new THREE.Color('#8f3f35')

const bell = (d2: number, r: number) => Math.exp(-d2 / (r * r))
const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

/** Skin with a soft warm edge, so light seems to pass through it a little. */
function skinMaterial(vertexColors = false) {
  const m = new THREE.MeshPhysicalMaterial({
    color: vertexColors ? '#ffffff' : SKIN,
    vertexColors,
    roughness: 0.52,
    sheen: 0.32,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#ff9d6b'),
    envMapIntensity: 0.75,
  })
  return m
}

/** A limb of height 1 with a radius that changes along it, and optional cloth folds. */
function limb(radius: (t: number) => number, fold = 0, radial = 28, rows = 26) {
  const g = new THREE.CylinderGeometry(1, 1, 1, radial, rows, true)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const crease = fold * (Math.sin(t * 23 + Math.sin(a * 2) * 1.6) * 0.6 + Math.sin(t * 41 - a * 3) * 0.4) * (0.35 + 0.65 * (0.5 - 0.5 * Math.cos(a - 1)))
    const r = radius(t) + crease * (1 - smooth(0.78, 0.95, t))
    p.setX(i, Math.cos(a) * r)
    p.setZ(i, Math.sin(a) * r)
  }
  g.computeVertexNormals()
  // Close the shading seam where the cylinder's first and last columns meet
  const n = g.attributes.normal
  for (let row = 0; row <= rows; row++) {
    const s = row * (radial + 1)
    const e = s + radial
    const v = new THREE.Vector3(n.getX(s) + n.getX(e), n.getY(s) + n.getY(e), n.getZ(s) + n.getZ(e)).normalize()
    n.setXYZ(s, v.x, v.y, v.z)
    n.setXYZ(e, v.x, v.y, v.z)
  }
  return g
}

/** A strand of hair or a brow: a flattened tube that swells and then tapers to a point. */
function lock(points: THREE.Vector3[], width: number, thick: number, facing: THREE.Vector3, rows = 14, sides = 8, root = 0.13) {
  const curve = new THREE.CatmullRomCurve3(points)
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const c = curve.getPoint(t)
    const dir = curve.getTangent(t)
    const side = new THREE.Vector3().crossVectors(dir, facing).normalize()
    const up = new THREE.Vector3().crossVectors(side, dir).normalize()
    const swell = Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, root + t * (1 - root)))), 0.72)
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2
      const v = c.clone().addScaledVector(side, Math.cos(a) * width * swell).addScaledVector(up, Math.sin(a) * thick * swell)
      pos.push(v.x, v.y, v.z)
    }
  }
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k
      const b = a + sides + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export interface Face {
  blink: number
  /** 0 closed, 1 wide open. */
  open: number
  joy: number
  /** Where the eyes look, relative to the head: -1 to 1 each way. */
  lookX: number
  lookY: number
}

export interface Person {
  /** Everything above the hips. */
  root: THREE.Group
  /** Legs and feet, which stay put while he leans. */
  legs: THREE.Group
  head: THREE.Group
  right: Arm
  left: Arm
  shoulderR: THREE.Vector3
  shoulderL: THREE.Vector3
  /** Where each sleeve starts, inside the chest. */
  chestR: THREE.Vector3
  chestL: THREE.Vector3
  mouth: THREE.Object3D
  skin: THREE.Material
  setFace(f: Face): void
  /** 0-1: the throat moves as he swallows. */
  swallow(k: number): void
}

const EYE = { x: 0.137, y: 0.345, z: 0.29, r: 0.094 }

/** Where a point of a unit sphere ends up on his head. One surface, so nose, cheeks, brow and chin blend. */
function sculpt(nx: number, ny: number, nz: number): [number, number, number] {
  const low = Math.max(0, -ny)
  // Skull: wide at the cheekbones, narrowing to a soft chin
  const x = nx * 0.385 * (1 - 0.2 * low ** 1.6) * (1 + 0.035 * bell((ny + 0.12) ** 2, 0.35))
  const y = ny * (ny > 0 ? 0.43 : 0.425)
  let z = nz * 0.388 * (1 - 0.1 * low ** 2)
  const front = smooth(0.05, 0.6, nz)
  // Chin and jaw
  z += front * 0.034 * bell(nx ** 2 * 3 + (ny + 0.86) ** 2, 0.3)
  // Cheeks, eye sockets, brow ridge
  for (const s of [-1, 1]) {
    z += front * 0.026 * bell((nx - 0.44 * s) ** 2 + (ny + 0.3) ** 2, 0.27)
    z -= front * 0.036 * bell((nx - 0.35 * s) ** 2 * 0.8 + (ny - 0.05) ** 2 * 1.5, 0.21)
    z += front * 0.027 * bell((nx - 0.13 * s) ** 2 + (ny + 0.255) ** 2, 0.07)
  }
  z += front * 0.014 * bell((ny - 0.31) ** 2, 0.12) * bell(nx ** 2, 0.62)
  // Nose: bridge and tip (the wings are above)
  z += front * 0.034 * bell(nx ** 2, 0.085) * smooth(0.22, -0.12, ny) * smooth(-0.36, -0.2, ny)
  z += front * 0.06 * bell(nx ** 2 * 1.05 + (ny + 0.21) ** 2 * 1.2, 0.132)
  // Lips and the groove above them
  z += front * 0.013 * bell(nx ** 2 * 0.28 + (ny + 0.505) ** 2, 0.052)
  z += front * 0.016 * bell(nx ** 2 * 0.4 + (ny + 0.6) ** 2, 0.056)
  z -= front * 0.007 * bell(nx ** 2 * 2 + (ny + 0.4) ** 2, 0.055)
  if (nz < 0) z *= 1 + 0.04 * bell((ny - 0.2) ** 2, 0.5)
  return [x, y, z]
}

const HEAD_Y = 0.335
/** The point on his face at a given width and height, so features sit on the skin and not above it. */
function onFace(x: number, y: number, lift = 0): THREE.Vector3 {
  const at = (px: number, py: number) => {
    const ny = (py - HEAD_Y) / (py > HEAD_Y ? 0.43 : 0.425)
    const low = Math.max(0, -ny)
    const nx = px / (0.385 * (1 - 0.2 * low ** 1.6) * (1 + 0.035 * bell((ny + 0.12) ** 2, 0.35)))
    return new THREE.Vector3(px, py, sculpt(nx, ny, Math.sqrt(Math.max(0.0001, 1 - nx * nx - ny * ny)))[2])
  }
  const c = at(x, y)
  if (!lift) return c
  const n = new THREE.Vector3().crossVectors(at(x + 0.004, y).sub(c), at(x, y + 0.004).sub(c)).normalize()
  return c.addScaledVector(n, lift)
}

function buildHead(skin: THREE.Material) {
  const g = new THREE.SphereGeometry(1, 128, 100)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i)
    const ny = p.getY(i)
    const nz = p.getZ(i)
    const front = smooth(0.05, 0.6, nz)
    const [x, y, z] = sculpt(nx, ny, nz)
    p.setXYZ(i, x, y, z)

    c.copy(SKIN)
    const cheek = Math.max(bell((nx - 0.5) ** 2 + (ny + 0.24) ** 2, 0.24), bell((nx + 0.5) ** 2 + (ny + 0.24) ** 2, 0.24)) * front
    c.lerp(BLUSH, cheek * 0.42 + front * 0.34 * bell(nx ** 2 + (ny + 0.22) ** 2, 0.11))
    const socket = Math.max(bell((nx - 0.35) ** 2 + (ny - 0.05) ** 2 * 1.4, 0.24), bell((nx + 0.35) ** 2 + (ny - 0.05) ** 2 * 1.4, 0.24)) * front
    c.lerp(SKIN_DEEP, socket * 0.3 + smooth(-0.62, -0.98, ny) * 0.6 + smooth(0.35, 0.75, ny) * 0.3 + smooth(0.1, -0.5, nz) * 0.2)
    const lips = front * Math.max(bell(nx ** 2 * 0.24 + (ny + 0.512) ** 2, 0.036), bell(nx ** 2 * 0.36 + (ny + 0.59) ** 2, 0.042))
    c.lerp(LIP, Math.min(1, lips) * 0.8)
    // Nostrils
    for (const s of [-1, 1]) c.lerp(SKIN_DEEP, front * 0.95 * bell((nx - 0.07 * s) ** 2 * 1.2 + (ny + 0.31) ** 2 * 2.4, 0.034))
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  // Mend the seam at the back of the sphere
  const n = g.attributes.normal
  for (let row = 0; row <= 100; row++) {
    const a = row * 129
    const b = a + 128
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  const m = new THREE.Mesh(g, skin)
  m.position.y = HEAD_Y
  m.castShadow = m.receiveShadow = true
  return m
}

/** Point on the skull for a direction: `side` left-right and `up` front-to-back over the top, both in radians. */
function onSkull(side: number, up: number, lift = 0) {
  const d = new THREE.Vector3(Math.sin(side), Math.cos(side) * Math.sin(up), Math.cos(side) * Math.cos(up))
  return new THREE.Vector3(d.x * (0.392 + lift), 0.335 + d.y * (0.43 + lift), d.z * (0.388 + lift))
}

function buildHair(): THREE.Group {
  const g = new THREE.Group()
  const base = new THREE.MeshPhysicalMaterial({ color: '#120c0a', roughness: 0.62, envMapIntensity: 0.6 })
  const strand = new THREE.MeshPhysicalMaterial({ color: '#1d1310', roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.35, envMapIntensity: 1 })
  const strand2 = strand.clone()
  strand2.color.set('#2c1c15')
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const x = new THREE.Mesh(geo, m)
    x.castShadow = true
    g.add(x)
  }

  // Close-cut sides and back: a second skin over the skull, trimmed to a hairline
  const cap = new THREE.SphereGeometry(1, 96, 72)
  const p = cap.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    // Height of the hairline around the head: forehead, temple, sideburn, over the ear, nape
    const forehead = 0.6 - 0.05 * Math.abs(x) + 0.02 * Math.sin(x * 26)
    const temple = z > 0.5 ? forehead : forehead - smooth(0.5, 0.32, z) * 0.62
    const line = z > 0.2 ? temple : z > -0.1 ? 0.16 - smooth(0.2, 0.05, z) * 0.02 : -0.36 + smooth(-0.55, -0.1, z) * 0.5
    const grow = smooth(line - 0.03, line + 0.14, y)
    // Below the hairline the cap drops well inside the head, clear of the eye sockets
    const k = 0.84 + smooth(line - 0.06, line + 0.02, y) * 0.145 + grow * 0.055
    p.setXYZ(i, x * 0.386 * k * (1 - 0.1 * Math.max(0, -y)), 0.335 + y * 0.43 * k, z * 0.388 * k)
  }
  cap.computeVertexNormals()
  add(cap, base)

  // Longer hair on top: rows of locks combed up from the forehead, over and to his left
  const r = random(5)
  for (let row = 0; row < 10; row++) {
    const n = 21 - row
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1
      const side = u * (0.84 - row * 0.02) + (r() - 0.5) * 0.05
      const from = 0.8 + row * 0.17 + Math.abs(u) ** 2 * 0.1 + (r() - 0.5) * 0.06
      const lift = (0.088 - row * 0.006) * (1 - 0.55 * u * u) + r() * 0.022
      const sweep = 0.24 + r() * 0.2
      const a = onSkull(side, from - 0.02, -0.004)
      const b = onSkull(side + sweep * 0.2, from + 0.04, 0.026 + lift * 0.7)
      const c = onSkull(side + sweep * 0.62, from + 0.3, 0.03 + lift)
      const d = onSkull(side + sweep, from + 0.62 + r() * 0.16, 0.012 + lift * 0.42)
      const facing = new THREE.Vector3(side, 1, 0.35).normalize()
      add(lock([a, b, c, d], 0.03 + r() * 0.012, 0.017 + r() * 0.005, facing), r() > 0.7 ? strand2 : strand)
    }
  }
  // A few loose ones over the forehead
  for (const [s, len, w] of [[-0.46, 0.17, 0.02], [-0.33, 0.12, 0.016], [-0.57, 0.1, 0.014], [0.42, 0.1, 0.015]]) {
    const a = onSkull(s, 0.92, 0.04)
    const b = onSkull(s - 0.03, 0.78, 0.055)
    const c = onSkull(s - 0.11, 0.9 - len * 1.9, 0.022)
    add(lock([a, b, c], w, 0.01, new THREE.Vector3(0, 0.3, 1)), strand)
  }
  return g
}

/** The towel over his shoulders: a cloth ribbon that hangs down both sides of the chest. */
function buildGamcha(): THREE.Group {
  const g = new THREE.Group()
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  // Centre line, and which way the cloth's width runs at each point
  const line: [THREE.Vector3, THREE.Vector3][] = [
    [v(-0.225, -0.02, 0.352), v(1, 0, 0.12)],
    [v(-0.228, 0.16, 0.36), v(1, 0, 0.13)],
    [v(-0.23, 0.34, 0.345), v(1, 0.02, 0.16)],
    [v(-0.232, 0.5, 0.268), v(1, 0.16, 0.3)],
    [v(-0.228, 0.628, 0.13), v(0.93, 0.34, 0.3)],
    [v(-0.2, 0.69, -0.03), v(0.7, 0.65, 0.25)],
    [v(-0.11, 0.725, -0.165), v(0.2, 0.95, 0.2)],
    [v(0, 0.735, -0.205), v(0, 1, 0.16)],
    [v(0.11, 0.725, -0.165), v(-0.2, 0.95, 0.2)],
    [v(0.2, 0.69, -0.03), v(-0.7, 0.65, 0.25)],
    [v(0.228, 0.628, 0.13), v(-0.93, 0.34, 0.3)],
    [v(0.232, 0.5, 0.268), v(-1, 0.16, 0.3)],
    [v(0.23, 0.34, 0.345), v(-1, 0.02, 0.16)],
    [v(0.232, 0.2, 0.36), v(-1, 0, 0.13)],
    [v(0.235, 0.1, 0.356), v(-1, 0, 0.12)],
  ]
  const path = new THREE.CatmullRomCurve3(line.map((l) => l[0]))
  const wide = new THREE.CatmullRomCurve3(line.map((l) => l[1]))
  const rows = 120
  const cols = 16
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const length = path.getLength()
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const c = path.getPoint(t)
    const w = wide.getPoint(t).normalize()
    const n = new THREE.Vector3().crossVectors(path.getTangent(t), w).normalize()
    if (n.dot(new THREE.Vector3(c.x * 0.4, c.y - 0.3, c.z)) < 0) n.negate()
    for (let k = 0; k <= cols; k++) {
      const s = (k / cols) * 2 - 1
      const fold = Math.sin(s * 7 + t * 5) * 0.011 + Math.sin(s * 12 - t * 11) * 0.005 - s * s * 0.03
      const q = c.clone().addScaledVector(w, s * 0.098).addScaledVector(n, 0.02 + fold)
      pos.push(q.x, q.y, q.z)
      uv.push((k / cols) * 0.75, (t * length) / 0.27)
    }
  }
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < cols; k++) {
      const a = i * (cols + 1) + k
      idx.push(a, a + cols + 1, a + 1, a + cols + 1, a + cols + 2, a + 1)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const weave = weaveTexture()
  weave.repeat.set(6, 6)
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: gamchaTexture(), bumpMap: weave, bumpScale: 0.6, roughness: 0.95, side: THREE.DoubleSide }))
  cloth.castShadow = cloth.receiveShadow = true
  g.add(cloth)
  // Fringe at both ends
  const thread = new THREE.MeshStandardMaterial({ color: '#f6e9d8', roughness: 1 })
  for (const [end, row] of [[0, 0], [1, rows]] as const)
    for (let k = 0; k <= cols; k += 1) {
      const o = (row * (cols + 1) + k) * 3
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.002, 0.052, 5), thread)
      f.position.set(pos[o], pos[o + 1] - 0.024, pos[o + 2])
      f.rotation.z = ((k * 7 + end) % 5) * 0.06 - 0.12
      g.add(f)
    }
  return g
}

/** Hips, knees, ankles and sandals, for sitting. Heights are measured from the table top. */
function buildLegs(skin: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const weave = weaveTexture()
  weave.repeat.set(9, 26)
  const cotton = new THREE.MeshPhysicalMaterial({ color: '#efe4cf', roughness: 0.9, bumpMap: weave, bumpScale: 0.5, sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), envMapIntensity: 0.7 })
  const leather = new THREE.MeshPhysicalMaterial({ color: '#6b3317', roughness: 0.42, clearcoat: 0.4 })
  const sole = new THREE.MeshStandardMaterial({ color: '#2f170b', roughness: 0.8 })
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D) => {
    const o = new THREE.Mesh(geo, m)
    o.castShadow = o.receiveShadow = true
    to.add(o)
    return o
  }
  for (const s of [-1, 1]) {
    const tube = new Tube(72, 40)
    const back = s < 0 ? 0 : -0.07
    const rings = followPath([v(0.13 * s, -0.17, -0.12), v(0.19 * s, -0.215, 0.5 + back), v(0.2 * s, FLOOR + 0.085, 0.46 + back)], [0.17], 72, v(1, 0, 0))
    tube.write(rings, ({ s: t, u, v: w }, a) => {
      const y = Math.cos(a) * u.y + Math.sin(a) * w.y
      const base = t < 1 ? 0.158 - 0.032 * t : 0.126 - 0.026 * smooth(1, 1.5, t) + 0.024 * smooth(1.55, 2, t)
      const knee = bell((t - 1) ** 2, 0.16)
      const fold = 0.0105 * Math.sin(t * 34 + Math.sin(a * 2) * 2) * knee * (0.5 - 0.5 * Math.cos(a)) + 0.006 * Math.sin(t * 17 + a * 3) + 0.009 * smooth(1.6, 1.95, t) * Math.sin(a * 6 + t * 9)
      return base + fold + (t < 1 ? Math.max(0, -y) * 0.02 : 0)
    })
    add(tube.geometry, cotton, g)

    const foot = new THREE.Group()
    foot.position.set(0.2 * s, FLOOR, 0.46 + back)
    foot.rotation.y = 0.14 * s
    const base = new THREE.Shape()
    base.moveTo(-0.055, -0.09)
    base.bezierCurveTo(-0.075, 0.02, -0.095, 0.14, -0.075, 0.22)
    base.bezierCurveTo(-0.05, 0.285, 0.05, 0.285, 0.075, 0.22)
    base.bezierCurveTo(0.09, 0.14, 0.07, 0.02, 0.055, -0.09)
    base.bezierCurveTo(0.04, -0.13, -0.04, -0.13, -0.055, -0.09)
    const slab = new THREE.ExtrudeGeometry(base, { depth: 0.026, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 16 })
    slab.rotateX(Math.PI / 2)
    slab.translate(0, 0.032, 0)
    add(slab, sole, foot)
    // The foot itself, arched, with toes
    const f = new THREE.SphereGeometry(1, 36, 26)
    const p = f.attributes.position
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i)
      const t = (z + 1) / 2
      p.setXYZ(i, p.getX(i) * (0.05 + 0.021 * smooth(0.2, 0.8, t)), 0.034 + Math.max(0, p.getY(i)) * (0.098 - 0.062 * smooth(0.25, 1, t)), -0.095 + t * 0.29)
    }
    f.computeVertexNormals()
    add(f, skin, foot)
    ;[0.026, 0.0185, 0.017, 0.0155, 0.0145].forEach((r, i) => {
      const toe = add(new THREE.SphereGeometry(r, 16, 12), skin, foot)
      toe.scale.set(0.9, 0.75, 1.35)
      toe.position.set(-s * (0.042 - i * 0.0225), 0.045, 0.198 - i * i * 0.0036)
    })
    const strap = (z: number, r: number, h: number, w: number) => {
      const o = add(new THREE.TorusGeometry(r, 0.011, 8, 30, Math.PI), leather, foot)
      o.scale.set(1, h, w)
      o.position.set(0, 0.032, z)
    }
    strap(0.118, 0.078, 0.62, 3)
    strap(0.055, 0.074, 0.98, 2.2)
    g.add(foot)
  }
  return g
}

/** The floor, measured from the table top. */
export const FLOOR = -1.0

/** A friendly man in a marigold fatua, built entirely from code. */
export function buildPerson(): Person {
  const root = new THREE.Group()
  const skin = skinMaterial()
  const face = skinMaterial(true)
  const weave = weaveTexture()
  weave.repeat.set(26, 16)
  const cotton = (color: string) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.86, bumpMap: weave, bumpScale: 0.55, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffd58a'), envMapIntensity: 0.7 })
  const shirt = cotton('#f2a21d')
  const stitch = embroideryTexture()
  const trimMat = (u: number) => {
    const t = stitch.clone()
    t.repeat.set(u, 1)
    return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.8, side: THREE.DoubleSide })
  }

  // Torso with cloth folds near the waist and under the arms
  const outline = new THREE.SplineCurve(
    [
      [0.425, -0.37], [0.44, -0.25], [0.435, 0], [0.448, 0.22], [0.455, 0.36], [0.425, 0.48], [0.335, 0.585], [0.225, 0.655], [0.16, 0.7],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  ).getPoints(70)
  const DEPTH = 0.7
  const torsoGeo = new THREE.LatheGeometry(outline, 80)
  const tp = torsoGeo.attributes.position
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i)
    const y = tp.getY(i)
    const z = tp.getZ(i)
    const a = Math.atan2(x, z)
    const lowish = smooth(0.42, -0.1, y)
    const crease = 0.017 * lowish * Math.sin(y * 21 + Math.sin(a * 3) * 2.2) + 0.012 * lowish * Math.sin(a * 9 + y * 6) + 0.015 * bell((y - 0.3) ** 2, 0.16) * Math.sin(Math.abs(a) * 11 - y * 15) * smooth(0.5, 1.4, Math.abs(a))
    const k = 1 + crease / 0.44
    // The hem spreads over his lap
    const lap = smooth(-0.12, -0.36, y)
    tp.setXYZ(i, x * k * (1 - 0.06 * lap), y - lap * 0.02 * Math.sin(a * 5), z * k * DEPTH * (z > 0 ? 1 + 0.5 * lap : 1) + (z > 0 ? 0.02 * bell((y - 0.34) ** 2, 0.22) : 0))
  }
  torsoGeo.computeVertexNormals()
  const torso = new THREE.Mesh(torsoGeo, shirt)
  torso.castShadow = torso.receiveShadow = true
  root.add(torso)

  const strip = outline.filter((q) => q.y > -0.02 && q.y < 0.672).map((q) => new THREE.Vector2(q.x + 0.013 + 0.02 * smooth(0.3, 0, q.y) + 0.028 * bell((q.y - 0.34) ** 2, 0.22), q.y))
  const placketGeo = new THREE.LatheGeometry(strip, 10, -0.115, 0.23)
  // The pattern runs up the chest, not across it
  const uv = placketGeo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
  const placket = new THREE.Mesh(placketGeo, trimMat(3.4))
  placket.scale.z = DEPTH
  placket.castShadow = placket.receiveShadow = true
  root.add(placket)
  const pearl = new THREE.MeshPhysicalMaterial({ color: '#fff8ea', roughness: 0.15, clearcoat: 1, iridescence: 0.6 })
  for (const y of [0.535, 0.4, 0.265, 0.13]) {
    const r = strip.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)).x
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 18, 14), pearl)
    b.scale.z = 0.6
    b.position.set(0, y, r * DEPTH + 0.006)
    b.castShadow = true
    root.add(b)
  }

  // Stand collar, open at the front
  const collarCurve = [new THREE.Vector2(0.172, 0), new THREE.Vector2(0.169, 0.03), new THREE.Vector2(0.158, 0.062), new THREE.Vector2(0.152, 0.082), new THREE.Vector2(0.146, 0.078), new THREE.Vector2(0.15, 0.03), new THREE.Vector2(0.158, 0)]
  const collar = new THREE.Mesh(new THREE.LatheGeometry(collarCurve, 56, 0.2, Math.PI * 2 - 0.4), trimMat(4.5))
  collar.position.set(0, 0.678, 0.008)
  collar.rotation.x = 0.13
  collar.castShadow = collar.receiveShadow = true
  root.add(collar)

  const neckGeo = limb((t) => 0.143 - 0.03 * Math.sin(t * Math.PI) + 0.012 * t)
  const neckMat = skin.clone()
  neckMat.color.copy(SKIN).lerp(SKIN_DEEP, 0.32)
  const neck = new THREE.Mesh(neckGeo, neckMat)
  neck.scale.y = 0.34
  neck.position.set(0, 0.8, -0.01)
  neck.castShadow = neck.receiveShadow = true
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16), neckMat)
  throat.scale.set(0.9, 1.25, 0.8)
  throat.position.set(0, 0.8, 0.1)
  root.add(neck, throat, buildGamcha())

  const head = new THREE.Group()
  head.rotation.order = 'YXZ'
  head.position.y = 0.87
  root.add(head)
  head.add(buildHead(face), buildHair())

  // Ears with an inner fold
  for (const s of [-1, 1]) {
    const ear = new THREE.Group()
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.08, 28, 22), skin)
    shell.scale.set(0.42, 1, 0.68)
    const helix = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0145, 12, 32, Math.PI * 1.45), skin)
    helix.rotation.set(0, (Math.PI / 2) * s, 0.5)
    helix.scale.set(0.74, 1.12, 1)
    helix.position.x = 0.022 * s
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), neckMat)
    inner.scale.set(0.4, 1.1, 0.7)
    inner.position.set(0.021 * s, -0.004, 0.006)
    ear.add(shell, helix, inner)
    ear.position.set(0.386 * s, 0.302, 0.0)
    ear.rotation.set(0, -0.42 * s, -0.1 * s)
    ear.traverse((o) => ((o as THREE.Mesh).castShadow = true))
    head.add(ear)
  }

  // Eyes: real eyeballs behind moving lids
  const iris = irisTexture()
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: iris, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.9 })
  const lash = new THREE.MeshStandardMaterial({ color: '#120a07', roughness: 0.7 })
  const lidMat = skin.clone()
  lidMat.color.copy(SKIN).lerp(SKIN_DEEP, 0.22)
  const balls: THREE.Mesh[] = []
  const lids: THREE.Group[] = []
  const lowers: THREE.Group[] = []
  const brows: THREE.Group[] = []
  const hairM = new THREE.MeshStandardMaterial({ color: '#17100d', roughness: 0.7 })
  for (const s of [-1, 1]) {
    const eye = new THREE.Group()
    eye.position.set(EYE.x * s, EYE.y, EYE.z)
    eye.rotation.y = 0.13 * s
    const ball = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 40, 30), eyeMat)
    eye.add(ball)
    balls.push(ball)
    for (const [gx, gy, gr] of [[-0.02, 0.03, 0.0125], [0.017, -0.014, 0.0055]]) {
      const glint = new THREE.Mesh(new THREE.SphereGeometry(gr, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }))
      glint.position.set(gx, gy, EYE.r).setLength(EYE.r + 0.0012)
      glint.scale.z = 0.3
      ball.add(glint)
    }
    const upper = new THREE.Group()
    const dome = new THREE.Mesh(new THREE.SphereGeometry(EYE.r * 1.09, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), lidMat)
    dome.castShadow = true
    const edge = new THREE.Mesh(new THREE.TorusGeometry(EYE.r * 1.092, 0.0062, 8, 40, Math.PI * 0.8), lash)
    edge.rotation.set(Math.PI / 2, 0, Math.PI * 0.1)
    upper.add(dome, edge)
    eye.add(upper)
    lids.push(upper)
    const lower = new THREE.Group()
    const under = new THREE.Mesh(new THREE.SphereGeometry(EYE.r * 1.065, 36, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat)
    lower.add(under)
    eye.add(lower)
    lowers.push(lower)
    head.add(eye)

    const brow = new THREE.Group()
    const b = [new THREE.Vector3(-0.08 * s, -0.004, 0.002), new THREE.Vector3(0.0, 0.016, 0.012), new THREE.Vector3(0.096 * s, -0.016, -0.03)]
    brow.add(new THREE.Mesh(lock(b, 0.02, 0.011, new THREE.Vector3(0, 0, 1), 20, 10, 0.03), hairM))
    brow.position.set(0.146 * s, 0.482, 0.352)
    brow.rotation.y = 0.3 * s
    head.add(brow)
    brows.push(brow)
  }

  // Mouth: a smile line when closed; teeth and tongue when open
  const dark = new THREE.MeshStandardMaterial({ color: '#471713', roughness: 0.7 })
  const smileTube = new Tube(40, 10)
  const smile = new THREE.Mesh(smileTube.geometry, dark)
  smile.frustumCulled = false
  const dimples = [-1, 1].map(() => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 14, 10), neckMat)
    d.scale.set(0.65, 1.1, 0.5)
    smile.add(d)
    return d
  })
  const drawSmile = (joy: number) => {
    const w = 0.074 + joy * 0.022
    const dip = 0.016 + joy * 0.024
    const at = (u: number) => onFace(u * w, 0.094 + dip * u * u, 0.0012)
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => at((i / 12) * 2 - 1)))
    smileTube.write(followPath(curve.getPoints(24), [], 40, new THREE.Vector3(0, 0, 1)), (_, _a, i) => 0.0062 * Math.pow(Math.sin(Math.PI * (0.06 + (0.88 * i) / 39)), 0.45))
    dimples.forEach((d, i) => d.position.copy(at(i ? 1.07 : -1.07)))
  }
  head.add(smile)
  const openMouth = new THREE.Group()
  // Flat along the top lip and deep below, so an open mouth reads as a laugh
  const cave = new THREE.SphereGeometry(0.07, 36, 26)
  const cq = cave.attributes.position
  for (let i = 0; i < cq.count; i++) {
    const x = cq.getX(i) / 0.07
    const y = cq.getY(i)
    cq.setY(i, y > 0 ? y * 0.32 + 0.012 * x * x : y * 0.95 + 0.012 * x * x)
  }
  cave.computeVertexNormals()
  const cavity = new THREE.Mesh(cave, dark)
  cavity.scale.set(1, 1, 0.34)
  const teeth = new THREE.Mesh(new THREE.SphereGeometry(0.058, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshPhysicalMaterial({ color: '#fffaf2', roughness: 0.2, clearcoat: 0.6 }))
  teeth.scale.set(1.02, 0.42, 0.44)
  teeth.rotation.x = Math.PI
  teeth.position.set(0, 0.0185, 0.005)
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.04, 22, 16), new THREE.MeshPhysicalMaterial({ color: '#d2685f', roughness: 0.35, clearcoat: 0.5 }))
  tongue.scale.set(1, 0.5, 0.42)
  tongue.position.set(0, -0.043, 0.011)
  openMouth.add(cavity, teeth, tongue)
  openMouth.position.set(0, 0.098, 0.35)
  openMouth.rotation.x = 0.12
  head.add(openMouth)
  const mouth = new THREE.Object3D()
  mouth.position.set(0, 0.066, 0.402)
  head.add(mouth)

  const right = new Arm(skin, shirt, trimMat(1), 1)
  const left = new Arm(skin, shirt, trimMat(1), -1)

  return {
    root, head, right, left, mouth, skin,
    legs: buildLegs(skin),
    shoulderR: new THREE.Vector3(-0.365, 0.43, 0.01),
    shoulderL: new THREE.Vector3(0.365, 0.43, 0.01),
    chestR: new THREE.Vector3(-0.13, 0.47, -0.005),
    chestL: new THREE.Vector3(0.13, 0.47, -0.005),
    setFace({ blink, open, joy, lookX, lookY }) {
      balls.forEach((b) => b.rotation.set(-lookY * 0.3, lookX * 0.42, 0))
      const shut = Math.min(1, Math.max(0, blink))
      lids.forEach((l) => (l.rotation.x = -0.8 - lookY * 0.12 + joy * 0.1 + shut * (1.02 + lookY * 0.12)))
      lowers.forEach((l) => (l.rotation.x = 0.62 - joy * 0.2 - Math.max(0, open - 0.6) * joy * 0.8 - shut * 0.28))
      brows.forEach((b, i) => {
        b.position.y = 0.482 + joy * 0.016 + lookY * 0.008
        b.rotation.z = (i ? -1 : 1) * (0.03 - joy * 0.05)
      })
      smile.visible = open < 0.12
      if (smile.visible) drawSmile(joy)
      openMouth.visible = open >= 0.12
      const laugh = Math.max(0, open - 0.6) * joy
      openMouth.scale.set(0.5 + open * 0.42 + laugh * 1.75, 0.32 + open * 0.68 + laugh * 0.9, 1 + laugh * 0.35)
      teeth.visible = open > 0.55
    },
    swallow(k) {
      throat.position.y = 0.795 + k * 0.032
      throat.position.z = 0.1 + k * 0.007
    },
  }
}
