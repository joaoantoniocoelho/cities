import * as THREE from 'three';
import { clamp, damp, Rng } from '../core/math';
import { G } from '../render/materials';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow';
const PRESET: Record<WeatherKind, { cloud: number; rain: number; snow: number; wind: number; gloom: number }> = {
  clear: { cloud: 0.36, rain: 0, snow: 0, wind: 0.22, gloom: 0 }, cloudy: { cloud: 0.75, rain: 0, snow: 0, wind: 0.42, gloom: 0.3 }, rain: { cloud: 0.95, rain: 0.6, snow: 0, wind: 0.55, gloom: 0.62 },
  storm: { cloud: 1, rain: 1, snow: 0, wind: 1, gloom: 0.92 }, snow: { cloud: 0.8, rain: 0, snow: 1, wind: 0.3, gloom: 0.38 },
};
const NEXT: Record<WeatherKind, WeatherKind[]> = { clear: ['clear', 'cloudy', 'cloudy', 'rain'], cloudy: ['clear', 'rain', 'rain', 'snow', 'clear'], rain: ['clear', 'cloudy', 'storm', 'clear'], storm: ['rain', 'clear', 'cloudy'], snow: ['clear', 'cloudy', 'clear'] };

/** Weather fronts, precipitation meshes and lightning. */
export class Weather {
  kind: WeatherKind = 'clear'; gloom = 0; flash = 0; falling = 0; flakes = 0;
  readonly group = new THREE.Group();
  onStrike: (x: number, z: number) => void = () => {};
  private left = 260; private rng = new Rng(99); private bolt: THREE.Mesh; private boltT = 0; private nextStrike = 6;
  private rainU = { uTime: G.uTime, uC: { value: new THREE.Vector3() }, uR: { value: 100 }, uPx: { value: 0.1 }, uAmt: { value: 0 }, uSnowy: { value: 0 }, uWind: G.uWind, uCol: { value: new THREE.Color() }, uRight: { value: new THREE.Vector3() } };
  private drops: THREE.Mesh; private rings: THREE.Mesh;

  constructor() {
    const N = 5200, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = new Float32Array(N * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = N;
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.rainU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 iR; uniform float uTime,uR,uPx,uAmt,uSnowy,uWind; uniform vec3 uC,uRight; varying float vA; varying vec2 vP;
        void main(){ float H=80.; float sp=mix(1.35+iR.w*.5,.1+iR.w*.07,uSnowy); float f=fract(iR.y+uTime*sp); float y=(1.-f)*H; vec2 b=(vec2(iR.x,iR.z)*2.-1.)*uR; vec2 slant=vec2(uWind*.3,uWind*.1)*(1.-uSnowy);
          vec3 p=vec3(uC.x+b.x+slant.x*(H-y),y,uC.z+b.y+slant.y*(H-y)); p.xz+=uSnowy*vec2(sin(uTime*1.1+iR.x*30.),cos(uTime*.9+iR.z*30.))*1.3+uSnowy*uWind*f*14.;
          float L=mix(uR*.055,uPx*3.4,uSnowy), W=mix(uPx*1.1,uPx*3.4,uSnowy)*(.7+iR.w*.6); p+=uRight*position.x*W; p.y+=position.y*L; p.xz-=slant*position.y*L;
          vA=step(iR.w*.999,uAmt)*smoothstep(0.,.06,f)*step(.3,y); vP=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `varying float vA; varying vec2 vP; uniform float uSnowy; uniform vec3 uCol; void main(){ if(vA<.01) discard; float a=mix(.34*vP.y,smoothstep(.5,.25,length(vP-vec2(0.,.5))),uSnowy); gl_FragColor=vec4(uCol,a*vA); }` }));
    const M = 1500, h = new THREE.InstancedBufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); h.setIndex([0, 1, 2, 0, 2, 3]); const q = new Float32Array(M * 4); for (let i = 0; i < q.length; i++) q[i] = Math.random(); h.setAttribute('iR', new THREE.InstancedBufferAttribute(q, 4)); h.instanceCount = M;
    this.rings = new THREE.Mesh(h, new THREE.ShaderMaterial({ uniforms: this.rainU, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 iR; uniform float uTime,uR,uAmt,uPx; uniform vec3 uC; varying vec2 vP; varying float vT;
        void main(){ float k=uTime*(1.4+iR.y)+iR.w*9.; vT=fract(k); float c=floor(k); vec2 b=fract(vec2(iR.x,iR.z)+vec2(c*.617,c*.381))*2.-1.; vP=position.xz; float s=(.14+vT*.62)*max(1.,uPx*7.); vec3 p=vec3(uC.x+b.x*uR*.85,.3,uC.z+b.y*uR*.85)+position*s*step(iR.w,uAmt); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying float vT; uniform vec3 uCol; void main(){ float d=length(vP); float a=smoothstep(.55,.8,d)*smoothstep(1.,.86,d)*(1.-vT)*.6; if(a<.01) discard; gl_FragColor=vec4(uCol,a); }` }));
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 10, 14), side: THREE.DoubleSide }));
    for (const m of [this.drops, this.rings, this.bolt]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 5; this.group.add(m); }
  }
  set(k: WeatherKind, hold = 420): void { this.kind = k; this.left = hold; }

  update(dt: number, real: number, target: THREE.Vector3, view: number, azimuth: number): void {
    this.left -= dt; if (this.left <= 0) { this.kind = this.rng.pick(NEXT[this.kind]); this.left = this.rng.range(150, 330) * (this.kind === 'clear' ? 1.5 : this.kind === 'storm' ? 0.55 : 0.8); }
    const p = PRESET[this.kind], k = 0.45; this.falling = damp(this.falling, p.rain, k, dt); this.flakes = damp(this.flakes, p.snow, k, dt); this.gloom = damp(this.gloom, p.gloom, k, dt);
    G.uCloud.value = damp(G.uCloud.value, p.cloud, 0.3, dt); G.uWind.value = damp(G.uWind.value, p.wind, 0.4, dt); G.uRain.value = this.falling; G.uWet.value = clamp(G.uWet.value + (this.falling > 0.1 ? this.falling * 0.13 : -0.022 - (1 - G.uNight.value) * 0.012) * dt); G.uSnow.value = clamp(G.uSnow.value + (this.flakes > 0.4 ? 0.045 : -0.03) * dt); if (G.uSnow.value > 0 && this.flakes < 0.3) G.uWet.value = Math.max(G.uWet.value, Math.min(0.35, G.uSnow.value));
    G.uCloudOff.value.x -= dt * (0.004 + G.uWind.value * 0.012); G.uCloudOff.value.y -= dt * (0.002 + G.uWind.value * 0.004);
    // lightning
    this.flash = Math.max(0, this.flash - real * 3.4); this.boltT -= real; this.bolt.visible = this.boltT > 0 && Math.sin(this.boltT * 90) > -0.4; if (this.kind === 'storm' && this.falling > 0.7) { this.nextStrike -= dt; if (this.nextStrike < 0) { this.nextStrike = this.rng.range(5, 15); this.strike(target.x + this.rng.range(-70, 70), target.z + this.rng.range(-90, 30)); } } G.uFlash.value = this.flash;
    const snowy = this.flakes > this.falling, amt = snowy ? this.flakes : this.falling, u = this.rainU; this.drops.visible = amt > 0.02; this.rings.visible = this.falling > 0.05 && !snowy; u.uAmt.value = amt; u.uSnowy.value = snowy ? 1 : 0; u.uC.value.set(target.x, 0, target.z); u.uR.value = Math.min(190, view * 0.95 + 20); u.uPx.value = view / 950; u.uRight.value.set(Math.sin(azimuth), 0, -Math.cos(azimuth)); const n = G.uNight.value; u.uCol.value.setRGB(1 - n * 0.55, 1 - n * 0.48, 1 - n * 0.28).multiplyScalar(snowy ? 1.25 : 0.95);
  }
  strike(x: number, z: number): void {
    x = clamp(x, -145, 145); z = clamp(z, -145, 145); const pos: number[] = []; const seg = (ax: number, ay: number, az: number, by: number, w: number, depth: number): void => { let px = ax, pz = az, py = ay; const n = 11; for (let i = 0; i < n; i++) { const t = (i + 1) / n, nx = i === n - 1 && !depth ? x : px + this.rng.range(-5, 5), nz = i === n - 1 && !depth ? z : pz + this.rng.range(-5, 5), ny = ay + (by - ay) * t, q = w * (1 - t * 0.5); pos.push(px - q, py, pz + q, px + q, py, pz - q, nx, ny, nz, px + q, py, pz - q, nx + q * 0.7, ny, nz - q * 0.7, nx, ny, nz); if (depth < 1 && this.rng.chance(0.25)) seg(nx, ny, nz, ny - this.rng.range(15, 34), w * 0.5, depth + 1); px = nx; py = ny; pz = nz; } };
    seg(x + this.rng.range(-16, 16), 150, z + this.rng.range(-16, 16), 0, 0.42, 0); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.bolt.geometry.dispose(); this.bolt.geometry = g; this.boltT = 0.34; this.flash = 1; this.onStrike(x, z);
  }
}
