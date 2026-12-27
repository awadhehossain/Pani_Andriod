import * as THREE from 'three'
import { random } from './textures'

const H = 0.56
const R_BASE = 0.158
const R_TOP = 0.208
const WALL = 0.017
const FLOOR = 0.06
const FLUTES = 14
/** The sides widen towards the rim. */
const radiusAt = (y: number) => R_BASE + (R_TOP - R_BASE) * Math.pow(y / H, 0.85)

/** What is behind the glass, drawn first at half size, so water and ice can bend it. */
export interface Behind {
  tBack: { value: THREE.Texture | null }
  uRes: { value: THREE.Vector2 }
  /** The page's colour, seen where the scene is empty. */
  uPage: { value: THREE.Color }
}

const vert = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vLocal = position;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`

// Everything above the level plane is cut away, so the surface stays flat to the ground however the
// glass is tilted. The inside faces that become visible are painted as the water's surface.
const waterFrag = /* glsl */ `
  uniform float uLevel, uTime, uStir, uGlow;
  uniform vec3 uTint, uDeep;
  uniform sampler2D tBack;
  uniform vec2 uRes;
  uniform vec3 uPage;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  vec3 seen(vec2 uv) {
    vec4 t = texture2D(tBack, clamp(uv, 0.002, 0.998));
    return t.rgb + uPage * (1.0 - t.a);
  }
  void main() {
    float ring = length(vLocal.xz);
    float ripple = (sin(ring * 74.0 - uTime * 15.0) * 0.6 + sin(vWorld.x * 31.0 + uTime * 6.0) * 0.4) * uStir;
    float depth = uLevel + ripple - vWorld.y;
    if (depth < 0.0) discard;
    vec3 view = normalize(cameraPosition - vWorld);
    vec2 uv = gl_FragCoord.xy / uRes;
    vec3 c;
    if (gl_FrontFacing) {
      vec3 n = normalize(vNormalW);
      vec3 nv = normalize((viewMatrix * vec4(n, 0.0)).xyz);
      // The cut flutes ripple whatever is seen through them
      float a = atan(vLocal.z, vLocal.x);
      float cut = smoothstep(0.52, 0.16, vLocal.y) * smoothstep(0.03, 0.08, vLocal.y);
      float flute = cos(a * ${FLUTES}.0) * cut;
      vec2 bend = vec2(-nv.x * 0.055 + flute * 0.012, -nv.y * 0.035 + 0.008);
      vec3 back = seen(uv + bend);
      float edge = pow(1.0 - abs(dot(n, view)), 2.0);
      c = mix(back, back * uTint, 0.75);
      c = mix(c, uDeep, 0.46 + 0.24 * smoothstep(0.0, 0.34, depth) + edge * 0.16);
      c += vec3(0.75, 0.95, 1.0) * (0.16 * max(0.0, flute) + 0.34 * pow(max(0.0, dot(nv, normalize(vec3(-0.72, 0.25, 0.62)))), 14.0));
      // Light gathers at the foot of the glass and along the waterline
      c += vec3(0.55, 0.9, 1.0) * (0.3 * smoothstep(0.13, 0.055, vLocal.y));
      c = mix(vec3(0.93, 0.99, 1.0), c, smoothstep(0.0, 0.011, depth));
      c += uGlow * vec3(0.1, 0.24, 0.3);
    } else {
      // Top surface: sky light, rings and a bright rim where it climbs the wall
      vec3 back = seen(uv + vec2(ripple * 4.0, 0.02 + ripple * 5.0));
      c = mix(back * uTint, vec3(0.8, 0.95, 1.0), 0.4 + 14.0 * ripple);
      c += 0.3 * smoothstep(0.0, 0.0035, abs(ripple)) * uStir * 60.0 * vec3(0.8, 0.95, 1.0) * 0.25;
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`

/** A tumbler turned on a lathe, then cut with vertical flutes and a heavy base. */
function shellGeometry() {
  const cols = FLUTES * 12
  const outer: [number, number, number][] = [[0.0001, 0.004, 0], [R_BASE * 0.55, 0.004, 0], [R_BASE * 0.9, 0, 0], [R_BASE * 1.0, 0.012, 0.2]]
  for (let i = 1; i <= 26; i++) {
    const y = 0.012 + ((H - 0.02) * i) / 26
    const cut = Math.min(1, Math.max(0, (y - 0.02) / 0.05)) * Math.min(1, Math.max(0, (0.36 - y) / 0.05))
    outer.push([radiusAt(y), y, cut])
  }
  outer.push([R_TOP - WALL * 0.18, H - 0.002, 0], [R_TOP - WALL * 0.5, H, 0], [R_TOP - WALL * 0.85, H - 0.002, 0])
  for (let i = 0; i <= 12; i++) {
    const y = H - 0.014 - ((H - 0.014 - FLOOR - 0.012) * i) / 12
    outer.push([radiusAt(y) - WALL, y, 0])
  }
  outer.push([radiusAt(FLOOR) - WALL - 0.014, FLOOR + 0.002, 0], [0.0001, FLOOR - 0.004, 0])
  const pos: number[] = []
  const idx: number[] = []
  for (const [r, y, cut] of outer)
    for (let k = 0; k <= cols; k++) {
      const a = (k / cols) * Math.PI * 2
      // Each flute is a shallow scoop with a crisp ridge between it and the next
      const scoop = Math.abs(Math.sin((a * FLUTES) / 2))
      const R = r - cut * 0.0105 * scoop + cut * 0.004
      pos.push(Math.cos(a) * R, y, Math.sin(a) * R)
    }
  for (let i = 0; i < outer.length - 1; i++)
    for (let k = 0; k < cols; k++) {
      const a = i * (cols + 1) + k
      const b = a + cols + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let i = 0; i < outer.length; i++) {
    const s = i * (cols + 1)
    const v = new THREE.Vector3(n.getX(s) + n.getX(s + cols), n.getY(s) + n.getY(s + cols), n.getZ(s) + n.getZ(s + cols)).normalize()
    n.setXYZ(s, v.x, v.y, v.z)
    n.setXYZ(s + cols, v.x, v.y, v.z)
  }
  return g
}

export class Glass {
  readonly group = new THREE.Group()
  /** The parts that bend light. The engine hides them while it draws what is behind. */
  readonly clear = new THREE.Group()
  readonly height = H
  readonly rTop = R_TOP
  fill = 0
  private uniforms: Record<string, THREE.IUniform>
  private samples: THREE.Vector3[] = []
  private ys = new Float32Array(0)
  private bubbles: THREE.InstancedMesh
  private wet: THREE.Material

  constructor(behind: Behind) {
    this.uniforms = {
      uLevel: { value: 0 }, uTime: { value: 0 }, uStir: { value: 0 }, uGlow: { value: 0 },
      uTint: { value: new THREE.Color('#a9e6fb') }, uDeep: { value: new THREE.Color('#1c93cf') },
      tBack: behind.tBack, uRes: behind.uRes, uPage: behind.uPage,
    }

    // Thin clear glass: almost invisible face on, bright where it turns away or catches a light
    const crystal = new THREE.MeshPhysicalMaterial({
      color: '#ffffff', transparent: true, opacity: 1, roughness: 0.03, metalness: 0, ior: 1.52, clearcoat: 1, clearcoatRoughness: 0.02,
      specularIntensity: 1, envMapIntensity: 2.1, depthWrite: false,
    })
    crystal.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float facing = abs(dot(normalize(vViewPosition), normal));
        float rimLight = pow(1.0 - facing, 2.6);
        vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect;
        float bright = max(shine.r, max(shine.g, shine.b));
        outgoingLight = mix(vec3(0.86, 0.96, 1.0), shine * 1.25 + vec3(0.7, 0.88, 0.95) * rimLight, 0.9);
        diffuseColor.a = clamp(0.03 + rimLight * 0.72 + bright * 0.95, 0.0, 0.97);
        #include <opaque_fragment>`,
      )
    }
    const geo = shellGeometry()
    const far = new THREE.Mesh(geo, crystal.clone())
    ;(far.material as THREE.Material).side = THREE.BackSide
    ;(far.material as THREE.MeshPhysicalMaterial).onBeforeCompile = crystal.onBeforeCompile
    far.renderOrder = 1
    const near = new THREE.Mesh(geo, crystal)
    near.renderOrder = 5
    near.castShadow = false

    const y0 = FLOOR + 0.001
    const y1 = H - 0.012
    const r = (y: number) => radiusAt(y) - WALL - 0.002
    const side = Array.from({ length: 11 }, (_, i) => y0 + ((y1 - y0) * i) / 10).map((y) => new THREE.Vector2(r(y), y))
    const water = new THREE.Mesh(
      new THREE.LatheGeometry([new THREE.Vector2(0, y0), ...side, new THREE.Vector2(0, y1)], 64),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vert, fragmentShader: waterFrag, side: THREE.DoubleSide }),
    )
    water.renderOrder = 2

    // Beads of condensation on the outside
    const beads = 74
    this.wet = new THREE.MeshStandardMaterial({ color: '#e9fbff', emissive: '#a8e4f6', emissiveIntensity: 0.35, transparent: true, opacity: 0.5, roughness: 0.06, depthWrite: false })
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), this.wet, beads)
    const rnd = random(17)
    const m = new THREE.Matrix4()
    for (let i = 0; i < beads; i++) {
      const y = 0.06 + rnd() * 0.36
      const a = -0.5 + rnd() * 4.1
      const R = radiusAt(y) - (y < 0.35 ? 0.004 : 0)
      const s = 0.0034 + rnd() ** 3 * 0.0085
      m.makeRotationY(-a).setPosition(Math.cos(a) * R, y, Math.sin(a) * R)
      m.scale(new THREE.Vector3(s * 0.55, s * (1 + rnd() * 0.8), s))
      drops.setMatrixAt(i, m)
    }
    drops.renderOrder = 6

    // Fine bubbles that rise while water is poured
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0055, 8, 6), new THREE.MeshBasicMaterial({ color: '#f4fdff', transparent: true, opacity: 0.75, depthTest: false }), 26)
    this.bubbles.renderOrder = 4
    this.bubbles.frustumCulled = false
    this.clear.add(far, water, this.bubbles, near, drops)
    this.group.add(this.clear)

    // Evenly spread points inside the glass. Ranking them by height gives the exact level for any tilt.
    const pick = random(7)
    while (this.samples.length < 700) {
      const y = y0 + pick() * (y1 - y0)
      const x = (pick() * 2 - 1) * r(y1)
      const z = (pick() * 2 - 1) * r(y1)
      if (x * x + z * z <= r(y) ** 2) this.samples.push(new THREE.Vector3(x, y, z))
    }
    this.ys = new Float32Array(this.samples.length)

  }

  setTheme(dark: boolean) {
    ;(this.uniforms.uTint.value as THREE.Color).set(dark ? '#9fe4ff' : '#c4f1ff')
    ;(this.uniforms.uDeep.value as THREE.Color).set(dark ? '#1296da' : '#18aeee')
    this.uniforms.uGlow.value = dark ? 0.5 : 0.7
  }

  /** Outer radius at a height, in the glass's own space. */
  radius(y: number): number {
    return radiusAt(y)
  }

  /** World height of the water's surface, or of the glass floor when empty. */
  get level(): number {
    return this.fill <= 0.002 ? this.group.position.y + FLOOR * this.group.scale.y : (this.uniforms.uLevel.value as number)
  }

  /** Update the water surface. Returns how much the glass can hold at this tilt (0-1). */
  settle(time: number, stir: number): number {
    this.group.updateWorldMatrix(true, false)
    const m = this.group.matrixWorld.elements
    const n = this.samples.length
    for (let i = 0; i < n; i++) {
      const p = this.samples[i]
      this.ys[i] = m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13]
    }
    this.ys.sort()
    // Lowest point of the rim: water above it would already have poured out.
    const rimY = m[5] * (H - 0.012) + m[13] - Math.hypot(m[1], m[9]) * (R_TOP - WALL)
    let holds = 0
    while (holds < n && this.ys[holds] <= rimY) holds++
    const k = Math.round(Math.min(this.fill, 1) * (n - 1))
    this.uniforms.uLevel.value = this.fill <= 0.002 ? -99 : this.ys[k]
    this.uniforms.uTime.value = time
    this.uniforms.uStir.value = stir
    return holds / n
  }

  /** Send up fine bubbles while the glass is filling (0-1). */
  fizz(time: number, pouring: number) {
    const e = this.group.matrixWorld.elements
    const upright = e[5]
    const level = this.uniforms.uLevel.value as number
    const s = this.group.scale
    const m = new THREE.Matrix4()
    const top = Math.max(0, (level - e[13]) / Math.max(0.2, upright))
    const show = Math.min(1, 0.22 + pouring * 1.4)
    for (let i = 0; i < 26; i++) {
      const t = (time * (0.28 + (i % 5) * 0.07) + i * 0.137) % 1
      const a = i * 2.4
      const R = 0.02 + ((i * 7) % 10) * 0.011
      const y = FLOOR + 0.015 + t * Math.max(0, top - FLOOR - 0.02)
      const k = top > FLOOR + 0.04 && i < 26 * show ? 0.45 + ((i * 3) % 7) * 0.12 : 0
      m.makeScale(k, k / s.y, k).setPosition(Math.cos(a) * R + Math.sin(time * 3 + i) * 0.004, y, Math.sin(a) * R)
      this.bubbles.setMatrixAt(i, m)
    }
    this.bubbles.instanceMatrix.needsUpdate = true
  }
}

export interface Vessel {
  cap: number
  w: number
  h: number
}
/** Bigger amounts get a bigger glass, so half a litre never looks like a sip. */
const VESSELS: Vessel[] = [
  { cap: 330, w: 0.78, h: 0.8 },
  { cap: 620, w: 0.87, h: 0.98 },
  { cap: 1080, w: 0.98, h: 1.14 },
]
export const vesselFor = (ml: number): Vessel => VESSELS.find((v) => ml <= v.cap * 0.95) ?? VESSELS[2]
