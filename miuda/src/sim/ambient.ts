import * as THREE from 'three';
import { clamp, dampAngle, Rng, smooth, TAU } from '../core/math';
import { RAIL, RIVER_N, riverAt, riverPts, SLAB, terrainHeight, WATER_Y } from '../city/plan';
import { TUNNEL } from '../city/terrain';
import { Builder, FX, shade } from '../render/builder';
import { cityMaterial, G } from '../render/materials';
import type { LightField } from '../render/lightfield';

const ON = 39; // power zone that never fails
const mat = (): THREE.MeshStandardMaterial => cityMaterial({ kind: 'city' });
const mesh = (b: Builder, m: THREE.Material, cast = true): THREE.Mesh => { const o = new THREE.Mesh(b.build(), m); o.castShadow = cast; o.receiveShadow = true; return o; };
const nb = (): Builder => { const b = new Builder(); b.zone = ON; return b; };

const R = 13, L = RAIL * 2 - R * 2, LOOP = L * 4 + (TAU / 4) * R * 4;
/** Position along the model-railway loop; s = 0 at the south-west corner heading east. */
const rail = (s: number, o: { x: number; z: number; h: number }): void => {
  s = ((s % LOOP) + LOOP) % LOOP; const q = L + (TAU / 4) * R, k = Math.floor(s / q); let t = s - k * q, x: number, z: number, h: number;
  if (t < L) { x = -RAIL + R + t; z = RAIL; h = Math.PI / 2; } else { const a = (t - L) / R; x = RAIL - R + Math.sin(a) * R; z = RAIL - R + Math.cos(a) * R; h = Math.PI / 2 + a; }
  const c = [1, 0, -1, 0][k], d = [0, 1, 0, -1][k]; o.x = x * c + z * d; o.z = z * c - x * d; o.h = h + (k * Math.PI) / 2;
};
export const TRAIN_CARS = 6;

/** Everything that moves for the joy of it: trains, fairground, boats, birds, clouds. */
export class Ambient {
  readonly group = new THREE.Group();
  /** Not drawn in puddles. */
  readonly sky = new THREE.Group();
  readonly train: THREE.Mesh[] = []; private trainS = 60; private trainV = 0; private trainStop = 0; private stopped = false;
  private metro: THREE.Mesh; private metroT = 0;
  private wheel: THREE.Mesh; private cabins: THREE.InstancedMesh; private carousel: THREE.Mesh; private horses: THREE.InstancedMesh; private blades: THREE.Mesh;
  readonly boats: { m: THREE.Mesh; t: number; dir: number; v: number; lat: number; h: number; name: string }[] = [];
  private birds: THREE.InstancedMesh; private flocks: { cx: number; cz: number; r: number; y: number; a: number; v: number; n: number }[] = [];
  private clouds: { m: THREE.Mesh; x: number; z: number; y: number; s: number; f: number; k: number }[] = []; private cloudMat: THREE.MeshStandardMaterial;
  readonly balloon: THREE.Mesh; private balloonT = -30; private ducks: THREE.InstancedMesh; private rng = new Rng(31);

  constructor() {
    const M = mat(); this.group.add(this.sky); this.buildRails(M);
    // passenger train
    for (let i = 0; i < TRAIN_CARS; i++) {
      const b = nb(), C = 0xe8604c, W = 0xfff3dc, len = i ? 9.6 : 9;
      b.box(0, 0.35, 0, 2.2, 0.5, len, 0x3b3d49, undefined, true);
      if (!i) { b.box(0, 0.85, -0.6, 2.7, 2.3, 7.4, C); b.box(0, 0.85, 3.5, 2.5, 1.3, 1.8, C, 0xf2b84b); b.box(0, 2.15, 2.6, 2.4, 1.1, 1.4, C); b.fx(FX.alwaysWindow, 0.4).push(0, 0, 3.31).panel(0, 2.25, 2, 0.8, 0.01, 0x7fa9c0).pop().fx(FX.lamp, 0).box(0, 1.3, 4.42, 0.6, 0.4, 0.12, 0xfff3d6).fx(0); b.box(0, 3.15, -0.8, 2.3, 0.35, 6.4, 0xf2b84b); b.box(0, 1.55, -0.6, 2.76, 0.35, 7.42, W); b.cyl(0, 3.4, 0.6, 0.45, 0.45, 0.4, 8, 0x3b3d49); for (const z of [-3, -1.5]) b.box(0, 3.5, z, 1.5, 0.12, 0.9, 0x59606c); }
      else { b.box(0, 0.85, 0, 2.7, 2.4, len - 0.5, i % 2 ? W : 0xf6d9a8); b.box(0, 0.85, 0, 2.76, 0.6, len - 0.46, C).box(0, 3.25, 0, 2.5, 0.3, len - 0.8, 0x4f7f86); for (const s of [1, 3]) { b.side(s, 2.7, len); for (let k = 0; k < 6; k++) b.fx(FX.alwaysWindow, 0.35 + k * 0.09).panel(-3.6 + k * 1.44, 1.75, 1.05, 1, 0.04, 0x7fa9c0); b.fx(0).pop(); } }
      for (const z of [-len * 0.32, len * 0.32]) for (const x of [-0.8, 0.8]) b.box(x, 0, z, 0.25, 0.7, 1.8, 0x2b2d38); const o = mesh(b, M); this.train.push(o); this.group.add(o);
    }
    { const b = nb(); for (let i = 0; i < 4; i++) { const x = -15.6 + i * 10.4; b.box(x, 0.3, 0, 9.9, 2.9, 2.3, 0xf4f6f7, 0xc9d2d8); b.box(x, 0.3, 0, 9.95, 0.8, 2.36, 0x3d9b8f).box(x, 2.65, 0, 9.95, 0.25, 2.36, 0xf2b84b); b.push(x, 0, 0).side(0, 9.9, 2.3); for (let k = 0; k < 6; k++) b.fx(FX.alwaysWindow, 0.4 + (k % 3) * 0.1).panel(-4 + k * 1.6, 1.3, 1.2, 1.1, 0.05, 0x9fd0d8); b.fx(0).pop().pop(); } this.metro = mesh(b, M, false); this.metro.position.set(0, TUNNEL.y0 + 0.2, SLAB - 2.6); this.group.add(this.metro); }
    // Ferris wheel
    { const b = nb(), N = 12, r = 10.2; for (const z of [-0.9, 0.9]) for (let i = 0; i < N * 2; i++) { const a = (i / (N * 2)) * TAU, c = ((i + 1) / (N * 2)) * TAU, C = [0xf47fa8, 0xffffff][i % 2]; b.fx(0).beam([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(c) * r, Math.sin(c) * r, z], 0.36, C); if (i % 2 === 0) b.beam([0, 0, z], [Math.cos(a) * r, Math.sin(a) * r, z], 0.2, 0xffffff); b.fx(FX.fairy, i / 24).box(Math.cos(a) * r, Math.sin(a) * r - 0.16, z * 1.32, 0.34, 0.34, 0.24, [0xffd35c, 0xff7fb0, 0x7fd6ff][i % 3]); if (i % 2 === 0) for (const q of [0.35, 0.55, 0.75]) b.fx(FX.fairy, i / 24 + q).box(Math.cos(a) * r * q, Math.sin(a) * r * q - 0.1, z * 1.15, 0.22, 0.22, 0.2, [0xffd35c, 0xff7fb0, 0x7fd6ff][(i / 2) % 3]); } b.fx(0).beam([0, 0, -1.3], [0, 0, 1.3], 1.3, 0xf2b84b); this.wheel = mesh(b, M); const g = new THREE.Group(); g.position.set(23.5, 13, 61); g.rotation.y = Math.PI / 4; g.add(this.wheel); const c = nb(); c.box(0, -1.9, 0, 1.5, 0.8, 1.4, 0xffffff).box(0, -0.5, 0, 1.6, 0.18, 1.5, 0xffffff); for (const x of [-0.65, 0.65]) c.box(x, -1.2, 0, 0.12, 0.8, 0.12, 0xdddddd); c.beam([0, -0.4, -0.9], [0, 0, -0.9], 0.1, 0xdddddd).beam([0, -0.4, 0.9], [0, 0, 0.9], 0.1, 0xdddddd); this.cabins = new THREE.InstancedMesh(c.build(), M, N); for (let i = 0; i < N; i++) this.cabins.setColorAt(i, new THREE.Color([0xe8604c, 0xf2b84b, 0x3d9b8f, 0x4f8fc4][i % 4])); this.cabins.castShadow = true; this.cabins.frustumCulled = false; g.add(this.cabins); this.group.add(g); }
    { const b = nb(); b.cyl(0, 0, 0, 4.6, 4.6, 0.25, 16, 0xf7f0e2, 0xe9b06a); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, c = ((i + 1) / 16) * TAU, r = 5; b.color(i % 2 ? 0xffffff : 0xe8604c).tri([0, 6.4, 0], [Math.cos(c) * r, 4.3, Math.sin(c) * r], [Math.cos(a) * r, 4.3, Math.sin(a) * r]); b.color(i % 2 ? 0xf2b84b : 0xfff3dc).quad([Math.cos(c) * r, 3.75, Math.sin(c) * r], [Math.cos(a) * r, 3.75, Math.sin(a) * r], [Math.cos(a) * r, 4.3, Math.sin(a) * r], [Math.cos(c) * r, 4.3, Math.sin(c) * r]); b.fx(FX.fairy, i / 16).box(Math.cos(a) * 5.05, 3.6, Math.sin(a) * 5.05, 0.26, 0.26, 0.26, 0xffdf8a).fx(0); } b.cyl(0, 0, 0, 1.1, 1.1, 4.4, 10, 0xf7e2c0).cyl(0, 6.3, 0, 0.35, 0, 1.1, 6, 0xffd35c); this.carousel = mesh(b, M); this.carousel.position.set(37, 0.6, 61.5); this.group.add(this.carousel); const h = nb(); h.box(0, 0.9, 0, 0.5, 0.6, 1.4, 0xffffff).beam([0, 1.3, 0.5], [0, 2.1, 0.95], 0.4, 0xffffff).box(0, 1.9, 1.15, 0.34, 0.36, 0.6, 0xffffff).box(0, 1.5, 0, 0.56, 0.16, 0.6, 0xd9483f); for (const z of [-0.5, 0.5]) for (const x of [-0.17, 0.17]) h.beam([x, 0.95, z], [x, 0.35, z + 0.3], 0.16, 0xffffff); h.beam([0, 0, 0], [0, 4.2, 0], 0.09, 0xf2c45c); this.horses = new THREE.InstancedMesh(h.build(), M, 9); for (let i = 0; i < 9; i++) this.horses.setColorAt(i, new THREE.Color([0xffffff, 0xffc9d6, 0xbfe3f0, 0xf7d9a0][i % 4])); this.horses.frustumCulled = false; this.horses.castShadow = true; this.carousel.add(this.horses); }
    { const b = nb(); for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4, c = Math.cos(a), s = Math.sin(a); b.beam([0, 0, 0], [c * 5.6, s * 5.6, 0], 0.24, 0x9a6a48); const P = (u: number, v: number): [number, number, number] => [c * u - s * v, s * u + c * v, 0.1]; b.color(0xfdf6e4).quad(P(1.2, 0), P(5.5, 0), P(5.5, 1.3), P(1.2, 1.3)).quad(P(1.2, 1.3), P(5.5, 1.3), P(5.5, 0), P(1.2, 0)); } b.cyl(0, 0, 0, 0.4, 0.4, 0.3, 8, 0xc4574a); this.blades = mesh(b, M); const g = new THREE.Group(); g.position.set(-56 + 1.75, 7.9, 13.5 + 1.75); g.rotation.y = Math.PI / 4; g.add(this.blades); this.group.add(g); }
    // boats
    const hull = (b: Builder, len: number, w: number, hex: number, y = 0): void => { b.color(hex); const h = len / 2, o = w / 2; b.prism([[-o, -h], [o, -h], [o, h * 0.45], [0, h], [-o, h * 0.45]], y - 0.3, y + 0.75, hex, 0xe9cfa4); };
    for (const [i, c] of [0xe8604c, 0x3d9b8f, 0xf2b84b, 0x4f8fc4].entries()) { const b = nb(); if (i === 1) { hull(b, 11, 3.2, 0xffffff); b.box(0, 0.75, -0.6, 2.6, 1.3, 6.6, c).box(0, 2.05, -0.6, 3, 0.18, 7.2, 0xffffff); for (const s of [1, 3]) { b.push(0, 0, -0.6).side(s, 2.6, 6.6); for (let k = 0; k < 5; k++) b.fx(FX.alwaysWindow, 0.4).panel(-2.5 + k * 1.25, 1.1, 0.95, 0.75, 0.03, 0x9fd0d8); b.fx(0).pop().pop(); } } else { hull(b, 5.6, 2, c); b.box(0, 0.75, -0.7, 1.4, 1, 1.7, 0xffffff, 0xf4efe2); b.fx(FX.alwaysWindow, 0.4).box(0, 1.1, 0.17, 1.1, 0.5, 0.06, 0x7fa9c0).fx(0); } const m = mesh(b, M); this.group.add(m); this.boats.push({ m, t: 0.12 + i * 0.19, dir: i % 2 ? 1 : -1, v: i === 1 ? 2.6 : 3.8 + i * 0.3, lat: 2.4, h: 0, name: ['Dinghy Paprika', 'River tour Heron', 'Dinghy Mostarda', 'Dinghy Anil'][i] }); }
    { const b = nb(), r = new Rng(8); b.blob(0, 0.12, 0, 0.3, 0.22, 0.42, 0xffffff, r, 0, 0).blob(0, 0.45, 0.34, 0.17, 0.17, 0.17, 0xffffff, r, 0, 0).box(0, 0.38, 0.55, 0.14, 0.07, 0.18, 0xf29a3c); this.ducks = new THREE.InstancedMesh(b.build(), M, 14); for (let i = 0; i < 14; i++) this.ducks.setColorAt(i, new THREE.Color(i % 3 ? 0xffffff : 0xffe08a)); this.ducks.frustumCulled = false; this.group.add(this.ducks); }
    // balloon
    { const b = nb(), P = [0xe8604c, 0xfff3dc, 0xf2b84b, 0xfff3dc, 0x3d9b8f, 0xfff3dc], prof = [[0.8, 3], [2.6, 5], [4.2, 8], [4.6, 10.4], [3.9, 12.8], [2.1, 14.4], [0.01, 15]]; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = ((i + 1) / 12) * TAU; for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; b.color(k === 3 ? shade(P[i % 6], 0.92) : P[i % 6]).quad([Math.cos(c) * r0, y0, Math.sin(c) * r0], [Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(a) * r1, y1, Math.sin(a) * r1], [Math.cos(c) * r1, y1, Math.sin(c) * r1]); } } b.box(0, 0, 0, 1.5, 1.2, 1.5, 0xb98a55, 0x8a6244, true); for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) b.beam([x, 1.2, z], [x * 1.05, 3.1, z * 1.05], 0.07, 0x6a5a4c); b.fx(FX.sign, 0.5).box(0, 2.3, 0, 0.4, 0.7, 0.4, 0xff9a3c); this.balloon = mesh(b, M); this.balloon.visible = false; this.group.add(this.balloon); }
    // clouds
    this.cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.9, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.05 });
    for (let i = 0; i < 13; i++) { const b = nb(), r = new Rng(i * 5 + 2), n = r.int(4, 7); for (let k = 0; k < n; k++) { const u = k / (n - 1) - 0.5; b.blob(u * 21 + r.range(-1.5, 1.5), r.range(0, 1.6) + (0.25 - u * u) * 9, r.range(-3.6, 3.6), r.range(4, 6.4) * (1 - Math.abs(u) * 0.7), r.range(2.6, 4) * (1 - Math.abs(u) * 0.6), r.range(3.8, 5.6) * (1 - Math.abs(u) * 0.6), 0xffffff, r, 1, 0.07, 0.86); } const m = new THREE.Mesh(b.build(), this.cloudMat); m.renderOrder = 6; this.sky.add(m); this.clouds.push({ m, x: r.range(-230, 230), z: r.range(-200, 190), y: r.range(94, 112), s: r.range(0.75, 1.25), f: r.range(0.7, 1.3), k: i / 13 }); }
    // birds
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.45, 0, 0, -0.35, 1.15, 0, -0.2, 0, 0, -0.35, 0, 0, 0.45, -1.15, 0, -0.2], 3)); bg.computeVertexNormals(); const bm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); bm.onBeforeCompile = (s) => { s.uniforms.uTime = G.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float a=float(gl_InstanceID); float glide=smoothstep(-.2,.6,sin(uTime*.5+floor(a/9.)*2.)); transformed.y+=abs(position.x)*sin(uTime*(9.+mod(a,3.))+a)*mix(.75,.15,glide); }'); };
    this.birds = new THREE.InstancedMesh(bg, bm, 54); this.birds.frustumCulled = false; this.sky.add(this.birds); this.birdMat = bm; for (let i = 0; i < 6; i++) this.flocks.push({ cx: this.rng.range(-70, 70), cz: this.rng.range(-50, 80), r: this.rng.range(28, 72), y: this.rng.range(36, 60), a: this.rng.next() * TAU, v: (i % 2 ? 1 : -1) * this.rng.range(7, 10), n: 9 });
  }
  private birdMat: THREE.MeshBasicMaterial;

  private buildRails(M: THREE.Material): void {
    const b = nb(), p = { x: 0, z: 0, h: 0 }, q = { x: 0, z: 0, h: 0 }, st = 2.2, n = Math.round(LOOP / st);
    for (let i = 0; i < n; i++) {
      rail((i * LOOP) / n, p); rail(((i + 1) * LOOP) / n, q); const wet = riverAt(p.x, p.z), over = wet.d < wet.half + 6.5; const N = (o: { x: number; z: number; h: number }, u: number, y: number): [number, number, number] => [o.x - Math.cos(o.h) * u, y, o.z + Math.sin(o.h) * u];
      if (!over) { b.fx(FX.paving).color(0xb7ab9f).quad(N(p, 1.7, 0.18), N(q, 1.7, 0.18), N(q, -1.7, 0.18), N(p, -1.7, 0.18)); b.color(0x9d9288).quad(N(p, 2.4, -0.1), N(q, 2.4, -0.1), N(q, 1.7, 0.18), N(p, 1.7, 0.18)).quad(N(q, -2.4, -0.1), N(p, -2.4, -0.1), N(p, -1.7, 0.18), N(q, -1.7, 0.18)); b.fx(0); }
      else { for (const u of [-1.5, 1.5]) b.beam(N(p, u, -0.15), N(q, u, -0.15), 0.5, 0x8d5a3c); if (i % 2 === 0) { for (const u of [-1.5, 1.5]) b.beam(N(p, u, -0.3), N(p, u * 1.5, terrainHeight(p.x, p.z) - 0.4), 0.4, 0x7a4c34); b.beam(N(p, -1.6, -1), N(p, 2, -2.6), 0.25, 0x7a4c34); } b.beam(N(p, 1.9, 0.9), N(q, 1.9, 0.9), 0.14, 0xf4efe2).beam(N(p, -1.9, 0.9), N(q, -1.9, 0.9), 0.14, 0xf4efe2).beam(N(p, 1.9, 0), N(p, 1.9, 0.9), 0.14, 0xf4efe2).beam(N(p, -1.9, 0), N(p, -1.9, 0.9), 0.14, 0xf4efe2); }
      b.push((p.x + q.x) / 2, 0.18, (p.z + q.z) / 2, p.h).box(0, 0, 0, 2.5, 0.14, 0.55, 0x8a6244).pop(); for (const u of [-0.8, 0.8]) b.beam(N(p, u, 0.4), N(q, u, 0.4), 0.15, 0xc3c8d2);
    }
    this.group.add(mesh(b, M));
  }

  update(dt: number, hour: number): void {
    const t = G.uTime.value, night = G.uNight.value, p = { x: 0, z: 0, h: 0 };
    // train with a timetable: it brakes for the platform, waits, and pulls away
    const station = RAIL - R - 4 + 23, ahead = (((station - this.trainS) % LOOP) + LOOP) % LOOP; if (this.trainStop > 0) { this.trainStop -= dt; this.trainV = 0; } else { const cruise = 13, want = ahead < 70 && !this.stopped ? clamp(ahead * 0.28, 0.5, cruise) : cruise; this.trainV += clamp(want - this.trainV, -7 * dt, 2.2 * dt); if (ahead < 0.7 && !this.stopped) { this.trainStop = 9; this.stopped = true; } if (this.stopped && ahead > 80) this.stopped = false; } this.trainS = (this.trainS + this.trainV * dt) % LOOP;
    this.train.forEach((m, i) => { rail(this.trainS - i * 10, p); m.position.set(p.x, 0.42, p.z); m.rotation.y = p.h; });
    this.metroT = (this.metroT + dt) % 52; { const u = this.metroT, hold = 24, x = u < 14 ? hold - 200 * (1 - smooth(0, 1, 1 - Math.pow(1 - u / 14, 2))) : u < 23 ? hold : hold + 200 * Math.pow(clamp((u - 23) / 14), 2); this.metro.position.x = x; this.metro.visible = Math.abs(x) < 172; }
    const spin = hour > 9 && hour < 23.6 ? 1 : 0; this.wheelA += dt * 0.16 * spin; this.wheel.rotation.z = this.wheelA; const m = new THREE.Matrix4(); for (let i = 0; i < 12; i++) { const a = this.wheelA + (i / 12) * TAU; m.makeRotationZ(Math.sin(t * 1.3 + i) * 0.06).setPosition(Math.cos(a) * 10.2, Math.sin(a) * 10.2, 0); this.cabins.setMatrixAt(i, m); } this.cabins.instanceMatrix.needsUpdate = true;
    this.carousel.rotation.y += dt * 0.55 * spin; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; m.makeRotationY(-a).setPosition(Math.cos(a) * 3.3, 0.35 + Math.sin(t * 2.4 * spin + i * 1.9) * 0.35, Math.sin(a) * 3.3); this.horses.setMatrixAt(i, m); } this.horses.instanceMatrix.needsUpdate = true; this.blades.rotation.z += dt * (0.25 + G.uWind.value * 1.9);
    for (const b of this.boats) { b.t += (b.dir * b.v * dt) / 420; if (b.t > 0.84) b.dir = -1; if (b.t < 0.075) b.dir = 1; const f = clamp(b.t) * RIVER_N, i = Math.min(RIVER_N - 1, Math.floor(f)), k = f - i, A = riverPts[i], B = riverPts[i + 1], dx = (B.x - A.x) * b.dir, dz = (B.z - A.z) * b.dir, l = Math.hypot(dx, dz) || 1; b.h = dampAngle(b.h, Math.atan2(dx, dz), 1.4, dt); b.m.position.set(A.x + (B.x - A.x) * k - (dz / l) * b.lat, WATER_Y + 0.05 + Math.sin(t * 1.4 + b.t * 40) * 0.06, A.z + (B.z - A.z) * k + (dx / l) * b.lat); b.m.rotation.set(Math.sin(t * 1.1 + b.t * 9) * 0.02, b.h, Math.sin(t * 1.7 + b.t * 20) * 0.04); }
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); for (let i = 0; i < 14; i++) { const pond = i < 7, a = t * (0.12 + (i % 3) * 0.03) + i * 2.1; if (pond) v.set(73.6 + Math.cos(a) * (2 + (i % 4)), 0.42, 61.7 + Math.sin(a) * (1.2 + (i % 3) * 0.7)); else { const c = riverPts[Math.floor(RIVER_N * (0.56 + (i % 7) * 0.035))]; v.set(c.x + Math.cos(a) * 2.6, WATER_Y + 0.08, c.z + Math.sin(a) * 2.4); } m.compose(v, q.setFromAxisAngle(up, -a), one); this.ducks.setMatrixAt(i, m); } this.ducks.instanceMatrix.needsUpdate = true;
    // balloon rides on calm days
    this.balloonT += dt; const calm = G.uRain.value < 0.1 && night < 0.6; if (this.balloonT > 150) this.balloonT = calm ? 0 : 100; this.balloon.visible = this.balloonT > 0 && this.balloonT < 140; if (this.balloon.visible) { const u = this.balloonT / 140; this.balloon.position.set(-160 + u * 330, 60 + Math.sin(u * Math.PI) * 26 + Math.sin(t * 0.5), 95 - u * 60 + Math.sin(u * 9) * 9); this.balloon.scale.setScalar(clamp(u * 14) * clamp((1 - u) * 14) + 0.001); this.balloon.rotation.y = t * 0.08; }
  }
  private wheelA = 0;
  /** Things that depend on the camera: clouds melt away as you lean in. */
  updateSky(dt: number, view: number): void {
    const t = G.uTime.value, night = G.uNight.value, cover = G.uCloud.value, near = smooth(105, 235, view), gl = G.uGloom.value; this.cloudMat.opacity = 0.9 * near; const shadeC = 1 - gl * 0.5; this.cloudMat.color.setRGB(shadeC, shadeC, Math.min(1, shadeC * 1.05)); this.cloudMat.emissive.setRGB(0.55, 0.6, 0.8); this.cloudMat.emissiveIntensity = 0.1 + (1 - night) * 0.22 * (1 - gl * 0.6) + G.uFlash.value;
    for (const c of this.clouds) { c.x += dt * (1.6 + G.uWind.value * 5) * c.f; c.z += dt * 0.5 * c.f; if (c.x > 240) { c.x = -240; c.z = this.rng.range(-200, 170); } const edge = smooth(240, 175, Math.abs(c.x)), on = smooth(c.k - 0.06, c.k + 0.06, cover * 0.86), s = c.s * edge * on; c.m.visible = s > 0.02 && near > 0.02; c.m.position.set(c.x, c.y + Math.sin(t * 0.2 + c.k * 9), c.z); c.m.scale.setScalar(Math.max(0.001, s)); }
    this.birdMat.color.setRGB(0.95 - night * 0.6, 0.96 - night * 0.6, 1 - night * 0.45); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1); let n = 0; const hide = G.uRain.value > 0.35 ? 0 : night > 0.85 ? 1 : 6;
    this.flocks.forEach((f, k) => { f.a += (dt * f.v) / f.r; if (k >= hide) return; const cx = f.cx + Math.sin(t * 0.021 + k) * 45, cz = f.cz + Math.cos(t * 0.017 + k * 2) * 45; for (let i = 0; i < f.n; i++) { const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, a = f.a - (Math.sign(f.v) * row * 2.1) / f.r, r = f.r + sd * row * 1.7; p.set(cx + Math.cos(a) * r, f.y + Math.sin(t * 0.6 + i + k) * 1.2, cz + Math.sin(a) * r); e.set(0, -a + (f.v > 0 ? 0 : Math.PI), f.v > 0 ? 0.3 : -0.3); m.compose(p, q.setFromEuler(e), s); this.birds.setMatrixAt(n++, m); } }); this.birds.count = n; this.birds.instanceMatrix.needsUpdate = true;
  }
  lights(f: LightField): void {
    const d = clamp(Math.max(G.uNight.value, G.uGloom.value * 0.8)); if (d < 0.25) return; const p = this.train[0]; f.cone(p.position.x + Math.sin(p.rotation.y) * 4, p.position.z + Math.cos(p.rotation.y) * 4, 24, p.rotation.y, 1.3 * d, 1.1 * d, 0.7 * d); for (const c of this.train) f.pool(c.position.x, c.position.z, 6.5, 0.4 * d, 0.32 * d, 0.2 * d);
    const t = G.uTime.value; f.pool(24, 62, 15, (0.7 + 0.3 * Math.sin(t)) * d, 0.36 * d, (0.62 + 0.3 * Math.cos(t * 0.8)) * d); f.pool(37, 61.5, 9.5, 1.1 * d, 0.72 * d, 0.36 * d); for (const b of this.boats) f.pool(b.m.position.x, b.m.position.z, 5, 0.55 * d, 0.4 * d, 0.2 * d);
  }
}
