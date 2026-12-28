import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { G } from './materials';
import { fallTint } from '../city/terrain';

interface Key { h: number; sun: number; si: number; sky: number; ground: number; hi: number; top: number; bot: number; night: number }
/** Hand-picked light keys through the day; everything in between is blended. */
const KEYS: Key[] = [
  { h: 0, sun: 0x9db8ff, si: 0.85, sky: 0x5a6fb8, ground: 0x2b2a4a, hi: 1.0, top: 0x4b5290, bot: 0x191b3a, night: 1 },
  { h: 4.9, sun: 0x9db8ff, si: 0.75, sky: 0x5f72b8, ground: 0x2e2b4a, hi: 1.0, top: 0x5a5f9c, bot: 0x202246, night: 1 },
  { h: 5.7, sun: 0xff9a78, si: 0.15, sky: 0x9a8fc4, ground: 0x5a4a62, hi: 1.15, top: 0xe39a94, bot: 0x4f4a86, night: 0.72 },
  { h: 6.5, sun: 0xff9d62, si: 2.4, sky: 0xc9b6d8, ground: 0x8a6f72, hi: 1.25, top: 0xffc9a0, bot: 0xa58fbe, night: 0.3 },
  { h: 8, sun: 0xffd29a, si: 3.5, sky: 0xcfe0f6, ground: 0xb09a86, hi: 1.35, top: 0xffeacb, bot: 0xb5d3e6, night: 0 },
  { h: 12, sun: 0xfff0d6, si: 3.9, sky: 0xd6e8fb, ground: 0xb8a68e, hi: 1.4, top: 0xf6efdc, bot: 0xaed6e2, night: 0 },
  { h: 15.5, sun: 0xffe3b4, si: 3.8, sky: 0xd8e4f4, ground: 0xb8a088, hi: 1.35, top: 0xfbead0, bot: 0xb4d2dc, night: 0 },
  { h: 17.3, sun: 0xffb56c, si: 3.5, sky: 0xe0c8d0, ground: 0xa98472, hi: 1.25, top: 0xffd3a2, bot: 0xd9a8a8, night: 0.06 },
  { h: 18.4, sun: 0xff7f45, si: 2.3, sky: 0xb79ac8, ground: 0x7a5a66, hi: 1.15, top: 0xff9f80, bot: 0x8a6aa0, night: 0.42 },
  { h: 19.2, sun: 0xff6a4a, si: 0.15, sky: 0x8583c4, ground: 0x4a3f62, hi: 1.05, top: 0x9a6a9e, bot: 0x35336c, night: 0.8 },
  { h: 20.2, sun: 0x9db8ff, si: 0.7, sky: 0x6076bc, ground: 0x302c4c, hi: 1.0, top: 0x565a98, bot: 0x1e2044, night: 1 },
  { h: 24, sun: 0x9db8ff, si: 0.85, sky: 0x5a6fb8, ground: 0x2b2a4a, hi: 1.0, top: 0x4b5290, bot: 0x191b3a, night: 1 },
];
const cA = new THREE.Color(), cB = new THREE.Color(), grey = new THREE.Color();
const mixC = (out: THREE.Color, a: number, b: number, t: number): THREE.Color => out.copy(cA.setHex(a)).lerp(cB.setHex(b), t);

/** Sun, moon and studio backdrop. */
export class Sky {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  readonly top = new THREE.Color();
  readonly bot = new THREE.Color();
  readonly dir = new THREE.Vector3(0.5, 0.8, 0.4);
  night = 0;

  constructor(scene: THREE.Scene) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.12;
    this.sun.shadow.radius = 2.2;
    scene.add(this.sun, this.sun.target, this.hemi);
  }

  update(hour: number, gloom: number, flash: number): void {
    let i = 0;
    while (KEYS[i + 1].h < hour) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((hour - a.h) / (b.h - a.h));
    mixC(this.sun.color, a.sun, b.sun, t);
    this.sun.intensity = lerp(a.si, b.si, t) * lerp(1, 0.22, gloom);
    mixC(this.hemi.color, a.sky, b.sky, t);
    mixC(this.hemi.groundColor, a.ground, b.ground, t);
    this.hemi.intensity = lerp(a.hi, b.hi, t) * lerp(1, 0.82, gloom);
    mixC(this.top, a.top, b.top, t);
    mixC(this.bot, a.bot, b.bot, t);
    this.night = lerp(a.night, b.night, t);
    if (gloom > 0) {
      const l = 1 - this.night;
      grey.setRGB(0.3 * l + 0.035, 0.36 * l + 0.045, 0.44 * l + 0.09);
      this.top.lerp(grey, gloom * 0.75);
      this.bot.lerp(grey.multiplyScalar(0.62), gloom * 0.75);
      this.hemi.color.lerp(cA.setRGB(0.55, 0.66, 0.82), gloom * 0.6);
    }
    if (flash > 0) { this.top.lerp(cA.setRGB(0.8, 0.85, 1), flash * 0.4); }

    // The sun travels in front of the diorama so visible walls stay lit; the moon takes the night shift.
    const day = hour > 5.6 && hour < 19.25;
    let az: number, el: number;
    if (day) {
      const u = (hour - 5.6) / 13.65;
      az = lerp(-0.42, Math.PI + 0.12, u); // 0 = +x, π/2 = +z
      el = 0.16 + Math.sin(u * Math.PI) * 0.86;
    } else {
      const u = ((hour + 24 - 19.25) % 24) / 10.35;
      az = lerp(0.25, 1.5, u);
      el = 0.62 + Math.sin(u * Math.PI) * 0.3;
    }
    this.dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    G.uNight.value = this.night;
    G.uHour.value = hour;
    G.uGloom.value = gloom;
    G.uSkyTint.value.copy(this.top).lerp(this.bot, 0.55);
    const w = lerp(1, 0.2, smooth(0.2, 1, this.night)) * lerp(1, 0.7, gloom);
    fallTint.value.setRGB(w, w * 1.02, w * 1.1);
  }

  /** Fit the shadow frustum to what the camera sees, snapped to texels to avoid shimmer. */
  fit(center: THREE.Vector3, radius: number): void {
    const cam = this.sun.shadow.camera, r = Math.min(radius, 232);
    if (Math.abs(cam.right - r) > r * 0.02 || cam.right < r) {
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 1; cam.far = 760;
      cam.updateProjectionMatrix();
    }
    const texel = (cam.right * 2) / this.sun.shadow.mapSize.x;
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.dir).normalize();
    const up = new THREE.Vector3().crossVectors(this.dir, right);
    const x = Math.round(center.dot(right) / texel) * texel, y = Math.round(center.dot(up) / texel) * texel, z = center.dot(this.dir);
    const c = new THREE.Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(this.dir, z);
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(this.dir, 380);
    this.sun.target.updateMatrixWorld();
  }
}
