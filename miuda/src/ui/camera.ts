import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';

/** Damped orthographic orbit: drag pans, right-drag orbits, wheel zooms to the cursor. */
export class CameraRig {
  readonly target = new THREE.Vector3(0, 0, 0);
  readonly goal = new THREE.Vector3(0, 0, 0);
  azimuth = Math.PI / 4; azGoal = Math.PI / 4;
  elev = 0.62; elGoal = 0.62;
  view = 330; viewGoal = 330;
  /** Widest view allowed. */
  far = 470;
  /** Extra elevation used to look over a building that hides the subject. */
  lift = 0;
  follow: (() => THREE.Vector3 | null) | null = null;
  onUserMove: () => void = () => {};
  onClick: (x: number, y: number) => void = () => {};
  /** Softness; the director lowers it for slow cinematic moves. */
  ease = 9;
  readonly keys = new Set<string>();
  private pts = new Map<number, { x: number; y: number }>();
  private moved = 0; private btn = 0; private pinch = 0; private twist = 0;

  constructor(private cam: THREE.OrthographicCamera, el: HTMLElement) {
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId); this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.btn = e.button || (e.shiftKey ? 2 : 0); this.pinch = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.moved < 5) return;
      this.onUserMove();
      if (this.pts.size === 2) {
        const [a, b] = [...this.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), t = Math.atan2(a.y - b.y, a.x - b.x);
        if (this.pinch) { this.viewGoal = clamp(this.viewGoal * (this.pinch / d), 26, this.far); this.azGoal += t - this.twist > 3 || t - this.twist < -3 ? 0 : t - this.twist; }
        this.pinch = d; this.twist = t; this.pan(dx / 2, dy / 2);
      } else if (this.btn === 2) { this.azGoal -= dx * 0.006; this.elGoal = clamp(this.elGoal + dy * 0.004, 0.36, 1.2); }
      else this.pan(dx, dy);
    });
    const up = (e: PointerEvent): void => { if (this.pts.delete(e.pointerId) && this.moved < 5 && e.type === 'pointerup' && e.button === 0) this.onClick(e.clientX, e.clientY); this.pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); this.onUserMove();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.4 && !e.ctrlKey) { this.azGoal += e.deltaX * 0.0025; return; }
      const before = this.ground(e.clientX, e.clientY, this.viewGoal), k = Math.exp(clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.009 : 0.0016));
      this.viewGoal = clamp(this.viewGoal * k, 26, this.far);
      if (!this.follow) { const after = this.ground(e.clientX, e.clientY, this.viewGoal); this.goal.x += before.x - after.x; this.goal.z += before.z - after.z; this.bound(); }
    }, { passive: false });
  }
  private bound(): void { this.goal.x = clamp(this.goal.x, -150, 150); this.goal.z = clamp(this.goal.z, -150, 150); }
  /** Ground offset of a screen point relative to the goal target. */
  private ground(sx: number, sy: number, view: number): { x: number; z: number } {
    const s = view / window.innerHeight, u = (sx - window.innerWidth / 2) * s, v = ((sy - window.innerHeight / 2) * s) / Math.sin(this.elGoal);
    const a = this.azGoal; return { x: u * Math.sin(a) + v * Math.cos(a), z: -u * Math.cos(a) + v * Math.sin(a) };
  }
  private pan(dx: number, dy: number): void {
    this.follow = null; const s = this.view / window.innerHeight, a = this.azimuth, u = dx * s, v = (dy * s) / Math.sin(this.elev);
    this.goal.x -= u * Math.sin(a) + v * Math.cos(a); this.goal.z -= -u * Math.cos(a) + v * Math.sin(a); this.bound();
  }
  toCamera(el: number): THREE.Vector3 { return new THREE.Vector3(Math.cos(this.azimuth) * Math.cos(el), Math.sin(el), Math.sin(this.azimuth) * Math.cos(el)); }
  jump(): void { this.target.copy(this.goal); this.azimuth = this.azGoal; this.elev = Math.min(1.25, this.elGoal + this.lift); this.view = this.viewGoal; this.apply(); }

  update(dt: number): void {
    const k = this.keys, sp = dt * 620;
    if (k.size) {
      let ax = 0, ay = 0; if (k.has('w') || k.has('arrowup')) ay += sp; if (k.has('s') || k.has('arrowdown')) ay -= sp; if (k.has('a') || k.has('arrowleft')) ax += sp; if (k.has('d') || k.has('arrowright')) ax -= sp;
      if (ax || ay) { this.onUserMove(); this.pan(ax, ay); }
      if (k.has('q')) { this.azGoal -= dt * 1.5; this.onUserMove(); } if (k.has('e')) { this.azGoal += dt * 1.5; this.onUserMove(); }
      if (k.has('=') || k.has('+')) this.viewGoal = clamp(this.viewGoal * (1 - dt * 1.4), 26, this.far); if (k.has('-')) this.viewGoal = clamp(this.viewGoal * (1 + dt * 1.4), 26, this.far);
    }
    const f = this.follow?.(); if (f) this.goal.copy(f); else if (this.follow) this.follow = null;
    const e = this.ease; this.target.x = damp(this.target.x, this.goal.x, e, dt); this.target.y = damp(this.target.y, this.goal.y, e, dt); this.target.z = damp(this.target.z, this.goal.z, e, dt);
    this.azimuth = dampAngle(this.azimuth, this.azGoal, e, dt); this.elev = damp(this.elev, Math.min(1.25, this.elGoal + this.lift), Math.min(e, 2.6), dt); this.view = damp(this.view, this.viewGoal, e * 0.8, dt);
    this.apply();
  }
  apply(): void {
    const c = this.cam, asp = window.innerWidth / window.innerHeight, h = this.view / 2, D = 460;
    c.top = h; c.bottom = -h; c.left = -h * asp; c.right = h * asp; c.near = 20; c.far = 1000;
    c.position.set(this.target.x + Math.cos(this.azimuth) * Math.cos(this.elev) * D, this.target.y + Math.sin(this.elev) * D, this.target.z + Math.sin(this.azimuth) * Math.cos(this.elev) * D);
    c.up.set(0, 1, 0); c.lookAt(this.target); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
