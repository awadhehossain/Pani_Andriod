import * as THREE from 'three'
import type { Hold } from './arm'
import { buildChair, buildTable } from './furniture'
import { Glass, vesselFor, type Behind, type Vessel } from './glass'
import { FLOOR, buildPerson, type Person } from './person'
import { glowTexture } from './textures'

export interface EngineEvents {
  /** Water still in the air: logged but not yet swallowed. The page subtracts it from the total it shows. */
  onRemaining: (ml: number) => void
}

/** Space the page's own panels cover, in px. The scene is framed in what is left. */
export interface Insets {
  left: number
  right: number
  top: number
  bottom: number
}

/** Timeline of one drink, in seconds. */
const T = { reach: 0.62, grip: 0.9, lift: 1.75, drunk: 3.45, back: 4.35, open: 4.6, end: 5.25 }
/** The set is turned so we see him, the table and the chair from the front right corner. */
const TURN = 0.84
/** How much of the scene must fit, in its own units: left, right, bottom, top. */
const FRAME = { x0: -0.82, x1: 1.58, y0: -1.43, y1: 1.93 }

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
/** Starts and stops gently, the way a hand does. */
const ease = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * x * (x * (x * 6 - 15) + 10)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const turnOf = (x: number, y: number, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
const PETALS = 80

/** Soft studio light with a paned window, so glass and polished wood have something to reflect. */
function studio(renderer: THREE.WebGLRenderer, dark: boolean) {
  const s = new THREE.Scene()
  s.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { a: { value: new THREE.Color(dark ? '#2b4a5c' : '#eaf6fb') }, b: { value: new THREE.Color(dark ? '#0a1a24' : '#8fb0ba') } },
        vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 p; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-0.5, 0.7, p.y)), 1.0); }',
      }),
    ),
  )
  const panel = (w: number, h: number, x: number, y: number, z: number, color: string, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  const k = dark ? 0.7 : 1
  for (const [dx, dy] of [[-0.95, 0.95], [0.95, 0.95], [-0.95, -0.95], [0.95, -0.95]]) panel(1.7, 1.7, -5.4 + dx * 0.55, 3.4 + dy, 4.6 + dx * 0.75, dark ? '#ffdfb0' : '#fff7e8', 9 * k)
  panel(1.1, 6, 6, 2.2, 2.4, dark ? '#a8e4ff' : '#ffffff', 5 * k)
  panel(7, 4, 2, 2.4, -7, dark ? '#4aa8d0' : '#d5f1fb', dark ? 1.2 : 1.6)
  panel(6, 6, 0, 8, 0, dark ? '#5b7f90' : '#ffffff', dark ? 1 : 1.8)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const tex = pmrem.fromScene(s, 0.012).texture
  pmrem.dispose()
  return tex
}

export class DrinkEngine {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  /** Man, table, chair and glass. Everything in it is measured from the table top, and he faces +z. */
  private set = new THREE.Group()
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60)
  private back = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 })
  private behind: Behind = { tBack: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPage: { value: new THREE.Color() } }
  private person: Person
  private glass: Glass
  private rooms: Partial<Record<'light' | 'dark', THREE.Texture>> = {}
  private key = new THREE.DirectionalLight('#fff0d6', 2.8)
  private rim = new THREE.DirectionalLight('#bfeaff', 1.8)
  private hemi = new THREE.HemisphereLight('#ffffff', '#b9a896', 1)
  private floorShade: THREE.ShadowMaterial
  private pools: THREE.Mesh[] = []
  private caustic: THREE.Mesh
  private shade: THREE.Mesh
  private petals: THREE.InstancedMesh
  private events: EngineEvents

  private ml = 250
  private vessel: Vessel = vesselFor(250)
  private scale = new THREE.Vector2(0.78, 0.8)
  private total = 0
  private goal = 2000
  private queue: number[] = []
  private current: { ml: number; t: number; fill0: number; left: number } | null = null
  private cheer = -1
  private cheerNext = false
  private time = 0
  private last = 0
  private raf = 0
  private running = false
  private pointer = new THREE.Vector2()
  private gaze = new THREE.Vector2()
  private seat = new THREE.Vector3()
  private aim = new THREE.Vector3()
  private size = { w: 1, h: 1, ratio: 1 }
  private slow = 0
  private nextBlink = 2

  constructor(canvas: HTMLCanvasElement, events: EngineEvents) {
    this.events = events
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.behind.tBack.value = this.back.texture

    this.person = buildPerson()
    this.glass = new Glass(this.behind)
    this.set.rotation.y = TURN
    this.set.add(this.person.root, this.person.legs, this.person.right.group, this.person.left.group, this.glass.group, buildTable(), buildChair())
    this.scene.add(this.set)

    // The floor shows only shadows, so the page's own background runs behind everything
    this.floorShade = new THREE.ShadowMaterial({ color: '#0a2a38', opacity: 0.3 })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), this.floorShade)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = FLOOR
    floor.receiveShadow = true
    this.scene.add(floor)

    this.key.position.set(-2.7, 4.6, 4.2)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    Object.assign(this.key.shadow.camera, { left: -2.4, right: 2.4, top: 2.5, bottom: -2.3, near: 1, far: 13 })
    this.key.shadow.bias = -0.0005
    this.key.shadow.normalBias = 0.018
    this.key.shadow.radius = 4
    this.rim.position.set(3.2, 3, -3.4)
    this.scene.add(this.key, this.rim, this.hemi)

    const glow = glowTexture()
    const blob = (w: number, d: number, x: number, y: number, z: number, opacity: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glow, color: '#04161f', transparent: true, opacity, depthWrite: false }))
      m.rotation.x = -Math.PI / 2
      m.position.set(x, y, z)
      this.set.add(m)
      return m
    }
    // Soft shade where legs, feet and furniture stand
    this.pools = [blob(3.1, 2.9, 0, FLOOR + 0.004, 0.45, 0.34), blob(1.2, 1.1, 0, FLOOR + 0.006, -0.1, 0.4)]
    this.shade = blob(0.5, 0.5, 0, 0.003, 0, 0.5)
    this.caustic = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uColor: { value: new THREE.Color('#bdf0ff') } },
        vertexShader: 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uTime, uPower; uniform vec3 uColor; varying vec2 v;
          void main() {
            float d = length(v * vec2(1.0, 1.2));
            float a = atan(v.y, v.x);
            float web = 0.5 + 0.5 * sin(d * 14.0 - uTime * 1.2 + sin(a * 5.0 + uTime * 0.6) * 1.7);
            web *= 0.5 + 0.5 * sin(a * 9.0 + d * 8.0 + uTime * 0.8);
            float core = smoothstep(0.95, 0.1, d);
            gl_FragColor = vec4(uColor * (core * 0.05 + pow(web, 2.4) * core * 0.26) * uPower, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.caustic.rotation.x = -Math.PI / 2
    this.set.add(this.caustic)

    const leaf = new THREE.PlaneGeometry(0.05, 0.085, 4, 5)
    const lp = leaf.attributes.position
    for (let i = 0; i < lp.count; i++) {
      const y = lp.getY(i) / 0.0425
      lp.setX(i, lp.getX(i) * Math.sqrt(Math.max(0, 1 - y * y * 0.96)))
      lp.setZ(i, 0.02 * (1 - y * y) - 0.02 * (lp.getX(i) / 0.025) ** 2)
    }
    leaf.computeVertexNormals()
    this.petals = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), PETALS)
    const tones = ['#ffb020', '#ffd25e', '#ff8a1c', '#5cc9ec', '#ffffff']
    for (let i = 0; i < PETALS; i++) this.petals.setColorAt(i, new THREE.Color(tones[i % 5]))
    this.petals.frustumCulled = false
    this.petals.visible = false
    this.scene.add(this.petals)

    this.glass.fill = this.fillFor(this.ml)
    this.setTheme('light')
  }

  private fillFor = (ml: number) => ml / vesselFor(ml).cap

  setTheme(theme: 'light' | 'dark') {
    const dark = theme === 'dark'
    this.glass.setTheme(dark)
    this.behind.uPage.value.set(dark ? '#0b3247' : '#bfe6f3')
    this.scene.environment = this.rooms[theme] ??= studio(this.renderer, dark)
    this.scene.environmentIntensity = dark ? 0.62 : 0.55
    this.key.intensity = dark ? 2.5 : 2.8
    this.key.color.set(dark ? '#ffe2ba' : '#fff0d6')
    this.rim.intensity = dark ? 3 : 1.7
    this.rim.color.set(dark ? '#5fd0ff' : '#c4ecff')
    this.hemi.intensity = dark ? 0.6 : 0.95
    this.hemi.color.set(dark ? '#a8d4e8' : '#ffffff')
    this.hemi.groundColor.set(dark ? '#3a3f45' : '#c4b2a0')
    this.floorShade.opacity = dark ? 0.5 : 0.28
    for (const p of this.pools) (p.material as THREE.MeshBasicMaterial).color.set(dark ? '#00080d' : '#0b3a4e')
    if (!this.running) this.step(0)
  }

  setAmount(ml: number) {
    this.ml = ml
  }

  /** The saved total, used for his mood. */
  setTotal(total: number, goal: number) {
    this.total = total
    this.goal = goal
  }

  /** Show the chosen amount at once, without pouring. */
  snap() {
    this.vessel = vesselFor(this.ml)
    this.scale.set(this.vessel.w, this.vessel.h)
    this.glass.fill = this.fillFor(this.ml)
  }

  drink(ml: number) {
    this.queue.push(ml)
    this.start()
  }

  /** He cheers once the glass is back on the table. */
  celebrate() {
    this.cheerNext = true
  }

  /** Pointer position over the picture, -1 to 1. He looks towards it and the view shifts a little. */
  look(x: number, y: number) {
    this.pointer.set(x, y)
  }

  /** A drink was taken back mid-animation: let him finish, but stop counting it. */
  forget() {
    this.queue = []
    if (this.current) this.current.left = 0
    this.events.onRemaining(0)
  }

  get remaining(): number {
    return (this.current?.left ?? 0) + this.queue.reduce((a, b) => a + b, 0)
  }

  private setRatio(ratio: number) {
    const { w, h } = this.size
    this.size.ratio = ratio
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.back.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2))
    this.behind.uRes.value.set(w * ratio, h * ratio)
  }

  resize(w: number, h: number, inset: Insets = { left: 0, right: 0, top: 0, bottom: 0 }) {
    if (!w || !h) return
    this.size.w = w
    this.size.h = h
    this.setRatio(Math.min(window.devicePixelRatio, this.slow > 1 ? 1 : this.slow ? 1.4 : 2))
    const fw = Math.max(120, w - inset.left - inset.right)
    const fh = Math.max(120, h - inset.top - inset.bottom)
    // World units per pixel, so the whole set fits the free space
    const unit = Math.max((FRAME.x1 - FRAME.x0) / fw, (FRAME.y1 - FRAME.y0) / fh)
    const dist = (unit * h) / (2 * Math.tan((this.camera.fov * Math.PI) / 360))
    const cx = (FRAME.x0 + FRAME.x1) / 2
    // Spare height goes above his head, not under the floor
    const cy = FRAME.y0 + (unit * fh) / 2
    this.camera.aspect = w / h
    this.camera.setViewOffset(w, h, w / 2 - (inset.left + fw / 2), h / 2 - (inset.top + fh / 2), w, h)
    this.seat.set(cx, cy + dist * 0.13, dist)
    this.aim.set(cx, cy, 0)
    this.camera.updateProjectionMatrix()
    this.place(0, 0)
    if (!this.running) this.step(0)
  }

  private place(px: number, py: number) {
    this.camera.position.set(this.seat.x + px * 0.5, this.seat.y + py * 0.22, this.seat.z)
    this.camera.lookAt(this.aim)
    this.camera.updateMatrixWorld()
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    let late = 0
    const loop = (now: number) => {
      if (!this.running) return
      this.raf = requestAnimationFrame(loop)
      const gap = now - this.last
      const busy = this.current || this.queue.length || this.cheer >= 0
      // Half rate while the scene is only idling, to spare the battery
      if (!busy && gap < 30) return
      this.last = now
      // On a slow device he skips frames instead of moving in slow motion
      this.step(Math.min(0.2, gap / 1000))
      // On a phone that can't keep up, trade sharpness for smoothness, at most twice
      if (busy && this.slow < 2) {
        late = Math.max(0, late + (gap > 34 ? 1 : -0.5))
        if (late > 40) {
          late = 0
          this.slow++
          this.setRatio(Math.min(this.size.ratio, this.slow > 1 ? 1 : 1.4))
        }
      }
    }
    this.raf = requestAnimationFrame(loop)
  }

  pause() {
    this.running = false
    this.cheerNext = false
    cancelAnimationFrame(this.raf)
    // Never leave the page's total waiting for an animation nobody can see.
    if (this.current || this.queue.length) {
      this.current = null
      this.queue = []
      this.glass.fill = this.fillFor(this.ml)
      this.events.onRemaining(0)
    }
  }

  dispose() {
    this.pause()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose())
    })
    this.back.dispose()
    for (const t of Object.values(this.rooms)) t.dispose()
    this.renderer.dispose()
  }

  /** Advance the scene by dt seconds and draw it. */
  step(dt: number) {
    this.time += dt
    if (!this.current && this.queue.length) {
      const ml = this.queue.shift()!
      this.vessel = vesselFor(ml)
      this.current = { ml, t: 0, fill0: this.fillFor(ml), left: ml }
    }
    if (this.cheerNext && !this.current) {
      this.cheerNext = false
      this.cheer = 0
    }
    const cur = this.current
    if (cur) cur.t += dt * (this.queue.length ? 2 : 1)
    this.gaze.x += (this.pointer.x - this.gaze.x) * (1 - Math.exp(-dt * 4))
    this.gaze.y += (this.pointer.y - this.gaze.y) * (1 - Math.exp(-dt * 4))
    this.place(this.gaze.x + Math.sin(this.time * 0.23) * 0.12, this.gaze.y)
    this.pose(cur?.t ?? 0, dt)
    if (cur && cur.t >= T.end) {
      this.current = null
      this.events.onRemaining(this.remaining)
    }

    // First what is behind the glass, at half size; then the picture itself, with the water bending it
    const r = this.renderer
    r.shadowMap.needsUpdate = true
    this.glass.clear.visible = false
    r.setRenderTarget(this.back)
    r.render(this.scene, this.camera)
    r.setRenderTarget(null)
    this.glass.clear.visible = true
    r.render(this.scene, this.camera)
  }

  /** Where the hand goes to hold the glass, given where the glass is. */
  private grasp(pos: THREE.Vector3, q: THREE.Quaternion, gap: number) {
    const y = this.glass.height * 0.47
    const r = this.glass.radius(y) * this.scale.x
    const out = v3(-0.86, 0, 0.51)
    const up = v3(0, 1, 0)
    const along = new THREE.Vector3().crossVectors(up, out)
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up, out, along))
    const at = v3(0, y * this.scale.y, 0).addScaledVector(out, r + 0.034 + gap).addScaledVector(along, -0.086 - gap * 0.4)
    return { r, pos: at.applyQuaternion(q).add(pos), turn: q.clone().multiply(turn) }
  }

  private pose(t: number, dt: number) {
    const { person, glass, time } = this
    const cur = this.current

    // Glass size and level follow the chosen amount, except mid-drink
    if (!cur || t > T.open) this.vessel = vesselFor(this.ml)
    const quick = 1 - Math.exp(-dt * 11)
    this.scale.x += (this.vessel.w - this.scale.x) * quick
    this.scale.y += (this.vessel.h - this.scale.y) * quick
    glass.group.scale.set(this.scale.x, this.scale.y, this.scale.x)
    const want = cur && t < T.open ? cur.fill0 : this.fillFor(this.ml)
    const before = glass.fill
    if (!cur || t > T.open || t < T.lift) glass.fill += (want - glass.fill) * (1 - Math.exp(-dt * (cur && t < T.lift ? 9 : 4.2)))
    const pouring = clamp01(Math.max(0, glass.fill - before) / Math.max(dt, 0.001) / 0.5)

    // Phases of the movement
    const near = ease(0, T.reach, t) * (1 - ease(T.open + 0.05, T.end, t))
    const hold = ease(T.reach - 0.12, T.grip, t) * (1 - ease(T.back + 0.02, T.open, t))
    const up = ease(T.grip - 0.02, T.lift, t) * (1 - ease(T.drunk, T.back, t))
    const tip = ease(T.lift - 0.25, T.drunk - 0.3, t) * (1 - ease(T.drunk - 0.08, T.back - 0.35, t))
    const gulp = cur && t > T.lift + 0.2 && t < T.drunk - 0.15 ? Math.sin((t - T.lift) * 13) : 0
    const after = cur ? ease(T.back - 0.25, T.back + 0.1, t) * (1 - ease(T.end - 0.45, T.end, t)) : 0
    let cheer = 0
    let hop = 0
    if (this.cheer >= 0) {
      this.cheer += dt
      cheer = ease(0, 0.45, this.cheer) * (1 - ease(2.3, 3, this.cheer))
      hop = Math.abs(Math.sin(this.cheer * 6)) * cheer
      if (this.cheer > 4.4) this.cheer = -1
    }
    this.party()

    // Body: he leans in to reach, sits back to drink, and breathes
    const breath = Math.sin(time * 1.6)
    const toGlass = near * (1 - up)
    const calm = 1 - Math.max(near, cheer)
    person.root.position.set(0, 0.1 + breath * 0.004 + hop * 0.035, 0.015 * toGlass)
    person.root.rotation.set(0.05 + 0.15 * toGlass - 0.07 * tip - 0.05 * cheer + breath * 0.004, -0.13 * calm + 0.1 * toGlass - 0.05 * up, 0.035 * toGlass - 0.02 * up + Math.sin(this.cheer * 6) * 0.035 * cheer)
    person.root.scale.set(1 + breath * 0.003, 1, 1 + breath * 0.007)

    // Head: on us while idle, on the glass as he reaches, then tipped back
    const idleYaw = -0.6 + Math.sin(time * 0.42) * 0.06 + this.gaze.x * 0.2
    const drinkYaw = 0.04
    person.head.rotation.y = mix(mix(idleYaw, -0.3, toGlass), drinkYaw, up) * (1 - cheer * 0.1)
    person.head.rotation.x = 0.02 * calm + 0.3 * toGlass - 0.04 * up - 0.46 * tip - this.gaze.y * 0.07 * calm + gulp * 0.012 - cheer * 0.12
    person.head.rotation.z = Math.sin(time * 0.6) * 0.012 + 0.045 * after
    person.swallow(Math.max(0, gulp))

    this.nextBlink -= dt
    if (this.nextBlink < -0.16) this.nextBlink = 1.8 + ((time * 7.3) % 1) * 3
    const blink = this.nextBlink < 0 ? Math.sin((-this.nextBlink / 0.16) * Math.PI) : 0
    person.setFace({
      blink: Math.max(blink, tip * 0.93, after * 0.95),
      open: Math.max(up * 0.5, cheer * 0.95),
      joy: Math.min(1, 0.3 + Math.min(1, this.total / this.goal) * 0.4 + cheer + after),
      lookX: mix(this.gaze.x * 0.6 + Math.sin(time * 0.37) * 0.1, -0.15, toGlass),
      lookY: mix(this.gaze.y * 0.45, -0.65, toGlass),
    })
    person.root.updateMatrix()
    person.head.updateMatrix()

    // Glass: from the table to the lips and back. At the lips the rim touches the mouth exactly.
    const rest = v3(-0.2, 0, 0.79)
    const mouth = person.mouth.position.clone().applyMatrix4(person.head.matrix).applyMatrix4(person.root.matrix)
    const facing = turnOf(0, drinkYaw * up)
    const q = facing.multiply(turnOf(-(0.24 * up + 1.2 * tip), 0))
    const rim = v3(0, glass.height * this.scale.y, -(glass.rTop - 0.012) * this.scale.x).applyQuaternion(q)
    const lips = mouth.clone().sub(rim)
    const pos = rest.clone().lerp(lips, up)
    // Up first, then in: the hand travels in an arc, not a straight line
    pos.z = mix(rest.z, lips.z, Math.pow(up, 1.5)) + Math.sin(up * Math.PI) * 0.05
    pos.y = mix(rest.y, lips.y, Math.pow(up, 0.85))
    pos.y += gulp * 0.003
    glass.group.position.copy(pos)
    glass.group.quaternion.copy(q)
    const stir = 0.0007 + pouring * 0.004 + (up > 0.02 && up < 0.98 ? 0.003 : 0)
    const holds = glass.settle(time, stir)
    if (cur && t > T.lift - 0.25 && t < T.drunk) {
      // He can only drink what the tilt lets out, so the level and the pour always agree.
      const drained = t > T.drunk - 0.35 ? mix(glass.fill, 0, ease(T.drunk - 0.35, T.drunk - 0.06, t)) : glass.fill
      glass.fill = Math.min(drained, Math.max(holds, 0))
      const left = cur.ml * Math.min(1, glass.fill / cur.fill0)
      if (left < cur.left) {
        cur.left = left < cur.ml * 0.01 ? 0 : left
        this.events.onRemaining(this.remaining)
      }
      glass.settle(time, stir)
    } else if (cur && t >= T.drunk && t < T.open) {
      glass.fill = 0
      if (cur.left > 0) {
        cur.left = 0
        this.events.onRemaining(this.remaining)
      }
    }
    glass.fizz(time, pouring)

    // Right hand: resting, opening as it nears the glass, closing round it, and back
    const close = this.grasp(pos, q, 0)
    const ready = this.grasp(pos, q, 0.075)
    const restR = { pos: v3(-0.4, 0.074, 0.66), turn: turnOf(0.2, 0.42, 0.05) }
    const handR = restR.pos.clone().lerp(ready.pos, near).lerp(close.pos, hold)
    handR.y += Math.sin(near * Math.PI) * 0.07 * (1 - hold)
    const turnR = restR.turn.clone().slerp(ready.turn, near).slerp(close.turn, hold)
    const grip: Hold = { k: near * mix(0.55, 1, hold), r: close.r + (1 - hold) * 0.05 }
    const restL = { pos: v3(0.27, 0.074, 0.69), turn: turnOf(0.2, -0.62, -0.05) }
    const handL = restL.pos.clone()
    const turnL = restL.turn.clone()
    if (cheer > 0) {
      const wave = Math.sin(this.cheer * 9) * 0.05
      handR.lerp(v3(-0.72 + wave, 1.42 + hop * 0.06, 0.24), cheer)
      handL.lerp(v3(0.72 + wave, 1.42 + hop * 0.06, 0.24), cheer)
      turnR.slerp(turnOf(-1.35, 0.2, 0.28), cheer)
      turnL.slerp(turnOf(-1.35, -0.2, -0.28), cheer)
    }
    // Fingers drum now and then while he waits
    const drum = calm * Math.max(0, Math.sin(time * 0.43) - 0.93) * Math.abs(Math.sin(time * 9)) * 3
    turnR.multiply(turnOf(-drum * 0.16, 0))
    person.right.hand.pose(grip)
    person.left.hand.pose({ k: 0.08 * calm, r: 0.16 })
    const at = (p: THREE.Vector3, dy = 0, dz = 0) => v3(p.x, p.y + dy, p.z + dz).applyMatrix4(person.root.matrix)
    const poleR = v3(-0.8, -0.52, -0.3).lerp(v3(-0.86, -0.46, 0.12), up).lerp(v3(-0.96, -0.12, 0.2), tip * 0.7).lerp(v3(-1, -0.5, -0.1), cheer)
    const poleL = v3(0.8, -0.52, -0.3).lerp(v3(1, -0.5, -0.1), cheer)
    person.right.solve(at(person.chestR), at(person.shoulderR, 0.035 * up + 0.05 * cheer, 0.05 * near), handR, turnR, poleR)
    person.left.solve(at(person.chestL), at(person.shoulderL, 0.05 * cheer), handL, turnL, poleL)

    // The glass's shadow and the light it gathers, both fading as it lifts
    const lift = Math.max(0, pos.y)
    this.shade.position.set(pos.x + 0.03, 0.003, pos.z - 0.04)
    this.shade.scale.setScalar(1.05 * this.scale.x)
    ;(this.shade.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 - lift * 1.8)
    const u = (this.caustic.material as THREE.ShaderMaterial).uniforms
    u.uTime.value = time
    u.uPower.value = Math.max(0, 1 - lift * 2.6) * clamp01(glass.fill * 2.4)
    this.caustic.position.set(pos.x + 0.21 * this.scale.x, 0.005, pos.z - 0.05)
    this.caustic.scale.set(0.5 * this.scale.x, 0.42 * this.scale.y, 1)
  }

  /** Petals at the goal. */
  private party() {
    const on = this.cheer >= 0
    this.petals.visible = on
    if (!on) return
    const m = new THREE.Matrix4()
    const e = new THREE.Euler()
    const qn = new THREE.Quaternion()
    const v = new THREE.Vector3()
    const one = new THREE.Vector3()
    for (let i = 0; i < PETALS; i++) {
      const a = (i * 0.618) % 1
      const b = (i * 0.37) % 1
      const t = Math.max(0, this.cheer - b * 1.1)
      const y = 2.6 - t * (0.85 + a * 0.5)
      v.set(-1.1 + a * 3 + Math.sin(t * 2.1 + i) * 0.2, Math.max(FLOOR + 0.012, y), -0.6 + b * 2.4)
      qn.setFromEuler(y < FLOOR + 0.012 ? e.set(-Math.PI / 2, 0, i) : e.set(t * 2.6 + i, t * 1.9, i))
      const fade = 1 - ease(3.7, 4.4, this.cheer)
      this.petals.setMatrixAt(i, m.compose(v, qn, one.setScalar((1.1 + a * 0.7) * fade)))
    }
    this.petals.instanceMatrix.needsUpdate = true
  }
}
