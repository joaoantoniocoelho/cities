import * as THREE from 'three';
import { clamp, damp, Rng, wrapAngle } from '../core/math';
import type { CityData } from '../city/data';
import { Builder, FX } from '../render/builder';
import { cityMaterial, setBuilding } from '../render/materials';
import type { Particles } from './particles';

interface Site { d: CityData['sites'][number]; cur: number; h: number; state: 'build' | 'done' | 'clear'; t: number; crane: THREE.Group; top: THREE.Group; jib: THREE.Group; hook: THREE.Mesh; frame: THREE.Mesh; fence: THREE.Mesh; jibGoal: number; mast: THREE.Mesh; lift: number }

/** Towers that really rise: the facade is revealed floor by floor under a working crane. */
export class Construction {
  readonly group = new THREE.Group(); readonly sites: Site[] = []; private rng = new Rng(12);
  onFinish: (name: string, x: number, z: number) => void = () => {};
  constructor(private data: CityData, private fx: Particles) {
    const M = cityMaterial({ kind: 'city' }), mk = (b: Builder): THREE.Mesh => { const m = new THREE.Mesh(b.build(), M); m.castShadow = m.receiveShadow = true; return m; }; const nb = (): Builder => { const b = new Builder(); b.zone = 39; return b; };
    data.sites.forEach((d, i) => {
      const Y = 0xf2b84b, crane = new THREE.Group(), top = new THREE.Group(), jib = new THREE.Group(); crane.position.set(d.crane.x, 0.2, d.crane.z);
      const a = nb(); a.box(0, 0, 0, 2.6, 0.7, 2.6, 0xc9c4bc); const mb = nb(); for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) mb.box(x, 0, z, 0.17, 1, 0.17, Y); const mast = mk(mb); crane.add(mk(a), mast);
      const tb = nb(); tb.box(0, 0, 0, 1.5, 0.5, 1.5, 0x3f424e).box(0.95, 0.4, 0.3, 1.1, 1.3, 1.1, 0xfaf6ee).fx(FX.alwaysWindow, 0.4).box(1.52, 0.8, 0.3, 0.06, 0.7, 0.9, 0x7fa9c0).fx(0); tb.beam([0, 0.4, 0], [0, 4.2, 0], 0.4, Y); const R = 15; for (const z of [-0.45, 0.45]) tb.beam([-5, 1.2, z], [R, 1.2, z], 0.18, Y); tb.beam([-5, 2, 0], [R - 1, 2, 0], 0.16, Y); for (let k = -4; k < R; k += 1.2) tb.beam([k, 1.2, -0.45], [k + 0.6, 2, 0], 0.1, Y).beam([k + 0.6, 2, 0], [k + 1.2, 1.2, 0.45], 0.1, Y); tb.beam([0, 4.2, 0], [R - 3, 2, 0], 0.09, 0x4c5260).beam([0, 4.2, 0], [-4.6, 2, 0], 0.09, 0x4c5260); tb.box(-4.4, 0.1, 0, 1.6, 1.3, 1.5, 0x9a9aa2); tb.fx(FX.beacon, 0.2).box(R, 1.3, 0, 0.35, 0.35, 0.35, 0xff4433).fx(FX.beacon, 0.7).box(0, 4.2, 0, 0.35, 0.35, 0.35, 0xff4433); jib.add(mk(tb));
      const hb = nb(); hb.beam([0, 0, 0], [0, -7, 0], 0.07, 0x3a3d48).box(0, -7.5, 0, 0.5, 0.5, 0.5, 0xe8604c).box(0, -8.4, 0, 2.6, 0.35, 0.35, 0xc3c8d2).box(0, -8.8, 0.3, 2.6, 0.35, 0.35, 0xc3c8d2); const hook = mk(hb); jib.add(hook); top.add(jib); crane.add(top);
      const f = nb(), w = d.w, q = d.d, cx = Math.round(w / 3.1), cz = Math.round(q / 3.1); for (let k = 0; k < 3; k++) { for (let x = 0; x <= cx; x++) for (let z = 0; z <= cz; z++) { if (k === 2 && (x + z) % 2) continue; f.box(-w / 2 + 0.4 + ((w - 0.8) * x) / cx, k * 3.1, -q / 2 + 0.4 + ((q - 0.8) * z) / cz, 0.34, k === 2 ? 1.6 : 3.1, 0.34, 0xc4574a); } if (k < 2) { f.box(0, k * 3.1 + 2.95, 0, w - 0.5, 0.2, q - 0.5, 0xd9d2c6, 0xe5ddd0, true); } }
      for (const s of [0, 1, 2, 3]) { f.side(s, w + 1.3, q + 1.3); const W = s % 2 ? q + 1.3 : w + 1.3; for (let k = 0; k < 3; k++) f.box(0, k * 2 - 2.6, -0.2, W, 0.1, 0.6, 0xc98f58); for (let k = 0; k <= 5; k++) f.box(-W / 2 + (W * k) / 5, -4, 0.06, 0.1, 7.4, 0.1, 0x8fa0a8); f.pop(); }
      for (let k = 0; k < 6; k++) { const x = this.rng.range(-w / 2 + 1.4, w / 2 - 1.4), z = this.rng.range(-q / 2 + 1.4, q / 2 - 1.4), y = k % 2 ? 6.25 : 3.15; f.box(x, y, z, 0.4, 0.8, 0.35, 0x3f4f74).box(x, y + 0.8, z, 0.55, 0.75, 0.4, 0xff9a3c).box(x, y + 1.55, z, 0.46, 0.45, 0.44, 0xe9b98f).box(x, y + 1.95, z, 0.58, 0.2, 0.6, 0xffe14c); } f.fx(FX.lamp, 0.1); for (const [x, z] of [[-1, 1], [1, 1], [1, -1]]) f.box((x * w) / 2.3, 7.8, (z * q) / 2.3, 0.4, 0.4, 0.4, 0xfff3d6); const frame = mk(f); frame.position.set(d.x, 0, d.z);
      const g = nb(); for (const s of [0, 1, 2, 3]) { const W = s % 2 ? q + 3 : w + 3, D = s % 2 ? w + 3 : q + 3; g.push(0, 0, 0, [0, Math.PI / 2, Math.PI, -Math.PI / 2][s]); const n = Math.round(W / 2); for (let k = 0; k < n; k++) g.box(-W / 2 + (W / n) * (k + 0.5), 0.22, D / 2, W / n - 0.12, 1.5, 0.12, k % 2 ? 0xffffff : 0xe8604c); g.pop(); } g.box(w / 2 - 1, 0.22, q / 2 + 0.4, 1.8, 0.7, 0.9, 0xc98a55); const fence = mk(g); fence.position.set(d.x, 0, d.z);
      this.group.add(crane, frame, fence); const H = d.h[0]; this.sites.push({ d, cur: 0, h: i ? H * 0.3 : H * 0.5, state: 'build', t: 0, crane, top, jib, hook, frame, fence, jibGoal: 1, mast, lift: 0 }); d.building.forEach((id) => { setBuilding(id, 0, 0); setBuilding(id, 3, 0); data.buildings[id].h = 0.1; });
    });
  }
  /** Deliveries from the depots speed things up. */
  deliver(x: number, z: number): void { const s = this.nearest(x, z); if (s?.state === 'build') s.lift += 2.6; }
  nearest(x: number, z: number): Site | null { let b: Site | null = null, bd = 60; for (const s of this.sites) { const d = Math.hypot(s.d.x - x, s.d.z - z); if (d < bd) { bd = d; b = s; } } return b; }
  /** Manual trigger: finish quickly, or start the next project. */
  boost(): { x: number; z: number; name: string } { const s = this.sites.find((q) => q.state === 'build') ?? this.sites[0]; if (s.state === 'done') { s.state = 'clear'; s.t = 0; } else s.lift += 30; return { x: s.d.x, z: s.d.z, name: this.data.buildings[s.d.building[s.cur]].name }; }
  progress(s: Site): number { return clamp(s.h / s.d.h[s.cur]); }

  update(dt: number, working: boolean): void {
    for (const s of this.sites) {
      const id = s.d.building[s.cur], H = s.d.h[s.cur], rec = this.data.buildings[id]; s.t += dt;
      if (s.state === 'build') {
        const extra = Math.min(s.lift, dt * 1.6); s.lift -= extra; s.h = Math.min(H, s.h + dt * (working ? 0.085 : 0.02) + extra);
        if (s.h >= H) { s.state = 'done'; s.t = 0; rec.open = true; setBuilding(id, 0, 1000); setBuilding(id, 3, 1); this.onFinish(rec.name, s.d.x, s.d.z); for (let i = 0; i < 90; i++) this.fx.add({ x: s.d.x + this.rng.range(-6, 6), y: H + 2, z: s.d.z + this.rng.range(-5, 5), vx: this.rng.range(-7, 7), vy: this.rng.range(7, 15), vz: this.rng.range(-7, 7), life: this.rng.range(3, 5), s0: 0.34, s1: 0.28, c0: this.rng.pick([0xe8604c, 0xf2b84b, 0x3d9b8f, 0x4f8fc4, 0xf47fa8]), g: 7, drag: 0.9, wind: 0.6, floor: true, glow: 0.3 }); } else setBuilding(id, 0, s.h + 0.2);
        if (working && this.rng.chance(dt * 0.7)) for (let i = 0; i < 5; i++) this.fx.add({ x: s.d.x + this.rng.range(-0.5, 0.5) * s.d.w, y: s.h + 3.4, z: s.d.z + s.d.d * 0.45, vx: this.rng.range(-2, 2), vy: this.rng.range(1, 3), vz: this.rng.range(0, 2), life: 0.6, s0: 0.12, s1: 0.05, c0: 0xffd98a, glow: 5, g: 9 });
      } else if (s.state === 'done') { if (s.t > 420) { s.state = 'clear'; s.t = 0; rec.open = false; setBuilding(id, 3, 0); s.h = H; } }
      else { // controlled demolition, then the next design goes up
        s.h -= dt * 9; if (this.rng.chance(dt * 24)) for (let i = 0; i < 3; i++) this.fx.add({ x: s.d.x + this.rng.range(-0.6, 0.6) * s.d.w, y: Math.max(0.5, s.h * this.rng.next() * 0.3), z: s.d.z + this.rng.range(-0.6, 0.6) * s.d.d, vx: this.rng.range(-4, 4), vy: this.rng.range(0.5, 3), vz: this.rng.range(-4, 4), life: 2.6, s0: 0.8, s1: 3.2, c0: 0xe2d3bd, c1: 0xcfc6ba, drag: 1.2, wind: 0.5 }); setBuilding(id, 0, Math.max(0, s.h)); if (s.h <= 0) { s.h = 0; s.cur = (s.cur + 1) % s.d.building.length; s.state = 'build'; s.t = 0; } }
      rec.h = Math.max(0.1, s.h); const active = s.state === 'build', vis = active ? 1 : 0; s.frame.visible = active; s.fence.visible = s.state !== 'done'; s.frame.position.y = s.h + 0.2;
      const mh = Math.max(9, s.h + 14), k = damp(s.crane.scale.y, vis + 0.0001, 1.2, dt); s.crane.scale.setScalar(Math.max(0.001, k)); s.crane.visible = k > 0.02; s.mast.scale.y = mh; s.top.position.y = mh; if (working && Math.abs(wrapAngle(s.jibGoal - s.jib.rotation.y)) < 0.03 && this.rng.chance(dt * 0.35)) s.jibGoal = this.rng.pick([2.2, 2.7, 3.2, 3.6, 4.1, 1.6]); const d = wrapAngle(s.jibGoal - s.jib.rotation.y); s.jib.rotation.y += clamp(d, -0.28 * dt, 0.28 * dt); s.hook.position.set(8 + Math.sin(s.t * 0.17) * 4.5, 1.2, 0); s.hook.scale.y = 0.55 + 0.4 * Math.sin(s.t * 0.23);
    }
  }
}
