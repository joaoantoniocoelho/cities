import * as THREE from 'three';
import type { City } from '../city/city';
import type { Building } from '../city/data';
import { G, setBuilding } from '../render/materials';
import type { LightField } from '../render/lightfield';
import { Ambient } from './ambient';
import { Buses } from './buses';
import { Citizens, type Citizen } from './citizens';
import { Construction } from './construction';
import { Events, makePowerOf } from './events';
import { Particles } from './particles';
import { Services } from './services';
import { Traffic, type Vehicle } from './traffic';
import { Weather } from './weather';

/** Simulated minutes per real second at normal speed: a day lasts twelve minutes. */
const MINUTES_PER_SECOND = 2;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export type Selection = { kind: 'vehicle'; v: Vehicle } | { kind: 'citizen'; c: Citizen } | { kind: 'building'; b: Building } | { kind: 'thing'; name: string; role: string; line: string; at: () => THREE.Vector3; h: number };

/** Wires every system together and advances them in fixed-size slices. */
export class Simulation {
  hour: number; day = 0; speed = 1; time = 0;
  readonly traffic: Traffic; readonly buses: Buses; readonly people: Citizens; readonly fx = new Particles();
  readonly weather = new Weather(); readonly ambient = new Ambient(); readonly works: Construction; readonly services: Services; readonly events: Events;
  selected: Selection | null = null;
  private smokeT = 0;

  constructor(readonly city: City, scene: THREE.Scene, hour: number, population: number) {
    this.hour = hour; const data = city.plan.data; this.traffic = new Traffic(data, makePowerOf()); this.buses = new Buses(this.traffic); this.people = new Citizens(data, this.traffic, this.buses, population); this.buses.citizens = this.people;
    this.works = new Construction(data, this.fx); this.services = new Services(this.traffic, data, this.works); this.events = new Events(data, this.traffic, this.people, this.fx, this.works); this.events.hour = hour;
    this.buses.start(); this.people.seedDay(hour); this.services.scatter(Math.round(46 * Math.min(1, Services.demand(hour))));
    this.weather.onStrike = (x, z) => { if (Math.random() < 0.13) this.events.outage(x, z); };
    scene.add(this.traffic.group, this.buses.group, this.people.group, this.fx.mesh, this.weather.group, this.ambient.group, this.works.group);
    for (let i = 0; i < 300; i++) this.slice(0.05); // settle queues before the curtain rises
  }
  get dayName(): string { return DAYS[this.day % 7]; }
  setHour(h: number): void { this.hour = ((h % 24) + 24) % 24; for (const c of this.people.list) if (c.state === 'inside' || c.state === 'linger') c.until = Math.min(c.until, this.hour + 2); }

  private slice(dt: number): void {
    this.time += dt; this.hour += (dt * MINUTES_PER_SECOND) / 60; if (this.hour >= 24) { this.hour -= 24; this.day++; }
    this.traffic.update(dt); this.buses.update(); this.people.update(dt, this.hour); this.services.update(dt, this.hour); this.events.update(dt, this.hour); this.works.update(dt, this.hour > 6.5 && this.hour < 19 && G.uRain.value < 0.7); this.ambient.update(dt, this.hour); this.smoke(dt); this.fx.update(dt);
  }
  update(real: number, target: THREE.Vector3, view: number, az: number): void {
    const dt = real * this.speed; if (dt > 0) { const n = Math.ceil(dt / 0.05); for (let i = 0; i < n; i++) this.slice(dt / n); }
    this.weather.update(dt, real, target, view, az); this.ambient.updateSky(dt, view);
  }
  render(field: LightField): void { this.traffic.render(field); this.people.render(); this.fx.render(); this.ambient.lights(field); this.events.lights(field); }

  private smoke(dt: number): void {
    this.smokeT += dt; if (this.smokeT < 0.22) return; const step = this.smokeT; this.smokeT = 0; const h = this.hour, cold = G.uSnow.value, r = Math.random;
    for (const c of this.city.plan.data.chimneys) { const big = c.size > 1, on = big ? (h > 5.5 && h < 21.5 ? 1 : 0.35) : (h > 17 || h < 8 ? 0.45 : 0.06) + cold * 0.4; if (r() > on * step * (big ? 3.4 : 1.4)) continue; const steam = c.size > 2; this.fx.add({ x: c.x + (r() - 0.5) * c.size, y: c.y, z: c.z + (r() - 0.5) * c.size, vy: 1.7 + r() * 0.9, life: (big ? 6 : 3.6) + r() * 2, s0: c.size * (steam ? 0.75 : 0.36), s1: c.size * (steam ? 2 : big ? 2.1 : 1.7), c0: steam ? 0xffffff : big ? 0xcfc8cc : 0xe6e2e4, c1: 0xffffff, wind: 1, drag: 0.12 }); }
    for (const f of this.city.plan.fountains) for (let i = 0; i < 2; i++) { const a = r() * 6.28; this.fx.add({ x: f.x, y: f.y, z: f.z, vx: Math.cos(a) * 1.5, vz: Math.sin(a) * 1.5, vy: 5.2, g: 11, life: 0.95, s0: 0.16, s1: 0.2, c0: 0xdff6ff, glow: 0.25 }); }
    for (let i = 0; i < 2; i++) this.fx.add({ x: 156 + r() * 3, y: -26 - r() * 3, z: 21 + (r() - 0.5) * 19, vy: 0.6, vx: 0.8, life: 3, s0: 0.8, s1: 2.6, c0: 0xf4fbff, wind: 0.3 });
  }

  select(s: Selection | null): void {
    const o = this.selected; if (o?.kind === 'vehicle') o.v.selected = false; if (o?.kind === 'citizen') o.c.selected = false; if (o?.kind === 'building') setBuilding(o.b.id, 2, 0); this.selected = s; if (s?.kind === 'vehicle') s.v.selected = true; if (s?.kind === 'citizen') s.c.selected = true; if (s?.kind === 'building') setBuilding(s.b.id, 2, 1);
  }
  /** Where a selection currently is; people indoors or in cars are tracked through their shell. */
  locate(s: Selection): THREE.Vector3 | null {
    if (s.kind === 'vehicle') return s.v.state === 'gone' ? null : new THREE.Vector3(s.v.x, s.v.y + 1.4, s.v.z); if (s.kind === 'building') return new THREE.Vector3(s.b.x, Math.min(s.b.h, 40) * 0.6, s.b.z); if (s.kind === 'thing') return s.at(); const c = s.c; if (c.state === 'inside' && c.at) return new THREE.Vector3(c.at.x, 4, c.at.z); return new THREE.Vector3(c.x, c.y + 1.6, c.z);
  }
  /** Is a building standing between this point and the camera? */
  hidden(p: THREE.Vector3, toCam: THREE.Vector3): boolean {
    const box = new THREE.Box3(), ray = new THREE.Ray(p, toCam), q = new THREE.Vector3(); return this.city.plan.data.buildings.some((k) => { if (!k.id || k.h < 3 || Math.abs(k.x - p.x) + Math.abs(k.z - p.z) > 170) return false; box.min.set(k.x - k.w / 2, 0, k.z - k.d / 2); box.max.set(k.x + k.w / 2, k.h, k.z + k.d / 2); return !box.containsPoint(p) && ray.intersectBox(box, q) !== null; });
  }
  pick(origin: THREE.Vector3, dir: THREE.Vector3, tol: number): Selection | null {
    const p = new THREE.Vector3(), hit = (x: number, y: number, z: number, r: number): number => { p.set(x - origin.x, y - origin.y, z - origin.z); const t = p.dot(dir); return p.addScaledVector(dir, -t).length() < r ? t : Infinity; };
    let bt = Infinity, b: Building | null = null; const box = new THREE.Box3(), ray = new THREE.Ray(origin, dir), q = new THREE.Vector3(); for (const k of this.city.plan.data.buildings) { if (!k.id || k.h < 0.5) continue; box.min.set(k.x - k.w / 2, 0, k.z - k.d / 2); box.max.set(k.x + k.w / 2, k.h, k.z + k.d / 2); if (ray.intersectBox(box, q)) { const t = q.distanceTo(origin); if (t < bt) { bt = t; b = k; } } }
    let best: Selection | null = null, bd = bt + 1.5; const near = (s: Selection, x: number, y: number, z: number, r: number, bias: number): void => { const t = hit(x, y, z, r); if (t < Infinity && t < bt + 1.5 && t - bias < bd) { bd = t - bias; best = s; } };
    for (const v of this.traffic.list) if (v.state !== 'gone' && (v.state !== 'parked' || v.visible)) near({ kind: 'vehicle', v }, v.x, v.y + 0.9, v.z, Math.max(v.len * 0.42, tol), 3); for (const c of this.people.list) if (c.state !== 'inside' && c.state !== 'driving' && c.state !== 'onBus') near({ kind: 'citizen', c }, c.x, c.y + 1.1, c.z, Math.max(0.9, tol * 0.8), 6);
    const A = this.ambient; for (const m of A.train) near({ kind: 'thing', name: 'Miúda Loop Line', role: 'Passenger train', line: 'Circling the whole city, calling at Central Station', at: () => A.train[2].position.clone().setY(3), h: 4 }, m.position.x, 2, m.position.z, 4.6, 4); for (const o of A.boats) near({ kind: 'thing', name: o.name, role: 'Riverboat', line: 'Up to the bend and back before the weir', at: () => o.m.position.clone(), h: 3 }, o.m.position.x, -1.8, o.m.position.z, 4, 60);
    near({ kind: 'thing', name: 'The Big Wheel', role: 'Carousel Park', line: 'Twelve cabins, open until half past eleven', at: () => new THREE.Vector3(23.5, 13, 61), h: 12 }, 23.5, 13.2, 61, 9.5, 0); if (A.balloon.visible) near({ kind: 'thing', name: 'Balloon Damasco', role: 'Hot-air balloon', line: 'Up whenever the wind is kind', at: () => A.balloon.position.clone(), h: 14 }, A.balloon.position.x, A.balloon.position.y + 9, A.balloon.position.z, 7, 60);
    return best ?? (b ? { kind: 'building', b } : null);
  }
}
