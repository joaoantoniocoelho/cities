import * as THREE from 'three';
import { Builder, FX, mixHex, shade } from '../render/builder';
import { noise2, Rng, smooth } from '../core/math';
import { G, NOISE_GLSL } from '../render/materials';
import { RIVER_N, riverAt, riverHalf, riverPts, SLAB, terrainHeight, WATER_Y } from './plan';

const GRASS = 0x9cc76a;
const GRASS_D = 0x83b45d;
const SAND = 0xe9d4a0;
const MUD = 0x8c7f62;

/** River valley and the lawn that surrounds the city. */
export const buildTerrain = (): Builder => {
  const b = new Builder();
  b.fx(FX.grass);
  const step = 2.04, n = Math.round((SLAB * 2) / step), s = (SLAB * 2) / n;
  const h = new Float32Array((n + 1) * (n + 1));
  const near = new Float32Array((n + 1) * (n + 1));
  const px = new Float32Array(h.length), pz = new Float32Array(h.length);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const k = j * (n + 1) + i;
    let x = -SLAB + i * s, z = -SLAB + j * s;
    const r0 = riverAt(x, z);
    if (i > 0 && j > 0 && i < n && j < n && r0.d < r0.half + 9) {
      x += (noise2(i * 3.1, j * 2.7) - 0.5) * 1.1;
      z += (noise2(i * 2.3 + 50, j * 3.7) - 0.5) * 1.1;
    }
    px[k] = x; pz[k] = z; h[k] = terrainHeight(x, z); near[k] = r0.d - r0.half;
  }
  const tint = (y: number, x: number, z: number): number => {
    if (y < WATER_Y - 0.25) return mixHex(MUD, 0x4f6b63, smooth(WATER_Y - 0.4, WATER_Y - 2.4, y));
    if (y < WATER_Y + 0.55) return SAND;
    if (y < WATER_Y + 1.0) return mixHex(SAND, GRASS_D, 0.55);
    return noise2(x * 0.3, z * 0.3) > 0.5 ? GRASS : mixHex(GRASS, GRASS_D, 0.5);
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, c = a + 1, d = a + n + 1, e = d + 1;
    const inside = Math.max(Math.abs(px[a]), Math.abs(pz[a])) < 132;
    if (inside && Math.min(near[a], near[c], near[d], near[e]) > 13) continue;
    const V = (k: number): [number, number, number] => [px[k], h[k], pz[k]];
    const flip = Math.abs(h[a] - h[e]) > Math.abs(h[c] - h[d]);
    const T = (p: number, q: number, r: number): void => {
      const y = (h[p] + h[q] + h[r]) / 3;
      b.color(tint(y, px[p], pz[p]));
      b.tri(V(p), V(q), V(r));
    };
    if (flip) { T(d, e, c); T(d, c, a); } else { T(d, e, a); T(e, c, a); }
  }
  return b;
};

/** The cut-away earth the city sits on: strata, a metro tunnel and buried secrets. */
export const TUNNEL = { y0: -13.2, y1: -7.2, depth: 7, from: -128, to: 128 };
export const buildSlab = (): Builder => {
  const b = new Builder();
  const rng = new Rng(91);
  b.fx(FX.soil);
  const layers = [
    { y: -1.0, hex: 0x86b25c }, { y: -4.2, hex: 0x8a5f43 }, { y: -7.6, hex: 0xb9794c },
    { y: -11.2, hex: 0xd6a068 }, { y: -15.2, hex: 0x9a8f92 }, { y: -20, hex: 0x6d6a7d },
  ];
  const faces: [(u: number, y: number, o: number) => [number, number, number], number][] = [
    [(u, y, o) => [u, y, SLAB + o], 0], [(u, y, o) => [SLAB + o, y, -u], 1],
    [(u, y, o) => [-u, y, -SLAB - o], 2], [(u, y, o) => [-SLAB - o, y, u], 3],
  ];
  const n = 102, st = (SLAB * 2) / n;
  for (const [P, f] of faces) {
    const wave = (u: number, k: number): number => (noise2(u * 0.045 + k * 13 + f * 31, k * 7.7) - 0.5) * 2.3 + (noise2(u * 0.2 + k * 5, k) - 0.5) * 0.7;
    const bottom = (u: number): number => -20 - 3.4 * noise2(u * 0.12 + f * 9, 3) - 2.2 * noise2(u * 0.41, f + 8) + Math.max(0, Math.abs(u) - SLAB + 3) * 0.6;
    const top = (u: number): number => { const [x, , z] = P(u, 0, 0); return terrainHeight(x, z); };
    for (let i = 0; i < n; i++) {
      const u0 = -SLAB + i * st, u1 = u0 + st;
      let a0 = top(u0), a1 = top(u1);
      const T0 = a0, T1 = a1;
      layers.forEach((L, k) => {
        const last = k === layers.length - 1;
        const c = last ? 0 : k === 0 ? 0.35 : 1;
        const e0 = last ? bottom(u0) : Math.min(L.y + wave(u0, k) * c, k === 0 ? T0 - 0.7 : T0 - 1), e1 = last ? bottom(u1) : Math.min(L.y + wave(u1, k) * c, k === 0 ? T1 - 0.7 : T1 - 1);
        const hex = shade(L.hex, 0.95 + rng.next() * 0.1);
        const put = (p0: number, p1: number, q0: number, q1: number): void => {
          if (p0 - q0 < 0.01 && p1 - q1 < 0.01) return;
          b.color(hex);
          b.quad(P(u0, q0, 0), P(u1, q1, 0), P(u1, p1, 0), P(u0, p0, 0));
        };
        const t0 = a0, t1 = a1, z0 = Math.min(e0, a0), z1 = Math.min(e1, a1);
        a0 = z0; a1 = z1;
        const inTunnel = f === 0 && u0 >= TUNNEL.from - 0.01 && u1 <= TUNNEL.to + 0.01;
        if (!inTunnel) { put(t0, t1, z0, z1); return; }
        put(Math.max(t0, TUNNEL.y1), Math.max(t1, TUNNEL.y1), Math.max(z0, TUNNEL.y1), Math.max(z1, TUNNEL.y1));
        put(Math.min(t0, TUNNEL.y0), Math.min(t1, TUNNEL.y0), Math.min(z0, TUNNEL.y0), Math.min(z1, TUNNEL.y0));
      });
    }
    // embedded stones
    for (let i = 0; i < 46; i++) {
      const u = rng.range(-SLAB + 4, SLAB - 4), y = rng.range(-19, -5);
      if (f === 0 && y > TUNNEL.y0 - 1.6 && y < TUNNEL.y1 + 1.6 && Math.abs(u) < 131) continue;
      if (f === 1 && u > -104 && u < -64) continue;
      if (f === 1 && Math.abs(u + 21) < 13) continue;
      const [x, yy, z] = P(u, y, -0.1);
      const r = rng.range(0.4, 1.5);
      b.blob(x, yy, z, f % 2 ? 0.45 : r, r * 0.7, f % 2 ? r : 0.45, rng.pick([0xb8aeb0, 0x8f8a99, 0xe2c08f, 0x7a6a62]), rng, 0, 0.2);
    }
    // severed pipes
    for (let i = 0; i < 7; i++) {
      const u = rng.range(-SLAB + 8, SLAB - 8), y = rng.range(-5.4, -3), r = rng.range(0.4, 0.8);
      if (f === 1 && Math.abs(u + 21) < 14) continue;
      const hex = rng.pick([0x4fa3b8, 0xe0834f, 0x8d99a6, 0x6fae7a]);
      const [x, yy, z] = P(u, y, 0);
      b.push(x, yy, z, f * (Math.PI / 2));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2, c = ((k + 1) / 10) * Math.PI * 2;
        b.color(hex);
        b.quad([Math.cos(c) * r, Math.sin(c) * r, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(a) * r, Math.sin(a) * r, 1], [Math.cos(c) * r, Math.sin(c) * r, 1]);
      }
      b.disc(0, 0, 1, r, 10, shade(hex, 1.15)).disc(0, 0, 1.02, r * 0.72, 10, 0x2c2733);
      b.pop();
    }
  }
  // underside
  b.plane(0, -19.5, 0, SLAB * 2 - 2, SLAB * 2 - 2, 0x55526a);

  buildTunnel(b);
  buildFossil(b);
  // a treasure chest, because somebody has to find it
  b.push(-141, -6.2, SLAB + 0.2).box(0, 0, 0, 2.4, 1.1, 1.2, 0x9a5b34).box(0, 1.1, 0, 2.4, 0.5, 1.2, 0xb66f3f);
  b.box(0, 0.7, 0.62, 0.4, 0.6, 0.1, 0xffd35c).box(-0.95, 0, 0, 0.18, 1.62, 1.26, 0xffd35c).box(0.95, 0, 0, 0.18, 1.62, 1.26, 0xffd35c).pop();
  return b;
};

const buildTunnel = (b: Builder): void => {
  const { y0, y1, depth, from, to } = TUNNEL;
  const z1 = SLAB, z0 = SLAB - depth, w = to - from;
  b.fx(FX.soil);
  b.color(0x8a8499).quad([from, y0, z0], [to, y0, z0], [to, y1, z0], [from, y1, z0]);
  b.color(0x6a6579).quad([from, y0, z1], [to, y0, z1], [to, y0, z0], [from, y0, z0]);
  b.color(0x565268).quad([from, y1, z0], [to, y1, z0], [to, y1, z1], [from, y1, z1]);
  b.color(0x5b566c).quad([from, y0, z1], [from, y0, z0], [from, y1, z0], [from, y1, z1]);
  b.color(0x5b566c).quad([to, y0, z0], [to, y0, z1], [to, y1, z1], [to, y1, z0]);
  b.box(0, y1, z1 - 0.2, w + 2, 0.8, 1, 0xcfc8cf).box(0, y0 - 0.8, z1 - 0.2, w + 2, 0.8, 1, 0xcfc8cf);
  for (let x = from; x <= to; x += 16) b.box(x, y0, z1 - 0.3, 1, y1 - y0, 0.8, 0xc2bac6);
  for (let x = from + 2; x < to; x += 2) b.box(x, y0, z1 - 2.6, 0.5, 0.15, 2.6, 0x5a4a44);
  for (const o of [-3.4, -1.8]) b.box(0, y0 + 0.15, z1 + o, w, 0.16, 0.16, 0xb8bcc8);
  // platform with tiled wall
  b.box(24, y0, z0 + 1.2, 70, 1.25, 2.4, 0xd8cbb8, 0xeadfcb);
  b.box(24, y0 + 1.25, z0 + 2.32, 70, 0.04, 0.3, 0xf6c453);
  for (let x = -8; x < 58; x += 3.3) b.box(x, y0 + 2, z0 + 0.06, 3.1, 2.7, 0.12, x % 2 > 0 ? 0x5bb7a8 : 0x4fa99b);
  b.box(24, y0 + 3.2, z0 + 0.2, 13, 1.1, 0.12, 0x23405c);
  for (const x of [-4, 8, 40, 52]) b.box(x, y0 + 1.25, z0 + 0.8, 2.4, 0.5, 0.6, 0xc8794a);
  b.fx(FX.sign, 0.2);
  for (let x = from + 8; x < to; x += 16) b.box(x, y1 - 0.35, z0 + 2.6, 5.4, 0.2, 0.35, 0xffe6b0);
  for (let i = 0; i < 9; i++) b.box(18.6 + i * 1.35, y0 + 3.5, z0 + 0.3, 0.85, 0.5, 0.06, 0xfff2cc);
  // little commuters
  b.fx(FX.soil);
  const rng = new Rng(5);
  for (let i = 0; i < 13; i++) {
    const x = rng.range(-6, 55), z = z0 + rng.range(1, 2);
    b.box(x, y0 + 1.25, z, 0.42, 0.8, 0.36, rng.pick([0x3c4d74, 0x6a4a5a, 0x4a4a55]));
    b.box(x, y0 + 2.05, z, 0.55, 0.75, 0.4, rng.pick([0xe8604c, 0x4f9bd9, 0xf2b84b, 0x6fbf73, 0xf0f0ea]));
    b.box(x, y0 + 2.8, z, 0.5, 0.5, 0.48, rng.pick([0xf2c9a1, 0xc98d62, 0x8a5a3c]));
  }
};

const buildFossil = (b: Builder): void => {
  b.fx(FX.soil);
  const bone = 0xfaf0d8;
  // lives on the +x face; u runs along −z
  b.push(SLAB + 0.05, -12.5, 84, Math.PI / 2);
  const spine: [number, number][] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; spine.push([-13 + t * 25, 1.5 + Math.sin(t * 3.4) * 2.9 - t * 1.0]); }
  for (let i = 0; i < 16; i++) {
    b.beam([spine[i][0], spine[i][1], 0.2], [spine[i + 1][0], spine[i + 1][1], 0.2], 0.55 - Math.abs(i - 8) * 0.035, bone);
    b.box(spine[i][0], spine[i][1] + 0.2, 0.25, 0.35, 0.65 - Math.abs(i - 8) * 0.05, 0.35, bone);
  }
  for (let i = 5; i < 11; i++) {
    const [x, y] = spine[i], l = 2.9 - Math.abs(i - 7.6) * 0.45;
    b.beam([x, y, 0.35], [x + 0.5, y - l * 0.6, 0.5], 0.24, bone).beam([x + 0.5, y - l * 0.6, 0.5], [x - 0.1, y - l, 0.4], 0.2, bone);
  }
  for (const [i, k] of [[4, -1], [11, 1]]) {
    const [x, y] = spine[i];
    b.beam([x, y, 0.4], [x + k, y - 2.3, 0.5], 0.5, bone).beam([x + k, y - 2.3, 0.5], [x + k * 0.2, y - 4.4, 0.5], 0.4, bone).box(x + k * 0.2 + 0.5, y - 4.7, 0.4, 1.5, 0.35, 0.4, bone);
  }
  const [hx, hy] = spine[16];
  b.box(hx + 1.3, hy - 0.4, 0.35, 3.1, 1.5, 0.7, bone).box(hx + 2, hy - 1.2, 0.35, 2.4, 0.5, 0.5, bone);
  b.box(hx + 0.9, hy + 0.3, 0.72, 0.6, 0.5, 0.1, 0x4a3a35);
  for (let i = 0; i < 5; i++) b.box(hx + 1.1 + i * 0.42, hy - 0.68, 0.5, 0.18, 0.3, 0.2, 0xffffff);
  b.pop();
};

/** Animated river surface plus the fall where it leaves the table. */
export const buildWater = (): THREE.Group => {
  const group = new THREE.Group();
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const cols = 6;
  let row = 0;
  for (let i = 0; i <= RIVER_N; i++) {
    const p = riverPts[i];
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > SLAB + 1.4) continue;
    const q = riverPts[Math.min(i + 1, RIVER_N)], o = riverPts[Math.max(i - 1, 0)];
    let tx = q.x - o.x, tz = q.z - o.z;
    const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    const half = riverHalf(i / RIVER_N) + 2.6;
    for (let k = 0; k <= cols; k++) {
      const v = (k / cols) * 2 - 1;
      const x = Math.max(-SLAB, Math.min(SLAB + 0.35, p.x - tz * v * half)), z = Math.max(-SLAB, Math.min(SLAB, p.z + tx * v * half));
      pos.push(x, WATER_Y, z);
      uv.push((i / RIVER_N) * 420, v * half);
    }
    if (row > 0) for (let k = 0; k < cols; k++) {
      const a = (row - 1) * (cols + 1) + k, c = a + cols + 1;
      idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
    row++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3fb3c4, roughness: 0.18, transparent: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRiver; varying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiver=uv; vWPos=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec2 vRiver; varying vec3 vWPos; uniform float uTime,uNight,uRain,uReflOn,uSnow,uLightHalf,uFlash; uniform sampler2D uReflect,uLight; uniform mat4 uReflMat; uniform vec3 uSkyTint;
      ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec2 q=vec2(vRiver.x*.16-uTime*.28,vRiver.y*.33);
        float n=fbm(q), m=fbm(vec2(vRiver.x*.4-uTime*.75,vRiver.y*.8+n*2.));
        float edge=smoothstep(6.5,10.5,abs(vRiver.y)+n*1.6);
        vec3 deep=vec3(.035,.24,.33), shallow=vec3(.13,.52,.55);
        diffuseColor.rgb=mix(deep,shallow,edge*.75+m*.28);
        float foam=smoothstep(.66,.7,m)*.55+smoothstep(.80,.9,edge)*smoothstep(.45,.6,fbm(vec2(vRiver.x*.9-uTime*.5,vRiver.y*1.4)))*.8;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.97,.98),clamp(foam,0.,.85));
        diffuseColor.a=.93;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        vec2 wv=vec2(vnoise(vWPos.xz*1.3+uTime*.7)-.5,vnoise(vWPos.zx*1.3-uTime*.6)-.5);
        vec2 drops=uRain*(vec2(vnoise(vWPos.xz*5.+uTime*7.),vnoise(vWPos.zx*5.-uTime*7.))-.5);
        normal=normalize(normal+(viewMatrix*vec4((wv.x*.35+drops.x*.5),0.,(wv.y*.35+drops.y*.5),0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance+=(diffuseColor.rgb*.7+.05)*texture2D(uLight,vWPos.xz/(uLightHalf*2.)+.5).rgb+uFlash*.12;`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if(uReflOn>.5){ vec4 rp=uReflMat*vec4(vWPos,1.); vec2 ruv=rp.xy/rp.w*.5+.5+(wv+drops)*.011;
          vec3 r=texture2D(uReflect,ruv).rgb; outgoingLight=mix(outgoingLight,r,(1.-foam)*.42); }
        #include <opaque_fragment>`);
  };
  const river = new THREE.Mesh(g, mat);
  river.receiveShadow = true;
  river.renderOrder = 1;
  group.add(river);

  // the waterfall off the eastern edge
  const fp: number[] = [], fu: number[] = [], fi: number[] = [];
  const W = 10.6, rows = 14, cz = 21;
  for (let i = 0; i <= rows; i++) for (let k = 0; k <= 10; k++) {
    const t = i / rows, v = k / 10 * 2 - 1;
    fp.push(SLAB + 0.3 + Math.sqrt(t) * 3.1, WATER_Y - t * t * 27 - t * 2, cz + v * W * (1 + t * 0.06));
    fu.push(v, t);
    if (i < rows && k < 10) { const a = i * 11 + k; fi.push(a, a + 11, a + 1, a + 1, a + 11, a + 12); }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  fg.setIndex(fi);
  const fall = new THREE.Mesh(fg, new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uTintF: fallTint }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vU; uniform float uTime; uniform vec3 uTintF; ${NOISE_GLSL}
      void main(){ float s=fbm(vec2(vU.x*13.,vU.y*2.2-uTime*1.5)); float st=smoothstep(.42,.68,s);
        vec3 c=mix(vec3(.10,.46,.55),vec3(.88,.98,1.),st*.8+smoothstep(.25,.95,vU.y)*.45);
        float a=(1.-smoothstep(.3,.98,vU.y+(s-.5)*.35))*(1.-smoothstep(.86,1.,abs(vU.x)+(s-.5)*.16));
        gl_FragColor=vec4(c*uTintF,a*.95); }`,
  }));
  fall.renderOrder = 2;
  group.add(fall);
  return group;
};
export const fallTint = { value: new THREE.Color(1, 1, 1) };
