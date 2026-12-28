import * as THREE from 'three';
import { clamp, damp, Rng, wrapAngle } from '../core/math';
import type { CityData, ParkingSpot } from '../city/data';
import { nodes, type RoadNode } from '../city/plan';
import { Builder } from '../render/builder';
import { cityMaterial, G } from '../render/materials';
import type { LightField } from '../render/lightfield';
import { SPEC, vehicleGeometry, type VehicleType } from './models';
import {
  accessOf, crossings, findRoute, headNode, laneHeight, lanes, lanesOf, neighbours, pedBlocks, penalty, PTS, sample, signal,
  type Access, type Connector, type Lane,
} from './network';

export type VState = 'lane' | 'conn' | 'enter' | 'exit' | 'parked' | 'gone';
export interface Vehicle {
  id: number; type: VehicleType; color: THREE.Color; name: string;
  len: number; w: number; vmax: number;
  state: VState; lane: Lane | null; conn: Connector | null; s: number; v: number; a: number;
  route: number[]; ri: number; goalS: number; goalSpot: ParkingSpot | null;
  /** Called once when the vehicle reaches its goal. */
  onArrive: ((v: Vehicle) => void) | null;
  spot: ParkingSpot | null; access: Access | null; path: number;
  lat: number; latGoal: number; pull: number;
  x: number; y: number; z: number; h: number; pitch: number; roll: number;
  /** Stopped on purpose in the lane: bus stop, unloading, on scene. */
  hold: number; hazard: boolean; siren: boolean; crashed: boolean; crashTilt: number;
  wait: number; arrived: number; selected: boolean; purpose: string; passengers: number; driver: number; visible: boolean; born: number; base: ParkingSpot | null;
  /** Obstacle currently being overtaken. */
  over: Vehicle | null;
  /** Driver is not watching this vehicle ahead. */
  blind: Vehicle | null;
}

const PAINT = [0xe8604c, 0xf2b84b, 0x3d8b85, 0x4f8fc4, 0xf5f1e8, 0xf5f1e8, 0x3c4458, 0xa9c8d8, 0xf0a08a, 0x7fb069, 0xd8d2c6, 0x9a5b6b, 0x5a6ea8, 0xe9d3a0];
const tmp = { x: 0, z: 0, h: 0 };

/** Lane-following traffic with signals, junction conflicts, parking and emergency corridors. */
export class Traffic {
  readonly list: Vehicle[] = [];
  readonly group = new THREE.Group();
  time = 0;
  private rng = new Rng(4242);
  private meshes = new Map<VehicleType, { m: THREE.InstancedMesh; st: THREE.InstancedBufferAttribute }>();
  private ids = 1;
  /** 0 = free flow, 1 = gridlock. */
  congestion = 0;
  moving = 0;
  /** Node → time until which an emergency vehicle has priority. */
  private priority = new Float32Array(nodes.length);
  private bulbs!: THREE.InstancedMesh; private bulbGlow!: THREE.InstancedBufferAttribute;
  private bulbInfo: { node: RoadNode; axis: number; slot: number }[] = [];

  constructor(readonly data: CityData, readonly powerOf: (n: RoadNode) => number) {
    for (const t of Object.keys(SPEC) as VehicleType[]) {
      const g = vehicleGeometry(t), n = SPEC[t].max, m = new THREE.InstancedMesh(g, cityMaterial({ kind: 'vehicle', roughness: 0.42, metalness: 0.05 }), n);
      const st = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iState', st); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor!.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.meshes.set(t, { m, st });
    }
    this.buildSignals();
  }

  create(type: VehicleType, color?: number, name?: string): Vehicle {
    const s = SPEC[type];
    const v: Vehicle = { id: this.ids++, type, color: new THREE.Color(color ?? this.rng.pick(PAINT)), name: name ?? s.label, len: s.len, w: s.w, vmax: s.speed * this.rng.range(0.92, 1.08), state: 'gone', lane: null, conn: null, s: 0, v: 0, a: 0, route: [], ri: 0, goalS: 0, goalSpot: null, onArrive: null, spot: null, access: null, path: 0, lat: 0, latGoal: 0, pull: 0, x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0, hold: 0, hazard: false, siren: false, crashed: false, crashTilt: 0, wait: 0, arrived: 0, selected: false, purpose: 'Parked', passengers: 0, driver: -1, visible: true, born: this.time, base: null, over: null, blind: null };
    this.list.push(v); return v;
  }
  remove(v: Vehicle): void {
    this.detach(v); if (v.spot) { v.spot.taken = false; v.spot = null; } if (v.goalSpot) { if (!v.goalSpot.hidden) v.goalSpot.taken = false; v.goalSpot = null; }
    v.state = 'gone'; const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1);
  }
  /** Lift a vehicle off the road and set it down in a parking spot. */
  tow(v: Vehicle, sp: ParkingSpot | null): void { this.detach(v); this.uncrash(v); v.onArrive = null; if (v.goalSpot && !v.goalSpot.hidden && v.goalSpot !== sp) v.goalSpot.taken = false; v.goalSpot = null; v.siren = false; v.hold = 0; if (sp) this.parkAt(v, sp); else this.remove(v); }
  private detach(v: Vehicle): void {
    if (v.lane) { const i = v.lane.cars.indexOf(v); if (i >= 0) v.lane.cars.splice(i, 1); }
    if (v.conn) { const i = v.conn.cars.indexOf(v); if (i >= 0) v.conn.cars.splice(i, 1); v.conn.to.inbound = Math.max(0, v.conn.to.inbound - v.len - 1.6); }
    v.lane = null; v.conn = null;
  }
  parkAt(v: Vehicle, sp: ParkingSpot): void { v.spot = sp; if (!sp.hidden) sp.taken = true; v.state = 'parked'; v.x = sp.x; v.z = sp.z; v.h = sp.heading; v.y = 0.27; v.v = 0; v.visible = !sp.hidden; v.access = accessOf(sp); }

  /** Put a vehicle straight onto a lane (used for the opening scene and bus fleet). */
  placeOnLane(v: Vehicle, lane: Lane, s: number): boolean {
    if (lane.cars.some((c) => Math.abs(c.s - s) < (c.len + v.len) / 2 + 2)) return false;
    v.lane = lane; v.s = s; v.state = 'lane'; v.visible = true; lane.cars.push(v); lane.cars.sort((a, b) => b.s - a.s); v.route = [lane.ed]; v.ri = 0; this.pose(v, 0.016, true); return true;
  }

  /** Drive to a parking spot (or to a point on an edge). Returns false if unreachable. */
  drive(v: Vehicle, to: { spot: ParkingSpot } | { ed: number; s: number }, purpose: string, onArrive: ((v: Vehicle) => void) | null): boolean {
    let ed: number, s: number, spot: ParkingSpot | null = null;
    if ('spot' in to) { const a = accessOf(to.spot); if (!a) return false; ed = a.lane.ed; s = a.s; spot = to.spot; } else { ed = to.ed; s = to.s; }
    let from: number, startS: number;
    if (v.state === 'parked') { v.access ??= v.spot ? accessOf(v.spot) : null; if (!v.access) return false; from = v.access.lane.ed; startS = v.access.s; }
    else if (v.lane) { from = v.lane.ed; startS = v.s; } else if (v.conn) { from = v.conn.to.ed; startS = 0; } else return false;
    const route = findRoute(from, ed, s > startS + 6); if (!route) return false;
    if (v.goalSpot && !v.goalSpot.hidden && v.goalSpot !== spot) v.goalSpot.taken = false;
    if (spot && !spot.hidden) spot.taken = true;
    v.route = route; v.ri = v.conn ? -1 : 0; v.goalS = s; v.goalSpot = spot; v.onArrive = onArrive; v.purpose = purpose; v.wait = 0; v.arrived = 0;
    if (v.state === 'parked') { v.state = 'exit'; v.path = v.access!.len; v.v = 0; }
    return true;
  }
  private reroute(v: Vehicle): void {
    if (!v.route.length || v.ri >= v.route.length - 1 || !v.lane) return;
    const goal = v.route[v.route.length - 1], r = findRoute(v.lane.ed, goal, false); if (r) { v.route = r; v.ri = 0; }
  }

  /** Nothing moves: take any free exit and find the way from there. */
  private escape(v: Vehicle, d: number): void {
    v.wait = 5; const goal = v.route[v.route.length - 1], now = v.route[v.ri + 1]; if (v.type !== 'bus') for (const c of this.rng.shuffle([...v.lane!.out])) { if (c.to.ed === now) continue; const t = c.to.cars[c.to.cars.length - 1]; if (t && t.s - t.len / 2 - c.to.inbound < v.len + 6) continue; const r = findRoute(c.to.ed, goal, c.to.ed !== goal || v.goalS > 8); if (r && r.length < 14) { v.route = [v.lane!.ed, ...r]; v.ri = 0; return; } } void d; this.reroute(v);
  }

  /** Can this vehicle claim the junction ahead? */
  private pick(v: Vehicle): Connector | null {
    const next = v.route[v.ri + 1]; if (next === undefined) return null; let best: Connector | null = null, score = 1e9;
    for (const c of v.lane!.out) {
      if (c.to.ed !== next) continue; const after = v.route[v.ri + 2]; let want = c.to.k;
      if (after !== undefined) { const t = neighbours(next).find((q) => q.ed === after)?.turn ?? 0; want = t < 0 ? 0 : t > 0 ? 9 : v.lane!.k; } else want = 9;
      if (v.type === 'bus') want = 9;
      const tail = c.to.cars[c.to.cars.length - 1], q = Math.abs(Math.min(want, c.to.edge.lanes - 1) - c.to.k) * 9 + c.to.cars.length * 1.4 + (tail && tail.v < 1 && tail.s < 9 ? 12 : 0);
      if (q < score) { score = q; best = c; }
    }
    return best;
  }
  private canEnter(v: Vehicle, c: Connector, dist: number): boolean {
    const n = c.node, l = v.lane!, axis = l.edge.axis, power = this.powerOf(n) > 0.5, siren = v.siren;
    const tail = c.to.cars[c.to.cars.length - 1];
    const room = tail ? tail.s - tail.len / 2 : 99; if (!siren && room - c.to.inbound < v.len + 1.8 && !(tail && tail.v > 5)) return false;
    const inX = crossings[n.id][(c.dirIn + 2) % 4], outX = crossings[n.id][c.dirOut];
    if (pedBlocks(inX, l) || pedBlocks(outX, c.to)) return false;
    if (siren) return !c.conflicts.some((k) => k.cars.some((o) => o.v > 2 || o.siren));
    if (this.priority[n.id] > this.time && v.wait < 9) return false;
    for (const k of c.conflicts) if (k.cars.length) return false;
    if (n.signal && power) {
      const sg = signal(n, axis, this.time); if (sg.c === 'r') return false;
      if (sg.c === 'y' && dist < 40 && !(v.v > 5 && dist < 5) && !(c.turn < 0 && dist < 3 && v.wait > 1)) return false;
      if (c.turn < 0) { // left turns give way to oncoming traffic
        const opp = n.arms[c.dirIn]; if (opp && sg.c === 'g') { const oed = opp.id * 2 + (opp.b === n ? 0 : 1); for (const ol of lanesOf[oed]) { const h = ol.cars[0]; if (h && ol.len - h.s < 17 && !h.crashed && h.hold <= 0 && !(h.v < 0.4 && v.wait > 9)) { const nx = h.route[h.ri + 1]; const t = nx === undefined ? 0 : neighbours(oed).find((q) => q.ed === nx)?.turn ?? 0; if (t >= 0) return false; } } }
      }
      return true;
    }
    // unsignalled: slow down, watch the kerb, first come first served
    if (inX && inX.waiting > 0 && v.wait < 6) return false; if (outX && outX.waiting > 0 && v.wait < 6 && n.degree < 3) return false;
    if (n.degree < 3) return true;
    if (v.v > 4.2 || dist > 4) return false;
    if (!v.arrived) v.arrived = this.time;
    for (let d = 0; d < 4; d++) { const e = n.arms[d]; if (!e) continue; const ed = e.id * 2 + (e.b === n ? 0 : 1); if (ed === l.ed) continue; for (const ol of lanesOf[ed]) { const h = ol.cars[0]; if (h && h.arrived && h.arrived < v.arrived && h.wait < 5 && !h.crashed) return false; } }
    return true;
  }

  /** Sirens nearby: people stay on the kerb. */
  cleared(n: RoadNode): boolean { return this.priority[n.id] > this.time; }
  private blocked(a: Vehicle): boolean { return a.crashed || a.hold > 2.5 || (a.state === 'enter' && a.v < 0.6); }
  private swap(v: Vehicle, to: Lane): void { const l = v.lane!; l.cars.splice(l.cars.indexOf(v), 1); let i = to.cars.findIndex((c) => c.s < v.s); if (i < 0) i = to.cars.length; to.cars.splice(i, 0, v); v.lat += l.lat - to.lat; v.lane = to; v.wait = 0; }
  /** Change lane, or swing round an obstacle when the other side is free. */
  private sidestep(v: Vehicle, a: Vehicle, gap: number, dt: number): void {
    const l = v.lane!, e = l.edge, stuck = this.blocked(a); if (gap > 11 || v.over || v.blind || v.v > 5) return;
    if (e.lanes === 2) {
      const o = lanesOf[l.ed][1 - l.k], ahead = (q: Lane): number => q.cars.filter((c) => c.s > v.s && c.v < 3).length; if (!stuck && !(v.type !== 'bus' && a.v < 0.4 && l.len - v.s > 15 && ahead(o) + 1 < ahead(l) && this.rng.chance(dt * 1.5))) return; if (l.len - v.s < v.len + 5 || v.s < v.len) return;
      if (o.cars.every((c) => c.s - v.s > (c.len + v.len) / 2 + 1.2 || v.s - c.s > (c.len + v.len) / 2 + 1 + c.v * 0.9)) this.swap(v, o); return;
    }
    if (!stuck || e.hump || a.s > l.len - 9) return; const need = gap + a.len + v.len + 7;
    if (lanesOf[l.ed ^ 1][0].cars.every((c) => { const r = (c.x - v.x) * l.dx + (c.z - v.z) * l.dz; return r < -c.len || r > need + c.v * 4 + 3 || c.crashed || c.hold > 5; }) && l.cars.every((c) => c === v || c === a || Math.abs(c.s - (a.s + (a.len + v.len) / 2 + 2)) > (c.len + v.len) / 2 || this.blocked(c))) v.over = a;
  }

  private idm(v: Vehicle, v0: number, gap: number, lead: number): number {
    const a = 4.6, b = 6.5, s0 = 1.5, dv = v.v - lead, s = s0 + Math.max(0, v.v * 0.75 + (v.v * dv) / (2 * Math.sqrt(a * b)));
    return a * (1 - Math.pow(v.v / Math.max(0.1, v0), 4) - (s / Math.max(0.12, gap)) ** 2);
  }

  update(dt: number): void {
    this.time += dt; const rain = 1 - G.uWet.value * 0.16 - G.uSnow.value * 0.3;
    for (const n of crossings) for (const c of n) if (c && c.busy > 0) c.busy -= dt;
    // emergency corridor
    for (const v of this.list) v.pull = 0;
    for (const e of this.list) {
      if (!e.siren || (e.state !== 'lane' && e.state !== 'conn') || e.hold > 0) continue;
      const eds = e.lane ? [e.lane.ed, e.lane.ed ^ 1] : [e.conn!.to.ed, e.conn!.from.ed]; if (e.route[e.ri + 1] !== undefined) eds.push(e.route[e.ri + 1]);
      for (const ed of eds) for (const l of lanesOf[ed]) for (const c of l.cars) { if (c === e || c.siren || c.crashed) continue; const f = (c.x - e.x) * Math.sin(e.h) + (c.z - e.z) * Math.cos(e.h); if (f > -7 && f < 42) c.pull = 1; }
      const ed = e.lane?.ed; if (ed !== undefined && e.lane!.len - e.s < 34) this.priority[headNode(ed).id] = this.time + 0.5; if (e.conn) this.priority[e.conn.node.id] = this.time + 0.5;
      const nx = e.route[e.ri + 1]; if (nx !== undefined && e.conn) this.priority[headNode(nx).id] = this.time + 0.4;
    }
    let slow = 0, mv = 0;
    for (const l of lanes) {
      const cars = l.cars; for (let i = 1; i < cars.length; i++) { const c = cars[i]; let j = i - 1; while (j >= 0 && cars[j].s < c.s) { cars[j + 1] = cars[j]; j--; } cars[j + 1] = c; }
    }
    for (const v of [...this.list]) {
      if (v.state === 'lane' || v.state === 'conn') { this.advance(v, dt, rain); mv++; if (v.v < 1 && v.hold <= 0) slow++; }
      else if (v.state === 'enter' || v.state === 'exit') { this.manoeuvre(v, dt); mv++; }
      if (v.state !== 'gone') this.pose(v, dt);
    }
    this.moving = mv; const target = mv ? clamp(((slow / mv) * 1.25 - 0.12) * clamp(mv / 60, 0.3, 1.2)) : 0; this.congestion = damp(this.congestion, target, 0.35, dt);
    // slowly learned jam costs steer new routes around trouble
    if (Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) for (let ed = 0; ed < lanesOf.length; ed++) { let c = 0, blocked = 0; for (const l of lanesOf[ed]) for (const k of l.cars) { if (k.v < 1) c += 1.6; if (k.crashed || (k.siren && k.hold > 0)) blocked += 70; } penalty[ed] = penalty[ed] * 0.8 + (c + blocked) * 0.2 * 1.4; }
  }

  private advance(v: Vehicle, dt: number, rain: number): void {
    if (v.crashed) { v.v = 0; return; }
    if (v.hold > 0) { v.hold -= dt; v.v = Math.max(0, v.v - 9 * dt); v.a = -2; this.creep(v, dt); return; }
    let acc: number;
    if (v.lane) {
      const l = v.lane, e = l.edge; let v0 = (e.lanes === 2 ? 11.5 : 8.8) * v.vmax * rain; if (v.siren) v0 = (e.lanes === 2 ? 13 : 11) * v.vmax * 0.9;
      if (v.pull) v0 = Math.min(v0, 1.6);
      let gap = 200, lead = 0; const i = l.cars.indexOf(v), front = v.s + v.len / 2;
      if (v.over && (!this.blocked(v.over) || v.over.lane !== l || v.s - v.len / 2 > v.over.s + v.over.len / 2 + 0.8)) v.over = null;
      if (v.blind) { const a = v.blind; if (a.lane !== l || (a.hold <= 0 && a.v > 3)) { v.blind = null; this.impact = null; } else if (front >= a.s - a.len / 2 - 0.1) { this.collide(a, v); return; } }
      if (v.blind) v0 = Math.max(v0, 9); else if (!v.siren) { let j = i - 1; while (v.over && j >= 0 && this.blocked(l.cars[j])) j--; const a = l.cars[j]; if (a) { gap = a.s - a.len / 2 - front; lead = a.v; if (a.v < 1) { this.sidestep(v, a, gap, dt); if (v.lane !== l) return; } }
        if (v.over) v0 = Math.min(v0, 5.5); else if (e.lanes === 1) for (const o of lanesOf[l.ed ^ 1][0].cars) if (o.over) { const g = (o.x - v.x) * l.dx + (o.z - v.z) * l.dz - (o.len + v.len) / 2; if (g > 0 && g < gap) { gap = g; lead = 0; } } }
      else if (v.siren) for (let k = i - 1; k >= 0; k--) { const a = l.cars[k]; if (a.siren && a.hold <= 0 && a.type === v.type) { gap = a.s - a.len / 2 - front; lead = a.v; break; } }
      const last = v.ri >= v.route.length - 1;
      if (last) { const g = v.goalS - v.s + 0.9; if (g < gap) { gap = g; lead = 0; if (!v.siren) v0 = Math.min(v0, 3.2 + Math.max(0, v.goalS - v.s) * 0.5); }
        if (v.goalS - v.s < 0.75 && v.v < 2.2) { this.reachGoal(v); return; } if (v.s > v.goalS + 2) { this.reachGoal(v); return; } }
      else {
        const d = l.len - 0.3 - front; const head = v.siren || !l.cars.slice(0, i).some((c) => !c.siren);
        // whoever left this lane just before us may still be nosing over the stop line
        if (head && d < 24) for (const k of l.out) for (const o of k.cars) { const g = l.len - front + o.s - o.len / 2; if (g > -2.5 && g < gap && o.s < 9 && !(v.siren && !o.siren)) { gap = Math.max(0.25, g); lead = o.v; } }
        if (head && d < (v.v * v.v) / 9 + 5.5) {
          const c = this.pick(v);
          if (c && this.canEnter(v, c, d)) {
            if (v.s >= l.len - 0.05) { l.cars.splice(l.cars.indexOf(v), 1); v.lane = null; v.conn = c; v.state = 'conn'; v.s = Math.max(0, v.s - l.len); c.cars.push(v); c.to.inbound += v.len + 1.6; v.wait = 0; v.arrived = 0; }
            else {
              if (c.turn) v0 = Math.min(v0, 5.4); if (!v.lane) return;
              if (front >= l.len - 0.35) { l.cars.splice(l.cars.indexOf(v), 1); v.lane = null; v.conn = c; v.state = 'conn'; v.s = v.s - l.len; c.cars.push(v); c.to.inbound += v.len + 1.6; v.wait = 0; v.arrived = 0; }
            }
          } else if (d < gap) { gap = d + 1.3; lead = 0; if (v.v < 0.6) v.wait += dt; if (v.wait > 14) this.escape(v, d); }
        }
      }
      acc = this.idm(v, v0, gap, lead);
      if (v.siren && v.v < 1.2 && gap > 3) acc = 4;
    } else {
      const c = v.conn!; let v0 = (c.turn === 0 ? 9.5 : c.turn > 0 ? 4.8 : 5.8) * v.vmax * rain, gap = 200, lead = 0; const front = v.s + v.len / 2;
      if (v.siren) v0 = Math.max(v0, c.turn ? 6.5 : 11);
      if (v.s < 0) { /* still nosing over the stop line */ }
      for (const o of c.cars) if (o !== v && o.s > v.s) { const g = o.s - o.len / 2 - front; if (g < gap) { gap = g; lead = o.v; } }
      const t = c.to.cars[c.to.cars.length - 1]; if (t && !(v.siren && !(t.siren && t.hold <= 0))) { const g = c.len - front + t.s - t.len / 2; if (g < gap) { gap = g; lead = t.v; } }
      const x = crossings[c.node.id][c.dirOut]; if (front < c.len - 3.2 && pedBlocks(x, c.to)) { const g = c.len - 3.6 - front; if (g < gap) { gap = Math.max(g, 0.2); lead = 0; } }
      acc = this.idm(v, v0, gap, lead);
      const inX = crossings[c.node.id][(c.dirIn + 2) % 4]; if (inX && v.s - v.len / 2 < 3.6) inX.busy = 0.25; if (x && front > c.len - 4) x.busy = 0.25;
      if (v.s >= c.len) { c.cars.splice(c.cars.indexOf(v), 1); c.to.inbound = Math.max(0, c.to.inbound - v.len - 1.6); v.conn = null; v.lane = c.to; v.state = 'lane'; v.s -= c.len; c.to.cars.push(v); v.ri++; }
    }
    acc = clamp(acc, -11, 4.6); v.a = damp(v.a, acc, 12, dt); v.v = Math.max(0, v.v + acc * dt); v.s += v.v * dt;
    if (v.lane && v.v < 0.25) { if (this.time - v.born > 20) v.wait += dt * 0.25; } else if (v.v > 2) v.wait = 0;
    if (v.conn && v.v < 0.2) { v.wait += dt; if (v.wait > 28 && !v.selected && !v.siren && v.type !== 'bus') this.giveUp(v); }
  }
  /** Last-resort valve: a car stuck across a junction for ages quietly leaves the board. */
  private giveUp(v: Vehicle): void { const cb = v.onArrive; v.onArrive = null; const sp = v.goalSpot; this.detach(v); if (sp) { v.goalSpot = null; this.parkAt(v, sp); cb?.(v); } else if (v.type === 'taxi') this.remove(v); }
  private creep(v: Vehicle, dt: number): void { if (v.v > 0) { v.s += v.v * dt; if (v.lane && v.s > v.lane.len - v.len / 2) v.v = 0; } }
  private reachGoal(v: Vehicle): void {
    if (v.goalSpot) { v.access = accessOf(v.goalSpot); v.state = 'enter'; v.path = 0; return; }
    const cb = v.onArrive; v.onArrive = null; v.v = 0; if (v.hold <= 0) v.hold = 0.5; cb?.(v);
  }
  private manoeuvre(v: Vehicle, dt: number): void {
    const a = v.access!; const l = a.lane;
    if (v.state === 'enter') {
      const left = a.len - v.path, g = clamp(left * 1.3 + 0.35, 0.35, 4.2); v.a = v.v > g ? -3 : 1; v.v = damp(v.v, g, 5, dt); v.path += v.v * dt;
      if (v.lane && v.path > a.len * 0.42) { l.cars.splice(l.cars.indexOf(v), 1); v.lane = null; }
      if (v.path >= a.len - 0.04) { const sp = v.goalSpot!; v.goalSpot = null; if (v.lane) { l.cars.splice(l.cars.indexOf(v), 1); v.lane = null; } if (v.spot && v.spot !== sp) v.spot.taken = false; v.v = 0; this.parkAt(v, sp); v.purpose = 'Parked'; const cb = v.onArrive; v.onArrive = null; cb?.(v); }
    } else {
      if (!v.lane) { // wait for a gap, then back out
        const clear = l.cars.every((c) => (c.s - a.s > (c.len + v.len) / 2 + 1.5) || (a.s - c.s > (c.len + v.len) / 2 + 2 + c.v * 2.1)) && l.inbound < (a.s > 14 ? 99 : 0.1);
        if (!clear && !v.siren) { v.wait += dt; if (v.wait < 14) return; }
        if (!clear && l.cars.some((c) => Math.abs(c.s - a.s) < (c.len + v.len) / 2 + 0.4)) return;
        v.lane = l; v.s = a.s; l.cars.push(v); v.wait = 0; v.visible = true; if (v.spot) { v.spot.taken = false; }
      }
      const g = clamp(v.path * 1.2 + 0.4, 0.4, v.siren ? 5 : 3); v.v = damp(v.v, g, 4, dt); v.a = 0.5; v.path -= v.v * dt;
      if (v.path <= 0.03) { v.path = 0; v.state = 'lane'; v.v = 0; v.spot = null; v.access = null; v.born = this.time; }
    }
  }

  private pose(v: Vehicle, dt: number, snap = false): void {
    let y = 0, nx = v.x, nz = v.z, h = v.h, slope = 0;
    if (v.state === 'parked') { v.pitch = damp(v.pitch, 0, 5, dt); v.roll = 0; return; }
    if (v.state === 'enter' || v.state === 'exit') { const a = v.access!; if (v.state === 'exit' && !v.lane) return; sample(a.pts, a.n, v.path, tmp); nx = tmp.x; nz = tmp.z; h = tmp.h; y = 0.27 * clamp((v.path / a.len - 0.35) * 5); v.lat = 0; }
    else {
      const l = v.lane; let ox = 0, oz = 0;
      if (l) {
        nx = l.x + l.dx * v.s; nz = l.z + l.dz * v.s; h = Math.atan2(l.dx, l.dz); ox = -l.dz; oz = l.dx; y = laneHeight(l, v.s); if (l.edge.hump) slope = (laneHeight(l, v.s + 1.2) - laneHeight(l, v.s - 1.2)) / 2.4;
        v.latGoal = v.crashed ? v.latGoal : v.over ? -3.7 : v.siren && v.hold > 0 ? 0.9 : v.siren && v.hold <= 0 && v.v > 0.1 ? -(l.lat - 0.15) : v.pull ? (l.edge.lanes === 2 && l.k === 0 ? 1.05 : 0.95) : v.hold > 0 && v.type === 'bus' ? 0.35 : v.siren ? v.latGoal : 0;
      } else {
        const c = v.conn!; if (v.s < 0) { nx = c.from.x + c.from.dx * (c.from.len + v.s); nz = c.from.z + c.from.dz * (c.from.len + v.s); h = Math.atan2(c.from.dx, c.from.dz); } else { sample(c.pts, PTS, v.s, tmp); nx = tmp.x; nz = tmp.z; h = tmp.h; } ox = -Math.cos(h); oz = Math.sin(h); if (!v.siren) v.latGoal = 0; else v.latGoal *= 0.9;
      }
      const pl = v.lat; v.lat = snap ? v.latGoal : v.lat + clamp((v.latGoal - v.lat) * 3 * dt, -2.6 * dt, 2.6 * dt); nx += ox * v.lat; nz += oz * v.lat;
      if (!snap && v.v > 0.5) h -= clamp((v.lat - pl) / dt / Math.max(3, v.v), -0.4, 0.4); h += v.crashTilt;
    }
    const dh = wrapAngle(h - v.h); v.x = nx; v.z = nz; v.y = snap ? y : damp(v.y, y, 16, dt); v.h = snap ? h : v.h + dh * (1 - Math.exp(-14 * dt));
    v.pitch = damp(v.pitch, clamp(-v.a * 0.009, -0.05, 0.06) - Math.atan(slope), 8, dt); v.roll = damp(v.roll, clamp((dh / Math.max(dt, 0.001)) * v.v * 0.006, -0.06, 0.06), 6, dt);
  }

  /** Set up a rear-end collision: the leader brakes hard and the follower notices too late. */
  stageCrash(near: { x: number; z: number } | undefined, onImpact: (a: Vehicle, b: Vehicle) => void): { x: number; z: number } | null {
    let best: [Vehicle, Vehicle] | null = null, score = 1e9;
    for (const l of lanes) for (let i = 1; i < l.cars.length; i++) {
      const a = l.cars[i - 1], b = l.cars[i]; if ([a, b].some((q) => q.crashed || q.siren || q.blind || q.type === 'bus' || q.state !== 'lane' || q.hold > 0 || q.selected || q.over)) continue; if (a.s < 12 || a.s > l.len - 6 - a.v * 0.7 || b.s < 4) continue;
      const g = a.s - b.s - (a.len + b.len) / 2, q = g + (near ? Math.hypot(a.x - near.x, a.z - near.z) * 0.6 : Math.hypot(a.x, a.z) * 0.1) + (b.v < 3 ? 18 : 0) + (l.edge.lanes === 2 ? 0 : 6); if (g < 46 && q < score) { score = q; best = [a, b]; }
    }
    if (!best) return null; const [a, b] = best; a.hold = 5; b.blind = a; b.purpose = 'Looking at the phone'; this.impact = onImpact; return { x: a.x, z: a.z };
  }
  private impact: ((a: Vehicle, b: Vehicle) => void) | null = null;
  private collide(a: Vehicle, b: Vehicle): void { b.blind = null; a.hold = 0; b.s = a.s - (a.len + b.len) / 2 + 0.35; for (const [q, t, o] of [[a, 0.42, 0.25], [b, -0.3, -0.4]] as const) { q.crashed = true; q.v = 0; q.hazard = true; q.crashTilt = t; q.latGoal = o; q.purpose = 'Collision'; } this.impact?.(a, b); this.impact = null; }
  uncrash(v: Vehicle): void { v.crashed = false; v.hazard = false; v.crashTilt = 0; v.latGoal = 0; }

  /** Nearest lane position to a world point, optionally on the kerb lane only. */
  nearestLane(x: number, z: number, minLen = 12): { lane: Lane; s: number; d: number } {
    let best = lanes[0], bs = 0, bd = 1e9;
    for (const l of lanes) { if (l.k !== l.edge.lanes - 1 || l.len < minLen) continue; const s = clamp((x - l.x) * l.dx + (z - l.z) * l.dz, 5, l.len - 6), d = Math.hypot(l.x + l.dx * s - x, l.z + l.dz * s - z); if (d < bd) { bd = d; best = l; bs = s; } }
    return { lane: best, s: bs, d: bd };
  }

  /* ------------------------------------------------------------ rendering */
  render(field: LightField): void {
    const count = new Map<VehicleType, number>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const dusk = clamp(Math.max(G.uNight.value, G.uGloom.value * 0.8, G.uRain.value * 0.6)), t = G.uTime.value, lit = dusk > 0.25;
    for (const v of this.list) {
      if (v.state === 'gone' || (v.state === 'parked' && !v.visible)) continue; const r = this.meshes.get(v.type)!, i = count.get(v.type) ?? 0; if (i >= SPEC[v.type].max) continue; count.set(v.type, i + 1);
      e.set(v.pitch, v.h, v.roll + (v.crashed ? 0.02 : 0)); m.compose(p.set(v.x, v.y, v.z), q.setFromEuler(e), one); r.m.setMatrixAt(i, m); r.m.setColorAt(i, v.color);
      const on = v.state !== 'parked' || v.siren, turn = v.lane && v.lane.len - v.s < 16 && v.route[v.ri + 1] !== undefined ? this.turnOf(v) : v.conn ? v.conn.turn : v.state === 'enter' ? 1 : 0;
      const j = i * 4, S = r.st.array as Float32Array; S[j] = on ? 1 : 0; S[j + 1] = v.selected ? -1 : on && (v.a < -0.8 || v.v < 0.15) ? 1 : 0; S[j + 2] = v.hazard || (v.hold > 0.6 && v.type !== 'bus') || v.type === 'tow' ? 2 : turn; S[j + 3] = v.siren ? 1 : 0;
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      if (lit && on && !v.crashed) { field.cone(v.x + fx * v.len * 0.46, v.z + fz * v.len * 0.46, 13, v.h, 0.95 * dusk, 0.8 * dusk, 0.52 * dusk); if (S[j + 1] > 0) field.pool(v.x - fx * v.len * 0.62, v.z - fz * v.len * 0.62, 2.8, 0.85 * dusk, 0.05, 0.03); }
      if (v.siren) { const k = (t * 2.4) % 1 < 0.5, g = 0.45 + dusk * 0.75; if (SPEC[v.type].amber) field.pool(v.x, v.z, 11, (k ? 1.1 : 0.3) * g, (k ? 0.6 : 0.16) * g, 0.04); else field.pool(v.x, v.z, 13, k ? 1.3 * g : 0.04, 0.06 * g, k ? 0.04 : 1.7 * g); }
    }
    for (const [type, { m: im, st }] of this.meshes) { im.count = count.get(type) ?? 0; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; st.needsUpdate = true; }
    this.renderSignals(field, dusk);
  }
  private turnOf(v: Vehicle): number { return neighbours(v.lane!.ed).find((q) => q.ed === v.route[v.ri + 1])?.turn ?? 0; }

  private buildSignals(): void {
    const mats: THREE.Matrix4[] = [], poles: THREE.Matrix4[] = [];
    for (const n of nodes) { if (!n.signal) continue; for (let d = 0; d < 4; d++) { if (!n.arms[d]) continue; // the pole stands on the right of traffic approaching along this arm
      const dx = [1, 0, -1, 0][d], dz = [0, 1, 0, -1][d], hw = d % 2 ? n.hx : n.hz, hc = d % 2 ? n.hz : n.hx, x = n.x + dx * (hc + 3.4) + dz * (hw + 0.6), z = n.z + dz * (hc + 3.4) - dx * (hw + 0.6), rot = Math.atan2(dx, dz);
      const base = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0.2, z); poles.push(base);
      for (let k = 0; k < 3; k++) for (const off of hw > 5 ? [0, 1] : [0]) { mats.push(new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeTranslation(off ? -4.2 : 0, (off ? 5.15 : 3.95) - k * 0.52, 0.24))); this.bulbInfo.push({ node: n, axis: d % 2, slot: k }); } } }
    const b = new Builder(); b.cyl(0, 0, 0, 0.16, 0.1, 5.3, 6, 0x4c5563); b.box(0, 2.6, 0, 0.62, 1.75, 0.42, 0x2f333e); const g1 = b.build(); const im = new THREE.InstancedMesh(g1, cityMaterial({ kind: 'plain' }), poles.length); poles.forEach((q, i) => im.setMatrixAt(i, q)); im.castShadow = true; im.computeBoundingSphere(); this.group.add(im);
    const wide = poles.filter((_, i) => { let c = 0; for (const n of nodes) { if (!n.signal) continue; for (let d = 0; d < 4; d++) { if (!n.arms[d]) continue; if (c === i) return (d % 2 ? n.hx : n.hz) > 5; c++; } } return false; });
    const a = new Builder(); a.beam([0, 5.2, 0], [-4.4, 5.35, 0], 0.16, 0x4c5563).box(-4.2, 3.8, 0, 0.62, 1.75, 0.42, 0x2f333e); const am = new THREE.InstancedMesh(a.build(), cityMaterial({ kind: 'plain' }), wide.length); wide.forEach((q, i) => am.setMatrixAt(i, q)); am.castShadow = true; am.computeBoundingSphere(); this.group.add(am);
    const bg = new THREE.SphereGeometry(0.21, 8, 6); const cc = new Float32Array(bg.getAttribute('position').count * 3).fill(1); bg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); this.bulbGlow = new THREE.InstancedBufferAttribute(new Float32Array(mats.length), 1); bg.setAttribute('iGlow', this.bulbGlow);
    this.bulbs = new THREE.InstancedMesh(bg, cityMaterial({ kind: 'puff', snow: false }), mats.length); mats.forEach((q, i) => { this.bulbs.setMatrixAt(i, q); this.bulbs.setColorAt(i, new THREE.Color([0xff3b2f, 0xffb52e, 0x35e07a][this.bulbInfo[i].slot])); }); this.bulbs.computeBoundingSphere(); this.group.add(this.bulbs);
  }
  private renderSignals(field: LightField, dusk: number): void {
    const g = this.bulbGlow.array as Float32Array, blink = (this.time * 1.4) % 1 < 0.5;
    for (let i = 0; i < this.bulbInfo.length; i++) {
      const { node, axis, slot } = this.bulbInfo[i], on = this.powerOf(node) > 0.5; let lit = false;
      if (on) { const c = signal(node, axis, this.time).c; lit = (c === 'r' && slot === 0) || (c === 'y' && slot === 1) || (c === 'g' && slot === 2); } else lit = slot === 1 && blink;
      g[i] = lit ? 2.4 + dusk * 1.6 : -0.82;
      if (lit && dusk > 0.3) { const e = this.bulbs.instanceMatrix.array as Float32Array; const C = [[0.75, 0.08, 0.05], [0.7, 0.4, 0.06], [0.06, 0.62, 0.26]][slot]; field.pool(e[i * 16 + 12], e[i * 16 + 14], 4.6, C[0] * dusk, C[1] * dusk, C[2] * dusk); }
    }
    this.bulbGlow.needsUpdate = true;
  }
  /** For the overlay: which directed edges are jammed. */
  jammed(): number { let n = 0; for (const p of penalty) if (p > 7) n++; return n; }
  roadName(v: Vehicle): string { const l = v.lane ?? v.conn?.to; return l ? ROADS[l.edge.axis][l.edge.axis === 0 ? l.edge.a.j : l.edge.a.i] : ''; }
}
export const ROADS = [
  ['North Ring', 'Foundry Street', 'Meridian Avenue', 'Willow Street', 'Riverside Avenue', 'Maple Street', 'Station Road'],
  ['West Ring', 'Depot Street', 'Heron Street', 'Grand Avenue', 'Carousel Street', 'Clover Street', 'East Ring'],
];
