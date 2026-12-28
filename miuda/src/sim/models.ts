import * as THREE from 'three';
import { Builder, shade } from '../render/builder';

export type VehicleType = 'sedan' | 'hatch' | 'suv' | 'taxi' | 'pickup' | 'van' | 'icecream' | 'truck' | 'tanker' | 'bus' | 'ambulance' | 'fire' | 'police' | 'tow' | 'utility';
export const SPEC: Record<VehicleType, { len: number; w: number; max: number; speed: number; label: string; amber?: boolean }> = {
  sedan: { len: 4.5, w: 2, max: 120, speed: 1, label: 'Sedan' }, hatch: { len: 3.9, w: 1.95, max: 110, speed: 1.02, label: 'Hatchback' }, suv: { len: 4.6, w: 2.1, max: 80, speed: 0.98, label: 'Family car' },
  taxi: { len: 4.5, w: 2, max: 12, speed: 1.06, label: 'Taxi' }, pickup: { len: 5, w: 2.1, max: 40, speed: 0.95, label: 'Pickup' }, van: { len: 5.2, w: 2.15, max: 30, speed: 0.92, label: 'Delivery van' },
  icecream: { len: 5.2, w: 2.15, max: 2, speed: 0.7, label: 'Ice cream van' }, truck: { len: 7.6, w: 2.3, max: 16, speed: 0.84, label: 'Cargo truck' }, tanker: { len: 7.6, w: 2.3, max: 8, speed: 0.84, label: 'Tanker' },
  bus: { len: 9.6, w: 2.4, max: 10, speed: 0.86, label: 'City bus' }, ambulance: { len: 5.5, w: 2.2, max: 4, speed: 1.55, label: 'Ambulance' }, fire: { len: 7.8, w: 2.35, max: 4, speed: 1.4, label: 'Fire engine' },
  police: { len: 4.6, w: 2.05, max: 5, speed: 1.6, label: 'Police car' }, tow: { len: 6.2, w: 2.2, max: 2, speed: 1.25, label: 'Tow truck', amber: true }, utility: { len: 5.6, w: 2.2, max: 3, speed: 1.25, label: 'Repair truck', amber: true },
};
/** Part codes consumed by the vehicle shader (stored in the builder's fx slot). */
const P = { paint: 0, fixed: 1, head: 2, tail: 3, blinkL: 4, blinkR: 5, sirenA: 6, sirenB: 7, cabin: 8, sign: 9 };

const GLASS = 0x33465a, DARK = 0x2b2d38, W = 0xffffff;
/** Tapered box: base w0×d0, top w1×d1 shifted by oz. */
const frustum = (b: Builder, y: number, cz: number, w0: number, d0: number, w1: number, d1: number, h: number, oz: number, side: number, top: number): void => {
  const a = w0 / 2, c = d0 / 2, e = w1 / 2, f = d1 / 2, t = cz + oz, Y = y + h; b.color(side);
  b.quad([-a, y, cz + c], [a, y, cz + c], [e, Y, t + f], [-e, Y, t + f]).quad([a, y, cz + c], [a, y, cz - c], [e, Y, t - f], [e, Y, t + f]);
  b.quad([a, y, cz - c], [-a, y, cz - c], [-e, Y, t - f], [e, Y, t - f]).quad([-a, y, cz - c], [-a, y, cz + c], [-e, Y, t + f], [-e, Y, t - f]);
  b.color(top).quad([-e, Y, t + f], [e, Y, t + f], [e, Y, t - f], [-e, Y, t - f]);
};
const wheel = (b: Builder, x: number, z: number, r: number, t: number): void => {
  const n = 9; b.fx(P.fixed);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2, y0 = r + Math.sin(a) * r, z0 = z + Math.cos(a) * r, y1 = r + Math.sin(c) * r, z1 = z + Math.cos(c) * r;
    b.color(DARK).quad([x - t / 2, y0, z0], [x - t / 2, y1, z1], [x + t / 2, y1, z1], [x + t / 2, y0, z0]).tri([x + t / 2, r, z], [x + t / 2, y0, z0], [x + t / 2, y1, z1]).tri([x - t / 2, r, z], [x - t / 2, y1, z1], [x - t / 2, y0, z0]); }
  for (const s of [-1, 1]) b.box(x + s * (t / 2), r * 0.6, z, 0.06, r * 0.8, r * 0.8, 0xc9ced6);
};
const wheels = (b: Builder, w: number, zs: number[], r = 0.42): void => { for (const z of zs) for (const s of [-1, 1]) wheel(b, s * (w / 2 - 0.16), z, r, 0.34); };
const lights = (b: Builder, w: number, len: number, y: number, tailY = y): void => {
  for (const s of [-1, 1]) {
    b.fx(P.head).box(s * (w / 2 - 0.36), y, len / 2, 0.44, 0.24, 0.1, 0xfff6dc);
    b.fx(s > 0 ? P.blinkL : P.blinkR).box(s * (w / 2 - 0.05), y, len / 2 - 0.05, 0.14, 0.2, 0.2, 0xffb45a).box(s * (w / 2 - 0.05), tailY, -len / 2 + 0.05, 0.14, 0.2, 0.2, 0xffb45a);
    b.fx(P.tail).box(s * (w / 2 - 0.34), tailY, -len / 2, 0.46, 0.24, 0.1, 0xc4353a);
  }
};
const siren = (b: Builder, y: number, z: number, w = 1.3): void => { b.fx(P.fixed).box(0, y, z, w + 0.1, 0.1, 0.42, DARK); b.fx(P.sirenA).box(-w * 0.27, y + 0.1, z, w * 0.45, 0.24, 0.34, 0xe8433f); b.fx(P.sirenB).box(w * 0.27, y + 0.1, z, w * 0.45, 0.24, 0.34, 0x3f7fe8); };

const car = (b: Builder, len: number, w: number, o: { hood: number; cab: number; cz: number; h: number; cabH: number; tw: number; roof?: number }): void => {
  b.fx(P.paint); frustum(b, 0.36, 0, w * 0.98, len, w, len * 0.985, 0.34, 0, W, W); frustum(b, 0.7, 0, w, len * 0.985, w * 0.92, len * 0.93, o.h - 0.7, 0, W, W);
  b.fx(P.fixed).box(0, 0.26, 0, w * 0.96, 0.24, len + 0.12, 0x4a4d59, 0x4a4d59, true);
  b.fx(P.cabin); frustum(b, o.h, o.cz, w * 0.88, o.cab, w * o.tw, o.cab * 0.66, o.cabH, -0.06, GLASS, GLASS);
  b.fx(P.paint).box(0, o.h + o.cabH, o.cz - 0.06, w * o.tw + 0.05, 0.1, o.cab * 0.68 + 0.05, o.roof ?? W);
  for (const s of [-1, 1]) { b.beam([s * w * 0.42, o.h, o.cz + 0.02], [s * (w * o.tw * 0.5), o.h + o.cabH, o.cz - 0.04], 0.13, W); b.box(s * (w / 2 + 0.07), o.h - 0.02, o.cz + o.cab * 0.36, 0.2, 0.18, 0.14, W); }
  lights(b, w, len, o.h - 0.42); wheels(b, w, [len * 0.31, -len * 0.31]);
};
const boxVan = (b: Builder, len: number, w: number, h: number, body: number, cabZ = 0.3): void => {
  b.fx(P.fixed).box(0, 0.3, 0, w * 0.94, 0.25, len, 0x4a4d59, undefined, true);
  b.fx(P.paint); const c = len / 2 - cabZ; frustum(b, 0.5, c - 0.55, w, 1.7, w * 0.94, 1.7, 0.8, 0, body, body); b.box(0, 0.5, -0.6, w, h - 0.5, len - 1.3, body);
  b.fx(P.cabin); frustum(b, 1.3, c - 0.6, w * 0.94, 1.5, w * 0.86, 0.9, h - 1.45, -0.26, GLASS, GLASS); lights(b, w, len, 0.75); wheels(b, w, [len * 0.31, -len * 0.3], 0.46);
};

export const vehicleGeometry = (t: VehicleType): THREE.BufferGeometry => {
  const b = new Builder(), { len, w } = SPEC[t];
  if (t === 'sedan' || t === 'taxi' || t === 'police') {
    car(b, len, w, { hood: 1.2, cab: 2.6, cz: -0.15, h: 1.08, cabH: 0.66, tw: 0.74 });
    if (t === 'taxi') { b.fx(P.sign).box(0, 1.86, -0.2, 0.95, 0.3, 0.36, 0xfff2b8); b.fx(P.fixed); for (let i = 0; i < 10; i++) for (const s of [-1, 1]) b.box(s * (w / 2 + 0.005), 0.76 + (i % 2) * 0.13, -1.6 + i * 0.34, 0.05, 0.13, 0.34, DARK); }
    if (t === 'police') { siren(b, 1.86, -0.2); b.fx(P.fixed); for (const s of [-1, 1]) b.box(s * (w / 2 + 0.01), 0.62, -0.1, 0.05, 0.42, 2.7, 0x2f5fa8); b.box(0, 1.03, 1.6, w * 0.82, 0.08, 1, 0x2f5fa8); }
  } else if (t === 'hatch') car(b, len, w, { hood: 0.8, cab: 2.7, cz: -0.42, h: 1.1, cabH: 0.7, tw: 0.76 });
  else if (t === 'suv') { car(b, len, w, { hood: 0.9, cab: 3.2, cz: -0.5, h: 1.24, cabH: 0.76, tw: 0.8 }); b.fx(P.fixed); for (const s of [-1, 1]) b.box(s * 0.66, 2.1, -0.55, 0.08, 0.1, 2, 0x8a919c); }
  else if (t === 'pickup') { car(b, len, w, { hood: 1.1, cab: 1.9, cz: 0.35, h: 1.16, cabH: 0.78, tw: 0.78 }); b.fx(P.fixed).box(0, 1.12, -1.5, w * 0.8, 0.06, 1.7, 0x3a3d48); b.fx(P.paint); for (const s of [-1, 1]) b.box(s * w * 0.45, 1.1, -1.5, 0.12, 0.3, 1.9, W); b.box(0, 1.1, -2.4, w * 0.9, 0.3, 0.12, W); b.fx(P.fixed).box(0.3, 1.16, -1.3, 0.8, 0.45, 0.8, 0xc98a55).box(-0.4, 1.16, -1.8, 0.6, 0.35, 0.6, 0xe0b070); }
  else if (t === 'van') { boxVan(b, len, w, 2.35, W); b.fx(P.fixed); for (const s of [-1, 1]) b.box(s * (w / 2 + 0.01), 1.3, -0.8, 0.05, 0.55, 2.2, 0xfff6e2); }
  else if (t === 'icecream') { boxVan(b, len, w, 2.5, 0xffe3ee); b.fx(P.fixed); for (const s of [-1, 1]) { b.box(s * (w / 2 + 0.01), 1.25, -0.7, 0.06, 0.8, 1.8, 0x7fd6cc); for (let i = 0; i < 4; i++) b.box(s * (w / 2 + 0.25), 2.05, -1.35 + i * 0.45, 0.6, 0.08, 0.45, i % 2 ? W : 0xf47fa8); } b.cyl(0, 2.5, -0.4, 0.1, 0.42, 0.9, 7, 0xe0a765); b.fx(P.sign).cyl(0, 3.4, -0.4, 0.5, 0.36, 0.35, 8, 0xffb8cf).cyl(0, 3.75, -0.4, 0.36, 0, 0.5, 8, 0xffd9e4); }
  else if (t === 'ambulance') { boxVan(b, len, w, 2.6, 0xfafafa); b.fx(P.fixed); for (const s of [-1, 1]) { b.box(s * (w / 2 + 0.01), 1, -0.7, 0.05, 0.3, 4, 0xe8433f).box(s * (w / 2 + 0.02), 1.55, -1, 0.05, 0.75, 0.25, 0xe8433f).box(s * (w / 2 + 0.02), 1.8, -1, 0.05, 0.25, 0.75, 0xe8433f); } b.box(0, 2.61, -1, 0.3, 0.04, 1.2, 0xe8433f).box(0, 2.61, -1, 1.2, 0.045, 0.3, 0xe8433f); siren(b, 2.6, 1, 1.5); siren(b, 2.6, -2.3, 1.5); }
  else if (t === 'bus') {
    b.fx(P.fixed).box(0, 0.3, 0, w * 0.94, 0.3, len, 0x3f424e, undefined, true); b.fx(P.paint).box(0, 0.5, 0, w, 0.75, len, W).box(0, 2.35, 0, w, 0.42, len, W, 0xf4f1ea);
    b.fx(P.cabin).box(0, 1.25, 0, w * 0.97, 1.1, len * 0.99, GLASS); b.fx(P.paint); for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) b.box(s * (w / 2 - 0.02), 1.2, -len / 2 + 0.1 + (i * (len - 0.2)) / 6, 0.07, 1.2, 0.2, W);
    b.fx(P.fixed).box(0, 2.77, -1.8, 1.5, 0.3, 2.2, 0xd5d9de).box(0, 2.77, 2, 1.2, 0.22, 1.5, 0xd5d9de); b.fx(P.sign).box(0, 2.38, len / 2 + 0.02, 1.7, 0.32, 0.06, 0xffc861); lights(b, w, len, 0.72); wheels(b, w, [len * 0.3, -len * 0.27], 0.5);
  } else if (t === 'fire') {
    const R = 0xd8392f; b.fx(P.fixed).box(0, 0.35, 0, w * 0.94, 0.3, len, 0x3f424e, undefined, true); b.box(0, 0.6, 2.75, w, 1.0, 2.3, R); b.fx(P.cabin).box(0, 1.6, 2.75, w * 0.94, 0.85, 2.15, GLASS); b.fx(P.fixed).box(0, 2.45, 2.75, w, 0.16, 2.3, R); b.box(0, 0.6, -1.25, w, 1.75, 5.3, R); b.box(0, 1.15, -1.25, w + 0.06, 0.2, 5.3, W);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(s * (w / 2 + 0.02), 1.42, -3 + i * 1.2, 0.05, 0.75, 1, 0xc3cad2); for (const s of [-0.42, 0.42]) b.beam([s, 2.5, -3.9], [s, 3.05, 2.6], 0.13, 0xe9edf0); for (let i = 0; i < 11; i++) b.beam([-0.42, 2.54 + i * 0.05, -3.6 + i * 0.58], [0.42, 2.54 + i * 0.05, -3.6 + i * 0.58], 0.09, 0xe9edf0); b.cyl(0, 2.35, -3.3, 0.6, 0.6, 0.35, 8, 0x8a919c);
    siren(b, 2.61, 3.3, 1.7); lights(b, w, len, 0.82); wheels(b, w, [2.5, -1.7, -2.9], 0.52);
  } else {
    // cab-and-body trucks
    b.fx(P.fixed).box(0, 0.42, 0, w * 0.7, 0.26, len, 0x3f424e, undefined, true); const c = len / 2 - 1; b.fx(P.paint); frustum(b, 0.55, c, w, 2, w * 0.97, 1.96, 0.95, 0, W, W); b.fx(P.cabin); frustum(b, 1.5, c, w * 0.94, 1.9, w * 0.84, 1.35, 0.8, -0.14, GLASS, GLASS); b.fx(P.paint).box(0, 2.3, c - 0.14, w * 0.86, 0.12, 1.4, W);
    const bl = len - 2.35, bz = -len / 2 + bl / 2; b.fx(P.fixed);
    if (t === 'truck') { b.box(0, 0.75, bz, w, 2.35, bl, 0xf7f3ea, 0xe9e4d8); b.fx(P.paint); for (const s of [-1, 1]) b.box(s * (w / 2 + 0.01), 1.45, bz, 0.05, 0.8, bl * 0.8, W); }
    else if (t === 'tanker') { for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, e = ((i + 1) / 10) * Math.PI * 2, r = 1.05, y = 1.85; b.color(0xe6ebee).quad([Math.cos(a) * r, y + Math.sin(a) * r, bz + bl / 2], [Math.cos(a) * r, y + Math.sin(a) * r, bz - bl / 2], [Math.cos(e) * r, y + Math.sin(e) * r, bz - bl / 2], [Math.cos(e) * r, y + Math.sin(e) * r, bz + bl / 2]).tri([0, y, bz + bl / 2 + 0.2], [Math.cos(a) * r, y + Math.sin(a) * r, bz + bl / 2], [Math.cos(e) * r, y + Math.sin(e) * r, bz + bl / 2]).tri([0, y, bz - bl / 2 - 0.2], [Math.cos(e) * r, y + Math.sin(e) * r, bz - bl / 2], [Math.cos(a) * r, y + Math.sin(a) * r, bz - bl / 2]); } b.fx(P.paint).box(0, 1.8, bz, 2.2, 0.35, bl * 0.96, W); }
    else if (t === 'tow') { b.box(0, 0.75, bz, w, 0.4, bl, 0xf2b84b); b.beam([0, 1.1, bz + 1], [0, 2.7, bz - 1.4], 0.3, 0x3f424e).beam([0, 2.7, bz - 1.4], [0, 1.4, bz - 1.9], 0.1, 0xb8c0c8); b.fx(P.blinkL).box(0, 2.42, c, 1, 0.22, 0.3, 0xffb040); }
    else { b.box(0, 0.75, bz, w, 1.1, bl, 0xf2b84b); b.beam([-0.4, 2, bz - bl / 2 + 0.2], [-0.4, 2.6, c - 0.4], 0.12, 0xe9edf0).beam([0.4, 2, bz - bl / 2 + 0.2], [0.4, 2.6, c - 0.4], 0.12, 0xe9edf0); for (let i = 0; i < 7; i++) b.box(0, 2.03 + i * 0.085, bz - bl / 2 + 0.5 + i * 0.6, 0.8, 0.08, 0.1, 0xe9edf0); b.fx(P.blinkL).box(0, 2.42, c, 1, 0.22, 0.3, 0xffb040); }
    lights(b, w, len, 0.78, 0.6); wheels(b, w, t === 'truck' || t === 'tanker' ? [c, -len * 0.18, -len * 0.33] : [c, -len * 0.28], 0.5);
  }
  void shade;
  const g = b.build(), fx = g.getAttribute('aFx'), part = new Float32Array(fx.count);
  for (let i = 0; i < fx.count; i++) part[i] = fx.getX(i);
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); g.deleteAttribute('aFx');
  return g;
};
