import { Rng } from '../core/math';
import type { CityData, ParkingSpot } from '../city/data';
import type { Construction } from './construction';
import { accessOf, lanes } from './network';
import type { Traffic, Vehicle } from './traffic';
import type { VehicleType } from './models';

interface Haul { v: Vehicle; rest: number; leg: 'base' | 'out' | 'back' }

/** Freight, taxis, visitors and the ice-cream van: the traffic between the commutes. */
export class Services {
  private rng = new Rng(555); private hauls: Haul[] = []; private roam: { v: Vehicle; rest: number }[] = []; private targets: ParkingSpot[];
  constructor(private traffic: Traffic, private data: CityData, private works: Construction) {
    const cargo = data.spots.filter((s) => s.use === 'cargo'), kinds: VehicleType[] = ['truck', 'truck', 'tanker', 'van', 'truck', 'van', 'truck', 'van', 'tanker'];
    cargo.forEach((s, i) => { const v = traffic.create(kinds[i % kinds.length], [0xe8604c, 0x3d8b85, 0xf2b84b, 0x4f8fc4, 0xe8604c, 0xf2b84b, 0x7fb069, 0x3d8b85][i % 8]); v.base = s; traffic.parkAt(v, s); this.hauls.push({ v, rest: 2 + i * 3.5, leg: 'base' }); });
    this.targets = data.spots.filter((s) => (s.use === 'work' && s.hidden) || s.use === 'public');
    for (let i = 0; i < 46; i++) { const type: VehicleType = i < 7 ? 'taxi' : i === 7 ? 'icecream' : this.rng.pick(['sedan', 'hatch', 'suv', 'hatch', 'pickup', 'van', 'sedan'] as const); const v = traffic.create(type, i < 7 ? 0xf6c544 : undefined, i === 7 ? 'Two Scoops van' : i < 7 ? `Taxi No. ${i + 1}` : 'Visitor'); this.roam.push({ v, rest: i * 0.4 }); }
  }
  /** Opening scene: cars are already out and about. */
  scatter(n: number): void { let k = 0; for (const r of this.roam) { const l = this.rng.pick(lanes.filter((q) => q.len > 16)); if (k++ < n && this.traffic.placeOnLane(r.v, l, this.rng.range(4, l.len - 8))) { r.v.v = 6; this.send(r); } else this.hide(r.v); } for (const h of this.hauls.slice(0, 4)) h.rest = 0; }
  private hide(v: Vehicle): void { const s = this.rng.pick(this.targets.filter((q) => q.hidden && accessOf(q))); this.traffic.parkAt(v, s); }
  private send(r: { v: Vehicle; rest: number }): void { for (let i = 0; i < 4; i++) { const s = this.rng.pick(this.targets); if (s.taken || !accessOf(s) || (r.v.type === 'van' && !s.hidden)) continue; const b = this.data.buildings[s.building]; if (this.traffic.drive(r.v, { spot: s }, r.v.type === 'taxi' ? `Fare to ${b?.name ?? 'town'}` : r.v.type === 'icecream' ? 'Following the sunshine' : `Heading to ${b?.name ?? 'the shops'}`, () => { r.rest = this.rng.range(3, r.v.type === 'taxi' ? 9 : 30); })) return; } r.rest = 4; }
  /** Share of visitors that should be on the road for this hour. */
  static demand(h: number): number { const rush = (c: number, w: number): number => Math.exp(-(((h - c) / w) ** 2)); return 0.16 + 0.95 * rush(8.3, 1.2) + 1 * rush(17.6, 1.5) + 0.5 * rush(13, 2.6) + 0.28 * rush(20.8, 1.8); }

  update(dt: number, hour: number): void {
    const want = Math.min(1, Services.demand(hour)) * this.roam.length; let out = this.roam.filter((r) => r.v.state !== 'parked').length;
    for (const r of this.roam) { if (r.v.state !== 'parked' || r.v.onArrive) { if (r.v.state === 'lane' && !r.v.onArrive && !r.v.crashed) this.send(r); continue; } r.rest -= dt; if (r.rest <= 0 && out < want) { this.send(r); out++; } }
    for (const h of this.hauls) {
      const v = h.v; if (v.crashed) continue;
      if (h.leg === 'base' && v.state === 'parked') { h.rest -= dt; if (h.rest > 0 || hour < 5 || hour > 21.5) continue; const site = this.rng.chance(0.4) && v.type === 'truck' ? this.works.sites.find((s) => s.state === 'build') : undefined, b = site ? this.data.buildings[site.d.building[site.cur]] : this.rng.pick(this.data.buildings.filter((q) => q.id && ['shop', 'mall', 'hospital', 'cinema', 'office', 'apartment', 'power'].includes(q.kind))); const n = this.traffic.nearestLane(b.x, b.z, 20); if (this.traffic.drive(v, { ed: n.lane.ed, s: n.s }, site ? `Steel for ${b.name}` : `Delivery for ${b.name}`, () => { v.hold = 7; v.purpose = `Unloading at ${b.name}`; if (site) this.works.deliver(b.x, b.z); })) h.leg = 'out'; else h.rest = 5; }
      else if (h.leg === 'out' && v.state === 'lane' && !v.onArrive && v.hold <= 0.02) { if (this.traffic.drive(v, { spot: v.base! }, 'Returning to the depot', () => { h.leg = 'base'; h.rest = this.rng.range(8, 34); })) h.leg = 'back'; }
      else if (h.leg !== 'base' && v.state === 'parked') { h.leg = 'base'; h.rest = 10; }
    }
  }
}
