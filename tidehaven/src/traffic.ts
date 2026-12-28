import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { XS, ZS, BRIDGES, clamp, random } from './world'
import type { Place, Point, State, Signal, BusStop, Inspect } from './world'

const wheel = '#272c41',
  chrome = '#dfe8ec',
  glass = '#27516b',
  lane = 1.42,
  corner = 3
const models = ['compact', 'estate', 'taxi', 'freight', 'bus', 'police', 'ambulance', 'engine'] as const
type Kind = (typeof models)[number]
const lengthOf = {
  compact: 2.65,
  estate: 3.08,
  taxi: 3.08,
  freight: 4.3,
  bus: 5.2,
  police: 3.08,
  ambulance: 3.84,
  engine: 4.6,
}
const paint = [
  '#ff5d4a',
  '#fff9de',
  '#41bfca',
  '#f8fcff',
  '#328ad9',
  '#fff5e2',
  '#1c4259',
  '#eda250',
  '#a5cfd4',
  '#d14354',
  '#ed9472',
  '#3d6596',
  '#5ec590',
  '#eee5e2',
  '#88c9ff',
  '#696194',
]
const special = {
  bus: '#04b6bb',
  taxi: '#ffbb1e',
  engine: '#eb3f37',
  police: '#23528b',
  ambulance: '#fcfcf3',
  freight: '#e58f46',
}
const names = {
  compact: 'City hatchback',
  estate: 'Family car',
  taxi: 'Yellow cab',
  freight: 'Delivery truck',
  bus: 'Harbor loop',
  police: 'Patrol car',
  ambulance: 'Ambulance',
  engine: 'Fire engine',
}
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

// Static details are baked once per model. The painted shells use per-instance colors.
const lit = new T.MeshLambertMaterial({ vertexColors: true })
const shine = new T.MeshBasicMaterial()
function batch(scene: T.Scene, geo: T.BufferGeometry, n: number, material: T.Material = lit) {
  const mesh = new T.InstancedMesh(geo, material, n)
  mesh.frustumCulled = false
  mesh.castShadow = material === lit
  mesh.receiveShadow = material === lit
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count = 0
  scene.add(mesh)
  return mesh
}
function model(scene: T.Scene, k: Kind, n: number) {
  const parts: T.BufferGeometry[] = [],
    body: T.BufferGeometry[] = []
  const l = lengthOf[k],
    bus = k === 'bus',
    engine = k === 'engine',
    medic = k === 'ambulance',
    van = k === 'freight' || medic || engine,
    big = bus || van
  const w = big ? 1.81 : 1.42,
    roof = big ? 1.92 : 1.26
  function add(g: T.BufferGeometry, c?: string) {
    const a = g.toNonIndexed(),
      color = new T.Color(c ?? '#ffffff')
    const data = new Float32Array(a.getAttribute('position').count * 3)
    for (let i = 0; i < data.length; i += 3) color.toArray(data, i)
    a.setAttribute('color', new T.BufferAttribute(data, 3))
    ;(c ? parts : body).push(a)
    g.dispose()
  }
  function box(x: number, y: number, z: number, dx: number, dy: number, dz: number, c?: string) {
    add(new T.BoxGeometry(dx, dy, dz).translate(x, y, z), c)
  }
  function bevel(x: number, y: number, dx: number, dy: number, dz: number, c?: string, taper = 0.08) {
    const g = new T.BoxGeometry(dx, dy, dz),
      p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * (1 - (taper * 2) / dx), p.getY(i), p.getZ(i) * 0.89)
    add(g.translate(x, y, 0), c)
  }
  box(0, 0.34, 0, l - 0.2, 0.2, w - 0.11, wheel)
  box(0, 0.61, 0, l, 0.51, w)
  if (!big) {
    const dx = k === 'compact' ? 1.75 : k === 'estate' ? 2.25 : 1.99,
      center = k === 'estate' ? -0.17 : -0.1
    bevel(center, 0.82, l - 0.06, 0.2, w)
    bevel(center, 1.045, dx, 0.5, w - 0.11, glass, 0.29)
    box(center, 1.3, 0, dx - 0.52, 0.09, w - 0.23)
    for (const s of [-1, 1]) box(center - 0.08, 1.08, s * (w / 2 - 0.091), 0.09, 0.44, 0.065)
    if (k === 'taxi') box(0, 1.42, 0, 0.27, 0.17, 0.62, '#ffefb4')
    if (k === 'police') for (const s of [-1, 1]) box(-0.1, 0.64, (s * w) / 2, 1.35, 0.39, 0.025, 'white')
  } else if (bus) {
    box(0, 1.04, 0, l, 0.44, w, '#f5f8e9')
    box(0, 1.48, 0, l - 0.03, 0.73, w - 0.04, glass)
    box(0, 1.89, 0, l, 0.15, w, '#f5f8e9')
    box(-0.49, 2.01, 0, 1.75, 0.21, 1.25, chrome)
    box(2.6, 1.68, 0, 0.04, 0.16, 0.94, '#ffd153')
    for (let x = -2.5; x < 2.57; x += 0.83) box(x, 1.49, 0, 0.067, 0.69, w - 0.015, '#f5f8e9')
    for (const x of [-1.08, 1.99]) box(x, 1.14, w / 2, 0.66, 1.4, 0.04, '#203d50')
  } else {
    box(l / 2 - 0.7, 1.0, 0, 1.4, 0.4, w)
    bevel(l / 2 - 0.7, 1.43, 1.38, 0.64, w - 0.05, glass)
    box(l / 2 - 0.7, 1.77, 0, 1.27, 0.12, w - 0.1)
    box(-0.75, 1.38, 0, l - 1.54, 1.37, w + 0.03, k === 'freight' ? '#f3eddf' : undefined)
    for (const s of [-1, 1]) {
      const z = s * (w / 2 + 0.02)
      if (engine) {
        box(-0.74, 1.31, z, l - 1.97, 0.91, 0.04, '#a9c1cd')
        box(-0.69, 2.16, s * 0.39, l - 0.22, 0.13, 0.1, chrome)
      } else if (medic) {
        box(0, 0.8, z, l, 0.19, 0.04, '#eb4938')
        box(-0.8, 1.52, z, 0.24, 0.75, 0.04, '#eb4938')
        box(-0.8, 1.52, z, 0.75, 0.24, 0.04, '#eb4938')
      } else box(-0.79, 1.35, z, 1.39, 0.39, 0.05)
    }
    if (engine) for (let x = -1.95; x < 2.09; x += 0.4) box(x, 2.16, 0, 0.08, 0.08, 0.76, chrome)
    if (medic) {
      box(-0.74, 2.08, 0, 0.29, 0.035, 0.97, '#ef423b')
      box(-0.74, 2.08, 0, 0.97, 0.035, 0.29, '#ef423b')
    }
  }
  const r = big ? 0.356 : 0.282
  for (const s of [-1, 1]) {
    const x = s * l * 0.319
    box((s * l) / 2, 0.39, 0, 0.08, 0.12, w - 0.17, chrome)
    box(l * 0.31, big ? 1.21 : 0.93, s * (w / 2 + 0.048), 0.18, 0.12, 0.17, wheel)
    for (const side of [-1, 1]) {
      add(new T.CylinderGeometry(r, r, 0.23, 9).rotateX(Math.PI / 2).translate(x, r, side * (w / 2 - 0.084)), wheel)
      add(
        new T.CylinderGeometry(r * 0.57, r * 0.57, 0.04, 8)
          .rotateX(Math.PI / 2)
          .translate(x, r, side * (w / 2 + 0.034)),
        chrome,
      )
    }
  }
  if (k === 'police' || engine || medic) box(van ? l / 2 - 0.59 : 0, roof + 0.13, 0, 0.36, 0.16, 1.08, wheel)
  return {
    details: batch(scene, mergeGeometries(parts), n),
    shell: batch(scene, mergeGeometries(body), n),
    w,
    l,
    roof,
  }
}

// Use a small radial gradient for contact shadows, headlamp pools and rotating sirens.
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!,
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'white')
  r.addColorStop(0.5, 'rgba(255,255,255,.59)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
type Node = Point & { outs: Edge[]; locks: Auto[]; id: number }
type Edge = {
  from: Node
  to: Node
  dx: number
  dz: number
  len: number
  axis: 'x' | 'z'
  reverse: Edge
  cars: Auto[]
  stop?: BusStop
}
type Auto = {
  id: number
  kind: Kind
  position: T.Vector3
  color: T.Color
  yaw: number
  half: number
  visible: boolean
  top: number
  v: number
  edge: Edge
  u: number
  path: Edge[]
  target: string
  goal: number
  stopTime: number
  atStop?: number
  committed: boolean
  home: Place
  job: Place
  service: boolean
  returning: boolean
  shift: number
  braking: boolean
  stalled: number
}
function along(e: Edge, p: Point) {
  return (p.x - e.from.x) * e.dx + (p.z - e.from.z) * e.dz
}
function onLane(e: Edge, u: number, w = lane): Point {
  return { x: e.from.x + e.dx * u - e.dz * w, z: e.from.z + e.dz * u + e.dx * w }
}

export class Traffic {
  stops: BusStop[] = []
  inspectables: Inspect[] = []
  congestion = 0.18
  crashHelp = false
  fireHelp = false
  private nodes: Node[] = []
  private edges: Edge[] = []
  private loop: Edge[] = []
  private vehicles: Auto[] = []
  private fleet = new Map<Kind, ReturnType<typeof model>>()
  private lights: T.InstancedMesh
  private shadows: T.InstancedMesh
  private pools: T.InstancedMesh
  private wreck: Auto | null = null
  private clock = 0
  private hour = 10
  private random = random(432567)
  private activeCount = 0
  private desired = 116
  private homes: Place[]
  private jobs: Place[]
  private goods: Place[]
  private places: Place[]
  private pick<A>(arr: A[]): A {
    return arr[Math.floor(this.random() * arr.length)]
  }
  signal: Signal = (x, z) => {
    const phase = (this.clock + x * 0.13 + z * 0.19 + 168) % 16.8
    return phase < 7 ? 'x' : phase < 8.4 ? 'all' : phase < 15.4 ? 'z' : 'all'
  }
  // Do not release a new pedestrian group while a car is still turning.
  walkSignal: Signal = (x, z) => {
    const node = this.nodes.find((n) => n.x === x && n.z === z)
    if (node?.locks.some((c) => c.edge.axis !== c.path[0]?.axis)) return 'all'
    return this.signal(x, z)
  }
  private outage: State['outage'] = () => false
  constructor(scene: T.Scene, places: Place[]) {
    this.places = places
    const subset = (r: RegExp) => {
      const a = places.filter((p) => r.test(p.kind))
      return a.length ? a : places
    }
    this.homes = subset(/home|residen|cottage|apart|house|villa|flat|townhouse/i)
    this.jobs = subset(/office|store|shop|commercial|tower|hotel|school|cafe|market/i)
    this.goods = subset(/factory|industr|warehouse|depot|dock/i)
    this.network()
    const canvas = glowTexture()
    const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.shadows = batch(
      scene,
      plane,
      256,
      new T.MeshBasicMaterial({
        map: canvas,
        color: '#1d1830',
        transparent: true,
        opacity: 0.51,
        depthWrite: false,
      }),
    )
    this.pools = batch(
      scene,
      plane,
      512,
      new T.MeshBasicMaterial({ map: canvas, transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    )
    this.lights = batch(scene, new T.BoxGeometry(), 1200, shine)
    for (const k of models) {
      const n = { compact: 90, estate: 50, taxi: 15, freight: 14, bus: 5, police: 3, ambulance: 1, engine: 1 }[k]
      this.fleet.set(k, model(scene, k, n))
      for (let i = 0; i < n; i++) this.addCar(k, i)
    }
    this.sort()
    for (const car of this.vehicles) this.locate(car)
  }
  private network() {
    for (const x of XS) for (const z of ZS) this.nodes.push({ x, z, id: this.nodes.length, outs: [], locks: [] })
    const at = (x: number, z: number) => this.nodes.find((n) => n.x === x && n.z === z)!
    for (const a of this.nodes) {
      for (const [x, z] of [
        [a.x + 24, a.z],
        [a.x, ZS[ZS.indexOf(a.z) + 1]],
      ]) {
        if (a.z === ZS[2] && z === ZS[3] && !BRIDGES.includes(x)) continue
        const b = at(x, z)
        if (!b) continue
        const connect = (p: Node, q: Node) => {
          const len = dist(p, q)
          const e: Edge = {
            from: p,
            to: q,
            len,
            dx: (q.x - p.x) / len,
            dz: (q.z - p.z) / len,
            axis: p.z === q.z ? 'x' : 'z',
            cars: [],
            reverse: null!,
          }
          p.outs.push(e)
          this.edges.push(e)
          return e
        }
        const e = connect(a, b),
          f = connect(b, a)
        e.reverse = f
        f.reverse = e
      }
    }
    const [, a, b, c, d] = ZS
    const ring = [
      [-48, a],
      [-24, a],
      [0, a],
      [24, a],
      [48, a],
      [48, b],
      [48, c],
      [48, d],
      [24, d],
      [0, d],
      [-24, d],
      [-48, d],
      [-48, c],
      [-48, b],
    ]
    this.loop = ring.map(([x, z], i) =>
      at(x, z).outs.find((e) => e.to === at(...(ring[(i + 1) % ring.length] as [number, number])))!,
    )
    for (const i of [0, 2, 4, 6, 7, 9, 11, 13]) {
      const e = this.loop[i]
      e.stop = { ...onLane(e, 12, 4.1), axis: e.axis, dir: e.dx || e.dz, id: this.stops.length }
      this.stops.push(e.stop)
    }
  }
  private addCar(kind: Kind, i: number) {
    const service = kind === 'ambulance' || kind === 'engine'
    const home =
      kind === 'freight'
        ? this.pick(this.goods)
        : service
          ? this.places.find((p) => (kind === 'engine' ? /fire/i.test(p.kind) : /hospital/i.test(p.kind))) ||
            this.pick(this.jobs)
          : this.pick(this.homes)
    const visible =
      kind === 'bus' || (!service && i < { compact: 58, estate: 30, taxi: 11, police: 3, freight: 9 }[kind])
    const edge = kind === 'bus' ? this.loop[Math.floor(i * 2.8)] : this.pick(this.edges)
    const c: Auto = {
      kind,
      id: this.vehicles.length,
      edge,
      home,
      visible,
      job: this.pick(this.jobs),
      position: new T.Vector3(),
      color: new T.Color(kind === 'compact' || kind === 'estate' ? this.pick(paint) : special[kind]),
      v: 0,
      top: kind === 'bus' ? 5.55 : service ? 8.7 : 4.85 + this.random() * 2.05,
      half: lengthOf[kind] / 2,
      u: 8,
      yaw: 0,
      path: [],
      target: '',
      goal: 0,
      stopTime: 0,
      committed: false,
      service,
      returning: false,
      shift: 0,
      braking: false,
      stalled: 0,
    }
    if (visible) {
      if (kind !== 'bus') {
        const available = this.edges.filter((e) => !e.cars.length && !this.loop.includes(e))
        c.edge = available.length ? this.pick(available) : this.pick(this.edges.filter((e) => !e.cars.length))
        c.u = 6.1 + this.random() * (c.edge.len - 13)
      }
      c.edge.cars.push(c)
      c.v = c.top * 0.6
      this.activeCount++
      this.destination(c)
    }
    this.vehicles.push(c)
    this.inspectables.push({
      name: names[kind] + (service ? '' : kind === 'bus' ? ' · 0' + (i + 1) : ' · ' + (c.id + 101)),
      kind: 'Vehicle',
      position: c.position,
      active: () => c.visible,
      info: () => [
        ['Destination', c.target],
        ['Status', this.status(c)],
        ['Speed', Math.round(c.v * 5.4) + ' km/h'],
      ],
    })
  }
  private status(c: Auto) {
    if (!c.visible) return 'Off duty'
    if (c === this.wreck) return 'Collision · awaiting help'
    if (c.atStop != null) return 'Boarding passengers'
    if (c.stopTime > 0) return c.kind === 'freight' ? 'Loading goods' : 'Dropping off'
    if (c.service)
      return c.returning ? 'Returning to base' : c.v < 0.1 && c.path.length === 0 ? 'On scene' : 'Responding'
    if (c.v < 0.1) return this.signal(c.edge.to.x, c.edge.to.z) !== c.edge.axis ? 'At a signal' : 'Yielding'
    return c.kind === 'freight' ? 'Carrying goods' : c.kind === 'police' ? 'On patrol' : 'En route'
  }
  private sort() {
    for (const e of this.edges) e.cars.sort((a, b) => b.u - a.u)
  }
  busPosition(id: number) {
    return this.vehicles.find((c) => c.atStop === id)?.position
  }
  busAt(id: number) {
    return !!this.busPosition(id)
  }
  // Route over directed lanes. No U-turns; queue lengths and incidents affect trip costs.
  private route(c: Auto, last: Edge, target: number, label: string) {
    c.goal = target
    c.target = label
    c.path = []
    if (last === c.edge && target > c.u + 1) return
    const cost = new Map<Edge, number>([[c.edge, 0]]),
      prev = new Map<Edge, Edge>(),
      open = [c.edge]
    while (open.length) {
      let i = 0
      for (let j = 1; j < open.length; j++) if (cost.get(open[j])! < cost.get(open[i])!) i = j
      const a = open.splice(i, 1)[0]
      if (a === last && a !== c.edge) break
      for (const b of a.to.outs) {
        if (b === a.reverse) continue
        const weight =
          cost.get(a)! +
          b.len +
          (a.axis === b.axis ? 0 : 5) +
          b.cars.length * 5 +
          (b === this.wreck?.edge ? 200 : 0)
        if (b === last && last === c.edge) {
          for (let v = a; v !== c.edge; v = prev.get(v)!) c.path.unshift(v)
          c.path.push(last)
          return
        }
        if (weight < (cost.get(b) ?? Infinity)) {
          if (!cost.has(b)) open.push(b)
          cost.set(b, weight)
          prev.set(b, a)
        }
      }
    }
    for (let v = last; v !== c.edge; v = prev.get(v)!) c.path.unshift(v)
  }
  private nearest(p: Point) {
    let nearest = this.edges[0],
      score = Infinity
    for (const e of this.edges) {
      const d = dist(onLane(e, clamp(along(e, p), 7, e.len - 7)), p)
      if (d < score) {
        score = d
        nearest = e
      }
    }
    return nearest
  }
  private address(c: Auto, p: Place) {
    const e = this.nearest(p)
    this.route(c, e, clamp(along(e, p), 7.5, e.len - 7.5), p.name)
  }
  private destination(c: Auto) {
    if (c.kind === 'bus') {
      let e = c.edge
      c.path = []
      while (!e.stop || (!c.path.length && c.u >= 12)) {
        e = this.loop[(this.loop.indexOf(e) + 1) % this.loop.length]
        c.path.push(e)
      }
      c.target = 'Harbor stop ' + (e.stop.id + 1)
      c.goal = 12
      return
    }
    const commute = this.hour >= 6 && this.hour < 10,
      returning = this.hour >= 16 && this.hour < 20
    let p =
      c.kind === 'freight'
        ? c.target === c.home.name
          ? this.pick(this.jobs)
          : c.home
        : c.kind === 'taxi' || c.kind === 'police'
          ? this.pick(this.places)
          : commute
            ? c.job
            : returning
              ? c.home
              : this.pick(this.places)
    if (p.name === c.target) p = this.pick(this.places)
    this.address(c, p)
  }
  private deploy(c: Auto) {
    c.visible = true
    c.u = 8
    c.v = 0
    c.committed = false
    c.returning = false
    c.stopTime = 0
    c.shift = 0
    c.edge = this.nearest(c.home)
    for (let i = 0; i < 24 && !c.service && c.edge.cars.some((b) => Math.abs(b.u - c.u) < 5); i++) {
      c.edge = this.pick(this.edges)
    }
    c.edge.cars.push(c)
    if (!c.service) this.activeCount++
  }
  private hide(c: Auto) {
    c.visible = false
    const i = c.edge.to.locks.indexOf(c)
    if (i >= 0) c.edge.to.locks.splice(i, 1)
    c.stalled = 0
    c.edge.cars.splice(c.edge.cars.indexOf(c), 1)
    if (!c.service) this.activeCount--
  }
  startCrash(): Point | null {
    if (this.wreck) return null
    const candidates = this.vehicles.filter(
      (c) => c.visible && !c.committed && c.v > 1 && c.half < 1.6 && c.u > 6 && c.u < c.edge.len - 6,
    )
    if (!candidates.length) return null
    const car = (this.wreck = this.pick(candidates))
    car.v = 0
    const ambulance = this.vehicles.find((c) => c.kind === 'ambulance')!
    if (ambulance.visible) this.hide(ambulance)
    this.deploy(ambulance)
    this.crashHelp = false
    this.route(ambulance, car.edge.reverse, car.edge.len - car.u, 'Road collision')
    return onLane(car.edge, car.u)
  }
  respond(p: Place) {
    const fire = this.vehicles.find((c) => c.kind === 'engine')!
    if (fire.visible) this.hide(fire)
    this.deploy(fire)
    this.fireHelp = false
    this.address(fire, p)
  }
  private arrival(c: Auto, dt: number) {
    c.v = 0
    if (c.service) {
      if (c.returning) {
        this.hide(c)
        return
      }
      if (c.kind === 'engine') this.fireHelp = true
      else this.crashHelp = true
      return
    }
    if (!c.stopTime) {
      c.stopTime = c.kind === 'bus' ? 4.5 : c.kind === 'freight' ? 3.6 : 1 + this.random()
      if (c.kind === 'bus') c.atStop = c.edge.stop!.id
    }
    c.stopTime -= dt
    if (c.stopTime <= 0) {
      c.stopTime = 0
      c.atStop = undefined
      if (this.activeCount > this.desired && c.kind !== 'bus' && c.kind !== 'police') {
        this.hide(c)
        return
      }
      this.destination(c)
    }
  }
  private clear(c: Auto, e: Edge, b: Edge, peds: Point[]) {
    const n = e.to
    if (!c.service) {
      if (this.outage(n)) {
        if (c.stalled < 1.25) return false
      } else if (this.signal(n.x, n.z) !== e.axis) return false
    }
    for (const other of n.locks) {
      if (other === c) continue
      if (other.edge.axis !== e.axis || other.path[0]?.axis !== e.axis || b.axis !== e.axis) return false
    }
    if (!c.service && b.cars.some((a) => a.u - a.half < 3.58 + c.half)) return false
    for (const p of peds) {
      if (Math.abs(p.x - n.x) > 5 || Math.abs(p.z - n.z) > 5) continue
      if (Math.abs(along(e, p) - e.len + 4.1) < 0.65 || Math.abs(along(b, p) - 4.1) < 0.65) return false
    }
    return true
  }
  private move(c: Auto, s: State, peds: Point[], dt: number, rescue: Auto[]) {
    const e = c.edge,
      b = c.path[0]
    if (c === this.wreck) return
    if (c.stalled > 38 && !c.service && !c.committed && c.kind !== 'bus') {
      this.hide(c)
      return
    }
    if (!b && c.u >= c.goal - 0.001) {
      c.u = c.goal
      this.arrival(c, dt)
      return
    }
    const priority = c.service && !c.returning
    const siren =
      !c.service &&
      rescue.some(
        (a) => a !== c && Math.abs(a.position.x - c.position.x) + Math.abs(a.position.z - c.position.z) < 11,
      )
    const desiredShift = priority ? -lane : siren ? 0.66 : !b && c.goal - c.u < 3 ? 0.48 : 0
    c.shift += (desiredShift - c.shift) * Math.min(dt * 4, 1)
    // If the next block has filled up, look for a bypass while still at the light.
    // Transit stays on its published route.
    if (
      b &&
      c.stalled > 13 &&
      !c.committed &&
      e.cars[0] === c &&
      c.kind !== 'bus' &&
      !priority &&
      b.cars.some((a) => a.u - a.half < 5.7)
    ) {
      const alt = e.to.outs.find((r) => r !== e.reverse && r !== b && !r.cars.some((a) => a.u < 11))
      if (alt) {
        const end = c.path[c.path.length - 1]
        if (c.path.length === 1 && !c.service) {
          c.path = [alt]
          c.goal = 7
        } else {
          c.edge = alt
          this.route(c, end, c.goal, c.target)
          c.edge = e
          c.path.unshift(alt)
        }
        c.stalled = 0
        return
      }
    }
    let gap = b ? 100 : c.goal - c.u
    if (!priority) {
      const leader = e.cars[e.cars.indexOf(c) - 1]
      if (leader && (!leader.service || leader.returning))
        gap = Math.min(gap, leader.u - c.u - c.half - leader.half - 0.57)
    }
    if (b && !c.committed) {
      const stop = e.len - c.u - 5.12 - c.half
      if (stop < 6.1) {
        if (gap < stop + 0.15 || !this.clear(c, e, b, peds)) gap = Math.min(gap, stop)
        else if (stop < c.v * dt + 0.18) {
          c.committed = true
          e.to.locks.push(c)
        }
      }
    }
    const turning = b && e.axis !== b.axis && e.len - c.u < 6
    const top = c.top * (1 - s.rain * 0.23) * (turning ? 0.71 : 1) * (siren ? 0.62 : 1)
    const speed = Math.min(top, Math.sqrt(9 * Math.max(0, gap)))
    c.braking = speed < c.v - 0.08 || c.v < 0.25
    c.v = clamp(speed, Math.max(0, c.v - 7 * dt), c.v + (priority ? 6 : 3.35) * dt)
    const advance = Math.min(c.v * dt, Math.max(gap, 0))
    if (advance < c.v * dt - 0.001) c.v = advance / dt
    c.stalled = c.v < 0.1 ? c.stalled + dt : 0
    c.u += advance
    if (!b) return
    const turnLength = e.axis === b.axis ? 6 : e.dx * b.dz - e.dz * b.dx > 0 ? 2.6 : 7.2
    const end = e.len - corner + turnLength
    if (c.u >= end) {
      c.u = corner + c.u - end
      e.cars.splice(e.cars.indexOf(c), 1)
      c.edge = b
      c.path.shift()
      b.cars.push(c)
      const index = e.to.locks.indexOf(c)
      if (index >= 0) e.to.locks.splice(index, 1)
      c.committed = false
    }
  }
  // Intersections have quadratic turning arcs tangent to the adjoining lanes.
  private locate(c: Auto) {
    const e = c.edge,
      b = c.path[0],
      u = c.u
    let x = e.dx,
      z = e.dz
    const w = lane + c.shift
    if (!b || u < e.len - corner) {
      c.position.set(e.from.x + x * u - z * w, 0.67, e.from.z + z * u + x * w)
    } else {
      const cross = x * b.dz - z * b.dx
      const t = clamp((u - e.len + corner) / (cross === 0 ? 6 : cross > 0 ? 2.6 : 7.2))
      const from = onLane(e, e.len - corner, w),
        to = onLane(b, corner, w)
      const cx = from.x + x * (corner - cross * w),
        cz = from.z + z * (corner - cross * w)
      const p = 1 - t
      c.position.set(
        p * p * from.x + 2 * p * t * cx + t * t * to.x,
        0.67,
        p * p * from.z + 2 * p * t * cz + t * t * to.z,
      )
      x = x * p + b.dx * t
      z = z * p + b.dz * t
    }
    c.yaw = -Math.atan2(z, x) + (c === this.wreck ? 0.38 : 0)
  }
  update(s: State, peds: Point[]) {
    this.outage = s.outage
    this.clock = s.t
    this.hour = s.hour
    if (!s.crash && this.wreck) {
      this.wreck = null
      this.crashHelp = false
    }
    if (!s.fire) this.fireHelp = false
    const rescue: Auto[] = []
    for (const c of this.vehicles)
      if (c.service && c.visible && !c.returning) {
        if (c.kind === 'engine' ? s.fire : s.crash) rescue.push(c)
        else if (!c.committed) {
          c.returning = true
          this.address(c, c.home)
        }
      }
    const peak = (h: number) => Math.exp(-((s.hour - h) ** 2) / 2)
    this.desired = Math.round(
      43 + 68 * clamp((s.hour - 5) / 2) * clamp((24 - s.hour) / 3) + 59 * (peak(8.3) + peak(17.5)),
    )
    if (this.activeCount < this.desired && s.dt > 0 && this.random() < s.dt * 3) {
      const c = this.pick(this.vehicles.filter((a) => !a.visible && !a.service))
      if (c) {
        this.deploy(c)
        this.destination(c)
      }
    }
    for (let remaining = s.dt; remaining > 0; remaining -= 0.095) {
      const dt = Math.min(0.095, remaining)
      this.sort()
      for (const c of this.vehicles) if (c.visible) this.move(c, s, peds, dt, rescue)
    }
    let waiting = 0
    for (const c of this.vehicles)
      if (c.visible) {
        this.locate(c)
        if (c.v < 1.5 && c.stopTime === 0) waiting++
      }
    this.congestion = clamp((waiting + 0.1 * this.activeCount) / 165)
    this.render(s)
  }
  private frame = new T.Matrix4()
  private offset = new T.Matrix4()
  private color = new T.Color()
  private render(s: State) {
    const { frame, offset, color, lights, pools, shadows } = this
    for (const { details, shell } of this.fleet.values()) details.count = shell.count = 0
    lights.count = pools.count = shadows.count = 0
    function part(
      mesh: T.InstancedMesh,
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      dz: number,
      tint?: T.Color,
    ) {
      offset.makeScale(dx, dy, dz).setPosition(x, y, z).premultiply(frame)
      if (tint) mesh.setColorAt(mesh.count, tint)
      mesh.setMatrixAt(mesh.count++, offset)
    }
    const darkness = clamp(s.night * 2 + s.rain * 0.55)
    for (const c of this.vehicles) {
      if (!c.visible) continue
      const { details, shell, w, l, roof } = this.fleet.get(c.kind)!
      frame.makeRotationY(c.yaw).setPosition(c.position.x, 0.106, c.position.z)
      shell.setColorAt(shell.count, c.color)
      details.setMatrixAt(details.count++, frame)
      shell.setMatrixAt(shell.count++, frame)
      part(shadows, 0, 0.015, 0, l * 1.55, 1, w * 1.8)
      for (const side of [-1, 1]) {
        part(
          lights,
          l / 2,
          0.669,
          side * w * 0.337,
          0.045,
          0.16,
          0.287,
          color.set('#fff8d1').multiplyScalar(0.86 + darkness),
        )
        part(
          lights,
          -l / 2,
          0.644,
          side * w * 0.347,
          0.046,
          0.19,
          0.26,
          color.set('#ff3627').multiplyScalar(c.braking || c === this.wreck ? 1.74 : 0.57 + 0.32 * darkness),
        )
      }
      if (darkness > 0.03) {
        part(pools, l / 2 + 1.3, 0.026, 0, 5.9, 1, 2.85, color.set('#ffdb83').multiplyScalar(0.32 * darkness))
        if (c.braking)
          part(pools, -l / 2, 0.026, 0, 1.9, 1, 2.5, color.set('#ff2b12').multiplyScalar(0.37 * darkness))
      }
      if (c.service || c.kind === 'police') {
        const flashing = c.service ? !c.returning : s.crash && dist(s.crash, c.position) < 25
        const pulse = Math.sin(s.t * 19)
        for (const side of [-1, 1]) {
          const bright = flashing && pulse * side > 0
          const tint = color.set(side === 1 ? '#ff2825' : '#288aff').multiplyScalar(bright ? 2.1 : 0.59)
          part(lights, c.service ? l / 2 - 0.59 : 0, roof + 0.22, side * 0.28, 0.36, 0.19, 0.49, tint)
          if (bright) part(pools, 0.6, 0.037, side * 1.54, 5, 1, 4.8, tint.multiplyScalar(0.57))
        }
      }
    }
    const refresh = (m: T.InstancedMesh) => {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    refresh(shadows)
    refresh(pools)
    refresh(lights)
    for (const { details, shell } of this.fleet.values()) {
      refresh(details)
      refresh(shell)
    }
  }
}
