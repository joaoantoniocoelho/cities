import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  XS,
  ZS,
  BRIDGES,
  clamp,
  random,
  type BusStop,
  type Point,
  type Place,
  type State,
  type Signal,
  type Inspect,
} from './world'

type Axis = 'x' | 'z'
type Crossing = Point & { axis: Axis }
type Step = Point & { cross?: Crossing }
type Address = { door: Point; curb: Point; ends: [number, number] }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const offset = 4.1
const inf = 1e6

// Four pavement corners per intersection. Separate crossings from uninterrupted
// sidewalk edges, including the riverwalk at streets that end at the water.
class Footpaths {
  corners: Point[] = []
  sides: [number, number][] = []
  crossings = new Map<number, Crossing>()
  n = XS.length * ZS.length * 4
  dist = new Float32Array(this.n * this.n).fill(inf)
  next = new Int16Array(this.n * this.n).fill(-1)

  constructor() {
    const w = XS.length * 2
    for (let i = 0; i < this.n; i++) {
      const col = i % w,
        row = Math.floor(i / w)
      const x = XS[col >> 1],
        z = ZS[row >> 1]
      this.corners.push({ x: x + (col % 2 ? 1 : -1) * offset, z: z + (row % 2 ? 1 : -1) * offset })
      this.dist[i * this.n + i] = 0
    }
    const link = (a: number, b: number, cross?: Crossing) => {
      const d = distance(this.corners[a], this.corners[b]) + (cross ? 5 : 0)
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        this.dist[from * this.n + to] = d
        this.next[from * this.n + to] = to
        if (cross) this.crossings.set(from * this.n + to, cross)
      }
    }
    for (let i = 0; i < this.n; i++) {
      const col = i % w,
        row = Math.floor(i / w)
      const x = XS[col >> 1],
        z = ZS[row >> 1]
      const river = (z === ZS[2] && row % 2 === 1) || (z === ZS[3] && row % 2 === 0)
      if (col < w - 1) {
        if (col % 2) {
          link(i, i + 1)
          this.sides.push([i, i + 1])
        } else {
          const leg = row > 0 && row < 2 * ZS.length - 1 && (!river || BRIDGES.includes(x))
          link(i, i + 1, leg ? { x, z, axis: 'x' } : undefined)
        }
      }
      if (i + w < this.n) {
        if (row % 2) {
          if (!river || BRIDGES.includes(x)) {
            link(i, i + w)
            this.sides.push([i, i + w])
          }
        } else link(i, i + w, col > 0 && col < w - 1 ? { x, z, axis: 'z' } : undefined)
      }
    }
    // Small, fixed graph. Cache routes once instead of pathfinding every trip.
    const { n, dist, next } = this
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++) {
        const via = dist[i * n + k]
        if (via >= inf) continue
        for (let j = 0; j < n; j++) {
          const d = via + dist[k * n + j]
          if (d < dist[i * n + j]) {
            dist[i * n + j] = d
            next[i * n + j] = next[i * n + k]
          }
        }
      }
  }

  address(p: Point, w = 0, d = 0): Address {
    let best = inf,
      addr!: Address
    for (const ends of this.sides) {
      const a = this.corners[ends[0]],
        b = this.corners[ends[1]]
      const curb = { x: clamp(p.x, a.x, b.x), z: clamp(p.z, a.z, b.z) }
      const door = { x: clamp(curb.x, p.x - w / 2, p.x + w / 2), z: clamp(curb.z, p.z - d / 2, p.z + d / 2) }
      const cost = distance(door, curb) + 0.02 * distance(curb, p) + (curb.z > p.z ? 0 : 0.12)
      if (cost < best) {
        addr = { door, curb, ends }
        best = cost
      }
    }
    return addr
  }

  route(from: Address, to: Address, shift: number): Step[] {
    const steps: Step[] = []
    const push = (p: Point, cross?: Crossing) => steps.push({ x: p.x + shift, z: p.z + shift, cross })
    push(from.curb)
    if (from.ends[0] !== to.ends[0] || from.ends[1] !== to.ends[1]) {
      let best = inf,
        start = 0,
        finish = 0
      for (const a of from.ends)
        for (const b of to.ends) {
          const cost =
            distance(from.curb, this.corners[a]) + this.dist[a * this.n + b] + distance(to.curb, this.corners[b])
          if (cost < best) {
            start = a
            finish = b
            best = cost
          }
        }
      push(this.corners[start])
      while (start !== finish) {
        const next = this.next[start * this.n + finish]
        if (next < 0) break
        push(this.corners[next], this.crossings.get(start * this.n + next))
        start = next
      }
    }
    push(to.curb)
    steps.push(to.door)
    return steps
  }
}

const first =
  'Ari Bea Cora Dev Emile Fern Gus Hana Ilya Jules Kai Lia Mae Nico Otis Pax Quin Remy Sol Thea Uma Vera Will Xavi Yara Zoe Alva Beau Cleo Davi Eve Finn Gwen Hugo Iris Jun Ken Lee Mara Noa Orla Pia Rae Sam Tom Val Wren Yuri'.split(
    ' ',
  )
const last =
  'Aoki Brooks Chen Diaz Ellis Fields Green Hill Ito Jones Khan Lowe Mora Novak Olsen Park Quill Reed Sato Tran Vale Wu Young Zhou Alba Bell Costa Day Fox Grey Hale Lin Moon Ortiz Ray Sun'.split(
    ' ',
  )
const shirts = [
  0xff5140, 0xffad2f, 0x137686, 0x1c8ff1, 0xe54a87, 0xfaf8ec, 0x59439d, 0xff7837, 0x50ceb8, 0x283957, 0x95be33,
  0xe52733,
]
const skins = [0xffc089, 0xffdeb5, 0xbd704a, 0xf3a965, 0x8a4e38, 0xf2b995]
const hair = [0x372744, 0x38282c, 0x834327, 0x1a2633, 0xc56d28, 0xffc755, 0x754431, 0x4d3737]
const trousers = [0x19223d, 0x354866, 0x28446d, 0x493352, 0x8b4b34]
const jobs: Record<string, string[]> = {
  hospital: ['Nurse', 'Doctor', 'Paramedic'],
  police: ['Officer', 'Detective'],
  'fire station': ['Firefighter'],
  industrial: ['Machinist', 'Engineer', 'Technician'],
  commercial: ['Barista', 'Shopkeeper', 'Baker', 'Chef'],
  office: ['Designer', 'Architect', 'Accountant', 'Planner'],
}
type Stop = BusStop & { addr: Address }
type Mode = 'indoors' | 'walking' | 'waiting' | 'riding' | 'park'
type Person = {
  pos: T.Vector3
  mode: Mode
  home: Place
  work: Place
  park: Place
  shop: Place
  target: Place
  job: string
  start: number
  shift: number
  errand: number
  sociable: boolean
  busUser: boolean
  speed: number
  lane: number
  size: number
  phase: number
  heading: number
  stride: number
  clothes: number
  pants: number
  hair: number
  skin: number
  pack: number
  hat: boolean
  umbrella: number
  way: Step[]
  index: number
  crossing: boolean
  depart?: Stop
  arrive?: Stop
  vehicle?: T.Vector3
  wait: number
  reaction: number
  alert: Point | null
  activity: string
  umbrellaAt: number
}

// Merge each part once in model space. Shoes, sleeves, heads and hats then
// animate with a handful of instance batches shared by the whole population.
function pieces(...parts: [T.BufferGeometry, number, number, number, number?][]) {
  return mergeGeometries(
    parts.map(([geo, x, y, z, tint = 0xffffff]) => {
      geo.translate(x, y, z)
      const rgb = new T.Color(tint)
      const colors = new Float32Array(geo.getAttribute('position').count * 3)
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
      geo.setAttribute('color', new T.BufferAttribute(colors, 3))
      return geo
    }),
  )
}
const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d)
const cyl = (r: number, r2: number, h: number) => new T.CylinderGeometry(r, r2, h, 8)
const matrix = new T.Matrix4()
const color = new T.Color()
const population = 492
class PeopleModels {
  batches: T.InstancedMesh[] = []
  material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  torso = this.batch(pieces([box(0.36, 0.42, 0.26), 0, 0.56, 0], [box(0.5, 0.27, 0.21), 0, 0.59, 0, 0xf5f5f5]))
  legs = this.batch(
    pieces([box(0.135, 0.33, 0.16), 0, 0.195, 0], [box(0.146, 0.09, 0.227), 0, 0.045, 0.028, 0x828282]),
    2,
  )
  face = this.batch(
    pieces(
      [cyl(0.207, 0.19, 0.32), 0, 0.915, 0],
      [box(0.043, 0.055, 0.02), 0.076, 0.91, 0.176, 0x322933],
      [box(0.043, 0.055, 0.02), -0.076, 0.91, 0.176, 0x322933],
    ),
  )
  hair = this.batch(pieces([cyl(0.19, 0.221, 0.135), 0, 1.069, 0], [box(0.315, 0.16, 0.132), 0, 0.979, -0.126]))
  cap = this.batch(pieces([cyl(0.17, 0.236, 0.15), 0, 1.13, 0], [box(0.35, 0.038, 0.22), 0, 1.06, 0.19]))
  bag = this.batch(
    pieces([box(0.295, 0.29, 0.14), 0, 0.554, -0.168], [box(0.22, 0.125, 0.055), 0, 0.516, -0.256, 0xcccccc]),
  )
  canopy = this.batch(
    pieces(
      [cyl(0.185, 0.615, 0.209), 0, 1.395, 0],
      [cyl(0.037, 0.037, 0.405), 0, 1.198, 0.185, 0x676767],
      [cyl(0.05, 0.05, 0.06), 0, 1.52, 0, 0x777777],
    ),
  )
  shadow = this.batch(
    new T.CircleGeometry(0.33, 8).rotateX(-Math.PI / 2),
    1,
    new T.MeshBasicMaterial({ color: 0x3e2a49, transparent: true, opacity: 0.22, depthWrite: false }),
  )
  constructor(scene: T.Scene) {
    for (const mesh of this.batches) scene.add(mesh)
  }
  batch(geometry: T.BufferGeometry, mult = 1, mat: T.Material = this.material) {
    const mesh = new T.InstancedMesh(geometry, mat, population * mult)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow = true
    mesh.castShadow = mat === this.material
    this.batches.push(mesh)
    return mesh
  }
  draw(p: Person, s: State) {
    const dance = p.mode === 'park' && s.party && distance(p.pos, s.party) < 7
    const swinging = Math.sin(p.phase) * p.stride
    const rise = dance ? 0.18 * Math.abs(Math.sin(5 * s.t + p.phase)) : 0.046 * Math.abs(swinging)
    const c = Math.cos(p.heading) * p.size,
      sn = Math.sin(p.heading) * p.size
    const { x, z, y } = p.pos,
      floor = y - 0.66
    const part = (mesh: T.InstancedMesh, tint: number, dx = 0, dy = rise, dz = 0) => {
      matrix.set(
        c,
        0,
        sn,
        x + dx * c + dz * sn,
        0,
        p.size,
        0,
        floor + dy,
        -sn,
        0,
        c,
        z - dx * sn + dz * c,
        0,
        0,
        0,
        1,
      )
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.setColorAt(mesh.count++, color.setHex(tint))
    }
    part(this.shadow, 0xffffff, 0, 0.018)
    part(this.torso, p.clothes)
    part(this.face, p.skin)
    part(this.hair, p.hair)
    if (p.hat) part(this.cap, p.umbrella)
    if (p.pack) part(this.bag, p.pack)
    for (let i = -1; i <= 1; i += 2)
      part(
        this.legs,
        p.pants,
        i * 0.091,
        Math.max(0, i * Math.cos(p.phase) * p.stride * 0.093) + rise * 0.65,
        i * swinging * 0.131,
      )
    if (s.rain > p.umbrellaAt) part(this.canopy, p.umbrella)
  }
  upload() {
    for (const mesh of this.batches)
      if (mesh.count) {
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) {
          mesh.instanceColor.clearUpdateRanges()
          mesh.instanceColor.addUpdateRange(0, mesh.count * 3)
          mesh.instanceColor.needsUpdate = true
        }
      }
  }
}

export class Citizens {
  readonly population = population
  readonly inspectables: Inspect[] = []
  readonly crossing: Point[] = []
  private models: PeopleModels
  private paths = new Footpaths()
  private addresses = new Map<Place, Address>()
  private people: Person[] = []
  private stops: Stop[]
  private parks: Place[]
  private rand = random(38471)
  private initialized = false
  private festival?: Place
  private fire?: Place | null
  private crash?: Point | null

  constructor(
    scene: T.Scene,
    places: Place[],
    stops: BusStop[],
    private signal: Signal,
    private busAt: (id: number) => boolean,
    private busPosition?: (id: number) => T.Vector3 | undefined,
  ) {
    this.models = new PeopleModels(scene)
    for (const p of places)
      this.addresses.set(p, this.paths.address(p, p.kind === 'park' ? 0 : p.w, p.kind === 'park' ? 0 : p.d))
    this.stops = stops.map((stop) => ({ ...stop, addr: this.paths.address(stop) }))
    const subset = (re: RegExp) => {
      const matches = places.filter((p) => re.test(p.kind))
      return matches.length ? matches : places
    }
    const homes = subset(/residen|home|apartment|house|cottage/i)
    const workplaces = subset(/office|commercial|shop|industr|hospital|station|police|school|hotel/i)
    const shops = subset(/commercial|shop|market|cafe/i)
    this.parks = subset(/park|garden|playground/i)
    const r = this.rand,
      pick = <A>(arr: A[]) => arr[Math.floor(r() * arr.length)]
    for (let i = 0; i < this.population; i++) {
      const home = pick(homes),
        work = pick(workplaces)
      const door = this.addresses.get(home)!.door
      const p: Person = {
        home,
        work,
        target: home,
        shop: pick(shops),
        park: pick(this.parks),
        job: pick(jobs[work.kind] || jobs.office),
        pos: new T.Vector3(door.x, 0.8, door.z),
        mode: 'indoors',
        activity: 'At home',
        start: 5.4 + r() * 4.5 + (i % 7 === 0 ? 10 : 0),
        shift: 6 + r() * 3,
        errand: 11 + r() * 10,
        sociable: r() < 0.28,
        busUser: r() < 0.25,
        speed: 1.73 + r() * 0.66,
        lane: r() * 0.72 - 0.36,
        size: 0.84 + r() * 0.3,
        phase: r() * 6.28,
        heading: r() * 6.28,
        stride: 0,
        clothes: pick(shirts),
        pants: pick(trousers),
        hair: pick(hair),
        skin: pick(skins),
        pack: r() < 0.37 ? pick(shirts) : 0,
        hat: r() < 0.18,
        umbrella: pick(shirts),
        umbrellaAt: 0.03 + r() * 0.59,
        way: [],
        index: 0,
        crossing: false,
        wait: r() * 12,
        reaction: 0,
        alert: null,
      }
      this.people.push(p)
      this.inspectables.push({
        name: first[i % first.length] + ' ' + last[(Math.floor(i / first.length) + i * 13) % last.length],
        kind: 'Citizen',
        position: p.pos,
        active: () => p.mode !== 'indoors' && p.mode !== 'riding',
        info: () => [
          ['Occupation', p.job],
          ['Activity', p.activity],
          ['Destination', p.target.name],
          ['Home', p.home.name],
        ],
      })
    }
  }

  private goal(p: Person, s: State) {
    const elapsed = (s.hour - p.start + 24) % 24
    if (this.festival && p.sociable && distance(p.pos, this.festival) < 62) return this.festival
    if (s.hour >= p.errand && s.hour < p.errand + 1.5) return p.sociable && s.rain < 0.25 ? p.park : p.shop
    if (elapsed < p.shift) return p.work
    return p.home
  }
  private nearestStop(pt: Point) {
    let best: Stop | undefined,
      cost = inf
    for (const stop of this.stops) {
      const d = distance(pt, stop)
      if (d < cost) {
        best = stop
        cost = d
      }
    }
    return best
  }
  private walk(p: Person, from: Address, to: Address) {
    p.mode = 'walking'
    p.index = 0
    p.way = this.paths.route(from, to, p.lane)
    p.activity = p.depart
      ? 'To the bus stop'
      : p.target === this.festival
        ? 'To the festival'
        : p.target === p.work
          ? 'Walking to work'
          : p.target === p.home
            ? 'Going home'
            : p.target === p.shop
              ? 'Running errands'
              : 'To the park'
  }
  private leave(p: Person, from: Address, target: Place, s: State) {
    const to = this.addresses.get(target)!
    p.target = target
    p.depart = p.arrive = undefined
    if ((p.busUser || s.rain > 0.5) && distance(from.curb, to.curb) > 36) {
      const a = this.nearestStop(from.curb),
        b = this.nearestStop(to.curb)
      if (a && b && a.id !== b.id && (b.id - a.id + this.stops.length) % this.stops.length <= 4) {
        p.depart = a
        p.arrive = b
        const along = this.rand() * 3.5 - 1.75
        const door =
          a.axis === 'x' ? { x: a.x + along, z: a.z - 0.45 * a.dir } : { x: a.x + 0.45 * a.dir, z: a.z + along }
        this.walk(p, from, { ...a.addr, door })
        return
      }
    }
    this.walk(p, from, to)
    if (target.kind === 'park') {
      const a = this.rand() * Math.PI * 2,
        r = 1.3 + this.rand() * 3.4
      p.way[p.way.length - 1] = { x: target.x + r * Math.cos(a), z: target.z + r * Math.sin(a) }
    }
  }

  private arrive(p: Person, s: State) {
    if (p.depart) {
      p.mode = 'waiting'
      p.wait = 31
      p.activity = 'Waiting for a bus'
      p.heading = p.depart.axis === 'x' ? (p.depart.dir === 1 ? Math.PI : 0) : (p.depart.dir * Math.PI) / 2
    } else if (p.target.kind === 'park') {
      p.mode = 'park'
      p.wait = 9 + this.rand() * 23
      p.heading = Math.atan2(p.target.x - p.pos.x, p.target.z - p.pos.z)
      p.activity = p.target === this.festival ? 'At the festival' : 'Relaxing in the park'
    } else {
      p.mode = 'indoors'
      p.wait = 8 + this.rand() * 17
      p.activity =
        p.target === p.work
          ? 'At work'
          : p.target === p.home
            ? s.night > 0.8
              ? 'Sleeping'
              : 'At home'
            : 'Shopping'
    }
  }

  private move(p: Person, s: State) {
    const dt = s.dt,
      wp = p.way[p.index],
      light = wp.cross
    if (light && !p.crossing) {
      if (this.signal(light.x, light.z) !== light.axis) {
        p.activity = 'At a crossing'
        p.stride = 0
        return
      }
      p.crossing = true
      p.activity = 'Crossing the street'
    }
    if (!light && p.reaction > 0 && p.alert) {
      p.reaction -= dt
      p.heading = Math.atan2(p.alert.x - p.pos.x, p.alert.z - p.pos.z)
      p.activity = 'Watching the scene'
      p.stride = 0
      return
    }
    const dx = wp.x - p.pos.x,
      dz = wp.z - p.pos.z,
      length = Math.hypot(dx, dz)
    if (length > 0.001) {
      const angle = Math.atan2(dx, dz) - p.heading
      p.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 13)
      const advance = Math.min(length, dt * p.speed * (1 + 0.27 * s.rain) * (light ? 1.16 : 1))
      p.phase += advance * 5.5
      p.stride = 1
      p.pos.x += (dx / length) * advance
      p.pos.z += (dz / length) * advance
      p.pos.y = light ? 0.78 : 0.8
      if (advance < length) {
        if (light) this.crossing.push(p.pos)
        return
      }
    }
    p.crossing = false
    if (++p.index >= p.way.length) {
      p.stride = 0
      this.arrive(p, s)
    } else if (light || p.activity === 'Watching the scene')
      p.activity = p.depart ? 'To the bus stop' : p.target === p.home ? 'Going home' : 'Walking'
  }

  private commute(p: Person, s: State) {
    const dt = s.dt
    if (p.mode === 'walking') {
      this.move(p, s)
    } else if (p.mode === 'waiting') {
      const id = p.depart!.id
      if (this.busAt(id)) {
        p.vehicle = this.busPosition?.(id)
        p.mode = 'riding'
        p.activity = 'On the bus'
        p.depart = undefined
        p.wait = 135
      } else if ((p.wait -= dt) <= 0) {
        p.depart = undefined
        this.walk(p, this.paths.address(p.pos), this.addresses.get(p.target)!)
      }
    } else if (p.mode === 'riding') {
      const stop = p.arrive!
      if (p.vehicle) p.pos.copy(p.vehicle)
      const disembark = this.busAt(stop.id) && (!p.vehicle || this.busPosition?.(stop.id) === p.vehicle)
      if (disembark || (p.wait -= dt) <= 0) {
        p.pos.set(stop.x, 0.8, stop.z)
        p.vehicle = undefined
        this.walk(p, stop.addr, this.addresses.get(p.target)!)
      }
    } else {
      const evacuate = s.fire === p.target
      const wet = p.mode === 'park' && s.rain > 0.45
      if (p.target === p.home && p.mode === 'indoors') p.activity = s.night > 0.8 ? 'Sleeping' : 'At home'
      if (!evacuate && !wet && (p.wait -= dt) > 0) return
      let goal = this.goal(p, s)
      if (goal === s.fire) goal = p.home === s.fire ? p.park : p.home
      if (goal === p.target) {
        // Short lunchtime or shopping trips between longer shifts.
        if (goal !== this.festival && s.hour > 8 && s.hour < 20 && this.rand() < 0.21)
          goal = s.rain > 0.2 || this.rand() < 0.47 ? p.shop : p.park
        if (goal === p.target || goal === s.fire) {
          p.wait = 6 + this.rand() * 13
          return
        }
      }
      this.leave(p, this.addresses.get(p.target)!, goal, s)
      if (evacuate) p.activity = 'Evacuating'
    }
  }

  update(s: State) {
    this.crossing.length = 0
    for (const mesh of this.models.batches) mesh.count = 0
    const partyStarts = !!s.party && !this.festival
    if (partyStarts)
      this.festival = this.parks.reduce((a, b) => (distance(a, s.party!) < distance(b, s.party!) ? a : b))
    if (!s.party) this.festival = undefined
    const alert = s.fire && s.fire !== this.fire ? s.fire : s.crash && s.crash !== this.crash ? s.crash : null
    this.fire = s.fire
    this.crash = s.crash
    for (const p of this.people) {
      if (!this.initialized) {
        const goal = this.goal(p, s)
        if (this.rand() < 0.45 - 0.31 * s.night) {
          const [a, b] = this.paths.sides[Math.floor(this.rand() * this.paths.sides.length)]
          const q = this.paths.corners[a],
            r = this.paths.corners[b],
            t = this.rand()
          p.pos.set(q.x + (r.x - q.x) * t, 0.8, q.z + (r.z - q.z) * t)
          this.leave(p, this.paths.address(p.pos), goal, s)
        } else {
          p.target = goal
          const door = this.addresses.get(goal)!.door
          p.pos.set(door.x, 0.8, door.z)
          this.arrive(p, s)
        }
      }
      if (partyStarts && p.sociable && p.mode === 'indoors') p.wait = Math.min(p.wait, this.rand() * 5)
      if (alert && p.mode === 'walking' && distance(p.pos, alert) < 12) {
        p.alert = alert
        p.reaction = 1 + this.rand() * 2
      }
      this.commute(p, s)
      if (p.mode !== 'indoors' && p.mode !== 'riding') this.models.draw(p, s)
    }
    this.initialized = true
    this.models.upload()
  }
}
