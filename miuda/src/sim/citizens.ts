import * as THREE from 'three';
import { clamp, dampAngle, Rng, TAU } from '../core/math';
import type { Building, CityData, ParkingSpot } from '../city/data';
import { Builder } from '../render/builder';
import { cityMaterial, G } from '../render/materials';
import type { BusStop, Buses } from './buses';
import { crossings, signal, type Crossing } from './network';
import type { Traffic, Vehicle } from './traffic';
import { footHeight, Walkways, type WayPoint } from './walkways';

export type Pose = 0 | 1 | 2 | 3; // walk, idle, cheer, sit
export type CState = 'inside' | 'walk' | 'linger' | 'waitBus' | 'onBus' | 'toCar' | 'driving';
type Role = 'worker' | 'student' | 'retired' | 'freelancer' | 'nightShift';
interface Place { x: number; z: number; building: Building | null; r: number; pose: Pose; label: string; stay: number; bench?: { taken: boolean; rot: number; x: number; z: number } }

export interface Citizen {
  id: number; name: string; age: number; role: Role; job: string; kid: boolean;
  home: Building; work: Building | null; car: Vehicle | null;
  wake: number; start: number; end: number; bed: number;
  state: CState; at: Building | null; place: Place | null; until: number;
  x: number; y: number; z: number; h: number; ph: number; speed: number; v: number;
  path: WayPoint[]; pi: number; waiting: Crossing | null; crossing: Crossing | null; stuck: number;
  legs: { stopA: BusStop; stopB: BusStop } | null; bus: Vehicle | null; pose: Pose;
  thought: string; umbrella: number; hasUmbrella: boolean; selected: boolean; alarm: number; off: [number, number];
  shirt: THREE.Color; pants: THREE.Color; skin: THREE.Color; hair: THREE.Color; dog: boolean;
}

const FIRST = 'Ana Bento Clara Davi Elisa Felipe Gabi Hugo Iris João Kira Lucas Maya Nina Otto Pedro Rosa Sami Tânia Uma Vera Will Yara Zeca Alba Bruno Cora Diego Emi Flora Gil Heitor Isa Jonas Lia Mateus Noah Olga Pilar Rui Sofia Theo Violeta Ivo Marta Nilo Aya Enzo Luna Tom'.split(' ');
const LAST = 'Prado Lima Costa Moura Reis Duarte Nunes Vidal Rocha Serra Campos Teles Braga Amaral Pires Leal Falcão Neves Brito Luz Ramos Castro Matos Paiva Barros Freitas Sousa Alves Porto Melo'.split(' ');
const SKIN = [0xf6d2b0, 0xe9b98f, 0xd39b6c, 0xb67a4c, 0x8b5a38, 0x6a4229], HAIR = [0x2b2024, 0x4a2f24, 0x7a4a2a, 0xc98f4a, 0xe3c07a, 0x9a9aa2, 0xb5482f, 0x23273a];
const SHIRT = [0xe8604c, 0xf2b84b, 0x3d9b8f, 0x4f8fc4, 0xf47fa8, 0xffffff, 0x8f7bd0, 0x7fc46a, 0xf0884a, 0xfaf0dc, 0x2f4a78, 0xd9455f], PANTS = [0x33405c, 0x4a4a58, 0x6a5a4c, 0x2b2e3a, 0x7a8aa0, 0xb8a68c];
const BROLLY = [0xe8604c, 0xf2b84b, 0x3d9b8f, 0x4f8fc4, 0xf47fa8, 0x8f7bd0, 0xffffff, 0x2f3a58];
const JOBS: Record<string, string[]> = { tower: ['Analyst', 'Designer', 'Accountant', 'Engineer', 'Editor'], office: ['Clerk', 'Lawyer', 'Architect', 'Producer'], factory: ['Machinist', 'Welder', 'Foreman'], warehouse: ['Packer', 'Dispatcher'], hospital: ['Nurse', 'Doctor', 'Surgeon'], police: ['Officer'], fire: ['Firefighter'], cityhall: ['Clerk', 'Councillor'], school: ['Teacher'], mall: ['Shopkeeper', 'Cashier'], shop: ['Barista', 'Baker', 'Shopkeeper', 'Florist'], cinema: ['Projectionist'], power: ['Technician'], station: ['Conductor'], church: ['Bell-ringer'] };
const MAX = 720;

const personGeometry = (): THREE.BufferGeometry => {
  const b = new Builder(), parts: { from: number; to: number; part: number; limb: [number, number] }[] = []; const mark = (part: number, limb: [number, number], f: () => void): void => { const a = b.triangles; f(); parts.push({ from: a, to: b.triangles, part, limb }); };
  for (const s of [-1, 1]) { mark(2, [s, 0.86], () => b.box(s * 0.15, 0.12, 0, 0.24, 0.76, 0.27, 0xffffff)); mark(4, [s, 0.86], () => b.box(s * 0.15, 0, 0.05, 0.25, 0.14, 0.38, 0x3a3138)); }
  mark(1, [0, 0], () => b.cyl(0, 0.8, 0, 0.36, 0.27, 0.78, 7, 0xffffff)); for (const s of [-1, 1]) { mark(1, [-s, 1.48], () => b.box(s * 0.4, 0.98, 0, 0.17, 0.54, 0.2, 0xffffff)); mark(0, [-s, 1.48], () => b.box(s * 0.4, 0.8, 0, 0.16, 0.19, 0.18, 0xffffff)); }
  const r = new Rng(3); mark(0, [0, 0], () => b.blob(0, 1.92, 0, 0.36, 0.38, 0.35, 0xffffff, r, 1, 0, 0.95)); mark(3, [0, 0], () => { b.blob(0, 2.05, -0.06, 0.4, 0.32, 0.38, 0xffffff, r, 1, 0.03, 0.9); });
  const g = b.build(), n = g.getAttribute('position').count, idx = g.index!, part = new Float32Array(n), limb = new Float32Array(n * 2);
  for (const q of parts) for (let t = q.from; t < q.to; t++) for (let k = 0; k < 3; k++) { const v = idx.getX(t * 3 + k); part[v] = q.part; limb[v * 2] = q.limb[0]; limb[v * 2 + 1] = q.limb[1]; }
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); g.setAttribute('aLimb', new THREE.BufferAttribute(limb, 2)); g.deleteAttribute('aFx'); return g;
};

/** Everyone who lives here: homes, jobs, errands, moods and umbrellas. */
export class Citizens {
  readonly list: Citizen[] = [];
  readonly group = new THREE.Group();
  readonly walk: Walkways;
  outside = 0;
  /** Set by the event system: a magnet people walk to. */
  magnet: { x: number; z: number; r: number; pose: Pose; label: string; until: number; pull: number } | null = null;
  /** Things worth stopping to look at (fires, crashes). */
  spectacles: { x: number; z: number; r: number; danger: number; label: string }[] = [];
  private rng = new Rng(777);
  private mesh: THREE.InstancedMesh; private attrs: THREE.InstancedBufferAttribute[] = [];
  private brolly: THREE.InstancedMesh; private dogs: THREE.InstancedMesh;
  private places: Place[] = []; private shops: Building[]; private free: ParkingSpot[];

  constructor(readonly data: CityData, private traffic: Traffic, private buses: Buses, count: number) {
    this.walk = new Walkways(data); buses.walk = this.walk;
    for (const h of data.hangouts) this.places.push({ x: h.x, z: h.z, building: null, r: h.r, pose: h.kind === 'play' ? 2 : 1, label: h.kind === 'play' ? 'Playing outside' : h.kind === 'lawn' ? 'Picnicking on the grass' : h.kind === 'stage' ? 'By the bandstand' : 'Enjoying the square', stay: 1 });
    for (const b of data.benches) this.places.push({ x: b.x, z: b.z, building: null, r: 0, pose: 3, label: 'Resting on a bench', stay: 1, bench: b });
    this.shops = data.buildings.filter((b) => ['shop', 'mall', 'cinema', 'church', 'cityhall'].includes(b.kind)); this.free = data.spots.filter((s) => s.use === 'public');
    this.populate(count);
    const g = personGeometry(); const mk = (n: string, size: number): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); this.attrs.push(a); return a; };
    mk('iAnim', 4); mk('iShirt', 3); mk('iPants', 3); mk('iSkin', 3); mk('iHair', 3);
    this.mesh = new THREE.InstancedMesh(g, cityMaterial({ kind: 'person', roughness: 0.9, snow: false }), MAX);
    const u = new Builder(); u.cyl(0, 2.55, 0, 0.98, 0, 0.5, 8, 0xffffff); u.cyl(0, 2.54, 0, 0.001, 0.98, 0.01, 8, 0xbbbbbb); u.box(0.05, 1.3, 0.1, 0.05, 1.7, 0.05, 0x777777); this.brolly = new THREE.InstancedMesh(u.build(), cityMaterial({ kind: 'plain' }), MAX); this.brolly.setColorAt(0, new THREE.Color());
    const d = new Builder(); d.box(0, 0.3, 0, 0.3, 0.32, 0.75, 0xffffff).box(0, 0.5, 0.45, 0.28, 0.32, 0.34, 0xffffff).box(0, 0.5, 0.66, 0.16, 0.16, 0.2, 0x3a3138).beam([0, 0.6, -0.36], [0, 0.85, -0.55], 0.1, 0xffffff); for (const x of [-0.1, 0.1]) { for (const z of [-0.26, 0.26]) d.box(x, 0, z, 0.1, 0.32, 0.1, 0xdddddd); d.box(x, 0.8, 0.4, 0.09, 0.16, 0.08, 0xbbbbbb); } this.dogs = new THREE.InstancedMesh(d.build(), cityMaterial({ kind: 'plain' }), 60); this.dogs.setColorAt(0, new THREE.Color());
    for (const m of [this.mesh, this.brolly, this.dogs]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); }
  }

  private populate(count: number): void {
    const r = this.rng, D = this.data.buildings.slice(1), homes = D.filter((b) => b.homes && b.open).flatMap((b) => Array<Building>(b.homes).fill(b)), jobs = D.filter((b) => b.jobs && b.open).flatMap((b) => Array<Building>(b.jobs).fill(b)); const school = D.find((b) => b.kind === 'school')!; const used = new Set<string>();
    for (let i = 0; i < count; i++) {
      let name = ''; do name = `${r.pick(FIRST)} ${r.pick(LAST)}`; while (used.has(name) && used.size < 1400); used.add(name);
      const u = r.next(), role: Role = u < 0.58 ? 'worker' : u < 0.74 ? 'student' : u < 0.85 ? 'retired' : u < 0.95 ? 'freelancer' : 'nightShift', kid = role === 'student'; const home = homes[(i * 7) % homes.length], work = role === 'student' ? school : role === 'worker' || role === 'nightShift' ? r.pick(jobs) : null; const start = role === 'student' ? 7.8 : role === 'nightShift' ? 21 : r.range(6.9, 9.6);
      const c: Citizen = { id: i, name, age: kid ? r.int(6, 16) : role === 'retired' ? r.int(64, 88) : r.int(19, 62), role, job: role === 'student' ? 'Pupil at Maple School' : role === 'retired' ? 'Retired' : role === 'freelancer' ? r.pick(['Painter', 'Musician', 'Photographer', 'Writer', 'Gardener']) : r.pick(JOBS[work!.kind] ?? ['Clerk']), kid, home, work, car: null, wake: r.range(5.6, 8), start, end: role === 'student' ? r.range(13.8, 15) : role === 'nightShift' ? 5 : start + r.range(7.6, 9.4), bed: r.range(21, 24.6), state: 'inside', at: home, place: null, until: 0, x: home.door.x, y: 0.22, z: home.door.z, h: 0, ph: r.next() * TAU, speed: (kid ? 2.7 : role === 'retired' ? 1.7 : 2.3) * r.range(0.9, 1.15), v: 0, path: [], pi: 0, waiting: null, crossing: null, stuck: 0, legs: null, bus: null, pose: 0, thought: '', umbrella: 0, hasUmbrella: r.chance(0.66), selected: false, alarm: 0, off: [r.range(-0.85, 0.85), r.range(-0.85, 0.85)], shirt: new THREE.Color(r.pick(SHIRT)), pants: new THREE.Color(r.pick(PANTS)), skin: new THREE.Color(r.pick(SKIN)), hair: new THREE.Color(role === 'retired' ? r.pick([0xd9d9de, 0xb8b8c0, 0xf0ece6]) : r.pick(HAIR)), dog: role !== 'student' && r.chance(0.09) };
      home.inside++; this.list.push(c);
    }
    // Households get cars: driveways first, then garages under apartment blocks.
    const spots = this.data.spots.filter((s) => s.use === 'home' && !s.hidden), adults = r.shuffle(this.list.filter((c) => !c.kid && c.age < 80));
    for (const s of spots) { const c = adults.find((q) => q.home.id === s.building && !q.car); if (c) this.giveCar(c, s); }
    for (const c of adults) { if (c.car || !r.chance(0.3)) continue; const s = this.data.spots.find((q) => q.hidden && q.building === c.home.id); if (s) this.giveCar(c, s); }
  }
  private giveCar(c: Citizen, s: ParkingSpot): void { const r = this.rng; const v = this.traffic.create(r.pick(['sedan', 'sedan', 'hatch', 'hatch', 'suv', 'pickup'] as const), undefined, `${c.name.split(' ')[0]}’s car`); this.traffic.parkAt(v, s); v.driver = c.id; c.car = v; }

  /** Fast-forward everybody to a plausible position for the given hour. */
  seedDay(hour: number): void {
    for (const c of this.list) {
      const L = this.decide(c, hour, true); const b = L.building; if (c.state === 'inside' && c.at) c.at.inside--; c.state = 'inside'; c.at = b ?? c.home; c.at.inside++; c.until = b ? L.stay : hour + this.rng.range(0, 1.5);
      if (c.car && b && b === c.work && c.car.state === 'parked') { const s = this.spotNear(b); if (s) { if (c.car.spot) c.car.spot.taken = false; this.traffic.parkAt(c.car, s); } }
      if (!b) { c.at.inside--; c.at = null; this.settle(c, L, hour); c.x = L.x + (L.bench ? 0 : this.rng.range(-1, 1) * L.r * 0.8); c.z = L.z + (L.bench ? 0 : this.rng.range(-1, 1) * L.r * 0.8); c.y = footHeight(c.x, c.z); }
    }
    // a third of the city is already on its way somewhere, so the first frame is busy
    const go = this.rng.shuffle([...this.list]).slice(0, hour > 6 && hour < 22 ? 300 : 40);
    for (const c of go) { if (c.state !== 'inside') continue; const b = c.at!; const target = this.rng.chance(0.5) ? this.rng.pick(this.shops) : this.rng.pick(this.places.filter((p) => !p.bench)); const P: Place = 'kind' in target ? this.asPlace(target, hour + 1.5, 'Running errands') : { ...target, stay: hour + this.rng.range(1, 2.5) }; b.inside--; c.at = null; c.state = 'walk'; c.x = b.door.x; c.z = b.door.z; this.plan(c, P, false); let skip = this.rng.next() * 0.85 * c.path.reduce((a, p, i) => (i ? a + Math.hypot(p.x - c.path[i - 1].x, p.z - c.path[i - 1].z) : 0), 0); while (c.pi < c.path.length - 2 && skip > 0) { const p = c.path[c.pi]; skip -= Math.hypot(p.x - c.x, p.z - c.z); c.x = p.x; c.z = p.z; c.pi++; } const q = c.path[c.pi]; if (q && !q.cross) { const k = this.rng.next() * 0.9; c.x += (q.x - c.x) * k; c.z += (q.z - c.z) * k; } c.y = footHeight(c.x, c.z); }
  }

  private asPlace(b: Building, stay: number, label: string): Place { return { x: b.door.x, z: b.door.z, building: b, r: 0, pose: 1, label, stay }; }
  /** What would this person like to do now? */
  private decide(c: Citizen, h: number, seed = false): Place {
    const r = this.rng, late = h < 5 ? h + 24 : h, bad = G.uRain.value > 0.25, home = (): Place => this.asPlace(c.home, late >= c.bed - 1 || h < c.wake ? c.wake + (h > 12 ? 24 : 0) : h + r.range(1.2, 3.5), 'At home');
    if (c.role === 'nightShift') { if (late >= 21 || h < 5) return this.asPlace(c.work!, h < 5 ? 5 : 29, 'Working the night shift'); if (h > 15 && h < 20 && r.chance(0.4)) return this.outing(c, h, bad); return this.asPlace(c.home, r.chance(0.5) ? 15 + r.next() * 2 : 20.6, 'Sleeping through the day'); }
    if (c.work && h >= c.start - 0.9 && h < c.end) { if (!seed && h > 11.6 && h < 13.6 && r.chance(0.5)) { const o = this.outing(c, h, bad); o.stay = Math.min(o.stay, 13.8); o.label = 'Lunch break'; return o; } return this.asPlace(c.work, h < 11.6 && !c.kid && r.chance(0.45) ? r.range(11.8, 13.1) : c.end, c.kid ? 'In class' : 'At work'); }
    if (late >= c.bed || h < c.wake) return home();
    if (this.magnet && r.chance(this.magnet.pull)) { const m = this.magnet, a = r.next() * TAU, q = Math.sqrt(r.next()) * m.r; return { x: m.x + Math.cos(a) * q, z: m.z + Math.sin(a) * q * 0.75, building: null, r: 0.4, pose: m.pose, label: m.label, stay: m.until }; }
    if (r.chance(bad ? 0.35 : late > 21 ? 0.12 : late > 19.5 ? 0.3 : 0.66)) return this.outing(c, h, bad); return home();
  }
  private outing(c: Citizen, h: number, bad: boolean): Place {
    const r = this.rng; if (bad || r.chance(0.42)) { const b = r.pick(this.shops); return this.asPlace(b, h + r.range(0.5, 1.4), b.kind === 'cinema' ? 'Watching a film' : `Visiting ${b.name}`); }
    const near = this.places.filter((p) => (!p.bench || !p.bench.taken) && (c.kid ? p.pose === 2 || r.chance(0.2) : p.pose !== 2 || r.chance(0.15))); let best = r.pick(near); for (let i = 0; i < 2; i++) { const p = r.pick(near); if (Math.hypot(p.x - c.x, p.z - c.z) < Math.hypot(best.x - c.x, best.z - c.z)) best = p; } return { ...best, stay: h + r.range(0.7, 2.2) };
  }
  private spotNear(b: Building): ParkingSpot | null {
    let best: ParkingSpot | null = this.data.spots.find((s) => s.building === b.id && !s.taken && (s.use === 'work' || s.use === 'home' || s.use === 'public') && !s.hidden) ?? null; if (best) return best; let bd = 62;
    for (const s of this.free) { if (s.taken) continue; const d = Math.hypot(s.x - b.x, s.z - b.z); if (d < bd) { bd = d; best = s; } } if (best && this.rng.chance(0.75)) return best;
    const own = this.data.spots.find((s) => s.building === b.id && s.hidden && s.use !== 'service'); if (own) return own; if (best) return best; bd = 1e9; for (const s of this.data.spots) if (s.hidden && s.use === 'work') { const d = Math.hypot(s.x - b.x, s.z - b.z); if (d < bd) { bd = d; best = s; } } return best;
  }

  /** Choose a mode of transport and set off. */
  private plan(c: Citizen, p: Place, allowRide = true): void {
    c.place = p; c.legs = null; if (p.bench) p.bench.taken = true;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (allowRide && c.car && c.car.state === 'parked' && c.car.spot && d > 62 && Math.hypot(c.car.x - c.x, c.car.z - c.z) < 60) { const b = p.building, s = b === c.home ? this.data.spots.find((q) => q.building === c.home.id && !q.taken && q.use === 'home') ?? this.spotNear(c.home) : this.spotNear(b ?? ({ id: -1, x: p.x, z: p.z } as Building)); if (s && Math.hypot(s.x - p.x, s.z - p.z) < 95) { c.state = 'toCar'; const k = c.car; if (k.spot!.hidden) { this.board(c, s); return; } c.path = Math.hypot(k.x - c.x, k.z - c.z) < 16 ? [{ x: k.x + Math.cos(k.h) * 1.4, z: k.z - Math.sin(k.h) * 1.4, cross: null }] : this.walk.route(c.x, c.z, k.x + Math.cos(k.h) * 1.4, k.z - Math.sin(k.h) * 1.4).pts; c.pi = 0; this.target.set(c.id, s); return; } }
    if (allowRide && d > 105) { const l = this.buses.find(c.x, c.z, p.x, p.z); if (l) { c.legs = l; c.state = 'walk'; const w = this.walk.route(c.x, c.z, l.stopA.wx, l.stopA.wz); c.path = w.pts; c.pi = 0; return; } }
    c.state = 'walk'; c.path = this.walk.route(c.x, c.z, p.x, p.z).pts; c.pi = 0;
  }
  private target = new Map<number, ParkingSpot>();
  private board(c: Citizen, s: ParkingSpot): void { const k = c.car!; c.state = 'driving'; k.passengers = 1; if (!this.traffic.drive(k, { spot: s }, `Taking ${c.name.split(' ')[0]} to ${c.place?.building?.name ?? 'the park'}`, () => { k.passengers = 0; c.x = k.x + Math.cos(k.h) * 1.4; c.z = k.z - Math.sin(k.h) * 1.4; c.y = 0.22; c.state = 'walk'; const p = c.place!; c.path = Math.hypot(p.x - c.x, p.z - c.z) < 14 ? [{ x: p.x, z: p.z, cross: null }] : this.walk.route(c.x, c.z, p.x, p.z).pts; c.pi = 0; if (k.spot?.hidden && p.building && k.spot.building === p.building.id) { c.x = p.x; c.z = p.z; } })) { c.state = 'walk'; k.passengers = 0; c.path = this.walk.route(c.x, c.z, c.place!.x, c.place!.z).pts; c.pi = 0; } }

  private settle(c: Citizen, p: Place, hour: number): void {
    c.path = []; c.v = 0; c.place = p; c.until = p.stay;
    if (p.building) { c.state = 'inside'; c.at = p.building; p.building.inside++; } else { c.state = 'linger'; c.pose = p.pose; if (p.bench) { c.x = p.bench.x + Math.sin(p.bench.rot) * 0.1; c.z = p.bench.z + Math.cos(p.bench.rot) * 0.1; c.h = p.bench.rot; } } void hour;
  }
  private leave(c: Citizen): void { if (c.place?.bench) c.place.bench.taken = false; if (c.state === 'inside' && c.at) { c.at.inside--; c.x = c.at.door.x; c.z = c.at.door.z; c.y = footHeight(c.x, c.z); c.at = null; } }

  /** Can someone step onto this crossing now? */
  private clear(x: Crossing, t: number, power: number): boolean {
    const n = x.node; if (x.busy > 0 || this.traffic.cleared(n)) return false; if (n.signal && power > 0.5) { const s = signal(n, 1 - (x.dir % 2), t); return s.c === 'g' && s.left > x.time * 0.72 && n.green[1 - (x.dir % 2)] - s.left < n.green[1 - (x.dir % 2)] * 0.5; }
    return this.traffic.list.every((v) => v.state === 'parked' || v.v < 2.4 || Math.hypot(v.x - x.x, v.z - x.z) > 9 + v.v * 0.5 || ((x.x - v.x) * Math.sin(v.h) + (x.z - v.z) * Math.cos(v.h)) < 0);
  }

  update(dt: number, hour: number): void {
    const rain = G.uRain.value, t = this.traffic.time; let out = 0;
    for (const row of crossings) for (const x of row) if (x) x.waiting = 0;
    for (const c of this.list) {
      if (c.state === 'inside' || c.state === 'linger') {
        const due = c.until >= 24 ? hour < 12 && hour >= c.until - 24 : hour >= c.until && !(c.until < 6 && hour > 18);
        if (c.state === 'linger') { out++; c.ph += dt * (c.pose === 2 ? 6 : 1.4); const wet = rain > 0.3 && c.place?.pose !== 1 && !c.hasUmbrella, bench = rain > 0.3 && c.pose === 3; c.umbrella = clamp(c.umbrella + (rain > 0.12 && c.hasUmbrella ? 2 : -2) * dt); if ((wet || bench) && this.rng.chance(dt * 0.35)) { this.leave(c); c.thought = 'Caught in the rain, heading home'; this.plan(c, this.asPlace(c.home, hour + 1.5, 'At home'), false); continue; } if (c.pose !== 3 && this.rng.chance(dt * 0.12)) c.h += this.rng.range(-1.2, 1.2); }
        if (due && this.rng.chance(dt * 0.5)) { const p = this.decide(c, hour); if (p.building && p.building === c.at) { c.until = p.stay; continue; } this.leave(c); c.thought = ''; this.plan(c, p); }
        continue;
      }
      if (c.state === 'driving' || c.state === 'onBus') { const v = c.state === 'driving' ? c.car : c.bus; if (v) { c.x = v.x; c.z = v.z; c.y = v.y; } if (c.state === 'driving' && c.car && c.car.state === 'parked' && !c.car.onArrive) { c.state = 'walk'; c.path = [{ x: c.place!.x, z: c.place!.z, cross: null }]; c.pi = 0; } continue; }
      out++; c.umbrella = clamp(c.umbrella + (rain > 0.12 && c.hasUmbrella ? 2 : -2) * dt); if (c.state === 'waitBus') { c.ph += dt; c.v = 0; if (t > c.until) { c.legs = null; c.state = 'walk'; c.path = this.walk.route(c.x, c.z, c.place!.x, c.place!.z).pts; c.pi = 0; c.thought = 'Gave up on the bus'; } continue; }
      this.step(c, dt, hour, t, rain);
    }
    this.outside = out;
  }

  private step(c: Citizen, dt: number, hour: number, t: number, rain: number): void {
    // curiosity and caution
    if (c.alarm > 0) { c.alarm -= dt; c.v = 0; c.pose = 1; c.ph += dt; const s = this.spectacles[0]; if (s) c.h = dampAngle(c.h, Math.atan2(s.x - c.x, s.z - c.z), 5, dt); if (!c.crossing) return; }
    else if (this.spectacles.length && !c.crossing && c.stuck >= 0) for (const s of this.spectacles) { const d = Math.hypot(s.x - c.x, s.z - c.z); if (d < s.r && d > s.danger && this.rng.chance(dt * 0.5)) { c.alarm = this.rng.range(5, 16); c.thought = s.label; c.stuck = -20; return; } }
    if (c.stuck < 0) c.stuck += dt; c.pose = 0; const w = c.path[c.pi];
    if (!w) { this.arrive(c, hour, t); return; }
    const last = c.pi === c.path.length - 1, tx = w.x + (last ? 0 : c.off[0]), tz = w.z + (last ? 0 : c.off[1]), dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (w.cross && !c.crossing) { const x = w.cross; if (!this.clear(x, t, this.traffic.powerOf(x.node))) { x.waiting++; c.waiting = x; c.v = 0; c.ph += dt; c.h = dampAngle(c.h, Math.atan2(dx, dz), 6, dt); return; } c.waiting = null; c.crossing = x; x.walkers.push(c); }
    const hurry = c.crossing ? 1.3 : 1, sp = c.speed * hurry * (rain > 0.12 ? (c.hasUmbrella ? 1.12 : 1.6) : 1) * (1 - G.uSnow.value * 0.15); c.v = sp;
    if (d < sp * dt + 0.12) { c.pi++; if (c.crossing) this.stepOff(c); if (c.pi >= c.path.length) this.arrive(c, hour, t); return; }
    c.x += (dx / d) * sp * dt; c.z += (dz / d) * sp * dt; c.h = dampAngle(c.h, Math.atan2(dx, dz), 10, dt); c.ph += dt * sp * 3.1; const y = footHeight(c.x, c.z) - (c.crossing ? 0.18 : 0); c.y += (y - c.y) * Math.min(1, dt * 10);
  }
  private arrive(c: Citizen, hour: number, t: number): void {
    if (c.state === 'toCar') { const s = this.target.get(c.id); this.target.delete(c.id); if (s && c.car?.state === 'parked') this.board(c, s); else { c.state = 'walk'; c.path = this.walk.route(c.x, c.z, c.place!.x, c.place!.z).pts; c.pi = 0; } return; }
    if (c.legs && !c.bus) { c.state = 'waitBus'; c.until = t + 110; c.pose = 1; const s = c.legs.stopA; const k = s.queue.length; c.x = s.wx + s.dx * (k % 5) * 0.75 - s.dx * 1.6; c.z = s.wz + s.dz * (k % 5) * 0.75 - s.dz * 1.6; c.h = s.face; s.queue.push(c); return; }
    const p = c.place!; if (p.stay < 24 && p.stay - hour > 13) p.stay = hour + 0.6; if (p.stay <= hour && p.stay > 0 && p.stay < 24 && hour - p.stay < 12) p.stay = (hour + 0.5) % 24; this.settle(c, p, hour);
  }
  alight(c: Citizen, stop: BusStop): void { c.bus = null; c.legs = null; c.x = stop.wx; c.z = stop.wz; c.y = 0.22; c.state = 'walk'; c.path = this.walk.route(c.x, c.z, c.place!.x, c.place!.z).pts; c.pi = 0; }
  private stepOff(c: Citizen): void { const w = c.crossing!.walkers, i = w.indexOf(c); if (i >= 0) w.splice(i, 1); c.crossing = null; }
  release(c: Citizen): void { if (c.crossing) this.stepOff(c); }
  /** Send nearby idle people to an event right away. */
  summon(n: number, hour: number): void { const l = this.rng.shuffle(this.list.filter((c) => (c.state === 'inside' || c.state === 'linger') && !(c.at && c.at === c.work && this.rng.chance(0.7)))).slice(0, n); for (const c of l) { const m = this.magnet; if (!m) return; const a = this.rng.next() * TAU, q = Math.sqrt(this.rng.next()) * m.r; this.leave(c); this.plan(c, { x: m.x + Math.cos(a) * q, z: m.z + Math.sin(a) * q * 0.75, building: null, r: 0.4, pose: m.pose, label: m.label, stay: m.until }, Math.hypot(m.x - c.x, m.z - c.z) > 150); } void hour; }
  evacuate(b: Building, hour: number): void { for (const c of this.list) if (c.state === 'inside' && c.at === b) { this.leave(c); c.x += this.rng.range(-3, 3); const a = this.rng.next() * TAU; c.thought = `Evacuated from ${b.name}`; this.plan(c, { x: b.door.x + Math.sin(b.rot) * 7 + Math.cos(a) * 3, z: b.door.z + Math.cos(b.rot) * 7 + Math.sin(a) * 3, building: null, r: 1, pose: 1, label: 'Waiting outside safely', stay: hour + 1.2 }, false); c.path = [c.path[c.path.length - 1]]; c.pi = 0; } }

  render(): void {
    let n = 0, u = 0, g = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), [A, S, P, K, H] = this.attrs.map((a) => a.array as Float32Array), col = new THREE.Color();
    for (const c of this.list) {
      if (c.state === 'inside' || c.state === 'driving' || c.state === 'onBus' || n >= MAX) continue; const k = c.kid ? 0.56 + c.age * 0.022 : 1; q.setFromAxisAngle(up, c.h); m.compose(p.set(c.x, c.y, c.z), q, s.set(k, k, k)); this.mesh.setMatrixAt(n, m);
      const pose = c.state === 'linger' ? c.pose : c.v > 0 ? 0 : 1; A[n * 4] = c.ph; A[n * 4 + 1] = pose === 0 ? 1 : pose === 2 ? 0.5 : 0; A[n * 4 + 2] = pose; A[n * 4 + 3] = 0; const glow = c.selected ? 1.6 : 1; S[n * 3] = c.shirt.r * glow; S[n * 3 + 1] = c.shirt.g * glow; S[n * 3 + 2] = c.shirt.b * glow; c.pants.toArray(P, n * 3); c.skin.toArray(K, n * 3); c.hair.toArray(H, n * 3); n++;
      if (c.umbrella > 0.02 && c.pose !== 2) { m.compose(p, q, s.set(k * c.umbrella, k, k * c.umbrella)); this.brolly.setMatrixAt(u, m); this.brolly.setColorAt(u, col.setHex(BROLLY[c.id % BROLLY.length])); u++; }
      if (c.dog && g < 60) { const a = c.h; m.compose(p.set(c.x + Math.sin(a) * 1.1 + Math.cos(a) * 0.7, c.y + (c.v > 0 ? Math.abs(Math.sin(c.ph * 1.3)) * 0.1 : 0), c.z + Math.cos(a) * 1.1 - Math.sin(a) * 0.7), q, s.set(1, 1, 1)); this.dogs.setMatrixAt(g, m); this.dogs.setColorAt(g, col.setHex([0xd9a066, 0xffffff, 0x5a4638, 0xc98f5a][c.id % 4])); g++; }
    }
    this.mesh.count = n; this.brolly.count = u; this.dogs.count = g; this.mesh.instanceMatrix.needsUpdate = true; for (const a of this.attrs) a.needsUpdate = true; this.brolly.instanceMatrix.needsUpdate = this.dogs.instanceMatrix.needsUpdate = true; this.brolly.instanceColor!.needsUpdate = this.dogs.instanceColor!.needsUpdate = true;
  }
  describe(c: Citizen): string { if (c.alarm > 0 || (c.thought && c.state === 'walk')) return c.thought; const p = c.place, to = p?.building ? (p.building === c.home ? 'home' : p.building === c.work ? (c.kid ? 'school' : 'work') : p.building.name) : p?.label.toLowerCase().includes('concert') ? 'the concert' : 'the park'; if (c.state === 'inside') return p?.label ?? 'At home'; if (c.state === 'linger') return p?.label ?? 'Out and about'; if (c.state === 'waitBus') return `Waiting for the bus to ${c.legs?.stopB.name ?? ''}`; if (c.state === 'onBus') return `Riding to ${c.legs?.stopB.name ?? 'town'}`; if (c.state === 'driving') return `Driving to ${to === 'home' ? 'home' : to}`.replace('to home', 'home'); if (c.waiting) return 'Waiting to cross'; return to === 'home' ? 'Walking home' : `Walking to ${to}`; }
}
