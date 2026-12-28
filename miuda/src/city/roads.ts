import { Builder, FX } from '../render/builder';
import { Rng } from '../core/math';
import {
  blocks, DIRS, edges, hasCrossing, nodes, PAD_Y, SIDEWALK, deckHeight, riverAt, WATER_Y,
  type Block, type RoadEdge,
} from './plan';

const ASPHALT = 0x82869a;
const ASPHALT_AVE = 0x7b7f94;
const PAINT = 0xf4f1e6;
const YELLOW = 0xf6c453;
const KERB = 0xe6e0d6;

export const PAVING: Record<Block['zone'], number> = {
  industrial: 0xbdb7ae, warehouse: 0xbab5ad, power: 0xb9b8b3, river: 0xdccfb8, downtown: 0xcfcdd2, civic: 0xe2d5c2,
  hospital: 0xd9dde0, mall: 0xe3cdb8, emergency: 0xcfd0d2, suburbWarm: 0xddd0bc, suburbPastel: 0xe0d6cc, oldtown: 0xd9b59b,
  townhouse: 0xd3bda9, park: 0xdfceb0, apartments: 0xd8cfc4, school: 0xdccfb9, cottage: 0xdfd2ba, mixed: 0xd6c6c0,
};

export const roundedRect = (x0: number, z0: number, x1: number, z1: number, r: number, seg = 5): [number, number][] => {
  const out: [number, number][] = [];
  const corners: [number, number, number][] = [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]];
  for (const [cx, cz, q] of corners)
    for (let i = 0; i <= seg; i++) {
      const a = (q + i / seg) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  return out;
};

/** A ribbon along an edge, following the deck height. `from`/`to` are distances from node a. */
const ribbon = (b: Builder, e: RoadEdge, from: number, to: number, lat: number, width: number, lift: number, hex: number): void => {
  b.color(hex);
  const n = e.hump ? Math.max(1, Math.ceil((to - from) / 1.6)) : 1;
  const P = (s: number, l: number): [number, number, number] => {
    const y = deckHeight(e, s / e.len) + lift;
    return e.axis === 0 ? [e.a.x + s, y, e.a.z + l] : [e.a.x - l, y, e.a.z + s];
  };
  for (let i = 0; i < n; i++) {
    const s0 = from + ((to - from) * i) / n, s1 = from + ((to - from) * (i + 1)) / n;
    b.quad(P(s0, lat + width / 2), P(s1, lat + width / 2), P(s1, lat - width / 2), P(s0, lat - width / 2));
  }
};
const wallAlong = (b: Builder, e: RoadEdge, from: number, to: number, lat: number, y0: (s: number) => number, y1: (s: number) => number, hex: number, flip: boolean): void => {
  b.color(hex);
  const n = Math.ceil((to - from) / 1.2);
  const P = (s: number, y: number): [number, number, number] => (e.axis === 0 ? [e.a.x + s, y, e.a.z + lat] : [e.a.x - lat, y, e.a.z + s]);
  for (let i = 0; i < n; i++) {
    const s0 = from + ((to - from) * i) / n, s1 = from + ((to - from) * (i + 1)) / n;
    if (flip) b.quad(P(s1, y0(s1)), P(s0, y0(s0)), P(s0, y1(s0)), P(s1, y1(s1)));
    else b.quad(P(s0, y0(s0)), P(s1, y0(s1)), P(s1, y1(s1)), P(s0, y1(s0)));
  }
};

export const crossOf = (e: RoadEdge, atB: boolean): number => {
  const n = atB ? e.b : e.a;
  return e.axis === 0 ? n.hx : n.hz;
};
export const CROSS_OFF = 1.6;
export const STOP_OFF = 3.9;

export const buildRoads = (): Builder => {
  const b = new Builder();
  b.fx(FX.asphalt);
  for (const n of nodes) b.plane(n.x, 0, n.z, n.hx * 2, n.hz * 2, n.hx > 5 || n.hz > 5 ? ASPHALT_AVE : ASPHALT);
  for (const blk of blocks) // asphalt showing behind rounded kerbs
    for (const [x, z] of [[blk.x0, blk.z0], [blk.x1, blk.z0], [blk.x0, blk.z1], [blk.x1, blk.z1]])
      b.plane(x, -0.012, z, 5, 5, ASPHALT);

  for (const e of edges) {
    const s0 = crossOf(e, false), s1 = e.len - crossOf(e, true);
    ribbon(b, e, s0, s1, 0, e.hw * 2, 0, e.lanes === 2 ? ASPHALT_AVE : ASPHALT);
    const m0 = s0 + STOP_OFF + 0.4, m1 = s1 - STOP_OFF - 0.4;
    const dashes = (lat: number, hex: number, len: number, gap: number, w: number): void => {
      const n = Math.floor((m1 - m0) / (len + gap));
      const pad = (m1 - m0 - n * (len + gap) + gap) / 2;
      for (let i = 0; i < n; i++) ribbon(b, e, m0 + pad + i * (len + gap), m0 + pad + i * (len + gap) + len, lat, w, 0.03, hex);
    };
    if (e.lanes === 2) {
      ribbon(b, e, m0, m1, 0.22, 0.16, 0.03, YELLOW);
      ribbon(b, e, m0, m1, -0.22, 0.16, 0.03, YELLOW);
      dashes(3.35, PAINT, 1.8, 2.2, 0.16);
      dashes(-3.35, PAINT, 1.8, 2.2, 0.16);
    } else dashes(0, PAINT, 1.7, 1.9, 0.18);
    // crossings and stop lines
    for (const end of [0, 1]) {
      const n = end ? e.b : e.a;
      const dir = e.axis === 0 ? (end ? 2 : 0) : end ? 3 : 1;
      const at = (d: number): number => (end ? s1 - d : s0 + d);
      if (hasCrossing(n, dir)) {
        const c = at(CROSS_OFF);
        const cnt = e.lanes === 2 ? 11 : 6;
        for (let i = 0; i < cnt; i++) {
          const lat = -e.hw + ((i + 0.5) / cnt) * e.hw * 2;
          ribbon(b, e, c - 1.15, c + 1.15, lat, 0.68, 0.03, PAINT);
        }
      }
      if (n.degree >= 3 || hasCrossing(n, dir)) {
        const c = at(STOP_OFF - 0.45);
        const lat = (end ? 1 : -1) * e.hw * 0.5;
        ribbon(b, e, c - 0.2, c + 0.2, lat, e.hw - 0.5, 0.03, PAINT);
      }
    }
  }

  // pavements
  for (const blk of blocks) {
    b.zone = blk.id;
    const pave = PAVING[blk.zone];
    if (blk.zone !== 'river') {
      b.fx(FX.paving);
      b.prism(roundedRect(blk.x0, blk.z0, blk.x1, blk.z1, 2.4), -0.3, PAD_Y - 0.01, 0xc9c2b8, KERB);
      b.prism(roundedRect(blk.x0 + 0.4, blk.z0 + 0.4, blk.x1 - 0.4, blk.z1 - 0.4, 2.1), PAD_Y, PAD_Y, pave, pave);
    }
  }
  b.zone = 0;
  // Every road edge bordering a river block, or the outside world, gets its own pavement strip.
  b.fx(FX.paving);
  for (const e of edges) for (const s of [1, -1]) {
    const mid = e.len / 2;
    const px = e.axis === 0 ? e.a.x + mid : e.a.x - s * (e.hw + 1.5);
    const pz = e.axis === 0 ? e.a.z + s * (e.hw + 1.5) : e.a.z + mid;
    const blk = blocks.find((k) => px > k.x0 && px < k.x1 && pz > k.z0 && pz < k.z1);
    if (blk && blk.zone !== 'river') continue;
    const c0 = crossOf(e, false), c1 = crossOf(e, true);
    let from = c0, to = e.len - c1;
    if (!blk) { // outer pavement wraps the corners
      if (!e.a.arms[e.axis === 0 ? 2 : 3]) from = -(e.hw + SIDEWALK);
      else from = -c0;
      if (!e.b.arms[e.axis === 0 ? 0 : 1]) to = e.len + e.hw + SIDEWALK;
      else to = e.len + c1;
      if (from < 0 && e.a.arms[e.axis === 0 ? 2 : 3]) from = 0;
      if (to > e.len && e.b.arms[e.axis === 0 ? 0 : 1]) to = e.len;
    }
    const lat = s * (e.hw + SIDEWALK / 2);
    ribbon(b, e, from, to, lat, SIDEWALK, PAD_Y, 0xdccfb8);
    ribbon(b, e, from, to, s * (e.hw + 0.2), 0.4, PAD_Y + 0.012, KERB);
    const h = (q: number): number => deckHeight(e, q / e.len);
    wallAlong(b, e, from, to, s * e.hw, (q) => h(q), (q) => h(q) + PAD_Y, 0xb9b2a8, s > 0);
    if (!e.hump) wallAlong(b, e, from, to, s * (e.hw + SIDEWALK), () => -0.4, () => PAD_Y, 0xc9c2b8, s < 0);
  }
  buildBridges(b);
  return b;
};

const buildBridges = (b: Builder): void => {
  for (const e of edges) {
    if (!e.hump) continue;
    const W = e.hw + SIDEWALK;
    const h = (s: number): number => deckHeight(e, s / e.len) + PAD_Y;
    const river = (s: number): { d: number; half: number } => riverAt(e.axis === 0 ? e.a.x + s : e.a.x, e.axis === 0 ? e.a.z : e.a.z + s);
    const s0 = crossOf(e, false) + 0.2, s1 = e.len - crossOf(e, true) - 0.2;
    // centre of the channel along the edge
    let c = e.len / 2, best = Infinity;
    for (let s = s0; s < s1; s += 0.5) { const r = river(s); if (r.d < best) { best = r.d; c = s; } }
    const half = river(c).half + 2.2;
    const stone = e.style === 'stone';
    const under = (s: number): number => {
      const u = Math.abs(s - c) / half;
      if (u >= 1) return -4.2;
      const top = h(s) - 0.95;
      return stone ? WATER_Y - 1 + (top - WATER_Y + 1) * Math.sqrt(1 - u * u) : u > 0.94 ? -4.2 : top;
    };
    const face = stone ? 0xd9c3a3 : e.style === 'steel' ? 0xb7bcc4 : 0xe8e3da;
    b.fx(FX.none);
    for (const s of [1, -1]) {
      wallAlong(b, e, s0, s1, s * W, under, h, face, s < 0);
      // coping
      ribbon(b, e, s0, s1, s * (W + 0.12), 0.34, PAD_Y + 0.05, stone ? 0xefe0c5 : 0xf5f2ea);
    }
    // soffit
    b.color(stone ? 0xa89578 : 0x8f949c);
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = c - half + (2 * half * i) / n, z = c - half + (2 * half * (i + 1)) / n;
      const P = (s: number, l: number): [number, number, number] => (e.axis === 0 ? [e.a.x + s, under(s) , e.a.z + l] : [e.a.x - l, under(s), e.a.z + s]);
      b.quad(P(a, -W), P(z, -W), P(z, W), P(a, W));
    }
    const at = (s: number, l: number, y: number): [number, number, number] => (e.axis === 0 ? [e.a.x + s, y, e.a.z + l] : [e.a.x - l, y, e.a.z + s]);
    const box = (s: number, l: number, y: number, ls: number, ll: number, hh: number, hex: number): void => {
      const [x, , z] = at(s, l, 0);
      b.box(x, y, z, e.axis === 0 ? ls : ll, hh, e.axis === 0 ? ll : ls, hex);
    };
    if (stone) {
      for (const s of [1, -1]) {
        wallAlong(b, e, s0, s1, s * (W + 0.15), h, (q) => h(q) + 0.8, 0xe6d3b4, s < 0);
        wallAlong(b, e, s0, s1, s * (W - 0.2), h, (q) => h(q) + 0.8, 0xd8c4a4, s > 0);
        ribbon(b, e, s0, s1, s * (W - 0.02), 0.5, PAD_Y + 0.82, 0xf3e6cd);
        for (const q of [s0 + 0.5, c - half, c, c + half, s1 - 0.5]) box(q, s * W, h(q) - 0.2, 0.8, 0.7, 1.5, 0xefe0c5);
      }
    } else {
      const rail = e.style === 'steel' ? 0xd8574a : 0xfafafa;
      const posts = Math.floor((s1 - s0) / 2.2);
      for (const s of [1, -1]) {
        for (let i = 0; i <= posts; i++) { const q = s0 + ((s1 - s0) * i) / posts; box(q, s * W, h(q), 0.16, 0.16, 1.05, rail); }
        for (const yy of [0.55, 1.0]) for (let i = 0; i < posts; i++) {
          const q0 = s0 + ((s1 - s0) * i) / posts, q1 = s0 + ((s1 - s0) * (i + 1)) / posts;
          b.beam(at(q0, s * W, h(q0) + yy), at(q1, s * W, h(q1) + yy), 0.13, rail);
        }
      }
      if (e.style === 'steel') { // bowstring arch
        for (const s of [1, -1]) {
          const A = (u: number): [number, number, number] => { const q = c + u * (half + 1.5); return at(q, s * (e.hw + 0.35), h(q) + 5.4 * (1 - u * u) + 0.1); };
          for (let i = 0; i < 12; i++) b.beam(A(-1 + i / 6), A(-1 + (i + 1) / 6), 0.5, 0xd8574a);
          for (let i = 1; i < 12; i++) { const u = -1 + i / 6; const p = A(u); b.beam(p, [p[0], h(c + u * (half + 1.5)), p[2]], 0.14, 0xf0d9d2); }
        }
        for (const u of [-0.35, 0, 0.35]) {
          const q = c + u * (half + 1.5), y = h(q) + 5.4 * (1 - u * u) + 0.1;
          b.beam(at(q, -(e.hw + 0.35), y), at(q, e.hw + 0.35, y), 0.34, 0xd8574a);
        }
      }
      if (e.style === 'cable') { // twin-pylon cable-stayed avenue bridge
        for (const s of [1, -1]) {
          const lat = s * (e.hw + 0.5);
          box(c, lat, -5, 1.2, 1.1, 17.5 + h(c), 0xf7f4ee);
          b.fx(FX.beacon, s > 0 ? 0 : 0.5);
          box(c, lat, 12.6 + h(c), 0.5, 0.5, 0.5, 0xff5544);
          b.fx(FX.none);
          for (let k = 1; k <= 5; k++) for (const g of [1, -1]) {
            const q = c + g * k * 2.75;
            if (q < s0 || q > s1) continue;
            b.beam(at(c, lat, h(c) + 11.6 - (5 - k) * 1.25), at(q, lat, h(q)), 0.12, 0xffffff);
          }
        }
        for (const yy of [7.2, 10.6]) b.beam(at(c, -(e.hw + 0.5), h(c) + yy), at(c, e.hw + 0.5, h(c) + yy), 0.7, 0xf7f4ee);
      }
    }
  }
};

export const dirVec = (d: number): readonly [number, number] => DIRS[d];
export const roadRng = new Rng(7);
