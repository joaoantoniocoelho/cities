import * as THREE from 'three';
import type { Simulation } from '../sim/simulation';
import type { CameraRig } from './camera';

type Shot = { at: () => THREE.Vector3 | null; view: number; end: number; az: number; turn: number; elev: number; dur: number; track?: boolean };

/** An automatic camera operator: finds something happening and films it. */
export class Director {
  on = false;
  /** True while filming something that moves by itself. */
  get tracking(): boolean { return this.on && !!this.shot?.track; }
  private shot: Shot | null = null; private t = 0; private bag: number[] = []; private seen = new Set<number>(); onCut: () => void = () => {};
  constructor(private sim: Simulation, private rig: CameraRig) {}
  start(): void { this.on = true; this.shot = null; this.rig.follow = null; }
  stop(): void { this.on = false; this.shot = null; this.rig.ease = 9; this.rig.follow = null; }
  private pick(): Shot {
    const s = this.sim, R = Math.random, V = (x: number, y: number, z: number) => () => new THREE.Vector3(x, y, z), az = Math.PI / 4 + (R() - 0.5) * 0.9, turn = (R() < 0.5 ? -1 : 1) * (0.012 + R() * 0.014);
    const e = s.events.active.find((q) => !this.seen.has(q.id) && q.kind !== 'construction') ?? (R() < 0.35 ? s.events.active[0] : undefined); if (e) { this.seen.add(e.id); return { at: V(e.x, e.kind === 'fireworks' ? 26 : 3, e.z), view: e.kind === 'outage' ? 190 : e.kind === 'fireworks' ? 190 : 84, end: e.kind === 'fireworks' ? 215 : 64, az, turn, elev: 0.6, dur: 15 }; }
    if (!this.bag.length) this.bag = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => R() - 0.5); const k = this.bag.pop()!; const walkers = s.people.list.filter((c) => c.state === 'walk' && Math.abs(c.x) < 118 && Math.abs(c.z) < 118), cars = s.traffic.list.filter((v) => v.state === 'lane' && v.v > 3 && Math.abs(v.x) < 125);
    switch (k) {
      case 0: return { at: V(0, 4, 4), view: 290, end: 330, az: Math.PI / 4, turn: 0.02, elev: 0.62, dur: 15 };
      case 1: { const v = cars.find((q) => q.type === 'bus') ?? cars[0]; if (v) return { at: () => (v.state === 'gone' ? null : new THREE.Vector3(v.x, 1.5, v.z)), view: 62, end: 54, az, turn, elev: 0.6, dur: 15, track: true }; break; }
      case 2: { const c = walkers[Math.floor(R() * walkers.length)]; if (c) return { at: () => new THREE.Vector3(c.x, 1.5, c.z), view: 40, end: 34, az, turn, elev: 0.56, dur: 13, track: true }; break; }
      case 3: return { at: V(40, 5, 64), view: 78, end: 66, az, turn, elev: 0.56, dur: 14 };
      case 4: return { at: V(24, 24, -80), view: 120, end: 100, az, turn, elev: 0.52, dur: 13 };
      case 5: return { at: V(-22, 2, 66), view: 62, end: 52, az, turn, elev: 0.6, dur: 13 };
      case 6: { const T = s.ambient.train[2]; return { at: () => T.position.clone(), view: 80, end: 70, az: Math.PI / 4, turn: 0.01, elev: 0.55, dur: 14 }; }
      case 7: return { at: V(66, 0, 21), view: 92, end: 78, az, turn, elev: 0.62, dur: 13 };
      case 8: return { at: V(-108, 8, -92), view: 92, end: 80, az, turn, elev: 0.58, dur: 12 };
      default: { const st = s.works.sites.find((q) => q.state === 'build') ?? s.works.sites[0]; return { at: () => new THREE.Vector3(st.d.x, st.h * 0.75 + 4, st.d.z), view: 74, end: 64, az, turn, elev: 0.6, dur: 13 }; }
    }
    return { at: V(0, 2, 20), view: 150, end: 130, az, turn, elev: 0.6, dur: 11 };
  }
  update(dt: number): void {
    if (!this.on) return; this.t += dt; const r = this.rig;
    if (!this.shot || this.t > this.shot.dur) { this.shot = this.pick(); this.t = 0; const p = this.shot.at(); this.onCut(); if (p) r.goal.copy(p); r.azGoal = this.shot.az; r.elGoal = this.shot.elev; r.viewGoal = this.shot.view * Math.max(1, 1.15 / (window.innerWidth / window.innerHeight)); r.jump(); r.ease = 2.4; }
    const s = this.shot, p = s.at(); if (!p) { this.shot = null; return; } r.goal.copy(p); r.azGoal += s.turn * dt; const f = Math.max(1, 1.15 / (window.innerWidth / window.innerHeight)); r.viewGoal = (s.view + (s.end - s.view) * Math.min(1, this.t / s.dur)) * f;
  }
}
