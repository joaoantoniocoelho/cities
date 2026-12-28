import { Builder, FX, mixHex, shade } from '../render/builder';
import type { Rng } from '../core/math';

/**
 * Procedural architecture. Every generator draws in a local frame centred on
 * the plot with the street towards +z, and returns the building height.
 */
export interface Ctx { b: Builder; rng: Rng; smoke?: (x: number, y: number, z: number, size: number) => void }

const GLASS = 0x5f8196;
const GLASS_DARK = 0x46657c;
const WHITE = 0xfaf6ee;

type WinOpts = { type?: number; frame?: number; glass?: number; sill?: number; shutter?: number; box?: number };

/** One window on the current wall, with frame, sill and optional shutters or flower box. */
export const win = ({ b, rng }: Ctx, u: number, y: number, w: number, h: number, o: WinOpts = {}): void => {
  const t = b.fxType, s = b.seed;
  b.fx(FX.none);
  if (o.frame !== undefined) b.bump(u, y - 0.14, w + 0.28, h + 0.28, 0.09, o.frame);
  b.fx(o.type ?? FX.homeWindow, rng.next());
  b.panel(u, y, w, h, 0.11, o.glass ?? GLASS);
  b.fx(FX.none);
  if (o.sill !== undefined) b.bump(u, y - 0.26, w + 0.44, 0.16, 0.26, o.sill);
  if (o.shutter !== undefined) for (const k of [-1, 1]) b.bump(u + k * (w / 2 + 0.38), y - 0.1, 0.5, h + 0.2, 0.13, o.shutter);
  if (o.box !== undefined) {
    b.bump(u, y - 0.42, w + 0.2, 0.34, 0.42, 0x9a6a48);
    for (let i = 0; i < 4; i++) b.box(u - w / 2 + 0.15 + (i * (w - 0.3)) / 3, y - 0.1, 0.24, 0.34, 0.26, 0.34, i % 2 ? o.box : 0x6fa65a);
  }
  b.fx(t, s);
};
const door = ({ b }: Ctx, u: number, w: number, h: number, hex: number, frame = WHITE): void => {
  b.bump(u, 0, w + 0.4, h + 0.25, 0.1, frame).bump(u, 0, w, h, 0.16, hex);
  b.bump(u, 0, w + 0.9, 0.18, 0.9, 0xd6cdbf);
  b.bump(u + w * 0.32, h * 0.45, 0.12, 0.12, 0.24, 0xffd76a);
};
const awning = ({ b }: Ctx, u: number, y: number, w: number, dep: number, a: number, c: number): void => {
  const n = Math.max(3, Math.round(w / 0.75)), s = w / n;
  for (let i = 0; i < n; i++) {
    const x0 = u - w / 2 + i * s, x1 = x0 + s, hex = i % 2 ? c : a;
    b.color(hex).quad([x0, y - 0.6, dep], [x1, y - 0.6, dep], [x1, y, 0.05], [x0, y, 0.05]);
    b.color(shade(hex, 0.86)).quad([x0, y - 0.95, dep], [x1, y - 0.95, dep], [x1, y - 0.6, dep], [x0, y - 0.6, dep]);
    b.quad([x1, y - 0.62, dep], [x0, y - 0.62, dep], [x0, y - 0.05, 0.05], [x1, y - 0.05, 0.05]);
  }
};
/** Rooftop clutter: parapet, plant rooms, fans, tanks. */
const roofKit = ({ b, rng }: Ctx, w: number, d: number, y: number, wall: number, busy = 1): void => {
  const t = 0.35, h = 0.7;
  b.box(0, y, d / 2 - t / 2, w, h, t, wall).box(0, y, -d / 2 + t / 2, w, h, t, wall);
  b.box(w / 2 - t / 2, y, 0, t, h, d - t * 2, wall).box(-w / 2 + t / 2, y, 0, t, h, d - t * 2, wall);
  const n = Math.round(busy * (1 + rng.next() * 2.5));
  for (let i = 0; i < n; i++) {
    const x = rng.range(-w / 2 + 1.6, w / 2 - 1.6), z = rng.range(-d / 2 + 1.6, d / 2 - 1.6);
    const k = rng.int(0, 3);
    if (k === 0) b.box(x, y, z, rng.range(1.4, 2.4), 1.2, rng.range(1.2, 2), 0xd3d6da, 0xe6e8ea).box(x, y + 1.2, z, 0.8, 0.12, 0.8, 0x7b828c);
    else if (k === 1) b.cyl(x, y, z, 0.8, 0.8, 1.5, 8, 0xc7955f, 0xb5814e).cyl(x, y + 1.5, z, 0.95, 0, 0.6, 8, 0x8e6a4c);
    else if (k === 2) b.box(x, y, z, 1.7, 1.9, 1.7, shade(wall, 0.95), 0xb9bcc2);
    else for (let q = 0; q < 2; q++) b.color(0x3d5f8f).quad([x - 0.9, y + 0.25, z + q * 1.3 + 0.5], [x + 0.9, y + 0.25, z + q * 1.3 + 0.5], [x + 0.9, y + 0.85, z + q * 1.3 - 0.4], [x - 0.9, y + 0.85, z + q * 1.3 - 0.4]);
  }
};

/* ---------------------------------------------------------------- houses */

export interface HouseStyle { walls: number[]; roofs: number[]; trims: number[]; doors: number[]; shutters: boolean; steep: number }
export const HOUSE_STYLES: Record<string, HouseStyle> = {
  warm: { walls: [0xfbeedb, 0xf6dfc0, 0xffe9cf, 0xf3d2b3, 0xfdf6ea], roofs: [0xd9714e, 0xc9603f, 0xe08a5a, 0xb95843], trims: [WHITE], doors: [0x4f8f8b, 0x3f6ea8, 0xc9503f, 0x5a7d4a], shutters: true, steep: 0.62 },
  pastel: { walls: [0xf9c9c4, 0xbfe3d4, 0xfbe3a4, 0xbcd9f0, 0xd9cbec, 0xffd9b8], roofs: [0x66768f, 0x7a6f8c, 0x567a86, 0x8a6d78], trims: [0xffffff], doors: [0xe8604c, 0xf2b441, 0x3f7fa8, 0x8a5aa0], shutters: false, steep: 0.85 },
  cottage: { walls: [0xfaf3e4, 0xe9ddc8, 0xcfe0dc, 0xf1e5cf], roofs: [0x5f7f8c, 0x8a6a52, 0x6d8a6a, 0xb8895a], trims: [WHITE], doors: [0xe0a13c, 0x5a8f78, 0xc4574a], shutters: true, steep: 1.1 },
};

export const house = (c: Ctx, w: number, d: number, style: HouseStyle): number => {
  const { b, rng } = c;
  const wall = rng.pick(style.walls), roof = rng.pick(style.roofs), trim = rng.pick(style.trims), dr = rng.pick(style.doors);
  const floors = rng.chance(0.55) ? 2 : 1;
  const wing = rng.chance(0.62), flip = rng.chance(0.5) ? 1 : -1;
  const mw = wing ? w * 0.62 : w, mx = wing ? (-flip * (w - mw)) / 2 : 0;
  const H = 0.35 + floors * 2.8, rh = (d / 2) * style.steep;
  const shut = style.shutters && rng.chance(0.75) ? shade(dr, 0.95) : undefined;
  b.box(mx, 0, 0, mw + 0.25, 0.35, d + 0.25, 0xb8aea2).box(mx, 0.3, 0, mw, H - 0.3, d, wall);
  const alongZ = rng.chance(0.35);
  const hipped = rng.chance(0.28);
  if (hipped) b.hip(mx, H, 0, mw, rh * 0.9, d, roof, 0.5);
  else if (alongZ) b.gable(mx, H, 0, mw, (mw / 2) * style.steep, d, roof, wall, 0.5, true);
  else b.gable(mx, H, 0, mw, rh, d, roof, wall, 0.5);
  const topY = H + (hipped ? rh * 0.9 : alongZ ? (mw / 2) * style.steep : rh);
  // wing or garage
  if (wing) {
    const ww = w - mw, wd = d * 0.72, wh = floors === 2 && rng.chance(0.4) ? H * 0.86 : 2.75, wx = (flip * (w - ww)) / 2, wz = (d - wd) / 2 + 0.3;
    b.box(wx, 0, wz, ww, wh, wd, shade(wall, 0.97));
    b.gable(wx, wh, wz, ww, (ww / 2) * style.steep, wd, roof, wall, 0.4, true);
    b.push(wx, 0, wz).side(0, ww, wd);
    if (ww > 2.8) { b.bump(0, 0, ww - 0.7, 2.2, 0.08, trim).bump(0, 0, ww - 1, 2.05, 0.12, shade(dr, 1.05)); for (let i = 1; i < 4; i++) b.bump(0, i * 0.5, ww - 1, 0.05, 0.14, shade(dr, 0.8)); }
    else win(c, 0, 1, 1.1, 1.3, { frame: trim, sill: trim });
    b.pop().pop();
    b.push(wx, 0, wz).side(flip > 0 ? 1 : 3, ww, wd); win(c, 0, 1.05, 1.2, 1.2, { frame: trim, shutter: shut }); b.pop().pop();
  }
  // front facade
  b.push(mx, 0, 0);
  b.side(0, mw, d);
  const du = rng.pick([-1, 0, 1]) * mw * 0.24;
  b.push(du, 0, 0); door(c, 0, 1.05, 2.1, dr, trim);
  if (rng.chance(0.6)) { // porch
    b.box(0, 0, 1, 2.9, 0.3, 2, 0xcfc4b4, 0xe2d8c8);
    for (const k of [-1.2, 1.2]) b.box(k, 0.3, 1.75, 0.18, 2.2, 0.18, trim);
    b.color(roof).quad([-1.6, 2.45, 2.15], [1.6, 2.45, 2.15], [1.6, 3.1, 0], [-1.6, 3.1, 0]);
    b.color(shade(roof, 0.8)).quad([1.6, 2.4, 2.15], [-1.6, 2.4, 2.15], [-1.6, 3.05, 0], [1.6, 3.05, 0]);
  } else b.color(roof).quad([-0.95, 2.4, 0.95], [0.95, 2.4, 0.95], [0.95, 2.85, 0], [-0.95, 2.85, 0]);
  b.pop();
  const wopt: WinOpts = { frame: trim, sill: trim, shutter: shut };
  for (let f = 0; f < floors; f++) for (const u of [-0.3, 0.3]) {
    const x = u * mw;
    if (f === 0 && Math.abs(x - du) < 1.9) continue;
    win(c, x, 1.15 + f * 2.8, 1.25, 1.35, { ...wopt, box: rng.chance(0.4) ? rng.pick([0xf0647a, 0xffb43c, 0xe86fc0]) : undefined });
  }
  b.pop();
  b.side(2, mw, d); for (let f = 0; f < floors; f++) for (const u of [-0.28, 0.28]) win(c, u * mw, 1.15 + f * 2.8, 1.25, 1.35, { frame: trim }); b.pop();
  for (const s of [1, 3]) { b.side(s, mw, d); for (let f = 0; f < floors; f++) if (!(wing && f === 0 && (s === 1) === (flip > 0))) win(c, (rng.next() - 0.5) * d * 0.3, 1.15 + f * 2.8, 1.2, 1.3, { frame: trim, sill: trim }); b.pop(); }
  // attic windows and dormer
  if (!hipped && alongZ) { b.side(0, mw, d); win(c, 0, H + 0.5, 1, 1.05, { frame: trim }); b.pop(); }
  if (!hipped && !alongZ && rng.chance(0.55)) {
    const dz = d * 0.24, y = H + rh * 0.36;
    b.box(0, y - 0.2, dz, 1.9, 1.5, 1.9, wall).gable(0, y + 1.3, dz, 1.9, 0.8, 1.9, roof, wall, 0.22, true);
    b.push(0, 0, dz).side(0, 1.9, 1.9); win(c, 0, y + 0.2, 1, 0.95, { frame: trim }); b.pop().pop();
  }
  const cx = mw * 0.3 * (rng.chance(0.5) ? 1 : -1);
  b.box(cx, H, -d * 0.18, 0.85, topY - H + 0.8, 0.85, 0xb5735a, 0x8a5a48).box(cx, topY + 0.8, -d * 0.18, 1.05, 0.2, 1.05, 0xe8ddcf);
  const [wx, wy, wz] = b.world(cx, topY + 1, -d * 0.18);
  c.smoke?.(wx, wy, wz, 0.5);
  b.pop();
  return topY + 1;
};

/** A run of narrow, individually coloured terraced houses. */
export const terrace = (c: Ctx, w: number, d: number, brick: boolean): number => {
  const { b, rng } = c;
  const n = Math.max(2, Math.round(w / 4.6)), s = w / n;
  let max = 0, last = -1;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + s * (i + 0.5);
    let k = rng.int(0, 4); if (k === last) k = (k + 1) % 5; last = k;
    const wall = brick ? [0xb85f4a, 0xc9785a, 0xa4543f, 0xd49a72, 0x9c5a4e][k] : [0xf2a38a, 0x8fc7c0, 0xf5d27a, 0xe9e1d2, 0x93b3d8][k];
    const dr = rng.pick([0x2f5d50, 0x27466b, 0xe0b040, 0x7a2f3c, 0x3b3b4a]);
    const floors = rng.int(2, 3) + (rng.chance(0.3) ? 1 : 0), H = 0.6 + floors * 2.75;
    max = Math.max(max, H + 2.5);
    b.box(x, 0, 0, s - 0.03, H, d, wall);
    b.push(x, 0, 0).side(0, s, d);
    b.bump(0, H - 0.5, s - 0.02, 0.32, 0.4, WHITE).bump(0, H - 0.18, s - 0.02, 0.2, 0.55, WHITE);
    const f = rng.chance(0.5) ? 1 : -1;
    b.push(-f * s * 0.24, 0.55, 0); door(c, 0, 1, 2.05, dr); b.pop();
    b.box(-f * s * 0.24, 0, 0.75, 1.5, 0.55, 1.1, 0xcabfb2, 0xdcd3c6).box(-f * s * 0.24, 0, 1.55, 1.5, 0.28, 0.6, 0xcabfb2, 0xdcd3c6);
    const bay = rng.chance(0.55);
    if (bay) {
      const bh = 0.6 + (floors > 2 ? 2 : 1) * 2.75 - 0.4;
      b.box(f * s * 0.2, 0, 0.45, 1.95, bh, 1, shade(wall, 1.05)).box(f * s * 0.2, bh, 0.48, 2.15, 0.22, 1.15, WHITE);
      b.push(0, 0, 0.95); for (let q = 0; q < (floors > 2 ? 2 : 1); q++) win(c, f * s * 0.2, 1.25 + q * 2.75, 1.35, 1.5, { frame: WHITE }); b.pop();
    }
    for (let q = 0; q < floors; q++) {
      if (!(bay && q < (floors > 2 ? 2 : 1))) win(c, f * s * 0.21, 1.25 + q * 2.75, 1.05, 1.55, { frame: WHITE, sill: WHITE });
      if (q > 0) win(c, -f * s * 0.24, 1.25 + q * 2.75, 1.05, 1.55, { frame: WHITE, sill: WHITE });
    }
    b.pop().pop();
    b.push(x, 0, 0).side(2, s, d); for (let q = 0; q < floors; q++) for (const u of [-0.24, 0.24]) win(c, u * s, 1.2 + q * 2.75, 1, 1.4, { frame: WHITE }); b.pop().pop();
    if (rng.chance(0.65)) b.gable(x, H, 0, s - 0.03, 2, d - 0.4, rng.pick([0x5c6478, 0x6e5f66, 0x7c4a42]), wall, 0.02);
    else { b.push(x, 0, 0); roofKit(c, s, d, H, WHITE, 0.4); if (rng.chance(0.6)) for (let q = 0; q < 3; q++) b.box(rng.range(-1, 1), H, rng.range(-2, 2), 0.9, 0.7, 0.9, 0x9a6a48, 0x74a85a); b.pop(); }
    b.box(x + s / 2 - 0.5, H, -d * 0.22, 0.9, 2.9, 0.9, shade(wall, 0.88), 0x5a4038);
    for (const q of [-0.2, 0.2]) b.cyl(x + s / 2 - 0.5 + q, H + 2.9, -d * 0.22, 0.13, 0.16, 0.45, 6, 0xd9895a);
    if (i % 2 === 0) { const [wx, wy, wz] = b.world(x + s / 2 - 0.5, H + 3.3, -d * 0.22); c.smoke?.(wx, wy, wz, 0.45); }
  }
  for (const k of [1, 3]) { b.side(k, w, d); win(c, 0, 3.8, 1.1, 1.4, { frame: WHITE }); b.pop(); }
  return max;
};

export const apartment = (c: Ctx, w: number, d: number, floors: number): number => {
  const { b, rng } = c;
  const wall = rng.pick([0xf3dcc0, 0xeec6a4, 0xd8e2dc, 0xf7ead3, 0xe8b9a0, 0xc9d7e6]);
  const accent = rng.pick([0xe07a5f, 0x3d8b85, 0xf2b84b, 0x5a7fb0, 0xc75c5c]);
  const fh = 2.9, H = 3.3 + floors * fh;
  b.box(0, 0, 0, w, 3.3, d, shade(accent, 0.95)).box(0, 3.3, 0, w, H - 3.3, d, wall).box(0, 3.2, 0, w + 0.3, 0.25, d + 0.3, WHITE);
  const cols = Math.max(2, Math.round(w / 3.4)), su = w / cols;
  const stripe = rng.chance(0.5);
  for (const s of [0, 2]) {
    b.side(s, w, d);
    for (let k = 0; k < cols; k++) {
      const u = -w / 2 + su * (k + 0.5);
      if (s === 0 && k === Math.floor(cols / 2)) { b.bump(u, 0, 2.2, 2.7, 0.12, WHITE); b.fx(FX.shopWindow, 0.3).panel(u, 0.1, 1.8, 2.4, 0.16, GLASS).fx(0); b.bump(u, 2.75, 3, 0.2, 1.4, WHITE); }
      else win(c, u, 0.9, su * 0.55, 1.6, { type: s === 0 ? FX.shopWindow : FX.homeWindow, frame: WHITE });
      const balcony = (k + (stripe ? 0 : s)) % 2 === 0;
      if (stripe && balcony) b.bump(u, 3.45, su * 0.96, H - 3.6, 0.06, shade(accent, 1.12));
      for (let f = 0; f < floors; f++) {
        const y = 3.3 + f * fh;
        if (balcony) {
          win(c, u, y + 0.35, su * 0.6, 2.05, { frame: WHITE });
          b.bump(u, y + 0.05, su * 0.86, 0.18, 1.25, WHITE);
          b.box(u, y + 0.23, 1.18, su * 0.86, 0.8, 0.08, accent);
          for (const e of [-1, 1]) b.box(u + e * su * 0.42, y + 0.23, 0.62, 0.08, 0.8, 1.15, accent);
          if (rng.chance(0.5)) b.box(u + rng.range(-0.8, 0.8), y + 0.23, 0.7, 0.55, 0.75, 0.55, 0xb0704c, rng.pick([0x6fa65a, 0x86b85f, 0xe86f8a]));
          if (rng.chance(0.2)) for (let q = 0; q < 3; q++) b.box(u - 0.7 + q * 0.7, y + 0.95, 1.24, 0.5, 0.65, 0.05, rng.pick([0xffffff, 0xf2b84b, 0x7fb2d9, 0xe8747c]));
        } else win(c, u, y + 0.8, su * 0.44, 1.5, { frame: WHITE, sill: WHITE });
      }
    }
    b.pop();
  }
  for (const s of [1, 3]) { b.side(s, w, d); const cs = Math.max(1, Math.round(d / 4)); for (let k = 0; k < cs; k++) for (let f = 0; f < floors; f++) win(c, -d / 2 + (d / cs) * (k + 0.5), 4.1 + f * fh, 1.3, 1.5, { frame: WHITE, sill: WHITE }); b.pop(); }
  roofKit(c, w, d, H, WHITE, 1);
  if (rng.chance(0.6)) { // roof garden
    const gx = rng.pick([-1, 1]) * w * 0.22;
    b.fx(FX.grass).box(gx, H, 0, w * 0.4, 0.3, d * 0.6, 0xa88a68, 0x8fc068).fx(0);
    for (let i = 0; i < 5; i++) b.blob(gx + rng.range(-w * 0.16, w * 0.16), H + 0.6, rng.range(-d * 0.22, d * 0.22), 0.6, 0.55, 0.6, rng.pick([0x74a85a, 0x8fc068, 0xe88aa0]), rng, 0);
    b.color(0xf5f0e4); for (const e of [-1, 1]) b.beam([gx + e * 1.4, H, 1], [gx + e * 1.4, H + 2.1, 1], 0.14, 0xf5f0e4); b.beam([gx - 1.6, H + 2.1, 1], [gx + 1.6, H + 2.1, 1], 0.14, 0xf5f0e4);
  }
  return H + 2;
};

/* ----------------------------------------------------------------- shops */

type Sign = 'donut' | 'cone' | 'cup' | 'book' | 'fish' | 'cross' | 'pizza' | 'flower' | 'note' | 'none';
const signProp = ({ b, rng }: Ctx, kind: Sign, x: number, y: number, z: number): void => {
  b.push(x, y, z);
  b.beam([0, 0, 0], [0, 1.1, 0], 0.22, 0x59606c);
  const Y = 2.5;
  if (kind === 'donut') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, e = ((i + 1) / 12) * Math.PI * 2, r = 1.15;
      b.beam([Math.cos(a) * r, Y + Math.sin(a) * r, 0], [Math.cos(e) * r, Y + Math.sin(e) * r, 0], 0.95, 0xe0a765);
      b.beam([Math.cos(a) * r, Y + Math.sin(a) * r, 0.24], [Math.cos(e) * r, Y + Math.sin(e) * r, 0.24], 0.84, 0xf47fa8);
      b.box(Math.cos(a + 0.2) * (r + 0.1), Y + Math.sin(a + 0.2) * (r + 0.1), 0.68, 0.24, 0.12, 0.1, rng.pick([0xffffff, 0xffe066, 0x7fd6e8]));
    }
  } else if (kind === 'cone') {
    b.cyl(0, 1, 0, 0.12, 0.85, 1.9, 8, 0xe0a765); b.blob(0, 3.3, 0, 1.05, 0.9, 1.05, 0xffd1dc, rng, 1, 0.05); b.blob(0, 4.3, 0, 0.8, 0.75, 0.8, 0xbfe8d4, rng, 1, 0.05); b.blob(0, 5.05, 0, 0.3, 0.3, 0.3, 0xe8404c, rng, 0, 0.02);
  } else if (kind === 'cup') {
    b.cyl(0, 1.1, 0, 0.8, 1.1, 2.1, 10, 0xffffff, 0x6b4229).cyl(0, 1.7, 0, 0.93, 1.03, 0.7, 10, 0x3f9b84); b.box(1.35, 1.7, 0, 0.7, 0.25, 0.25, 0xffffff).box(1.35, 2.5, 0, 0.7, 0.25, 0.25, 0xffffff).box(1.65, 1.7, 0, 0.25, 1.05, 0.25, 0xffffff);
  } else if (kind === 'book') {
    for (const [i, h] of [0x4f8fc4, 0xf2b84b, 0xe0604f].entries()) b.push(0, 1.1 + i * 0.75, 0, i * 0.35 - 0.3).box(0, 0, 0, 2.6, 0.7, 1.8, h).box(0.1, 0.1, 0.03, 2.5, 0.5, 1.82, 0xfdf6e6).pop();
  } else if (kind === 'fish') {
    b.blob(0, Y, 0, 1.7, 0.95, 0.55, 0xff9a5c, rng, 1, 0.03); b.color(0xff7a45).tri([-1.4, Y, 0.05], [-2.6, Y + 0.95, 0.05], [-2.6, Y - 0.95, 0.05]).tri([-1.4, Y, -0.05], [-2.6, Y - 0.95, -0.05], [-2.6, Y + 0.95, -0.05]); b.box(0.95, Y + 0.1, 0.42, 0.3, 0.3, 0.2, 0xffffff).box(0.99, Y + 0.16, 0.54, 0.16, 0.16, 0.05, 0x23252e);
  } else if (kind === 'cross') { b.fx(FX.sign, 0.95).box(0, Y - 1.1, 0, 0.8, 2.4, 0.4, 0x3fc47a).box(0, Y - 0.3, 0, 2.4, 0.8, 0.41, 0x3fc47a).fx(0); }
  else if (kind === 'pizza') {
    b.color(0xf2c14e).tri([-1.4, 4, 0.2], [0, 0.9, 0.2], [1.4, 4, 0.2]).tri([1.4, 4, -0.2], [0, 0.9, -0.2], [-1.4, 4, -0.2]); b.box(0, 3.85, 0, 3.1, 0.55, 0.6, 0xc98544); for (const [u, v] of [[-0.5, 3.1], [0.5, 3.3], [0, 2.3]]) b.disc(u, v, 0.24, 0.32, 8, 0xd8483f);
  } else if (kind === 'flower') { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.blob(Math.cos(a) * 0.95, Y + Math.sin(a) * 0.95, 0, 0.6, 0.6, 0.3, 0xff8fb3, rng, 0, 0.02); } b.blob(0, Y, 0.15, 0.55, 0.55, 0.4, 0xffd35c, rng, 0, 0.02); }
  else if (kind === 'note') { b.fx(FX.sign, 0.3); b.box(-0.8, 1.3, 0, 0.8, 0.6, 0.3, 0x9b6bff).box(1, 1.7, 0, 0.8, 0.6, 0.3, 0x9b6bff).box(-0.5, 1.5, 0, 0.2, 2.4, 0.2, 0x9b6bff).box(1.3, 1.9, 0, 0.2, 2.4, 0.2, 0x9b6bff).beam([-0.5, 3.8, 0], [1.3, 4.2, 0], 0.4, 0x9b6bff); b.fx(0); }
  b.pop();
};

export const SHOPS: { name: string; sign: Sign }[] = [
  { name: 'Dough & Co. Donuts', sign: 'donut' }, { name: 'Two Scoops', sign: 'cone' }, { name: 'Little Cup Café', sign: 'cup' },
  { name: 'Paper Moon Books', sign: 'book' }, { name: 'The Orange Fish', sign: 'fish' }, { name: 'Clover Pharmacy', sign: 'cross' },
  { name: 'Slice of Nice', sign: 'pizza' }, { name: 'Petal Post', sign: 'flower' }, { name: 'B-Side Records', sign: 'note' },
  { name: 'Corner Bakery', sign: 'none' }, { name: 'Button & Thread', sign: 'none' }, { name: 'Bicycle Kitchen', sign: 'none' },
  { name: 'Golden Noodle', sign: 'none' }, { name: 'Toy Harbour', sign: 'none' }, { name: 'Lemon Grocer', sign: 'none' }, { name: 'Fern & Clay', sign: 'none' },
];

export const shop = (c: Ctx, w: number, d: number, floors: number, sign: Sign, side: 0 | 1 | -1 = 0): number => {
  const { b, rng } = c;
  const wall = rng.pick([0xf4a68c, 0x7fc4bb, 0xf7d480, 0xf6eddc, 0xe57f6b, 0x8fb4de, 0xc9a2cf, 0x9ccc94, 0xf2bfa0]);
  const accent = rng.pick([0xd9483f, 0x2f7f79, 0x2d5b8c, 0xe8a531, 0x7a4b8c]);
  const H = 3.6 + (floors - 1) * 3;
  b.box(0, 0, 0, w, H, d, wall);
  const fronts = side === 0 ? [0] : side > 0 ? [0, 1] : [0, 3];
  for (const s of fronts) {
    const L = s % 2 ? d : w;
    b.side(s, w, d);
    b.bump(0, 0, L - 0.1, 3.1, 0.12, shade(accent, 0.8));
    const n = Math.max(1, Math.round(L / 3)), g = (L - 0.5) / n;
    for (let i = 0; i < n; i++) {
      const u = -L / 2 + 0.25 + g * (i + 0.5);
      const isDoor = i === (n >> 1) && s === 0;
      b.fx(FX.shopWindow, rng.next()).panel(u, isDoor ? 0.1 : 0.55, g - 0.35, isDoor ? 2.5 : 2.05, 0.16, 0x7fa9b8).fx(0);
      if (isDoor) b.bump(u, 0.1, 0.1, 2.5, 0.2, WHITE);
      else for (let q = 0; q < 3; q++) b.box(u - g * 0.25 + q * g * 0.25, 0.55, 0.2, 0.36, rng.range(0.3, 0.7), 0.12, rng.pick([0xf2b84b, 0xe8604c, 0x7fc4bb, 0xffffff, 0x9b7bc9]));
    }
    b.bump(0, 2.85, L - 0.2, 0.75, 0.22, accent);
    b.fx(FX.sign, rng.next() * 0.9);
    const letters = Math.min(9, Math.floor(L / 0.75));
    for (let i = 0; i < letters; i++) if (i !== 3) b.panel((i - (letters - 1) / 2) * 0.55, 3.03, 0.36, 0.4, 0.25, 0xfff0c8);
    b.fx(0);
    awning(c, 0, 2.9, L - 0.6, 1.55, rng.pick([accent, 0xe8604c, 0x3d8b85, 0xf2b84b]), 0xfffaf0);
    const cu = Math.max(2, Math.round(L / 2.7));
    for (let f = 1; f < floors; f++) for (let i = 0; i < cu; i++)
      win(c, -L / 2 + (L / cu) * (i + 0.5), 0.6 + f * 3 + 0.5, 1.15, 1.6, { frame: WHITE, sill: WHITE, box: f === 1 && rng.chance(0.35) ? rng.pick([0xf0647a, 0xffb43c]) : undefined });
    b.bump(0, H - 0.4, L + 0.02, 0.35, 0.32, WHITE);
    b.pop();
  }
  for (const s of [1, 2, 3]) if (!fronts.includes(s)) { b.side(s, w, d); const L = s % 2 ? d : w; for (let f = 1; f < floors; f++) for (const u of [-0.25, 0.25]) win(c, u * L, 1.1 + f * 3, 1.05, 1.4, { frame: WHITE }); b.pop(); }
  roofKit(c, w, d, H, shade(wall, 0.92), 0.7);
  if (sign !== 'none') signProp(c, sign, rng.range(-0.15, 0.15) * w, H + 0.2, d / 2 - 1.3);
  else if (rng.chance(0.6)) { // blade sign
    b.side(0, w, d); const u = w / 2 - 0.6, col = rng.pick([0xff5f7e, 0x47d7c8, 0xffc247, 0x8f7bff]);
    b.box(u, 3.9, 0.85, 0.22, Math.max(2, H - 4.6), 1.2, 0x34344a); b.fx(FX.sign, rng.next());
    for (let y = 4.1; y < H - 1.2; y += 0.8) b.box(u, y, 0.85, 0.32, 0.5, 0.8, col); b.fx(0).pop();
  }
  return H + 1;
};

/* ------------------------------------------------------------- downtown */

/** Repeating glazing on all four walls of a box. */
const glaze = (c: Ctx, w: number, d: number, y0: number, y1: number, o: { fh: number; bay: number; wh: number; ww: number; glass: number; mull?: number; type?: number; band?: number; sides?: number[] }): void => {
  const { b, rng } = c;
  const floors = Math.max(1, Math.floor((y1 - y0) / o.fh + 0.01)), fh = (y1 - y0) / floors;
  for (const s of o.sides ?? [0, 1, 2, 3]) {
    const L = s % 2 ? d : w, n = Math.max(1, Math.round(L / o.bay)), g = L / n;
    b.side(s, w, d);
    for (let f = 0; f < floors; f++) {
      if (o.band !== undefined) b.bump(0, y0 + f * fh + fh - 0.3, L + 0.1, 0.3, 0.16, o.band);
      for (let i = 0; i < n; i++) {
        b.fx(o.type ?? FX.officeWindow, rng.next());
        b.panel(-L / 2 + g * (i + 0.5), y0 + f * fh + (fh - fh * o.wh) * 0.45, g * o.ww, fh * o.wh, 0.06, mixHex(o.glass, rng.chance(0.5) ? 0xffffff : 0x23405a, rng.next() * 0.13));
      }
    }
    b.fx(0);
    if (o.mull !== undefined) for (let i = 0; i <= n; i++) b.bump(-L / 2 + g * i, y0, 0.2, y1 - y0, 0.24, o.mull);
    b.pop();
  }
};
const lobby = (c: Ctx, w: number, d: number, h: number, hex: number): void => {
  const { b } = c;
  b.box(0, 0, 0, w - 0.8, h, d - 0.8, 0x55687a);
  glaze(c, w - 0.8, d - 0.8, 0.2, h, { fh: h, bay: 2.4, wh: 0.9, ww: 0.88, glass: 0x86b4c2, type: FX.shopWindow });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (w / 2 - 0.5), 0, sz * (d / 2 - 0.5), 1, h, 1, hex);
  const n = Math.max(1, Math.round(w / 5));
  for (let i = 1; i < n; i++) for (const sz of [-1, 1]) b.box(-w / 2 + (w / n) * i, 0, sz * (d / 2 - 0.4), 0.7, h, 0.7, hex);
  b.box(0, h - 0.5, d / 2 + 0.5, 4.4, 0.3, 2.6, WHITE);
};
const antenna = (b: Builder, x: number, y: number, z: number, h: number): void => {
  b.beam([x, y, z], [x, y + h, z], 0.3, 0xe9e9ee).beam([x, y + h * 0.45, z], [x, y + h, z], 0.46, 0xe2574c);
  b.fx(FX.beacon, (x * 0.13 + z * 0.07) % 1).box(x, y + h, z, 0.6, 0.6, 0.6, 0xff4433).fx(0);
};
export const helipad = (b: Builder, x: number, y: number, z: number, r: number): void => {
  b.cyl(x, y, z, r, r, 0.35, 16, 0x7b8494, 0x66707f);
  b.box(x - r * 0.3, y + 0.36, z, r * 0.16, 0.04, r, 0xffffff).box(x + r * 0.3, y + 0.36, z, r * 0.16, 0.04, r, 0xffffff).box(x, y + 0.36, z, r * 0.6, 0.04, r * 0.16, 0xffffff);
  b.fx(FX.beacon, 0.4); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.box(x + Math.cos(a) * r * 0.92, y + 0.36, z + Math.sin(a) * r * 0.92, 0.3, 0.2, 0.3, 0xff6644); } b.fx(0);
};
const billboard = (c: Ctx, x: number, y: number, z: number, w: number, h: number, rot: number): void => {
  const { b, rng } = c;
  b.push(x, y, z, rot);
  for (const k of [-1, 1]) b.beam([k * w * 0.35, 0, -0.5], [k * w * 0.35, h * 0.6, 0], 0.2, 0x4c5260);
  b.box(0, 0.8, 0, w + 0.4, h + 0.4, 0.4, 0x3a3f4d).fx(FX.screen, rng.next()).panel(0, 1, w, h, 0.24, 0xffffff).fx(0).pop();
};

export type TowerStyle = 'glass' | 'deco' | 'stack' | 'round' | 'taper' | 'grid' | 'twin' | 'terrace';
export const tower = (c: Ctx, w: number, d: number, H: number, style: TowerStyle): number => {
  const { b, rng } = c;
  if (style === 'glass') {
    const g = rng.pick([0x4f9fb5, 0x5a86c4, 0x4aa79c, 0x6c8ed0]), base = 4.6, m = rng.pick([0xf2f4f5, 0xd9e6ea, 0x35506a]);
    lobby(c, w, d, base, 0xf0ece4);
    const h1 = H * rng.range(0.6, 0.78), cut = rng.pick([-1, 1]) * w * 0.16;
    b.box(0, base, 0, w, h1 - base, d, shade(g, 0.72)); glaze(c, w, d, base + 0.3, h1, { fh: 3.1, bay: 2, wh: 0.86, ww: 0.94, glass: g, mull: m });
    b.box(0, h1, 0, w + 0.2, 0.5, d + 0.2, m);
    b.push(cut, 0, 0); b.box(0, h1 + 0.5, 0, w * 0.66, H - h1 - 0.5, d * 0.8, shade(g, 0.72)); glaze(c, w * 0.66, d * 0.8, h1 + 0.8, H, { fh: 3.1, bay: 2, wh: 0.86, ww: 0.94, glass: g, mull: m });
    roofKit(c, w * 0.66, d * 0.8, H, m, 1.2); antenna(b, 0, H, -1, H * 0.16); b.pop();
    b.fx(FX.grass).box(-cut * 2.1, h1 + 0.5, 0, w * 0.26, 0.4, d * 0.7, 0xc9b79a, 0x8fc068).fx(0);
    for (let i = 0; i < 4; i++) b.blob(-cut * 2.1, h1 + 1.5, -d * 0.27 + i * d * 0.18, 0.8, 0.9, 0.8, 0x7fb35c, rng, 0);
    return H + 1;
  }
  if (style === 'deco') {
    const s = rng.pick([0xf0d9b5, 0xe8c7a0, 0xd9c2b4]), tr = 0xc98a4e, steps: [number, number, number][] = [[1, 0, 0.42], [0.8, 0.42, 0.7], [0.58, 0.7, 0.88], [0.34, 0.88, 1]];
    lobby(c, w, d, 4.4, s);
    for (const [k, a, z] of steps) {
      const y0 = Math.max(4.4, H * a), y1 = H * z, ww = w * k, dd = d * k;
      b.box(0, y0, 0, ww, y1 - y0, dd, s);
      glaze(c, ww, dd, y0 + 0.4, y1 - 0.7, { fh: 3.2, bay: 2.1, wh: 0.62, ww: 0.46, glass: 0x54768a, mull: shade(s, 1.06) });
      b.box(0, y1 - 0.5, 0, ww + 0.5, 0.5, dd + 0.5, tr);
      if (k > 0.4) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (ww / 2 - 0.4), y1, sz * (dd / 2 - 0.4), 0.8, 1.3, 0.8, tr);
    }
    b.cyl(0, H, 0, w * 0.15, 0, H * 0.16, 4, tr, undefined, Math.PI / 4); antenna(b, 0, H * 1.14, 0, H * 0.1);
    for (const k of [0, 1, 2, 3]) { b.side(k, w * 0.34, d * 0.34).fx(FX.alwaysWindow, 0.35).disc(0, H * 0.945, 0.3, 1.1, 14, 0xfff1cc).fx(0).box(0, H * 0.945, 0.34, 0.16, 0.8, 0.05, 0x4a3a35).box(0.28, H * 0.945 - 0.06, 0.34, 0.6, 0.14, 0.05, 0x4a3a35).pop(); }
    return H * 1.2;
  }
  if (style === 'stack') {
    const cols = rng.pick([[0xf7f3ec, 0xf29a76], [0xf7f3ec, 0x57b0a6], [0xfaf4e6, 0xf1bd57]]);
    const n = Math.max(3, Math.round(H / 11)), h = (H - 4.2) / n;
    lobby(c, w * 0.86, d * 0.86, 4.2, cols[0]);
    for (let i = 0; i < n; i++) {
      const y = 4.2 + i * h, ox = (i % 2 ? 1 : -1) * w * 0.07, oz = (i % 3 === 0 ? 1 : -0.6) * d * 0.06, k = 0.9 - (i / n) * 0.12;
      b.push(ox, 0, oz); b.box(0, y, 0, w * k, h - 0.7, d * k, cols[i % 2], WHITE, true);
      glaze(c, w * k, d * k, y + 0.3, y + h - 0.9, { fh: 3, bay: 2.3, wh: 0.66, ww: 0.84, glass: 0x5d8ea6 });
      b.box(0, y + h - 0.7, 0, w * k * 0.86, 0.7, d * k * 0.86, 0x4b5b6b);
      b.pop();
      if (i < n - 1 && i % 2 === 0) for (let q = 0; q < 3; q++) b.blob(-ox * 6 + rng.range(-0.6, 0.6), y + h - 0.2, (q - 1) * d * 0.25, 0.7, 0.7, 0.7, 0x7fb35c, rng, 0);
    }
    b.push((n % 2 ? -1 : 1) * w * 0.07, 0, 0); roofKit(c, w * 0.7, d * 0.7, H, WHITE, 1); helipad(b, 0, H + 0.8, 0, Math.min(w, d) * 0.3); b.pop();
    return H + 1.5;
  }
  if (style === 'round') {
    const r = Math.min(w, d) / 2, seg = 20, g = rng.pick([0x5aa5b8, 0x6b93c9, 0x74b8a4]);
    b.cyl(0, 0, 0, r * 0.86, r * 0.86, 4.4, seg, 0x5b7488); b.cyl(0, 4.4, 0, r, r, 0.5, seg, WHITE);
    for (let i = 0; i < seg; i += 2) { const a = (i / seg) * Math.PI * 2; b.box(Math.cos(a) * r * 0.92, 0, Math.sin(a) * r * 0.92, 0.45, 4.4, 0.45, WHITE); }
    const fh = 3.1, floors = Math.floor((H - 5) / fh);
    b.cyl(0, 4.9, 0, r * 0.97, r * 0.97, floors * fh, seg, shade(g, 0.7), 0xdfe5e8);
    for (let f = 0; f < floors; f++) {
      const y = 4.9 + f * fh; b.cyl(0, y + fh - 0.42, 0, r + 0.08, r + 0.08, 0.42, seg, WHITE);
      for (let i = 0; i < seg; i++) {
        const a = ((i + 1) / seg) * Math.PI * 2, e = (i / seg) * Math.PI * 2, R = r * 0.975;
        b.fx(FX.officeWindow, rng.next()).color(mixHex(g, 0xffffff, rng.next() * 0.16));
        b.quad([Math.cos(a) * R, y, Math.sin(a) * R], [Math.cos(e) * R, y, Math.sin(e) * R], [Math.cos(e) * R, y + fh - 0.4, Math.sin(e) * R], [Math.cos(a) * R, y + fh - 0.4, Math.sin(a) * R]);
      }
      b.fx(0);
    }
    const y = 4.9 + floors * fh; b.cyl(0, y, 0, r * 0.7, r * 0.7, 2.6, seg, 0x5b7488, 0xe8ecee); b.cyl(0, y + 2.6, 0, r * 0.78, r * 0.5, 0.8, seg, WHITE); antenna(b, 0, y + 3.4, 0, H * 0.18);
    return y + 4;
  }
  if (style === 'taper') {
    const g = rng.pick([0x4d8fae, 0x52789e]), n = Math.floor((H - 4.5) / 3.2), k = (f: number): number => 1 - 0.46 * Math.pow(f / n, 1.35);
    lobby(c, w, d, 4.5, 0x3a4c60);
    for (let f = 0; f < n; f++) {
      const y = 4.5 + f * 3.2, a = k(f), z = k(f + 1);
      for (let s = 0; s < 4; s++) {
        const L = s % 2 ? d : w, O = s % 2 ? w : d; b.push(0, 0, 0, [0, Math.PI / 2, Math.PI, -Math.PI / 2][s]);
        const m = Math.max(3, Math.round(L / 2.3));
        for (let i = 0; i < m; i++) {
          const u0 = -L / 2 + (L / m) * i + 0.08, u1 = -L / 2 + (L / m) * (i + 1) - 0.08;
          b.fx(FX.officeWindow, rng.next()).color(mixHex(g, 0xffffff, rng.next() * 0.18));
          b.quad([u0 * a, y + 0.35, (O / 2) * a], [u1 * a, y + 0.35, (O / 2) * a], [u1 * z, y + 3.2, (O / 2) * z], [u0 * z, y + 3.2, (O / 2) * z]);
        }
        b.fx(0).pop();
      }
      b.box(0, y, 0, w * a + 0.14, 0.4, d * a + 0.14, 0xe7eef2);
    }
    const T = 4.5 + n * 3.2; // diagonal bracing
    for (let s = 0; s < 4; s++) {
      const L = s % 2 ? d : w, O = s % 2 ? w : d; b.push(0, 0, 0, [0, Math.PI / 2, Math.PI, -Math.PI / 2][s]);
      const m = 4; for (let i = 0; i < m; i++) { const f0 = (n * i) / m, f1 = (n * (i + 1)) / m, a = k(f0), z = k(f1), y0 = 4.5 + f0 * 3.2, y1 = 4.5 + f1 * 3.2, e = i % 2 ? 1 : -1; b.beam([(-e * L * a) / 2, y0, (O / 2) * a + 0.1], [(e * L * z) / 2, y1, (O / 2) * z + 0.1], 0.42, 0xf4f6f7); }
      b.pop();
    }
    const a = k(n); b.box(0, T, 0, w * a, 0.6, d * a, 0xe7eef2); b.cyl(0, T + 0.6, 0, w * a * 0.5, w * a * 0.18, 4, 4, 0x3a4c60, undefined, Math.PI / 4); antenna(b, 0, T + 4.6, 0, H * 0.24);
    return T + 5;
  }
  if (style === 'grid') {
    const s = rng.pick([0xf6f1e7, 0xe9785a, 0x36506e, 0xf0cfa2]);
    lobby(c, w, d, 4.4, s); b.box(0, 4.4, 0, w, H - 4.4, d, shade(s, 0.62));
    const fh = 3.3, n = Math.round((H - 4.4) / fh);
    glaze(c, w, d, 4.6, H, { fh: (H - 4.6) / n, bay: 2.7, wh: 0.84, ww: 0.86, glass: 0x6a9cb0 });
    for (let k = 0; k < 4; k++) {
      const L = k % 2 ? d : w; b.side(k, w, d); const m = Math.round(L / 2.7);
      for (let i = 0; i <= m; i++) b.bump(-L / 2 + (L / m) * i, 4.4, 0.42, H - 4.4, 0.55, s);
      for (let f = 0; f <= n; f++) b.bump(0, 4.4 + ((H - 4.4) / n) * f - 0.2, L + 0.5, 0.42, 0.55, s); b.pop();
    }
    roofKit(c, w, d, H, s, 1.6); if (rng.chance(0.7)) billboard(c, 0, H + 0.3, d / 2 - 1.5, w * 0.62, 3.6, 0);
    return H + 2;
  }
  if (style === 'twin') {
    const g = 0x5aa0b0, wt = w * 0.36, off = w * 0.31;
    b.box(0, 0, 0, w, 6, d, 0xf2ede4); glaze(c, w, d, 0.4, 5.6, { fh: 5.2, bay: 2.6, wh: 0.82, ww: 0.86, glass: 0x86b4c2, type: FX.shopWindow }); b.fx(FX.grass).box(0, 6, 0, w - 0.8, 0.3, d - 0.8, WHITE, 0x96c56e).fx(0);
    for (const [i, s] of [-1, 1].entries()) {
      const h = H * (i ? 1 : 0.86); b.push(s * off, 0, 0); b.box(0, 6, 0, wt, h - 6, d * 0.72, shade(g, 0.7)); glaze(c, wt, d * 0.72, 6.3, h, { fh: 3.1, bay: 1.9, wh: 0.8, ww: 0.9, glass: g, band: WHITE });
      b.color(WHITE).box(0, h, 0, wt + 0.3, 0.6, d * 0.72 + 0.3, WHITE); b.gable(0, h + 0.6, 0, wt, 3.4, d * 0.72, 0xdfeaf0, 0x6a9cb0, 0.05, true); antenna(b, 0, h + 4, 0, 5); b.pop();
    }
    const y = H * 0.52; b.box(0, y, 0, off * 2 - wt + 0.4, 3.2, d * 0.34, 0xf2f4f5, WHITE, true); b.push(0, 0, 0); glaze(c, off * 2 - wt, d * 0.34, y + 0.4, y + 2.9, { fh: 2.5, bay: 1.6, wh: 0.85, ww: 0.9, glass: 0x86b4c2, sides: [0, 2] }); b.pop();
    for (let i = 0; i < 7; i++) b.blob(rng.range(-w * 0.1, w * 0.1), 7, rng.range(-d * 0.35, d * 0.35), 0.9, 1, 0.9, 0x7fb35c, rng, 0);
    return H + 5;
  }
  // terrace: stepped green mid-rise
  const s = rng.pick([0xf5ead8, 0xe9d5c2]), n = Math.max(3, Math.round(H / 6.4));
  for (let i = 0; i < n; i++) {
    const y = i * 6.4, ww = w * (1 - i * 0.12), dd = d * (1 - i * 0.12), z = (-(d - dd) / 2) * 0.9;
    b.push(0, 0, z); b.box(0, y, 0, ww, 6.4, dd, s, 0xe0d5c2); glaze(c, ww, dd, y + 0.3, y + 6.2, { fh: 2.95, bay: 2.5, wh: 0.66, ww: 0.78, glass: 0x5d8ea6, type: i === 0 ? FX.shopWindow : FX.officeWindow, band: WHITE });
    b.box(0, y + 6.4, dd / 2 - 0.35, ww, 0.6, 0.6, 0xb98a63, 0x7fb35c);
    for (let q = 0; q < 5; q++) b.blob(-ww / 2 + 1 + q * ((ww - 2) / 4), y + 7.2, dd / 2 - 0.6, 0.75, 0.6, 0.6, rng.pick([0x74a85a, 0x8fc068, 0x5f9a5a]), rng, 0);
    b.pop();
  }
  b.push(0, 0, -d * 0.18); roofKit(c, w * 0.5, d * 0.5, n * 6.4, WHITE, 1); b.pop();
  return n * 6.4 + 2;
};

/* ------------------------------------------------------------- industry */

export const stackChimney = (c: Ctx, x: number, z: number, h: number, r = 1.15, size = 1.5): void => {
  const { b } = c;
  b.cyl(x, 0, z, r * 1.25, r * 0.8, h, 10, 0xe9dccb, 0x4a4048);
  for (const t of [0.72, 0.86]) { const q = r * (1.25 - 0.45 * t) + 0.04; b.cyl(x, h * t, z, q, q - 0.05, h * 0.07, 10, 0xd9574a); }
  b.fx(FX.beacon, 0.7).box(x, h, z + r * 0.7, 0.35, 0.35, 0.35, 0xff5533).fx(0);
  const [wx, wy, wz] = b.world(x, h + 0.4, z); c.smoke?.(wx, wy, wz, size);
};
export const tank = (b: Builder, x: number, z: number, r: number, h: number, hex: number): void => {
  b.cyl(x, 0, z, r, r, h, 14, hex, shade(hex, 1.08)); b.cyl(x, h, z, r, r * 0.3, r * 0.3, 14, shade(hex, 1.1));
  b.cyl(x, h * 0.55, z, r + 0.05, r + 0.05, 0.35, 14, WHITE);
  for (let i = 0; i < 8; i++) { const a = -0.4 + i * 0.22; b.box(x + Math.cos(a) * (r + 0.25), 0.4 + i * (h / 8.5), z + Math.sin(a) * (r + 0.25), 0.7, 0.12, 0.7, 0x666d7a); }
};
export const containers = ({ b, rng }: Ctx, x: number, z: number, nx: number, nz: number, max = 3): void => {
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const n = rng.int(0, max);
    for (let y = 0; y < n; y++) {
      const hex = rng.pick([0xe0604a, 0x3f86a8, 0xf0ab3c, 0x5fa777, 0xe9e2d3, 0x7a5f9c]);
      const px = x + i * 6.4, pz = z + k * 2.75; b.box(px, y * 2.35, pz, 5.9, 2.3, 2.35, hex, shade(hex, 1.08));
      for (let q = 0; q < 7; q++) b.box(px - 2.55 + q * 0.85, y * 2.35 + 0.15, pz, 0.18, 2, 2.45, shade(hex, 0.84));
    }
  }
};
export const factory = (c: Ctx, w: number, d: number): number => {
  const { b, rng } = c;
  const wall = rng.pick([0xc97b5d, 0xd9a47c, 0x8fa8ad]), H = 6.5;
  b.box(0, 0, 0, w, H, d, wall).box(0, 0, 0, w + 0.2, 1, d + 0.2, 0x8f8a8c);
  const n = Math.max(2, Math.round(w / 5)), s = w / n;
  for (let i = 0; i < n; i++) { // sawtooth roof
    const x0 = -w / 2 + i * s, x1 = x0 + s, t = 2.7, z0 = -d / 2, z1 = d / 2;
    b.color(0xe5dfd8).quad([x0, H, z1], [x1, H + t, z1], [x1, H + t, z0], [x0, H, z0]);
    b.color(shade(wall, 0.95)).tri([x0, H, z1], [x1, H, z1], [x1, H + t, z1]).tri([x1, H, z0], [x0, H, z0], [x1, H + t, z0]);
    b.color(wall).quad([x1, H, z1], [x1, H, z0], [x1, H + t, z0], [x1, H + t, z1]);
    for (let q = 0; q < Math.round(d / 2.6); q++) { b.fx(FX.officeWindow, rng.next() * 0.4).push(x1 + 0.05, 0, d / 2 - 1.4 - q * 2.6, Math.PI / 2).panel(0, H + 0.45, 2.1, 1.75, 0, 0x9cc4cc).pop().fx(0); }
  }
  for (const k of [0, 2]) {
    b.side(k, w, d); const m = Math.round(w / 3.6);
    for (let i = 0; i < m; i++) { const u = -w / 2 + (w / m) * (i + 0.5); if (k === 0 && i === 1) { b.bump(u, 0, 3, 3.9, 0.15, 0xf0c04a).bump(u, 0, 2.6, 3.6, 0.2, 0x5b6672); for (let q = 1; q < 6; q++) b.bump(u, q * 0.6, 2.6, 0.07, 0.24, 0x77838f); } else win(c, u, 2.2, 2.2, 2.4, { type: FX.officeWindow, frame: 0xf0e8da, glass: 0x86a9b2 }); }
    b.pop();
  }
  for (const k of [1, 3]) { b.side(k, w, d); const m = Math.round(d / 4); for (let i = 0; i < m; i++) win(c, -d / 2 + (d / m) * (i + 0.5), 2.2, 2.2, 2.4, { type: FX.officeWindow, frame: 0xf0e8da, glass: 0x86a9b2 }); b.pop(); }
  return H + 3;
};
export const warehouse = (c: Ctx, w: number, d: number): number => {
  const { b, rng } = c;
  const wall = rng.pick([0x6fa3a8, 0xe6d3b0, 0xb9c4cc, 0xe2a05c]), H = 5.4, tr = rng.pick([0xe8604c, 0xf2b84b, 0x3b5f7a]);
  b.box(0, 0, 0, w, H, d, wall); b.gable(0, H, 0, w, 1.7, d, shade(wall, 1.12), wall, 0.3, w < d);
  for (const k of [0, 2]) {
    b.side(k, w, d); const m = Math.max(2, Math.floor(w / 4.2));
    b.bump(0, H - 0.9, w, 0.5, 0.06, tr);
    for (let i = 0; i < m; i++) { const u = -w / 2 + (w / m) * (i + 0.5); b.bump(u, 0, 3, 3.4, 0.14, tr).bump(u, 0, 2.6, 3.15, 0.18, 0xf0ede6); for (let q = 1; q < 6; q++) b.bump(u, q * 0.52, 2.6, 0.06, 0.22, 0xc9c6c0); b.bump(u, 0, 3, 0.7, 1, 0x7a7f88); b.color(0x3a3d48); }
    b.pop();
  }
  for (let q = 0; q < 3; q++) b.box(-w * 0.3 + q * w * 0.3, H + 1.2, 0, 1, 1, 1, 0xd3d6da);
  return H + 2.4;
};

/* ------------------------------------------------------------ landmarks */

const plusSign = (b: Builder, x: number, y: number, z: number, s: number, hex: number): void => {
  b.box(x, y - s / 2, z, s * 0.34, s, 0.3, hex).box(x, y - s * 0.17, z, s, s * 0.34, 0.31, hex);
};
export const hospital = (c: Ctx, w: number, d: number): number => {
  const { b } = c; const W = 0xf8f8f4, T = 0x4db3a8;
  b.box(0, 0, 0, w, 7, d, W); glaze(c, w, d, 0.4, 6.8, { fh: 3.2, bay: 2.4, wh: 0.58, ww: 0.82, glass: 0x7fb7c4, type: FX.alwaysWindow, band: T });
  const w2 = w * 0.56, d2 = d * 0.72; b.push(-w * 0.2, 0, -d * 0.12); b.box(0, 7, 0, w2, 17, d2, W); glaze(c, w2, d2, 7.4, 23.6, { fh: 3.2, bay: 2.2, wh: 0.6, ww: 0.78, glass: 0x7fb7c4, type: FX.alwaysWindow, band: T });
  b.box(0, 24, 0, w2 + 0.5, 0.6, d2 + 0.5, T); helipad(b, 0, 24.6, 0, Math.min(w2, d2) * 0.42);
  b.side(1, w2, d2); b.fx(FX.sign, 0.1); plusSign(b, 0, 19.6, 0.35, 4.4, 0xe8433f); b.fx(0).pop();
  b.side(0, w2, d2); b.fx(FX.sign, 0.1); plusSign(b, 0, 19.6, 0.35, 4.4, 0xe8433f); b.fx(0).pop(); b.pop();
  b.push(w * 0.3, 0, 0); roofKit(c, w * 0.36, d * 0.9, 7, W, 1.5); b.pop();
  b.side(0, w, d); b.box(w * 0.22, 3.5, 2.2, 8, 0.45, 4.4, T, 0x5fc4b8); for (const k of [-3.5, 3.5]) b.box(w * 0.22 + k, 0, 4, 0.35, 3.5, 0.35, W); b.fx(FX.sign, 0.2).box(w * 0.22, 3.55, 4.45, 5.4, 0.36, 0.08, 0xff6b62).fx(0); b.fx(FX.shopWindow, 0.2).panel(w * 0.22, 0.1, 4.2, 2.9, 0.2, 0x9fd0d8).fx(0).pop();
  return 26;
};
export const police = (c: Ctx, w: number, d: number): number => {
  const { b } = c; const W = 0xeef1f5, T = 0x2f5fa8;
  b.box(0, 0, 0, w, 9.6, d, W); glaze(c, w, d, 0.5, 9.4, { fh: 3, bay: 2.3, wh: 0.55, ww: 0.7, glass: 0x5c86a6, type: FX.alwaysWindow });
  b.box(0, 3.35, 0, w + 0.24, 0.6, d + 0.24, T).box(0, 9.2, 0, w + 0.24, 0.5, d + 0.24, T); roofKit(c, w, d, 9.7, W, 1);
  b.side(0, w, d); b.bump(0, 0, 4, 4.4, 1.1, T); b.fx(FX.shopWindow, 0.1).panel(0, 0.1, 2.4, 2.7, 1.14, 0x9fd0e8).fx(FX.sign, 0.1).panel(0, 3.1, 2.8, 0.7, 1.16, 0xd9ecff).fx(0);
  for (const k of [-2.6, 2.6]) { b.beam([k, 0, 1.4], [k, 2.2, 1.4], 0.16, 0x3b4454); b.fx(FX.sign, 0.1).box(k, 2.2, 1.4, 0.5, 0.6, 0.5, 0x5f9bff).fx(0); } b.pop();
  antenna(b, w * 0.3, 9.7, -d * 0.25, 7); return 11;
};
export const fireHouse = (c: Ctx, w: number, d: number): number => {
  const { b } = c; const R = 0xc9503f;
  b.box(0, 0, 0, w, 7, d, R).box(0, 6.6, 0, w + 0.4, 0.5, d + 0.4, WHITE); b.side(0, w, d); const n = 3, g = (w - 4.4) / n;
  for (let i = 0; i < n; i++) { const u = -w / 2 + g * (i + 0.5) + 0.2; b.bump(u, 0, g - 0.4, 4.3, 0.15, WHITE).bump(u, 0, g - 0.8, 4, 0.2, 0xe9ecef); for (let q = 1; q < 6; q++) b.bump(u, q * 0.66, g - 0.8, 0.08, 0.24, 0xb8c0c8); b.fx(FX.alwaysWindow, 0.5).panel(u, 2.75, g - 1.4, 0.55, 0.25, 0x7fa9c0).fx(0); win(c, u, 5, 1.6, 1.1, { type: FX.alwaysWindow, frame: WHITE }); }
  b.fx(FX.sign, 0.15); for (let i = 0; i < 4; i++) b.panel(-w / 2 + 3.3 + i * 0.95, 4.45, 0.6, 0.42, 0.22, 0xffe9b8); b.fx(0).pop();
  b.box(w / 2 - 1.9, 0, -d / 2 + 2, 3.8, 14, 3.8, shade(R, 0.95)).hip(w / 2 - 1.9, 14, -d / 2 + 2, 3.8, 2, 3.8, 0x4b5666, 0.35);
  b.push(w / 2 - 1.9, 0, -d / 2 + 2); for (const s of [0, 1, 2, 3]) { b.side(s, 3.8, 3.8); win(c, 0, 10.6, 1.3, 2.2, { type: FX.alwaysWindow, frame: WHITE }); b.pop(); } b.pop();
  b.push(-1.9, 0, 0); roofKit(c, w - 3.8, d, 7.1, WHITE, 1); b.pop(); for (const s of [1, 3]) { b.side(s, w, d); for (const u of [-0.25, 0.2]) win(c, u * d, 1.4, 1.5, 1.8, { type: FX.alwaysWindow, frame: WHITE }); b.pop(); }
  return 17;
};
export const cityHall = (c: Ctx, w: number, d: number): number => {
  const { b, rng } = c; const S = 0xf7ecd6, T = 0x6fb5a6;
  b.box(0, 0, 0, w + 2, 0.5, d + 2, 0xd9cbb0, 0xe9dcc2).box(0, 0.5, 0, w, 8.5, d, S).box(0, 8.8, 0, w + 0.6, 0.5, d + 0.6, 0xffffff);
  glaze(c, w, d, 1.2, 8.6, { fh: 3.7, bay: 2.5, wh: 0.6, ww: 0.46, glass: 0x5c7f93, mull: 0xfffaf0 }); b.hip(0, 9.3, 0, w, 2.6, d, T, 0.2);
  b.push(0, 0, d / 2); for (let i = 0; i < 4; i++) b.box(0, i * 0.3, 2.6 - i * 0.5, 9 - i * 0.2, 0.3, 4 - i, 0xe9dcc2); for (let i = 0; i < 6; i++) b.cyl(-3.75 + i * 1.5, 1.2, 1.4, 0.34, 0.3, 6.2, 8, 0xfffaf0); b.box(0, 7.4, 1, 9, 0.6, 2.4, 0xfffaf0); b.gable(0, 8, 1, 9, 1.9, 2.4, T, 0xfffaf0, 0.2, false);
  b.color(0xfffaf0).tri([-4.5, 8, 2.21], [4.5, 8, 2.21], [0, 10, 2.21]); b.pop();
  b.box(0, 11, 0, 6, 5, 6, S).box(0, 16, 0, 6.6, 0.5, 6.6, 0xffffff); b.fx(FX.alwaysWindow, 0.35); for (const s of [0, 1, 2, 3]) { b.side(s, 6, 6); b.disc(0, 13.6, 0.1, 1.6, 18, 0xfff4d6); b.pop(); } b.fx(0); for (const s of [0, 1, 2, 3]) { b.side(s, 6, 6); b.box(0.02, 13.5, 0.16, 0.18, 1.15, 0.06, 0x3a3d48).box(0.42, 13.5, 0.16, 0.9, 0.18, 0.06, 0x3a3d48); b.pop(); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; b.cyl(Math.cos(a) * 2.3, 16.5, Math.sin(a) * 2.3, 0.24, 0.24, 2.7, 6, 0xfffaf0); } b.cyl(0, 19.2, 0, 2.9, 2.9, 0.4, 12, 0xffffff);
  let r = 2.7; for (let i = 0; i < 4; i++) { const r1 = 2.7 * Math.cos(((i + 1) / 4.3) * (Math.PI / 2)); b.cyl(0, 19.6 + 2.7 * Math.sin((i / 4.3) * (Math.PI / 2)), 0, r, r1, 2.7 * (Math.sin(((i + 1) / 4.3) * (Math.PI / 2)) - Math.sin((i / 4.3) * (Math.PI / 2))), 12, T, T); r = r1; }
  b.beam([0, 22, 0], [0, 26, 0], 0.2, 0xffd35c); void rng; b.color(0xe8604c).tri([0, 25.9, 0], [0, 24.7, 0], [2, 25.3, 0]).tri([0, 24.7, 0], [0, 25.9, 0], [2, 25.3, 0]);
  return 24;
};
export const school = (c: Ctx, w: number, d: number): number => {
  const { b } = c; const S = 0xf2c879, R = 0xc95f4a;
  b.box(0, 0, 0, w, 6.6, d, S).box(0, 0, 0, w + 0.2, 0.9, d + 0.2, R); for (const s of [0, 1, 2, 3]) { const L = s % 2 ? d : w; b.side(s, w, d); const n = Math.round(L / 3); for (let i = 0; i < n; i++) for (const y of [1.3, 4.2]) if (!(s === 0 && i === n >> 1 && y < 2)) win(c, -L / 2 + (L / n) * (i + 0.5), y, 1.9, 1.7, { type: FX.officeWindow, frame: WHITE }); b.pop(); }
  b.hip(0, 6.6, 0, w, 2.8, d, R, 0.6); b.side(0, w, d); door(c, 0, 2, 2.6, 0x3f7fa8); b.pop();
  b.box(0, 7.4, 0, 2.6, 4, 2.6, WHITE).hip(0, 11.4, 0, 2.6, 1.8, 2.6, R, 0.35); b.push(0, 0, 0); b.side(0, 2.6, 2.6).fx(FX.sign, 0.2).disc(0, 10, 0.08, 0.8, 12, 0xfff4d6).fx(0).pop().pop();
  return 12;
};
export const mall = (c: Ctx, w: number, d: number): number => {
  const { b, rng } = c; const S = 0xfaf1e2;
  b.box(0, 0, 0, w, 7.4, d, S).box(0, 6.2, 0, w + 0.25, 0.5, d + 0.25, 0xe8604c); for (const s of [0, 1, 3]) { const L = s % 2 ? d : w; b.side(s, w, d); const n = Math.round(L / 3.4); for (let i = 0; i < n; i++) { b.fx(FX.shopWindow, rng.next()).panel(-L / 2 + (L / n) * (i + 0.5), 0.3, 2.7, 3.2, 0.08, 0x86b8c4).fx(0); } awning(c, 0, 4.4, L - 1, 1.8, 0x3d8b85, 0xfffaf0); b.pop(); }
  // barrel-vault skylight
  const seg = 8, r = d * 0.26; for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI, e = ((i + 1) / seg) * Math.PI; b.fx(FX.shopWindow, 0.2 + i * 0.05).color(0x9fd0d8).quad([-w * 0.42, 7.4 + Math.sin(a) * r * 0.8, Math.cos(a) * r], [w * 0.42, 7.4 + Math.sin(a) * r * 0.8, Math.cos(a) * r], [w * 0.42, 7.4 + Math.sin(e) * r * 0.8, Math.cos(e) * r], [-w * 0.42, 7.4 + Math.sin(e) * r * 0.8, Math.cos(e) * r]).fx(0); for (const k of [-1, 1]) { b.color(0xe8ecee); const P: [number, number, number][] = [[k * w * 0.42, 7.4, 0], [k * w * 0.42, 7.4 + Math.sin(a) * r * 0.8, Math.cos(a) * r], [k * w * 0.42, 7.4 + Math.sin(e) * r * 0.8, Math.cos(e) * r]]; if (k > 0) b.tri(P[0], P[1], P[2]); else b.tri(P[0], P[2], P[1]); } }
  for (let i = 0; i <= 8; i++) for (let q = 0; q < seg; q++) { const a = (q / seg) * Math.PI, e = ((q + 1) / seg) * Math.PI, x = -w * 0.42 + (i * w * 0.84) / 8; b.beam([x, 7.45 + Math.sin(a) * r * 0.81, Math.cos(a) * r * 1.01], [x, 7.45 + Math.sin(e) * r * 0.81, Math.cos(e) * r * 1.01], 0.18, WHITE); }
  b.side(0, w, d); b.bump(0, 0, 6.5, 9.6, 1, 0xe8604c); b.fx(FX.shopWindow, 0.1).panel(0, 0.2, 4.6, 4.2, 1.05, 0x9fd0d8).fx(FX.sign, 0.3); for (let i = 0; i < 6; i++) b.panel(-2.2 + i * 0.88, 6.6, 0.6, 1.2, 1.08, 0xfff0c8); b.fx(0).pop();
  return 11;
};
export const cinema = (c: Ctx, w: number, d: number): number => {
  const { b } = c; const S = 0x51477a, P = 0xff7a9a;
  b.box(0, 0, 0, w, 10, d, S, 0x6b6192).box(0, 9.6, 0, w + 0.3, 0.6, d + 0.3, 0xf2c45c); b.side(0, w, d); b.fx(FX.shopWindow, 0.2).panel(0, 0.2, w - 1.4, 3, 0.1, 0xf0c98a).fx(0); b.box(0, 3.5, 1.4, w - 0.6, 1.5, 2.8, 0xf7f0e0);
  b.fx(FX.sign, 0.3); for (let i = 0; i < 9; i++) if (i !== 4) b.panel(-w * 0.34 + i * w * 0.085, 3.85, 0.62, 0.8, 2.83, 0xe8504c); b.fx(FX.fairy, 0.1); for (let i = 0; i < 16; i++) { b.fx(FX.fairy, i / 16); b.box(-w / 2 + 0.6 + (i * (w - 1.2)) / 15, 3.2, 2.7, 0.24, 0.24, 0.24, 0xffdf8a); } b.fx(0);
  b.box(0, 5, 0.6, 2.4, 11.5, 1.2, 0xf2c45c); b.fx(FX.sign, 0.95); for (let i = 0; i < 6; i++) b.box(0, 5.8 + i * 1.65, 1.24, 1.5, 1.05, 0.1, P); b.fx(FX.fairy, 0); for (let i = 0; i < 9; i++) for (const k of [-1, 1]) { b.fx(FX.fairy, i / 9); b.box(k * 1.25, 5.3 + i * 1.3, 0.9, 0.22, 0.22, 0.8, 0xfff0b0); }
  b.fx(FX.screen, 0.4); for (const k of [-1, 1]) b.panel(k * w * 0.31, 5.7, w * 0.26, 3.5, 0.12, 0xffffff); b.fx(0).pop(); b.push(0, 0, -1); roofKit(c, w, d - 2, 10.1, S, 1.4); b.pop();
  return 17;
};
export const church = (c: Ctx, w: number, d: number): number => {
  const { b } = c; const S = 0xfbf3e2, R = 0x6f8494;
  b.box(0, 0, 0, w, 6, d, S).gable(0, 6, 0, w, 4.6, d, R, S, 0.4, true); for (const s of [1, 3]) { b.side(s, w, d); for (let i = 0; i < 4; i++) win(c, -d / 2 + (d / 4) * (i + 0.5), 1.6, 0.95, 3, { frame: 0xe2d3b8, glass: [0x5f8fc4, 0xd9685c, 0xe8b04c, 0x5fa37f][i] }); b.pop(); }
  b.box(0, 0, d / 2, 3.8, 12, 3.8, S).box(0, 12, d / 2, 4.2, 0.4, 4.2, 0xe2d3b8).cyl(0, 12.4, d / 2, 2.8, 0, 7, 4, R, undefined, Math.PI / 4).beam([0, 19, d / 2], [0, 21, d / 2], 0.22, 0xffd35c).beam([-0.6, 20.2, d / 2], [0.6, 20.2, d / 2], 0.22, 0xffd35c);
  b.push(0, 0, d / 2); for (const s of [0, 1, 3]) { b.side(s, 3.8, 3.8); win(c, 0, 9, 1.3, 2, { frame: 0xe2d3b8, glass: 0x3f4a5c }); b.pop(); } b.side(0, 3.8, 3.8); door(c, 0, 1.7, 2.9, 0x8a4f35); b.pop().pop();
  return 19;
};
export { GLASS, GLASS_DARK };
