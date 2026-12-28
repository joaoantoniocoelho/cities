import { clamp, Rng } from '../core/math';
import { blocks, nearestBlock, nodes, type RoadNode } from '../city/plan';
import type { Building, CityData } from '../city/data';
import { G, setBuilding } from '../render/materials';
import type { LightField } from '../render/lightfield';
import type { Citizens } from './citizens';
import type { Construction } from './construction';
import type { Particles } from './particles';
import type { Traffic, Vehicle } from './traffic';
import type { VehicleType } from './models';

export type EventKind = 'fire' | 'accident' | 'outage' | 'concert' | 'fireworks' | 'construction';
export interface CityEvent { id: number; kind: EventKind; title: string; status: string; x: number; z: number; t: number; over: boolean; step: (dt: number) => void; light?: (f: LightField) => void }
type Unit = { v: Vehicle; busy: boolean; home: boolean };

/** Incidents and celebrations. Each one leans on traffic, citizens, power and weather. */
export class Events {
  readonly active: CityEvent[] = []; private rng = new Rng(2024); private ids = 1; private units: Unit[] = []; private next = 34;
  onStart: (e: CityEvent) => void = () => {}; hour = 9; auto = true;
  constructor(private data: CityData, private traffic: Traffic, private people: Citizens, private fx: Particles, private works: Construction) {
    const add = (t: VehicleType, color: number, spots: number[], building: string): void => { const b = data.buildings.find((q) => q.name === building)!, list = data.spots.filter((s) => s.building === b.id && s.use === 'service'); for (const i of spots) { const v = traffic.create(t, color); v.base = list[i]; traffic.parkAt(v, list[i]); this.units.push({ v, busy: false, home: true }); } };
    add('ambulance', 0xffffff, [0, 1], 'Saint Clover Hospital'); add('fire', 0xffffff, [0, 1, 2], 'Watch House Fire Station'); add('police', 0xffffff, [0, 1, 2], 'Lantern Police Station'); add('tow', 0xe8604c, [3], 'Lantern Police Station'); add('utility', 0xffffff, [0], 'Switchyard Power Station');
    works.onFinish = (name, x, z) => { this.note('construction', `${name} opens`, 'Ribbon cut, tenants moving in', x, z, 26); if (G.uNight.value > 0.6) this.fireworks(x, z, 12); };
  }
  static nodeZones(): number[][] { return nodes.map((n) => { const z = new Set<number>(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) z.add(nearestBlock(n.x + a * 14, n.z + b * 14).id); return [...z]; }); }
  private push(kind: EventKind, title: string, status: string, x: number, z: number, step: (e: CityEvent, dt: number) => void, light?: (f: LightField) => void): CityEvent { const e: CityEvent = { id: this.ids++, kind, title, status, x, z, t: 0, over: false, step: () => {}, light }; e.step = (dt) => { e.t += dt; step(e, dt); }; this.active.push(e); this.onStart(e); return e; }
  private note(kind: EventKind, title: string, status: string, x: number, z: number, dur: number): void { this.push(kind, title, status, x, z, (e) => { if (e.t > dur) e.over = true; }); }
  has(k: EventKind): boolean { return this.active.some((e) => e.kind === k); }

  /** Send the closest free unit; `back` metres behind the target point on its lane. */
  private dispatch(type: VehicleType, x: number, z: number, purpose: string, onScene: (v: Vehicle) => void, opt: { ed?: number; s?: number; back?: number; siren?: boolean } = {}): Unit | null {
    const free = this.units.filter((q) => q.v.type === type && !q.busy && (q.v.state === 'parked' || q.v.state === 'lane')); free.sort((a, b) => Math.hypot(a.v.x - x, a.v.z - z) - Math.hypot(b.v.x - x, b.v.z - z)); const n = opt.ed === undefined ? this.traffic.nearestLane(x, z) : null, ed = opt.ed ?? n!.lane.ed, s = Math.max(4, (opt.s ?? n!.s) - (opt.back ?? 0));
    for (const u of free) { u.v.hold = 0; if (!this.traffic.drive(u.v, { ed, s }, purpose, (v) => { v.hold = 1e6; v.purpose = purpose.replace('Responding to', 'On scene:'); onScene(v); })) continue; u.busy = true; u.home = false; u.v.siren = opt.siren ?? true; return u; } return null;
  }
  private recall(u: Unit | null, siren = false): void { if (!u) return; u.busy = false; u.v.hold = 0; u.v.siren = siren; u.v.onArrive = null; if (u.v.state === 'parked') { u.v.siren = false; return; } const go = (): void => { if (!this.traffic.drive(u.v, { spot: u.v.base! }, 'Returning to base', (v) => { v.siren = false; u.home = true; })) u.v.hold = 1; }; go(); }

  /* ------------------------------------------------------------- incidents */
  fire(target?: Building): CityEvent | null {
    if (this.active.filter((e) => e.kind === 'fire').length > 1) return null; const pool = this.data.buildings.filter((b) => b.id && b.open && ['house', 'shop', 'townhouse', 'warehouse', 'apartment', 'factory', 'office'].includes(b.kind)); const b = target ?? this.rng.pick(pool), r = this.rng;
    let heat = 0.05, water = 0, gone = false, soak = 0, called = false; const units: { u: Unit; on: boolean }[] = []; const H = Math.min(b.h, 34), spec = { x: b.x, z: b.z, r: 34, danger: 11, label: `Watching the fire at ${b.name}` }; this.people.spectacles.push(spec); this.people.evacuate(b, this.hour); setBuilding(b.id, 3, 0); const wasOpen = b.open;
    const call = (): void => { called = true; for (let i = 0; i < 2; i++) { const e: { u: Unit | null; on: boolean } = { u: null, on: false }; e.u = this.dispatch('fire', b.door.x, b.door.z, `Responding to the fire at ${b.name}`, () => { e.on = true; }, { back: i * 10 }); if (e.u) units.push(e as { u: Unit; on: boolean }); } };
    const e = this.push('fire', `Fire at ${b.name}`, 'Smoke reported', b.x, b.z, (ev, dt) => {
      if (!called && ev.t > 2.5) call(); if (called && !units.length && ev.t % 8 < dt) call();
      water = units.filter((q) => q.on).length; const rain = G.uRain.value; if (!gone) heat = clamp(heat + dt * (0.045 - water * 0.07 - rain * 0.016), 0, 1); if (ev.t > 6 && heat <= 0.001) gone = true;
      setBuilding(b.id, 1, clamp(Math.max(soak, heat * 0.95))); soak = Math.max(soak, heat * 0.9); ev.status = gone ? 'Fire is out, repairs begin' : water ? `${water} engine${water > 1 ? 's' : ''} on scene` : called ? 'Engines on the way' : 'Smoke reported';
      if (!gone) { const n = heat * 46 * dt; for (let i = 0; i < n + r.next() - 0.5; i++) { const s = r.int(0, 3), u = r.range(-0.48, 0.48), face = r.chance(0.5), x = b.x + (face ? (s % 2 ? (s === 1 ? 0.52 : -0.52) : u) : u) * b.w, z = b.z + (face ? (s % 2 ? u : s === 0 ? 0.52 : -0.52) : u) * b.d, y = face ? r.range(0.15, 0.85) * H : H * 0.96; this.fx.add({ x, y, z, vy: r.range(3, 6.5), vx: r.range(-0.5, 0.5), vz: r.range(-0.5, 0.5), life: r.range(0.6, 1.2), s0: r.range(0.8, 1.7), s1: 0.15, c0: 0xffa726, c1: 0xf2330f, glow: 1.9, wind: 0.5 }); if (r.chance(0.17)) this.fx.add({ x: b.x + (x - b.x) * 0.6 - 0.8, y: H + 3.4, z: b.z + (z - b.z) * 0.6 - 0.8, vy: r.range(4, 6.5), life: r.range(3.5, 6), s0: 0.6, s1: r.range(1.8, 3.2), c0: 0x4a4348, c1: 0x9a9298, wind: 1.1, drag: 0.25 }); } }
      for (const q of units) if (q.on && !gone) for (let i = 0; i < 2; i++) { const v = q.u.v, tx = b.x + r.range(-0.3, 0.3) * b.w, tz = b.z + r.range(-0.3, 0.3) * b.d, T = 0.85, g = 14, ty = H * r.range(0.4, 0.85); this.fx.add({ x: v.x, y: v.y + 3, z: v.z, vx: (tx - v.x) / T, vz: (tz - v.z) / T, vy: (ty - 3) / T + 0.5 * g * T, g, life: T, s0: 0.24, s1: 0.5, c0: 0xbfe9ff, c1: 0xffffff, glow: 0.25 }); if (r.chance(0.3)) this.fx.add({ x: tx, y: ty, z: tz, vy: 2.5, life: 1.8, s0: 0.6, s1: 2.4, c0: 0xf4f6f8, wind: 1 }); }
      if (gone && !e_done) { e_done = true; done = ev.t; for (const q of units) this.recall(q.u); const i = this.people.spectacles.indexOf(spec); if (i >= 0) this.people.spectacles.splice(i, 1); }
      if (e_done) { const k = (ev.t - done) / 45; setBuilding(b.id, 1, clamp(soak * (1 - k))); if (k > 0.25) ev.over = k >= 1; if (k >= 1) { setBuilding(b.id, 1, 0); setBuilding(b.id, 3, 1); b.open = wasOpen; } }
    }, (f) => { if (heat > 0.02) { const k = heat * (0.8 + 0.2 * Math.sin(G.uTime.value * 17) + 0.1 * Math.sin(G.uTime.value * 31)) * (0.5 + G.uNight.value); f.pool(b.x, b.z, 12 + 14 * heat, 1.75 * k, 0.62 * k, 0.13 * k); } }); let e_done = false, done = 0; return e;
  }

  accident(near?: { x: number; z: number }): { x: number; z: number } | null { return this.active.filter((e) => e.kind === 'accident').length > 1 ? null : this.stage(near) ?? (this.pending = { near, t: 25 }, null); }
  private pending: { near?: { x: number; z: number }; t: number } | null = null;
  /** Told where a collision is about to happen, so the camera can get there first. */
  onStage: (x: number, z: number) => void = () => {};
  private stage(near?: { x: number; z: number }): { x: number; z: number } | null { return this.traffic.stageCrash(near, (a, b) => this.crashed(a, b)); }
  private crashed(a: Vehicle, b: Vehicle): CityEvent {
    const lane = a.lane!, r = this.rng, spec = { x: a.x, z: a.z, r: 24, danger: 4, label: 'Watching the aftermath of a crash' }; this.people.spectacles.push(spec);
    for (let i = 0; i < 16; i++) this.fx.add({ x: (a.x + b.x) / 2, y: 0.9, z: (a.z + b.z) / 2, vx: r.range(-5, 5), vy: r.range(1, 6), vz: r.range(-5, 5), life: r.range(0.5, 1.4), s0: 0.22, s1: 0.12, c0: r.pick([0xffd98a, 0xffffff, 0x8a919c]), glow: r.chance(0.4) ? 4 : 0, g: 12, floor: true });
    let amb = false, treated = 0, pol: Unit | null = null, am: Unit | null = null, tow: Unit | null = null, towed = 0, towOn = false; const s = b.s - (b.len / 2 + 6), drivers = [a, b].map((v) => this.people.list.find((c) => c.id === v.driver && c.car === v)); const hosp = this.data.buildings.find((q) => q.kind === 'hospital')!;
    return this.push('accident', `Collision on ${this.traffic.roadName(a)}`, 'Calling for help', a.x, a.z, (ev, dt) => {
      if (r.chance(dt * 5)) this.fx.add({ x: b.x + Math.sin(b.h) * b.len * 0.42, y: 1.4, z: b.z + Math.cos(b.h) * b.len * 0.42, vy: 1.7, life: 2.4, s0: 0.3, s1: 1.4, c0: 0xc9c6cc, c1: 0xefeff2, wind: 0.8 });
      if (ev.t > 1.6 && !am && treated === 0) am = this.dispatch('ambulance', a.x, a.z, 'Responding to a collision', () => { amb = true; }, { ed: lane.ed, s }); if (ev.t > 2.4 && !pol && !tow) pol = this.dispatch('police', a.x, a.z, 'Responding to a collision', () => {}, { ed: lane.ed, s: Math.min(lane.len - 4, a.s + a.len / 2 + 7) });
      if (am && !amb) ev.status = 'Ambulance on the way'; if (amb) { treated += dt; ev.status = 'Paramedics on scene'; }
      if (treated > 9 && am) { const c = drivers[1]; if (c) { c.state = 'inside'; c.at = hosp; hosp.inside++; c.until = Math.min(23.5, this.hour + 3); c.place = { x: hosp.door.x, z: hosp.door.z, building: hosp, r: 0, pose: 1, label: 'Recovering at Saint Clover', stay: this.hour + 3 }; c.x = hosp.door.x; c.z = hosp.door.z; } this.recall(am, true); am.v.purpose = 'Taking a patient to Saint Clover'; am = null; amb = false; treated = 100; }
      if ((treated >= 100 || ev.t > 75) && !tow && !towed) { tow = this.dispatch('tow', a.x, a.z, 'Responding to a breakdown call', () => { towOn = true; }, { ed: lane.ed, s }); ev.status = 'Waiting for the tow truck'; if (!tow && ev.t > 110) towed = 6; }
      if (towOn) { ev.status = 'Clearing the road'; towed += dt; } if (ev.t > 170) towed = 9;
      if (towed > 5) { for (const [i, v] of [a, b].entries()) { const c = drivers[i]; for (let k = 0; k < 6; k++) this.fx.add({ x: v.x + r.range(-1, 1), y: 0.6, z: v.z + r.range(-1, 1), vy: 1.4, vx: r.range(-2, 2), vz: r.range(-2, 2), life: 1.2, s0: 0.4, s1: 1.6, c0: 0xe6e0d8 }); if (c && c.state === 'driving') { c.x = v.x + 3; c.z = v.z + 3; this.people.release(c); c.state = 'walk'; c.path = this.people.walk.route(c.x, c.z, c.place!.x, c.place!.z).pts; c.pi = 0; c.thought = 'Shaken but fine, walking the rest'; } const home = v.base ?? (c ? this.data.spots.find((q) => q.building === c.home.id && q.use === 'home' && (q.hidden || !q.taken)) : null) ?? this.data.spots.find((q) => q.hidden && q.use === 'work')!; v.passengers = 0; this.traffic.tow(v, home); }
        this.recall(tow); this.recall(pol); this.recall(am); const i = this.people.spectacles.indexOf(spec); if (i >= 0) this.people.spectacles.splice(i, 1); ev.over = true; }
    });
  }

  outage(x?: number, z?: number): CityEvent | null {
    if (this.has('outage')) return null; const c = x !== undefined ? nearestBlock(x, z!) : this.rng.pick(blocks.filter((b) => ['downtown', 'mixed', 'oldtown', 'apartments', 'mall', 'townhouse'].includes(b.zone))), cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2; const zone = blocks.filter((b) => !['hospital', 'power'].includes(b.zone)).sort((p, q) => Math.hypot((p.x0 + p.x1) / 2 - cx, (p.z0 + p.z1) / 2 - cz) - Math.hypot((q.x0 + q.x1) / 2 - cx, (q.z0 + q.z1) / 2 - cz)).slice(0, 9), P = G.uPower.value; let u: Unit | null = null, fix = 0, on = false; const delay = zone.map((b) => 0.3 + Math.hypot((b.x0 + b.x1) / 2 - cx, (b.z0 + b.z1) / 2 - cz) * 0.018);
    return this.push('outage', `Power cut around ${c.name}`, 'Signals dark, crews called', cx, cz, (ev, dt) => {
      zone.forEach((b, i) => { const k = ev.t - delay[i]; if (fix < 9) P[b.id] = k < 0 ? 1 : k < 0.7 ? (Math.sin(k * 70) > 0.2 ? 1 : 0) : 0; else { const q = fix - 9 - delay[i]; P[b.id] = q < 0 ? 0 : q < 0.6 ? (Math.sin(q * 60) > 0 ? 1 : 0) : 1; } });
      if (ev.t > 4 && !u && fix === 0) u = this.dispatch('utility', cx, cz, `Responding to the outage at ${c.name}`, () => { on = true; }); if (u && !on) ev.status = 'Repair crew on the way'; if (on || ev.t > 95) { fix += dt; ev.status = fix < 9 ? 'Crew repairing the line' : 'Power restored'; if (fix < 9 && u && this.rng.chance(dt * 6)) for (let i = 0; i < 4; i++) this.fx.add({ x: u.v.x, y: 4, z: u.v.z, vx: this.rng.range(-3, 3), vy: this.rng.range(0, 4), vz: this.rng.range(-3, 3), life: 0.7, s0: 0.13, s1: 0.05, c0: 0x9fd8ff, glow: 6, g: 10 }); }
      if (fix > 13) { for (const b of zone) P[b.id] = 1; this.recall(u); ev.over = true; }
    });
  }

  concert(): CityEvent | null {
    if (this.has('concert')) return null; const x = 57, z = 66, r = this.rng, dur = 105; this.people.magnet = { x, z, r: 8, pose: 2, label: 'Dancing at the concert', until: (this.hour + 3.4) % 24, pull: 0.55 }; this.people.summon(130, this.hour); let boom = false;
    return this.push('concert', 'Concert in Carousel Park', 'The crowd is gathering', x, z, (ev, dt) => { const n = this.people.list.filter((c) => c.state === 'linger' && Math.hypot(c.x - x, c.z - z) < 13).length; ev.status = ev.t > dur - 12 ? 'Last song' : `${n} people dancing`; if (r.chance(dt * 3.2)) this.fx.add({ x: 57 + r.range(-4, 4), y: 5, z: 60, vy: r.range(1.8, 3), vx: r.range(-1, 1), life: 2.4, s0: 0.36, s1: 0.5, c0: r.pick([0xf47fa8, 0xf2b84b, 0x7fd6ff, 0x9b7bff]), glow: 1.6, wind: 0.4 }); if (ev.t > dur - 22 && !boom && (this.hour > 18.4 || this.hour < 5)) { boom = true; this.fireworks(62, 24, 20); } if (ev.t > dur) { this.people.magnet = null; for (const c of this.people.list) if (c.state === 'linger' && Math.hypot(c.x - x, c.z - z) < 13) c.until = Math.min(c.until, this.hour); ev.over = true; } },
      (f) => { const t = G.uTime.value, d = 0.35 + G.uNight.value; for (let i = 0; i < 4; i++) { const h = t * 1.6 + i * 1.7, c = [[1.6, 0.2, 0.7], [0.2, 0.9, 1.7], [1.6, 0.9, 0.15], [0.7, 0.3, 1.7]][i], k = (0.6 + 0.4 * Math.sin(t * 7.5 + i)) * d; f.cone(52.5 + i * 3, 59.6, 14, Math.sin(h) * 0.7, c[0] * k, c[1] * k, c[2] * k); } });
  }

  private bursts: { x: number; y: number; z: number; t: number; c: number }[] = [];
  fireworks(x = 50, z = 24, shots = 44): CityEvent { let n = 0, next = 0; const r = this.rng, C = [0xff5f7e, 0xffd35c, 0x5fd8ff, 0x9b7bff, 0x6ff0a8, 0xffffff, 0xff9a3c], up: { x: number; y: number; z: number; vy: number; h: number }[] = []; this.people.spectacles.push({ x, z, r: 70, danger: 0, label: 'Looking up at the fireworks' }); const spec = this.people.spectacles[this.people.spectacles.length - 1];
    return this.push('fireworks', 'Fireworks over the river', 'Look up', x, z, (ev, dt) => { next -= dt; if (n < shots && next < 0) { next = n > shots - 8 ? 0.18 : r.range(0.22, 0.75); n++; up.push({ x: x + r.range(-26, 26), y: 0, z: z + r.range(-7, 7), vy: 44, h: r.range(46, 74) }); }
      for (const s of [...up]) { s.y += s.vy * dt; if (r.chance(dt * 40)) this.fx.add({ x: s.x, y: s.y, z: s.z, life: 0.5, s0: 0.3, s1: 0.1, c0: 0xffe2a8, glow: 5 }); if (s.y > s.h) { up.splice(up.indexOf(s), 1); const c = r.pick(C), c2 = r.pick(C), N = 78, sp = r.range(21, 33); for (let i = 0; i < N; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / N, q = Math.sqrt(1 - y * y), k = sp * r.range(0.92, 1.06); this.fx.add({ x: s.x, y: s.y, z: s.z, vx: Math.cos(a) * q * k, vy: y * k + 2, vz: Math.sin(a) * q * k, life: r.range(1.7, 2.7), s0: 0.85, s1: 0.25, c0: i % 3 ? c : c2, glow: 2.3, g: 5.5, drag: 1.15 }); } this.bursts.push({ x: s.x, y: s.y, z: s.z, t: 1, c }); } } if (n >= shots && !up.length && ev.t > shots * 0.2) { ev.over = true; const i = this.people.spectacles.indexOf(spec); if (i >= 0) this.people.spectacles.splice(i, 1); } },
      (f) => { for (const b of this.bursts) f.pool(b.x, b.z, 62, (((b.c >> 16) & 255) / 255) * b.t * 0.9, (((b.c >> 8) & 255) / 255) * b.t * 0.9, ((b.c & 255) / 255) * b.t * 0.9); });
  }
  build(): { x: number; z: number } { const s = this.works.boost(); this.note('construction', `Crews rush ${s.name}`, 'Extra shifts on site', s.x, s.z, 30); return s; }
  trigger(k: EventKind, at?: { x: number; z: number; building?: Building }): { x: number; z: number } | null { switch (k) { case 'fire': return this.fire(at?.building); case 'accident': return this.accident(at); case 'outage': return this.outage(at?.x, at?.z); case 'concert': return this.concert(); case 'fireworks': return this.has('fireworks') ? null : this.fireworks(); default: return this.build(); } }

  update(dt: number, hour: number): void {
    this.hour = hour; for (const e of [...this.active]) { e.step(dt); if (e.over) this.active.splice(this.active.indexOf(e), 1); } for (const b of [...this.bursts]) { b.t -= dt * 0.9; if (b.t <= 0) this.bursts.splice(this.bursts.indexOf(b), 1); }
    for (const u of this.units) if (!u.busy && !u.home && u.v.state === 'lane' && !u.v.onArrive && u.v.hold <= 0) this.recall(u);
    if (this.pending) { this.pending.t -= dt; const at = this.stage(this.pending.near); if (at) this.onStage(at.x, at.z); if (at || this.pending.t < 0) this.pending = null; }
    if (!this.auto) return; this.next -= dt; if (this.next > 0 || this.active.length > 1) return; this.next = this.rng.range(38, 78); const r = this.rng.next(), jam = this.traffic.congestion;
    if (r < 0.34 + jam * 0.2 + G.uWet.value * 0.18) this.accident(); else if (r < 0.62) this.fire(); else if (r < 0.76) this.outage(); else if (hour > 15 && hour < 21.5 && G.uRain.value < 0.2) this.concert(); else if (hour > 19.8 || hour < 0.5) this.fireworks(); else this.accident();
  }
  lights(f: LightField): void { for (const e of this.active) e.light?.(f); }
}
export const makePowerOf = (): ((n: RoadNode) => number) => { const z = Events.nodeZones(); return (n) => { for (const k of z[n.id]) if (G.uPower.value[k] < 0.5) return 0; return 1; }; };
