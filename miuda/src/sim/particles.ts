import * as THREE from 'three';
import { cityMaterial, G } from '../render/materials';

const MAX = 2200;
export interface Puff { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; s0: number; s1: number; c0: number; c1?: number; glow?: number; g?: number; drag?: number; wind?: number; floor?: boolean }
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; r0: number; g0: number; b0: number; r1: number; g1: number; b1: number; glow: number; g: number; drag: number; wind: number; floor: boolean; spin: number }

/** Low-poly puffs: smoke, flames, water, dust, confetti and fireworks share one mesh. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private list: P[] = [];
  private glow: THREE.InstancedBufferAttribute;
  private c = new THREE.Color();
  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 0); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iGlow', this.glow);
    this.mesh = new THREE.InstancedMesh(g, cityMaterial({ kind: 'puff', roughness: 1, snow: false }), MAX); this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  add(p: Puff): void {
    if (this.list.length >= MAX) return; const a = this.c.setHex(p.c0), r0 = a.r, g0 = a.g, b0 = a.b; const b = this.c.setHex(p.c1 ?? p.c0);
    this.list.push({ x: p.x, y: p.y, z: p.z, vx: p.vx ?? 0, vy: p.vy ?? 0, vz: p.vz ?? 0, t: 0, life: p.life, s0: p.s0, s1: p.s1, r0, g0, b0, r1: b.r, g1: b.g, b1: b.b, glow: p.glow ?? 0, g: p.g ?? 0, drag: p.drag ?? 0, wind: p.wind ?? 0, floor: p.floor ?? false, spin: Math.random() * 6 });
  }
  update(dt: number): void {
    const w = 0.5 + G.uWind.value * 3.4; let n = 0;
    for (const p of this.list) { p.t += dt; if (p.t >= p.life) continue; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += (p.vx + w * p.wind) * dt; p.y += p.vy * dt; p.z += (p.vz + w * 0.35 * p.wind) * dt; if (p.floor && p.y < 0.3) { p.y = 0.3; p.vy *= -0.2; p.vx *= 0.8; p.vz *= 0.8; } this.list[n++] = p; } this.list.length = n;
  }
  render(): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), g = this.glow.array as Float32Array;
    this.list.forEach((p, i) => { const t = p.t / p.life, z = (p.s0 + (p.s1 - p.s0) * Math.sqrt(t)) * Math.min(1, t * 8) * Math.min(1, (1 - t) * 3.2); q.setFromEuler(e.set(p.spin + t * 1.4, p.spin * 2, t)); m.compose(v.set(p.x, p.y, p.z), q, s.setScalar(Math.max(0.001, z))); this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, this.c.setRGB(p.r0 + (p.r1 - p.r0) * t, p.g0 + (p.g1 - p.g0) * t, p.b0 + (p.b1 - p.b0) * t)); g[i] = p.glow * (1 - t * 0.6); });
    this.mesh.count = this.list.length; this.mesh.visible = this.list.length > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.glow.needsUpdate = true;
  }
}
