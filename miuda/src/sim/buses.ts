import * as THREE from 'three';
import { Builder, FX } from '../render/builder';
import { cityMaterial } from '../render/materials';
import { LINES, stopSites, type StopSite } from '../city/lines';
import type { Citizen, Citizens } from './citizens';
import type { Traffic, Vehicle } from './traffic';
import type { Walkways } from './walkways';

export interface BusStop extends StopSite { queue: Citizen[] }
interface Bus { v: Vehicle; line: number; next: number; riders: Citizen[]; dwell: number }

/** Bus lines with real queues: people board, ride and get off where they need to. */
export class Buses {
  readonly stops: BusStop[] = [];
  readonly fleet: Bus[] = [];
  readonly group = new THREE.Group();
  walk!: Walkways; citizens!: Citizens;
  constructor(private traffic: Traffic) {
    const b = new Builder();
    for (const t of stopSites) {
      const { lane, s, rx, rz, side, face } = t, L = LINES[t.line]; this.stops.push({ ...t, queue: [] });
      if (lane.edge.hump) continue; b.fx(FX.none).push(lane.x + lane.dx * (s + 1) + rx * (side + 2.3), 0.22, lane.z + lane.dz * (s + 1) + rz * (side + 2.3), face);
      b.box(0, 2.45, 0.1, 4.6, 0.16, 1.5, L.color, 0xfaf6ee, true); for (const x of [-2.15, 2.15]) b.box(x, 0, -0.45, 0.12, 2.45, 0.12, 0x4c5563).box(x, 0, 0.65, 0.12, 2.45, 0.12, 0x4c5563); b.fx(FX.glass).panel(0, 0.4, 4.2, 1.9, -0.45, 0xa8d4dc).fx(FX.none).box(0, 0.45, -0.15, 3, 0.12, 0.45, 0xc98a55); b.fx(FX.sign, 0.2).box(2.15, 0.7, 0.1, 0.1, 1.4, 0.9, 0xffe9c0).fx(0); b.box(2.95, 0, 0.7, 0.1, 2.9, 0.1, 0x4c5563).box(2.95, 2.5, 0.7, 0.7, 0.7, 0.1, L.color); b.pop();
    }
    const m = new THREE.Mesh(b.build(), cityMaterial({ kind: 'city' })); m.castShadow = m.receiveShadow = true; this.group.add(m);
  }
  start(): void {
    LINES.forEach((L, line) => { const st = this.stops.filter((s) => s.line === line); for (const k of [0, 4, 8]) { const v = this.traffic.create('bus', L.color, `${L.name} bus`); if (!this.traffic.placeOnLane(v, st[k].lane, st[k].s - 0.5)) { this.traffic.remove(v); continue; } const bus: Bus = { v, line, next: k, riders: [], dwell: 0 }; this.fleet.push(bus); this.arrive(bus); } });
  }
  lineName(i: number): string { return LINES[i].name; }
  private arrive(b: Bus): void {
    const line = this.stops.filter((s) => s.line === b.line), s = line[b.next]; b.v.hold = 3.2; b.v.purpose = `At ${s.name}`; b.dwell = 3.2;
    for (const c of [...b.riders]) if (c.legs?.stopB === s) { b.riders.splice(b.riders.indexOf(c), 1); this.citizens.alight(c, s); b.v.hold += 0.35; }
    let n = 0; for (const c of [...s.queue]) { s.queue.splice(s.queue.indexOf(c), 1); if (c.state !== 'waitBus') continue; if (b.riders.length >= 26) { s.queue.push(c); break; } c.state = 'onBus'; c.bus = b.v; b.riders.push(c); n++; } b.v.hold += n * 0.4; b.v.passengers = b.riders.length;
  }
  update(): void {
    for (const b of this.fleet) { if (b.v.onArrive || b.v.hold > 0 || b.v.crashed) continue; const line = this.stops.filter((s) => s.line === b.line); b.next = (b.next + 1) % line.length; const s = line[b.next]; if (!this.traffic.drive(b.v, { ed: s.lane.ed, s: s.s }, `Next stop: ${s.name}`, () => this.arrive(b))) b.v.hold = 2; }
  }
  /** Best pair of stops on one line, if riding beats walking. */
  find(x0: number, z0: number, x1: number, z1: number): { stopA: BusStop; stopB: BusStop } | null {
    let best: { stopA: BusStop; stopB: BusStop } | null = null, bc = Math.abs(x1 - x0) + Math.abs(z1 - z0) - 40;
    for (let l = 0; l < LINES.length; l++) { const st = this.stops.filter((s) => s.line === l); for (const a of st) { const da = Math.abs(a.wx - x0) + Math.abs(a.wz - z0); if (da > 85 || a.queue.length > 8) continue; for (const b of st) { if (a === b) continue; const hop = (b.i - a.i + st.length) % st.length, c = da + Math.abs(b.wx - x1) + Math.abs(b.wz - z1) + hop * 11 + 14; if (hop < 8 && c < bc) { bc = c; best = { stopA: a, stopB: b }; } } } } return best;
  }
}
