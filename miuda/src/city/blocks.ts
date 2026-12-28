import { Builder, FX, mixHex, shade } from '../render/builder';
import { Rng } from '../core/math';
import { blocks, deckHeight, edges, PAD_Y, riverAt, RAIL, SIDEWALK, terrainHeight, hasCrossing, type Block } from './plan';
import { CityData, type Building, type BuildingKind, type ParkingSpot, type TreeKind } from './data';
import { crossOf, roundedRect } from './roads';
import * as A from './buildings';
import { stopSites } from './lines';

const Y = PAD_Y + 0.02;
const HALF = Math.PI / 2;
const GRASS = 0x9ac968, LAWN = 0x8fc261;

interface PlaceOpts { homes?: number; jobs?: number; garage?: boolean; key?: string; y?: number }

/** Lays out every neighbourhood by hand-tuned rules on top of the seeded generators. */
class Planner {
  readonly rng = new Rng(20261);
  readonly d = new CityData();
  blk: Block = blocks[0];

  private b(): Builder {
    const b = this.d.builder(`block-${this.blk.id}`);
    b.zone = this.blk.id; b.bid = 0; b.fx(0);
    return b;
  }
  get inner(): { x0: number; z0: number; x1: number; z1: number; cx: number; cz: number; w: number; h: number } {
    const { x0, z0, x1, z1 } = this.blk, s = SIDEWALK;
    return { x0: x0 + s, z0: z0 + s, x1: x1 - s, z1: z1 - s, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0 - s * 2, h: z1 - z0 - s * 2 };
  }

  place(kind: BuildingKind, name: string, x: number, z: number, rot: number, w: number, d: number, gen: (c: A.Ctx) => number, o: PlaceOpts = {}): Building {
    const b = this.d.builder(o.key ?? `block-${this.blk.id}`);
    const id = this.d.buildings.length;
    b.zone = this.blk.id; b.bid = id; b.fx(0);
    b.push(x, o.y ?? Y, z, rot);
    const rng = new Rng(id * 7919 + 13);
    const h = gen({ b, rng, smoke: (sx, sy, sz, size) => this.d.chimneys.push({ x: sx, y: sy, z: sz, building: id, size }) });
    const [dx, , dz] = b.world(0, 0, d / 2 + 0.7);
    b.pop(); b.bid = 0;
    const side = Math.abs(Math.sin(rot)) > 0.7;
    const rec: Building = { id, kind, name, zone: this.blk.zone, block: this.blk.id, x, z, rot, w: side ? d : w, d: side ? w : d, h, door: { x: dx, z: dz }, homes: o.homes ?? 0, jobs: o.jobs ?? 0, inside: 0, open: true };
    this.d.buildings.push(rec);
    if (o.garage !== false) { // cars slip into the ground floor
      const f = d / 2 - 3.2, u = (w / 2 - 2) * (id % 2 ? 1 : -1);
      this.spot(x + Math.sin(rot) * f + Math.cos(rot) * u, z + Math.cos(rot) * f - Math.sin(rot) * u, rot + Math.PI, o.homes ? 'home' : 'work', id, true);
    }
    return rec;
  }
  spot(x: number, z: number, heading: number, use: ParkingSpot['use'], building = 0, hidden = false, via?: [number, number][]): ParkingSpot {
    const s: ParkingSpot = { id: this.d.spots.length, x, z, heading, hidden, building, use, taken: false, via };
    this.d.spots.push(s);
    return s;
  }
  tree(x: number, z: number, kind: TreeKind, s = 1, y = Y): void {
    const hue = this.rng.next();
    this.d.trees.push({ x, z, y, s: s * this.rng.range(0.86, 1.18), kind, hue });
  }
  ground(x0: number, z0: number, x1: number, z1: number, hex: number, fx: number = FX.grass, r = 1, lift = 0): void {
    const b = this.b(); b.fx(fx); b.prism(roundedRect(x0, z0, x1, z1, r, 3), 0, PAD_Y + 0.015 + lift, hex, hex); b.fx(0);
  }
  path(pts: [number, number][], w: number, hex: number, join = true, walk = true): void {
    const b = this.b(); b.fx(FX.paving);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * (w / 2), nz = ((bx - ax) / l) * (w / 2);
      const y = Y + 0.03;
      b.color(hex).quad([ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz]);
    }
    for (const [x, z] of pts.slice(1, -1)) b.cyl(x, Y - 0.1, z, w / 2, w / 2, 0.132, 10, hex);
    b.fx(0);
    if (walk) this.d.paths.push({ pts, join });
  }
  curve(pts: [number, number][], n = 5): [number, number][] {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = (j: 0 | 1): number => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3);
        out.push([f(0), f(1)]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  fence(ax: number, az: number, bx: number, bz: number, hex = 0xffffff, h = 0.9): void {
    const b = this.b(), l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 1.5));
    for (let i = 0; i <= n; i++) b.box(ax + ((bx - ax) * i) / n, Y, az + ((bz - az) * i) / n, 0.16, h + 0.12, 0.16, hex);
    for (const y of [0.35, 0.78]) b.beam([ax, Y + y * h, az], [bx, Y + y * h, bz], 0.13, shade(hex, 0.95));
  }
  hedge(ax: number, az: number, bx: number, bz: number, h = 0.9): void {
    const b = this.b(), l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 1.6)); b.fx(0);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.box(ax + (bx - ax) * t, Y, az + (bz - az) * t, Math.abs(bx - ax) > 0.1 ? l / n + 0.02 : 0.9, h * this.rng.range(0.9, 1.1), Math.abs(bz - az) > 0.1 ? l / n + 0.02 : 0.9, 0x5f9a50, this.rng.pick([0x7fb95e, 0x76b058])); }
  }
  bench(x: number, z: number, rot: number): void {
    const b = this.b(); b.push(x, Y, z, rot).box(0, 0.42, 0, 1.9, 0.12, 0.6, 0xc98a55).box(0, 0.6, -0.28, 1.9, 0.5, 0.1, 0xc98a55).box(-0.75, 0, 0, 0.12, 0.42, 0.55, 0x4c5260).box(0.75, 0, 0, 0.12, 0.42, 0.55, 0x4c5260).pop();
    this.d.benches.push({ x, z, rot, taken: false });
  }
  lamp(x: number, z: number, y = Y, style: 'street' | 'globe' = 'globe', rot = 0, zone = this.blk.id): void {
    const b = this.d.builder(`block-${this.blk.id}`), seed = this.rng.next();
    b.zone = zone; b.bid = 0; b.fx(0);
    b.push(x, y, z, rot);
    if (style === 'globe') { b.cyl(0, 0, 0, 0.22, 0.12, 3.1, 6, 0x3f5a60).fx(FX.lamp, seed).blob(0, 3.45, 0, 0.42, 0.42, 0.42, 0xfff3d6, this.rng, 1, 0, 1).fx(0); this.d.lamps.push({ x, z, y: y + 3.4, h: 3.4, zone, power: seed, r: 1, g: 0.68, b: 0.34, reach: 7 }); }
    else { b.cyl(0, 0, 0, 0.2, 0.11, 5.4, 6, 0x59636f).beam([0, 5.35, 0], [0, 5.75, 1.9], 0.14, 0x59636f).box(0, 5.66, 2.1, 0.46, 0.16, 0.95, 0x59636f, undefined, true).fx(FX.lamp, seed).box(0, 5.56, 2.1, 0.36, 0.1, 0.8, 0xfff3d6, undefined, true).fx(0); const [lx, , lz] = b.world(0, 0, 2.2); this.d.lamps.push({ x: lx, z: lz, y: y + 5.5, h: 5.5, zone, power: seed, r: 1, g: 0.66, b: 0.32, reach: 9.5 }); }
    b.pop(); b.zone = this.blk.id;
  }

  /** Marked bays along a line. `rot` is the parked heading; bays step along `dir`. */
  bays(x: number, z: number, n: number, rot: number, dx: number, dz: number, use: ParkingSpot['use'], building = 0, via?: (i: number) => [number, number][]): void {
    const b = this.b(); b.fx(FX.asphalt);
    for (let i = 0; i <= n; i++) { const px = x + dx * (i - 0.5), pz = z + dz * (i - 0.5); b.push(px, Y + 0.05, pz, rot).plane(0, 0, 0, 0.14, 4.8, 0xf4f1e6).pop(); }
    b.fx(0);
    for (let i = 0; i < n; i++) this.spot(x + dx * i, z + dz * i, rot, use, building, false, via?.(i));
  }

  /** Detached houses along one side of the block. */
  houseRow(side: 0 | 1 | 2 | 3, n: number, style: A.HouseStyle, depth: number, from = 0, to = 1): void {
    const I = this.inner, r = this.rng, rot = [0, HALF, Math.PI, -HALF][side];
    const horizontal = side % 2 === 0, L0 = horizontal ? I.x0 : I.z0, L = horizontal ? I.w : I.h, lot = (L * (to - from)) / n;
    const fx = Math.sin(rot), fz = Math.cos(rot);
    const edgeX = side === 1 ? I.x1 : I.x0, edgeZ = side === 0 ? I.z1 : I.z0;
    for (let i = 0; i < n; i++) {
      const c = L0 + L * from + lot * (i + 0.5);
      const at = (u: number, v: number): [number, number] => (horizontal ? [c + u, edgeZ - fz * v] : [edgeX - fx * v, c + u]);
      const w = Math.min(lot - 2.8, r.range(7.2, 8.8)), d = r.range(6, 7), set = r.range(4.9, 5.6), k = r.chance(0.5) ? 1 : -1;
      const sh = (-k * (lot - w - 1)) / 2 + k * 0.1;
      const [hx, hz] = at(sh, set + d / 2);
      const rec = this.place('house', `${r.int(1, 98)} ${this.blk.name}`, hx, hz, rot, w, d, (ctx) => A.house(ctx, w, d, style), { homes: r.int(2, 4), garage: false });
      // driveway beside the house
      const du = k * (lot / 2 - 1.55), [px, pz] = at(du, 3.1);
      const b = this.b(); b.fx(FX.paving); b.push(px, Y, pz, rot).plane(0, 0.025, -0.4, 2.5, 7, 0xcfc6ba).pop().fx(0);
      this.spot(px, pz, rot + Math.PI, 'home', rec.id);
      this.d.keepClear.push({ x: at(du, -1.5)[0], z: at(du, -1.5)[1], r: 2.4 });
      // garden path
      const [ax, az] = at(sh, 0), [bx, bz] = at(sh, set); b.fx(FX.paving);
      b.push((ax + bx) / 2, Y + 0.02, (az + bz) / 2, rot).plane(0, 0, 0, 1.1, set, 0xe3d5bd).pop().fx(0);
      // front fence or hedge, back yard life
      const kind = r.int(0, 2), f0 = -k * lot * 0.5 + (k > 0 ? 0.3 : -0.3), f1 = du - k * 1.7;
      if (kind < 2) for (const [u0, u1] of [[f0, sh - 0.9 * k], [sh + 0.9 * k, f1]]) if ((u1 - u0) * k > 0.8) { const p = at(u0, 0.35), q = at(u1, 0.35); if (kind === 0) this.fence(...p, ...q); else this.hedge(...p, ...q, 0.75); }
      const [tx, tz] = at(-k * lot * 0.34, 2.6); if (r.chance(0.85)) this.tree(tx, tz, r.pick(['round', 'blossom', 'round', 'tall'] as const), 0.62);
      const back = set + d + 1.6;
      if (back + 2 < depth) {
        const [yx, yz] = at(k * r.range(0, 2), back + 1);
        const t = r.int(0, 4);
        if (t === 0) { b.fx(FX.paving).box(yx, Y, yz, horizontal ? 5.4 : 3.2, 0.12, horizontal ? 3.2 : 5.4, 0xf3ead8); b.fx(FX.glass).plane(yx, Y + 0.15, yz, horizontal ? 4.6 : 2.4, horizontal ? 2.4 : 4.6, 0x46c3d8).fx(0); }
        else if (t === 1) { b.cyl(yx, Y + 0.5, yz, 1.5, 1.5, 0.12, 12, 0x3f86a8, 0x2c3344); for (const q of [0, 2, 4]) b.beam([yx + Math.cos(q) * 1.4, Y, yz + Math.sin(q) * 1.4], [yx + Math.cos(q) * 1.4, Y + 0.5, yz + Math.sin(q) * 1.4], 0.1, 0xb8c0c8); }
        else if (t === 2) for (let q = 0; q < 3; q++) { const [vx, vz] = at(-1.6 + q * 1.6, back + 0.8); b.fx(FX.grass).box(vx, Y, vz, horizontal ? 1 : 2.4, 0.3, horizontal ? 2.4 : 1, 0x8a6244, 0x7a5539).fx(0); for (let g = 0; g < 3; g++) b.box(vx + (horizontal ? 0 : (g - 1) * 0.75), Y + 0.3, vz + (horizontal ? (g - 1) * 0.75 : 0), 0.4, 0.35, 0.4, r.pick([0x74b85a, 0xe8604c, 0x9ccf6a, 0xf2a33c])); }
        else if (t === 3) { b.push(yx, Y, yz, rot).box(0, 0, 0, 2.2, 1.7, 1.8, 0xd98f5c).gable(0, 1.7, 0, 2.2, 0.8, 1.8, 0x7a5a4c, 0xd98f5c, 0.2).pop(); }
        else this.tree(yx, yz, 'round', 0.85);
      }
      for (let q = 0; q < 3; q++) { const [vx, vz] = at(sh + r.range(-w / 2, w / 2), set - 0.5); this.tree(vx, vz, 'bush', 0.6); }
    }
  }

  /** Furniture for an urban lot: planters, trees, benches. */
  plaza(x0: number, z0: number, x1: number, z1: number, hex: number, feature: 'fountain' | 'sculpture' | 'trees' | 'flags' = 'trees'): void {
    const b = this.b(), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    this.ground(x0, z0, x1, z1, hex, FX.paving, 0.8, 0.01);
    b.fx(FX.paving);
    const step = 2.4; for (let x = x0 + step; x < x1 - 0.5; x += step) for (let z = z0 + step; z < z1 - 0.5; z += step) if ((Math.round((x - x0) / step) + Math.round((z - z0) / step)) % 2) b.plane(x, Y + 0.02, z, step * 0.98, step * 0.98, shade(hex, 0.94));
    b.fx(0);
    if (feature === 'fountain') {
      b.cyl(cx, Y, cz, 3.2, 3.2, 0.6, 16, 0xf0e6d6, 0xe2d6c4).fx(FX.glass).cyl(cx, Y + 0.4, cz, 2.75, 2.75, 0.22, 16, 0x5cc7d6).fx(0).cyl(cx, Y + 0.4, cz, 0.7, 0.4, 1.3, 8, 0xf0e6d6).cyl(cx, Y + 1.7, cz, 0.5, 1.4, 0.4, 12, 0xf0e6d6, 0x7fd6e0);
      this.d.hangouts.push({ x: cx, z: cz, r: 5, kind: 'plaza', y: 0 }); this.fountains.push({ x: cx, y: Y + 2.1, z: cz });
      for (const [i, k] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { this.bench(cx + i * 4.4, cz + k * 2.4, i > 0 ? -HALF : HALF); }
    } else if (feature === 'sculpture') {
      b.box(cx, Y, cz, 3, 0.7, 3, 0xe8e2d8); const C = [0xe8604c, 0xf2b84b, 0x3d8b85];
      for (let i = 0; i < 3; i++) { const a = i * 2.1; b.beam([cx + Math.cos(a) * 1.2, Y + 0.7, cz + Math.sin(a) * 1.2], [cx - Math.cos(a) * 0.9, Y + 5.6 + i * 0.5, cz - Math.sin(a) * 0.9], 0.6, C[i]); }
      b.blob(cx, Y + 6.6, cz, 1.1, 1.1, 1.1, 0xffffff, this.rng, 1, 0); this.d.hangouts.push({ x: cx, z: cz, r: 4, kind: 'plaza', y: 0 });
    } else if (feature === 'flags') for (let i = 0; i < 5; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / 5; b.beam([x, Y, cz], [x, Y + 6.5, cz], 0.16, 0xf4f4f4); b.color([0xe8604c, 0xf2b84b, 0x3d8b85, 0x5a7fb0, 0xf47fa8][i]).quad([x, Y + 5, cz], [x + 1.9, Y + 5, cz], [x + 1.9, Y + 6.3, cz], [x, Y + 6.3, cz]).quad([x + 1.9, Y + 5, cz], [x, Y + 5, cz], [x, Y + 6.3, cz], [x + 1.9, Y + 6.3, cz]); }
    for (const [x, z] of [[x0 + 1.3, z0 + 1.3], [x1 - 1.3, z0 + 1.3], [x0 + 1.3, z1 - 1.3], [x1 - 1.3, z1 - 1.3]]) { b.box(x, Y, z, 1.9, 0.55, 1.9, 0xf3ede2, 0x7a5539); this.tree(x, z, 'round', 0.62, Y + 0.5); }
  }
  fountains: { x: number; y: number; z: number }[] = [];
}

export interface CityPlan { data: CityData; fountains: { x: number; y: number; z: number }[] }

export const planCity = (): CityPlan => {
  const p = new Planner(), r = p.rng, d = p.d;
  const on = (zone: string, i = 0): Block => { p.blk = blocks.filter((b) => b.zone === zone)[i]; return p.blk; };
  const T = (style: A.TowerStyle, name: string, x: number, z: number, rot: number, w: number, dd: number, h: number): Building =>
    p.place(h > 24 ? 'tower' : 'office', name, x, z, rot, w, dd, (c) => A.tower(c, w, dd, h, style), { jobs: Math.round(h * 0.9) });
  const fill = (hex: number, fx: number = FX.grass): void => { const I = p.inner; p.ground(I.x0, I.z0, I.x1, I.z1, hex, fx, 0.9); };
  const SH = A.SHOPS; let si = 0;
  const S = (x: number, z: number, rot: number, w: number, dd: number, fl: number, side: 0 | 1 | -1 = 0): Building => { const s = SH[si++ % SH.length]; return p.place('shop', s.name, x, z, rot, w, dd, (c) => A.shop(c, w, dd, fl, s.sign, side), { jobs: 4, homes: fl > 2 ? 3 : 0, garage: false }); };

  /* --- downtown ------------------------------------------------------- */
  on('downtown', 0); fill(0xd8d3cf, FX.paving);
  T('glass', 'Aurora Tower', -27.5, -115.5, Math.PI, 13, 13, 50); T('grid', 'Foundry Bank', -14, -116, Math.PI, 11, 12, 31);
  T('terrace', 'Verdant House', -14.5, -102.5, 0, 12, 10, 19); p.plaza(-34.5, -108, -21.5, -97.5, 0xe2d8cd, 'sculpture');
  on('downtown', 1); fill(0xd8d3cf, FX.paving);
  T('round', 'The Spool', 20.5, -114, Math.PI, 14.5, 14.5, 56); T('stack', 'Tumble Offices', 36, -115.5, Math.PI, 12, 12, 37);
  T('grid', 'Coral Exchange', 36, -102.5, 0, 12.5, 9.5, 20); p.plaza(12.5, -105, 28.5, -97.5, 0xded6d2, 'flags');
  on('downtown', 2); fill(0xcfcac4, FX.paving);
  T('deco', 'Harbour Mutual', 78.5, -115, Math.PI, 12, 12, 34); T('grid', 'Paper Mill Lofts', 78, -102, 0, 12.5, 9, 18);
  site(p, 64.5, -115.5, 12.5, 12.5, [['glass', 46], ['stack', 40]]);
  lot(p, 57.5, -106.5, 71, -97.3, 2);
  on('downtown', 3); fill(0xd8d3cf, FX.paving);
  T('twin', 'Lantern Twins', 111, -113.5, 0, 22, 13, 40); p.plaza(99.5, -105.5, 122.5, -97.5, 0xe4d9cc, 'fountain');
  on('downtown', 4); fill(0xd8d3cf, FX.paving);
  T('deco', 'Grand Meridian', -27.5, -75.5, Math.PI, 14, 14, 45); T('glass', 'Teal Point', -14, -76, Math.PI, 11, 12, 33);
  T('terrace', 'Riverside Exchange', -21.5, -61.5, 0, 25, 10, 13.5);
  on('downtown', 5); fill(0xd8d3cf, FX.paving);
  T('taper', 'The Needle', 20.5, -74.5, Math.PI, 15, 15, 70); T('stack', 'Apricot Stack', 36.5, -75.5, Math.PI, 12.5, 13, 44);
  T('grid', 'Gazette Building', 36.5, -61.5, 0, 12.5, 10, 24); p.plaza(12.5, -65.5, 29, -56.5, 0xe6dccf, 'fountain');

  on('mixed'); fill(0xdccfc6, FX.paving);
  p.place('cinema', 'The Bijou', 65, -62.5, 0, 14.5, 12, (c) => A.cinema(c, 14.5, 12), { jobs: 10 });
  T('deco', 'Hotel Magnolia', 64, -76.5, Math.PI, 12, 11.5, 30); S(79, -60.5, 0, 11.5, 9, 3, 1); S(79.5, -70, HALF, 8, 10.5, 2); S(79.5, -78.6, HALF, 8.4, 10.5, 3);

  /* --- civic ---------------------------------------------------------- */
  on('hospital'); fill(0xdfe3e4, FX.paving);
  const hosp = p.place('hospital', 'Saint Clover Hospital', 111, -74, 0, 22.5, 16, (c) => A.hospital(c, 22.5, 16), { jobs: 40, garage: false });
  for (let i = 0; i < 2; i++) p.spot(113.4 + i * 4.2, -62.6, Math.PI, 'service', hosp.id);
  { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.fx(FX.asphalt).plane(115.6, Y + 0.03, -60.4, 10, 8.6, 0x6a6f7d).fx(0); }
  p.d.keepClear.push({ x: 115.5, z: -54.5, r: 6 });
  p.bays(100.8, -59.3, 4, Math.PI, 2.9, 0, 'public', hosp.id); p.d.keepClear.push({ x: 105, z: -54.5, r: 6 });
  for (const x of [99.8, 112.2]) p.tree(x, -64.6, 'round', 0.7);

  on('civic'); fill(0xe9dcc6, FX.paving);
  p.place('cityhall', 'City Hall', 27.5, -28.5, 0, 18, 10.5, (c) => A.cityHall(c, 18, 10.5), { jobs: 24 });
  p.plaza(17, -20, 38, -7.5, 0xeee1cb, 'fountain');
  for (const x of [14, 41]) for (let z = -33; z < -8; z += 5) p.tree(x, z, 'tall', 0.8);
  p.ground(12.2, -35.5, 16, -7.4, LAWN); p.ground(39.2, -35.5, 42.8, -7.4, LAWN);
  for (const x of [18.5, 36.5]) { p.lamp(x, -9.4); p.lamp(x, -18.2); }

  on('mall'); fill(0xd9cfc6, FX.paving);
  p.place('mall', 'Market Hall', 71, -28.5, 0, 25, 13, (c) => A.mall(c, 25, 13), { jobs: 22 });
  lot(p, 57.4, -20.5, 84.6, -7.3, 1);

  on('emergency'); fill(0xcfd2d6, FX.paving);
  const fire = p.place('fire', 'Watch House Fire Station', 110.5, -16, 0, 21, 9, (c) => A.fireHouse(c, 21, 9), { jobs: 12, garage: false });
  { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.fx(FX.asphalt).plane(108.6, Y + 0.03, -9.2, 17, 4.6, 0x6a6f7d); for (let i = 0; i < 9; i++) b.push(101.4 + i * 1.9, Y + 0.05, -7.6, 0.6).plane(0, 0, 0, 0.4, 2, 0xf6c453).pop(); b.fx(0); }
  for (let i = 0; i < 3; i++) p.spot(103 + i * 5.55, -16.4, Math.PI, 'service', fire.id, true);
  p.d.keepClear.push({ x: 108.5, z: -5.5, r: 9.5 });
  const pol = p.place('police', 'Lantern Police Station', 117, -29.5, HALF, 12.5, 9.5, (c) => A.police(c, 12.5, 9.5), { jobs: 14, garage: false });
  { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.fx(FX.asphalt).plane(104.6, Y + 0.03, -29.6, 10.8, 12, 0x6a6f7d).fx(0); }
  p.bays(102, -34, 4, HALF, 0, 2.9, 'service', pol.id); p.d.keepClear.push({ x: 97.5, z: -29.6, r: 7 });
  for (const z of [-34, -25]) p.tree(110.6, z, 'pine', 0.7);

  /* --- shops and terraces --------------------------------------------- */
  on('oldtown'); fill(0xdcb99d, FX.paving);
  S(-30.6, 56, Math.PI, 8.4, 8, 3, 1); S(-21.8, 56, Math.PI, 8.8, 8, 2); S(-12.7, 56, Math.PI, 9, 8, 3, -1);
  S(-30.6, 75, 0, 8.4, 8, 2, -1); S(-21.8, 75, 0, 8.8, 8, 3); S(-12.6, 74.8, 0, 9.2, 8.4, 2, 1);
  p.place('church', 'Saint Bell', -29, 65.5, HALF, 7, 9.5, (c) => A.church(c, 7, 9.5), { jobs: 2, garage: false });
  p.path([[-24, 65.5], [-14, 65.5], [-6.5, 65.5]], 2, 0xe9cdb3); p.d.hangouts.push({ x: -14, z: 65.5, r: 3.5, kind: 'plaza', y: 0 });
  { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; for (let i = 0; i < 4; i++) { const x = -19.5 + (i % 2) * 5, z = 63.4 + (i >> 1) * 4.4; parasol(b, x, z, [0xe8604c, 0xf2b84b, 0x3d8b85, 0xf47fa8][i]); } for (let i = 0; i < 26; i++) { const t = i / 25; b.fx(FX.fairy, i / 26).box(-24 + t * 16, Y + 6.2 - Math.sin((t * 3 % 1) * Math.PI) * 0.9, 61.4 + t * 8.2, 0.22, 0.26, 0.22, [0xffd98a, 0xffb0a0, 0xa8e8d0][i % 3]); } b.fx(0); }

  on('townhouse'); fill(LAWN);
  p.ground(-34.6, 93.2, -8.4, 96, 0xd3bda9, FX.paving, 0.5, 0.01); p.ground(-34.6, 120, -8.4, 122.8, 0xd3bda9, FX.paving, 0.5, 0.01);
  p.place('townhouse', 'Brick Row North', -21.5, 100.4, Math.PI, 25.6, 8.4, (c) => A.terrace(c, 25.6, 8.4, true), { homes: 22, garage: false });
  p.place('townhouse', 'Brick Row South', -21.5, 115.6, 0, 25.6, 8.4, (c) => A.terrace(c, 25.6, 8.4, false), { homes: 22, garage: false });
  for (let x = -32; x < -9; x += 5.2) { p.tree(x, 107, r.pick(['round', 'blossom'] as const), 0.68); p.fence(x + 2.4, 104.8, x + 2.4, 111.2, 0xc98f63); }

  on('apartments', 0); fill(LAWN);
  p.place('apartment', 'Sunday Terrace', 20.5, 99.8, Math.PI, 15.5, 9, (c) => A.apartment(c, 15.5, 9, 6), { homes: 26 }); p.place('apartment', 'Peach House', 36.8, 100, Math.PI, 11.5, 9.4, (c) => A.apartment(c, 11.5, 9.4, 4), { homes: 18 });
  p.place('apartment', 'Balcony Court', 34.6, 116.8, 0, 15.5, 9, (c) => A.apartment(c, 15.5, 9, 4), { homes: 20 }); playground(p, 19, 114.5);
  on('apartments', 1); fill(LAWN);
  p.place('apartment', 'Garden Court A', 63.5, 100.5, -HALF, 14, 9.5, (c) => A.apartment(c, 14, 9.5, 5), { homes: 20 }); p.place('apartment', 'Garden Court B', 78.8, 99, Math.PI, 11.5, 9.5, (c) => A.apartment(c, 11.5, 9.5, 7), { homes: 24 });
  p.place('apartment', 'Garden Court C', 78, 117, 0, 13.5, 9, (c) => A.apartment(c, 13.5, 9, 3), { homes: 16 }); lot(p, 57.4, 111, 69.6, 122.6, 1);
  p.path([[72.5, 92.5], [72.5, 107], [84, 108]], 1.4, 0xe3d5bd, true); for (const [x, z] of [[74.5, 107], [82, 110], [71, 104], [83.5, 105.5]]) p.tree(x, z, 'blossom', 0.8);

  /* --- houses --------------------------------------------------------- */
  on('suburbWarm'); fill(GRASS); p.houseRow(1, 6, A.HOUSE_STYLES.warm, 14); p.houseRow(3, 6, A.HOUSE_STYLES.warm, 14); hedgerow(p, false);
  on('suburbPastel', 0); fill(GRASS); p.houseRow(0, 3, A.HOUSE_STYLES.pastel, 13.5); p.houseRow(2, 3, A.HOUSE_STYLES.pastel, 13.5); hedgerow(p, true);
  on('suburbPastel', 1); fill(GRASS); p.houseRow(1, 3, A.HOUSE_STYLES.pastel, 16); p.houseRow(3, 3, A.HOUSE_STYLES.pastel, 16); hedgerow(p, false);
  on('cottage'); fill(GRASS); p.houseRow(0, 3, A.HOUSE_STYLES.cottage, 13); p.houseRow(3, 1, A.HOUSE_STYLES.cottage, 13, 0.02, 0.45); windmill(p, -56, 13.5);
  { const I = p.inner; for (let i = 0; i < 5; i++) { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.fx(FX.grass).box(I.x0 + 15 + i * 1.9, Y, I.z0 + 5.5, 1.1, 0.25, 9, 0x8a6244, 0x7d5638).fx(0); for (let k = 0; k < 7; k++) b.box(I.x0 + 15 + i * 1.9, Y + 0.25, I.z0 + 1.8 + k * 1.25, 0.6, 0.45, 0.6, [0x7fb95e, 0xe8a03c, 0x9ccf6a, 0xd9604c, 0x6fae5a][i]); } }

  /* --- industry ------------------------------------------------------- */
  on('industrial'); fill(0xb9b2a8, FX.paving);
  p.place('factory', 'Foundry No. 1', -111.5, -113.5, HALF, 17.5, 20, (c) => { const h = A.factory(c, 17.5, 20); A.stackChimney(c, -5.5, -12.2, 21); A.stackChimney(c, 0.5, -12.2, 17.5); return h; }, { jobs: 40, garage: false });
  p.place('factory', 'Teal Pressworks', -112, -89, HALF, 14, 18, (c) => { const h = A.factory(c, 14, 18); A.stackChimney(c, 4, -11, 19, 1.2, 1.3); return h; }, { jobs: 34, garage: false });
  { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; const c = { b, rng: r }; b.push(0, Y, 0);
    A.tank(b, -118, -72.5, 3.2, 6.5, 0xf3ead8); A.tank(b, -118, -64.6, 3.2, 5.2, 0xf0a24e); A.tank(b, -111, -61, 2.4, 7.5, 0x6fb0b5); b.pop();
    b.beam([-118, Y + 7, -72], [-111, Y + 7.6, -61], 0.5, 0xb8c0c8).beam([-115, Y + 3.5, -72], [-113, Y + 3.5, -83], 0.55, 0xe0834f);
    b.push(0, Y, 0); A.containers(c, -106.5, -73.5, 1, 5, 3); A.containers(c, -100, -73.5, 1, 4, 2); b.pop(); b.fx(FX.asphalt).plane(-97.8, Y + 0.02, -100.8, 5.6, 6, 0x777a85).fx(0); }
  const cargo = (x: number, z: number, h: number, bid: number, via?: [number, number][]): void => { p.spot(x, z, h, 'cargo', bid, false, via); p.d.keepClear.push({ x: x > -109 ? -93.5 : x, z, r: 3.4 }); };
  const f1 = d.buildings.find((q) => q.name === 'Foundry No. 1')!.id, f2 = d.buildings.find((q) => q.name === 'Teal Pressworks')!.id;
  cargo(-98.2, -117, -HALF, f1); cargo(-98.2, -110, -HALF, f1); cargo(-98.2, -91.5, -HALF, f2); cargo(-98.2, -86, -HALF, f2);
  on('warehouse'); fill(0xb5afa6, FX.paving);
  const w1 = p.place('warehouse', 'North Depot', -111, -30, HALF, 11, 20, (c) => A.warehouse(c, 11, 20), { jobs: 16, garage: false }), w2 = p.place('warehouse', 'South Depot', -111, -13.5, HALF, 12, 20, (c) => A.warehouse(c, 12, 20), { jobs: 16, garage: false });
  cargo(-97.4, -32.5, -HALF, w1.id); cargo(-97.4, -27.4, -HALF, w1.id); cargo(-97.4, -16, -HALF, w2.id); cargo(-97.4, -11, -HALF, w2.id);
  on('power'); fill(0xc3c0b6, FX.paving); powerStation(p);

  /* --- school, park, riverbanks --------------------------------------- */
  on('school'); fill(GRASS);
  p.place('school', 'Maple School', 111, 60, 0, 21, 10.5, (c) => A.school(c, 21, 10.5), { jobs: 14, garage: false }); playground(p, 105, 73); court(p, 117, 73.5);
  pitch(p, 99.8, 81.5, 122.2, 98.5); lot(p, 99.4, 101, 122.6, 106.6, 0);
  site(p, 110.5, 115.5, 17, 9.5, [['apartment', 6], ['terrace', 24]]);
  on('park'); park(p);
  for (let i = 0; i < 7; i++) { const b = blocks.filter((k) => k.zone === 'river')[i]; if (b) { p.blk = b; riverbank(p); } }
  outskirts(p);
  station(p);
  streets(p);
  return { data: d, fountains: p.fountains };
};

/* ------------------------------------------------------------ set pieces */

const parasol = (b: Builder, x: number, z: number, hex: number): void => {
  b.beam([x, Y, z], [x, Y + 2.3, z], 0.12, 0xf4f0e6).cyl(x, Y + 2, z, 1.45, 0, 0.75, 8, hex);
  b.cyl(x, Y, z, 0.5, 0.5, 0.85, 8, 0xf7f0e2); for (const k of [-1, 1]) b.box(x + k * 0.95, Y, z, 0.45, 0.5, 0.45, 0xc98a55);
};
const hedgerow = (p: Planner, horizontal: boolean): void => {
  const I = p.inner;
  if (horizontal) p.hedge(I.x0 + 1, I.cz, I.x1 - 1, I.cz, 1.1); else p.hedge(I.cx, I.z0 + 1, I.cx, I.z1 - 1, 1.1);
};
/** A lot with an aisle: cars turn in from the road and take a bay. */
const lot = (p: Planner, x0: number, z0: number, x1: number, z1: number, entry: 0 | 1 | 2): void => {
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id;
  b.fx(FX.asphalt).box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, PAD_Y + 0.05, z1 - z0, 0x757986).fx(0);
  const n = Math.floor((x1 - x0 - 1) / 2.95), sx = (x0 + x1) / 2 - ((n - 1) * 2.95) / 2, depth = z1 - z0;
  if (depth > 11) { // two rows either side of the aisle, entered from the south
    const az = (z0 + z1) / 2, ex = x0 + (x1 - x0) * 0.5;
    p.bays(sx, z0 + 2.7, n, Math.PI, 2.95, 0, 'public', 0, () => [[ex, z1 - 1], [ex, az]]);
    const skip = Math.round((ex - sx) / 2.95); const west = Math.max(0, skip), east = Math.max(0, n - skip - 1);
    if (west) p.bays(sx, z1 - 2.7, west, 0, 2.95, 0, 'public', 0, () => [[ex, z1 - 1], [ex, az]]);
    if (east) p.bays(sx + (skip + 1) * 2.95, z1 - 2.7, east, 0, 2.95, 0, 'public', 0, () => [[ex, z1 - 1], [ex, az]]);
    p.d.keepClear.push({ x: ex, z: z1 + 1.8, r: 3.4 });
  } else if (entry === 2) { p.bays(sx, z1 - 2.9, n, Math.PI, 2.95, 0, 'public'); p.d.keepClear.push({ x: (x0 + x1) / 2, z: z1 + 1.8, r: (x1 - x0) / 2 }); }
  else { const m = Math.floor((x1 - x0) / 5.6); for (let i = 0; i < 2; i++) { const k = i ? 1 : -1; p.spot(i ? x1 - 3 : x0 + 3, (z0 + z1) / 2, i ? -HALF : HALF, 'public'); p.d.keepClear.push({ x: i ? x1 + 2 : x0 - 2, z: (z0 + z1) / 2, r: 2.6 }); void k; } void m; }
  for (const [x, z] of [[x0 + 0.6, z0 + 0.6], [x1 - 0.6, z0 + 0.6]]) p.lamp(x, z);
};
const site = (p: Planner, x: number, z: number, w: number, dd: number, options: [string, number][]): void => {
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id;
  b.fx(FX.grass).box(x, 0, z, w + 1.6, PAD_Y + 0.04, dd + 1.6, 0xb88f62).fx(0);
  const ids: number[] = [], hs: number[] = [];
  for (const [style, h] of options) {
    const rec = style === 'apartment'
      ? p.place('apartment', 'Maple Heights', x, z, 0, w, dd, (c) => A.apartment(c, w, dd, h), { homes: 24, garage: false })
      : p.place('tower', ['Skylark Tower', 'Pebble Point', 'Orchard Steps'][p.d.sites.length + ids.length] ?? 'New Tower', x, z, style === 'terrace' ? 0 : Math.PI, w, dd, (c) => A.tower(c, w, dd, h, style as A.TowerStyle), { jobs: 30, garage: false });
    rec.open = false; ids.push(rec.id); hs.push(rec.h);
  }
  p.d.sites.push({ building: ids, x, z, w, d: dd, h: hs, crane: { x: x + w / 2 + 0.2, z: z - dd / 2 - 0.4 } });
};
const playground = (p: Planner, x: number, z: number): void => {
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id;
  b.fx(FX.paving).cyl(x, 0, z, 5.6, 5.6, PAD_Y + 0.05, 14, 0xf2c98f).fx(0); b.push(x, Y + 0.04, z);
  b.box(-1.6, 0, -1.4, 1.9, 1.7, 1.9, 0x4fa3b8, 0xf2b84b).hip(-1.6, 3.2, -1.4, 1.9, 1, 1.9, 0xe8604c, 0.15); for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(-1.6 + i * 0.85, 1.7, -1.4 + k * 0.85, 0.14, 1.5, 0.14, 0xffffff);
  b.color(0xf47fa8).quad([-0.65, 0.1, -0.9 + 3], [-0.65 - 1.9, 0.1, -0.9 + 3], [-0.65 - 1.9, 1.75, -0.5], [-0.65, 1.75, -0.5]).quad([-2.55, 0.05, 2.1], [-0.65, 0.05, 2.1], [-0.65, 1.7, -0.5], [-2.55, 1.7, -0.5]);
  for (const k of [-1.6, 1.6]) b.beam([2.2 + k, 0, 1], [2.2 + k, 2.7, 0], 0.16, 0x3d8b85).beam([2.2 + k, 0, -1], [2.2 + k, 2.7, 0], 0.16, 0x3d8b85); b.beam([0.6, 2.7, 0], [3.8, 2.7, 0], 0.16, 0x3d8b85);
  for (const k of [1.5, 2.9]) { b.beam([k - 0.3, 2.7, 0], [k - 0.3, 0.7, 0.25], 0.05, 0x59606c).beam([k + 0.3, 2.7, 0], [k + 0.3, 0.7, 0.25], 0.05, 0x59606c).box(k, 0.6, 0.25, 0.8, 0.1, 0.35, 0xe8604c); }
  b.cyl(1.9, 0, 3, 1.3, 1.3, 0.35, 10, 0xe8604c, 0xffd98a).cyl(-3.4, 0, 1.6, 0.5, 0.3, 0.6, 6, 0xf2b84b); b.pop();
  p.d.hangouts.push({ x, z, r: 4, kind: 'play', y: 0 }); for (let i = 0; i < 6; i++) p.d.playspots.push({ x: x + Math.cos(i) * 3.4, z: z + Math.sin(i) * 3.4, y: 0 });
  p.bench(x + 4.9, z - 3.6, -HALF * 0.6); for (const [i, k] of [[-5.6, -4.6], [5.8, 4.4], [-5.8, 4.8]]) p.tree(x + i, z + k, 'round', 0.75);
};
const court = (p: Planner, x: number, z: number): void => {
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.fx(FX.paving).box(x, 0, z, 9.6, PAD_Y + 0.05, 11.6, 0xe07a5f).fx(0); const L = (cx: number, cz: number, w: number, d: number): void => { b.plane(cx, Y + 0.06, cz, w, d, 0xffffff); };
  b.plane(x, Y + 0.045, z, 7.6, 9.8, 0x3f8f9a); L(x, z, 7.6, 0.13); for (const k of [-1, 1]) { L(x + k * 3.8, z, 0.13, 9.8); L(x, z + k * 4.9, 7.6, 0.13); L(x, z + k * 3, 2.6, 0.13); b.beam([x, Y, z + k * 5.4], [x, Y + 3, z + k * 5.2], 0.18, 0x4c5260).box(x, Y + 2.5, z + k * 5, 1.7, 1.1, 0.12, 0xffffff).cyl(x, Y + 2.6, z + k * 4.6, 0.34, 0.34, 0.08, 8, 0xe8604c); }
  p.d.hangouts.push({ x, z, r: 3.4, kind: 'play', y: 0 });
};
const pitch = (p: Planner, x0: number, z0: number, x1: number, z1: number): void => {
  const b = p.d.builder(`block-${p.blk.id}`), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; b.zone = p.blk.id;
  p.ground(x0, z0, x1, z1, 0xd9704f, FX.paving, 6, 0.02); p.ground(x0 + 2.4, z0 + 2.4, x1 - 2.4, z1 - 2.4, 0x86bf5a, FX.grass, 4, 0.04);
  for (let i = 0; i < 4; i++) b.fx(FX.grass).plane(x0 + 5 + i * 4.4, Y + 0.05, cz, 2.2, z1 - z0 - 5.4, 0x79b350).fx(0);
  b.plane(cx, Y + 0.07, cz, 0.15, z1 - z0 - 5, 0xffffff); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.push(cx + Math.cos(a) * 2.3, Y + 0.07, cz + Math.sin(a) * 2.3, -a).plane(0, 0, 0, 0.14, 0.92, 0xffffff).pop(); }
  for (const k of [-1, 1]) { const x = cx + k * ((x1 - x0) / 2 - 3.2); b.beam([x, Y, cz - 1.6], [x, Y + 1.5, cz - 1.6], 0.14, 0xffffff).beam([x, Y, cz + 1.6], [x, Y + 1.5, cz + 1.6], 0.14, 0xffffff).beam([x, Y + 1.5, cz - 1.6], [x, Y + 1.5, cz + 1.6], 0.14, 0xffffff); p.lamp(cx + k * ((x1 - x0) / 2 - 0.4), z0 + 1); p.lamp(cx + k * ((x1 - x0) / 2 - 0.4), z1 - 1); }
  p.d.hangouts.push({ x: cx, z: cz, r: 5.5, kind: 'play', y: 0 });
};
const windmill = (p: Planner, x: number, z: number): void => {
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.cyl(x, Y, z, 2.7, 1.9, 7.6, 8, 0xfaf3e4).cyl(x, Y, z, 2.85, 2.75, 0.8, 8, 0xb8a58c).cyl(x, Y + 7.6, z, 2.2, 0.3, 2.3, 8, 0xc4574a); b.push(x, Y, z, Math.PI / 4); A.win({ b, rng: p.rng }, 0, 4, 0.9, 1.2, { frame: 0xffffff }); b.pop();
  b.push(x, Y, z, Math.PI / 4).box(0, 0, 2.5, 1.2, 2, 0.4, 0x5a8f78).fx(FX.homeWindow, 0.3).panel(0, 3.8, 0.9, 1.1, 2.42, 0x5f8196).fx(0).pop();
};
const powerStation = (p: Planner): void => {
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id;
  const rec = p.place('power', 'Switchyard Power Station', -116, 13, 0, 12.5, 11, (c) => { const h = A.factory(c, 12.5, 11); return h; }, { jobs: 14, garage: false });
  b.zone = p.blk.id; b.push(0, Y, 0);
  for (const [x, z, s] of [[-101.5, 13.5, 1], [-117.5, 26, 0.84]]) { const pr = [4.7, 3.7, 3.1, 3.05, 3.4], hs = [0, 3.6, 7.4, 10.4, 13]; for (let i = 0; i < 4; i++) b.cyl(x, hs[i] * s, z, pr[i] * s, pr[i + 1] * s, (hs[i + 1] - hs[i]) * s, 16, 0xf0ebe2, 0x8a8688); b.cyl(x, 11.4 * s, z, 3.3 * s, 3.36 * s, 0.9 * s, 16, 0xe8604c); p.d.chimneys.push({ x, y: 13.6 * s, z, building: 0, size: 2.6 }); }
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const x = -108.5 + i * 3.6, z = 24 + k * 4.4; b.box(x, 0, z, 2, 1.7, 1.6, 0x7fa39a, 0x9cc0b6); for (const q of [-0.5, 0, 0.5]) b.cyl(x + q, 1.7, z, 0.16, 0.1, 0.9, 5, 0xc98a55); }
  for (const x of [-109, -100.5]) { b.beam([x - 1, 0, 30.6], [x, 9, 30.6], 0.24, 0xb8c0c8).beam([x + 1, 0, 30.6], [x, 9, 30.6], 0.24, 0xb8c0c8).beam([x - 2, 7.6, 30.6], [x + 2, 7.6, 30.6], 0.2, 0xb8c0c8); } for (const k of [-1.8, 1.8]) b.beam([-109 + k, 7.5, 30.6], [-100.5 + k, 7.5, 30.6], 0.08, 0x4c5260); b.pop();
  p.fence(-122.6, 31.4, -95.4, 31.4, 0xb8c0c8, 1.5); p.fence(-95.4, 22, -95.4, 31.4, 0xb8c0c8, 1.5);
  p.spot(-97.8, 21.2, -HALF, 'service', rec.id); p.d.keepClear.push({ x: -93.5, z: 21.2, r: 3 });
};
const park = (p: Planner): void => {
  const I = p.inner, r = p.rng, b0 = (): Builder => { const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.bid = 0; return b.fx(0); };
  p.ground(I.x0, I.z0, I.x1, I.z1, 0x93c863, FX.grass, 1.5); const P = 0xecd9b4;
  // pond
  const pond = p.curve([[72, 57], [79, 57.5], [81.5, 62], [77, 66.4], [70.5, 65.8], [66, 63.6], [66.4, 59], [72, 57]], 4).slice(0, -1);
  const b = b0(); const grow = (k: number): [number, number][] => pond.map(([x, z]) => [73.6 + (x - 73.6) * k, 61.7 + (z - 61.7) * k]);
  b.fx(FX.paving).prism(grow(1.1), 0, Y + 0.06, 0xd8cdb8, 0xe9d9b6).fx(FX.glass, 0.5).prism(pond, 0, Y + 0.1, 0x4fc0cc, 0x4fc0cc).fx(0);
  for (let i = 0; i < 9; i++) { const a = i * 0.7; b.blob(73.6 + Math.cos(a) * 8.6, Y + 0.2, 61.7 + Math.sin(a) * 5.3, 0.6, 0.45, 0.6, 0xbdb4a8, r, 0, 0.25); }
  for (let i = 0; i < 6; i++) b.cyl(70 + r.range(0, 8), Y + 0.1, 60 + r.range(0, 4), 0.5, 0.5, 0.06, 7, 0x6fae5a);
  // paths: one long meander with spurs
  p.path(p.curve([[9.6, 66], [18, 68.5], [28, 73], [38, 71], [46, 66.5], [54, 69.5], [62, 72], [74, 71.5], [87.6, 66]], 4), 2.2, P);
  p.path(p.curve([[50, 49.6], [49, 56], [46, 66.5]], 3), 2, P); p.path(p.curve([[28, 81.4], [28, 73]], 1), 2, P); p.path(p.curve([[62, 81.4], [62, 72]], 1), 2, P); p.path(p.curve([[24, 49.6], [23, 58], [18, 68.5]], 3), 1.8, P);
  // carousel
  b.push(37, Y, 61.5); b.cyl(0, 0, 0, 5, 5, 0.4, 16, 0xf47fa8, 0xffe9c4); b.pop(); p.d.hangouts.push({ x: 37, z: 61.5, r: 6.2, kind: 'plaza', y: 0 });
  // Ferris wheel footing
  b.push(23.5, Y, 61, Math.PI / 4).box(0, 0, 0, 9, 0.5, 5.5, 0xd8cfe0, 0xe9e2ee); for (const s of [-1, 1]) for (const k of [-1, 1]) b.beam([k * 3.8, 0.4, s * 1.9], [0, 12.6, s * 1.1], 0.5, 0xffffff); b.pop(); p.d.hangouts.push({ x: 27, z: 65, r: 3.4, kind: 'plaza', y: 0 });
  // bandstand
  b.push(57, Y, 57, 0); b.box(0, 0, 0, 10, 1, 6, 0xb98a63, 0xd9ac7c); for (const k of [-1, 1]) { b.beam([k * 4.7, 1, 2.6], [k * 4.7, 6.4, 2.6], 0.3, 0xffffff).beam([k * 4.7, 1, -2.6], [k * 4.7, 5.2, -2.6], 0.3, 0xffffff); b.box(k * 4.3, 1, 1.8, 1, 2.6, 1, 0x34344a).box(k * 4.3, 1.4, 2.32, 0.7, 0.7, 0.06, 0x6a6a80).box(k * 4.3, 2.4, 2.32, 0.7, 0.7, 0.06, 0x6a6a80); }
  for (let i = 0; i < 8; i++) { const x0 = -5.2 + i * 1.3; b.color(i % 2 ? 0xffffff : 0xe8604c).quad([x0, 6.5, 3.2], [x0 + 1.3, 6.5, 3.2], [x0 + 1.3, 5.1, -3], [x0, 5.1, -3]).quad([x0 + 1.3, 6.4, 3.2], [x0, 6.4, 3.2], [x0, 5, -3], [x0 + 1.3, 5, -3]); }
  b.box(0, 1, -2.7, 9.2, 4, 0.2, 0x3d3a5c); b.fx(FX.screen, 0.7).panel(0, 1.4, 7, 3, -2.55, 0xffffff); for (let i = 0; i < 12; i++) b.fx(FX.fairy, i / 12).box(-5 + i * 0.91, 6.35, 3.25, 0.26, 0.26, 0.26, [0xffd98a, 0xff9ab0, 0x9ae0ff][i % 3]); b.fx(0).pop(); p.d.hangouts.push({ x: 57, z: 64.5, r: 5, kind: 'stage', y: 0 });
  // food carts, flower beds, picnic
  for (const [x, z, h] of [[44.5, 73.4, 0xe8604c], [31, 77, 0x3d8b85], [66.5, 75.8, 0xf2b84b]] as const) { b.push(x, Y, z, 0).box(0, 0.4, 0, 2.6, 1.3, 1.4, h, 0xfff6e2).box(0, 0, 0, 0.4, 0.4, 1.5, 0x3a3d48).box(-1.1, 1.7, 0.5, 0.1, 1.2, 0.1, 0xffffff).box(1.1, 1.7, 0.5, 0.1, 1.2, 0.1, 0xffffff); for (let i = 0; i < 5; i++) b.color(i % 2 ? 0xffffff : h).quad([-1.5 + i * 0.6, 2.7, 1.1], [-0.9 + i * 0.6, 2.7, 1.1], [-0.9 + i * 0.6, 3.1, -0.8], [-1.5 + i * 0.6, 3.1, -0.8]); b.pop(); }
  for (const [x, z, h] of [[33, 53.8, 0xf0647a], [41, 53.8, 0xffb43c], [65.5, 78, 0xe86fc0], [36, 77.6, 0xffd35c]] as const) { b.fx(FX.grass).box(x, 0, z, 5, PAD_Y + 0.25, 1.6, 0x8a6244, 0x6fa650).fx(0); for (let i = 0; i < 14; i++) b.box(x + r.range(-2.2, 2.2), Y + 0.2, z + r.range(-0.6, 0.6), 0.36, 0.36, 0.36, i % 4 ? h : 0xffffff); }
  for (const [x, z, h] of [[51.5, 76.5, 0xe8604c], [56.5, 77, 0x4f8fc4], [40.5, 77.6, 0xf2b84b]] as const) { for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) b.plane(x + i * 0.8, Y + 0.04, z + k * 0.8, 0.8, 0.8, (i + k) % 2 ? 0xffffff : h); b.box(x + 0.4, Y, z + 0.5, 0.7, 0.45, 0.5, 0xb98a55); p.d.hangouts.push({ x: x + 0.8, z: z + 0.8, r: 1.4, kind: 'lawn', y: 0 }); }
  p.d.hangouts.push({ x: 54, z: 75.6, r: 4, kind: 'lawn', y: 0 }); playground(p, 79, 73.4);
  for (const [x, z, a] of [[20, 71.6, Math.PI], [33, 74.8, Math.PI], [42.6, 71.4, Math.PI], [51.5, 70.4, 0.4], [66, 69.6, 0], [71, 69.2, 0], [46, 56, HALF], [52, 60.8, -HALF]] as const) p.bench(x, z, a);
  for (const [x, z] of [[14, 64], [22, 71], [32, 70.6], [41, 67.6], [47.6, 62], [56, 72.6], [66, 73.8], [74, 69.4], [84, 65.4], [30, 57], [44, 56]]) p.lamp(x, z);
  const taken: [number, number, number][] = [[37, 61.5, 7], [23.5, 61, 8], [57, 60, 9.5], [73.6, 61.7, 10], [79, 73.4, 6.8], [54, 75.6, 4]];
  const pp = p.d.paths.flatMap((q) => q.pts); let n = 0;
  for (let i = 0; i < 900 && n < 74; i++) {
    const x = r.range(I.x0 + 1, I.x1 - 1), z = r.range(I.z0 + 1, I.z1 - 1), border = Math.min(x - I.x0, I.x1 - x, z - I.z0, I.z1 - z) < 3.5;
    if (!border && r.chance(0.55)) continue;
    if (taken.some(([a, c, q]) => Math.hypot(a - x, c - z) < q) || pp.some(([a, c]) => Math.hypot(a - x, c - z) < 2.4)) continue;
    taken.push([x, z, 2.5]); n++; p.tree(x, z, r.pick(['round', 'round', 'blossom', 'tall', 'pine', 'blossom'] as const), r.range(0.75, 1.15));
  }
  for (const [x, z] of [[66.5, 56.5], [82.6, 59.6]]) p.tree(x, z, 'willow', 1);
  for (let i = 0; i < 40; i++) p.tree(r.range(I.x0 + 1, I.x1 - 1), r.pick([I.z0 + 0.9, I.z1 - 0.9]), 'bush', 0.8);
};
const riverbank = (p: Planner): void => {
  const { x0, z0, x1, z1 } = p.blk, r = p.rng, spots: [number, number][] = [], area = (x1 - x0) * (z1 - z0);
  const b = p.d.builder(`block-${p.blk.id}`); b.zone = p.blk.id;
  for (let i = 0; i < area * 0.6; i++) {
    const x = r.range(x0 + SIDEWALK + 0.9, x1 - SIDEWALK - 0.9), z = r.range(z0 + SIDEWALK + 0.9, z1 - SIDEWALK - 0.9), q = riverAt(x, z), y = terrainHeight(x, z);
    if (spots.some(([a, c]) => Math.hypot(a - x, c - z) < 2.7)) continue;
    const e = q.d - q.half;
    if (e > 2.4 && r.chance(0.34)) { spots.push([x, z]); p.tree(x, z, r.pick(e < 5 ? (['willow', 'round', 'bush', 'round'] as const) : (['round', 'blossom', 'tall', 'pine', 'round'] as const)), r.range(0.75, 1.15), y - 0.1); }
    else if (e > -0.8 && e < 1.2 && r.chance(0.3)) { if (r.chance(0.5)) b.blob(x, y + 0.1, z, r.range(0.5, 1.2), r.range(0.35, 0.8), r.range(0.5, 1.1), r.pick([0xb8b0a6, 0x9f9a98, 0xcabfae]), r, 0, 0.24); else for (let k = 0; k < 5; k++) { const a = r.range(-0.6, 0.6), c = r.range(-0.6, 0.6); b.beam([x + a, y - 0.2, z + c], [x + a * 1.4, y + r.range(1, 1.9), z + c * 1.4], 0.12, r.pick([0x7fae5a, 0x94b85f, 0xb09a5a])); } }
  }
  if (p.blk.name === 'Long Meadow') { // jetty with rowing boats
    b.box(46, -1.9, 31, 1.6, 0.25, 9, 0xb98a63, 0xd0a176); for (const z of [27.4, 31, 34.6]) for (const k of [-0.7, 0.7]) b.box(46 + k, -4.6, z, 0.24, 3.4, 0.24, 0x8a6244); for (const [x, h] of [[44, 0xe8604c], [48, 0xf2b84b]] as const) { b.push(x, -2.6, 28.4, 0.1).box(0, 0, 0, 1.2, 0.5, 2.8, h, 0xf4e6cc).pop(); }
  }
};
/** Lawn belt between the ring road and the railway. */
const outskirts = (p: Planner): void => {
  const r = p.rng, w = blocks[0]; p.blk = w;
  for (let i = 0; i < 250; i++) {
    const side = r.int(0, 3), u = r.range(-150, 150), v = r.chance(0.42) ? r.range(138.2, 141) : r.range(148, 151.6);
    const [x, z] = side === 0 ? [u, v] : side === 1 ? [v, u] : side === 2 ? [u, -v] : [-v, u];
    if (side === 0 && v < 143 && Math.abs(x + 4) < 27) continue; const q = riverAt(x, z); if (q.d < q.half + 3) continue;
    if (Math.max(Math.abs(x), Math.abs(z)) > 134 && Math.abs(Math.max(Math.abs(x), Math.abs(z)) - RAIL) < 3) continue;
    p.tree(x, z, r.pick(['pine', 'round', 'bush', 'tall', 'pine', 'bush'] as const), r.range(0.55, 0.95), terrainHeight(x, z));
  }
};
const station = (p: Planner): void => {
  const b = p.d.builder('station'); p.blk = blocks.find((q) => q.name === 'Sunday Terraces')!; b.zone = p.blk.id; b.fx(FX.paving).box(-4, -0.3, 139.4, 50, 1.2, 4.2, 0xd6c8b4, 0xe6dac6).fx(0); b.box(-4, 0.9, 141.2, 50, 0.05, 0.35, 0xf6c453);
  p.place('station', 'Miúda Central Station', -4, 138.6, Math.PI, 13, 2.6, ({ b: q }) => { q.box(0, 0, 0, 13, 4.4, 2.6, 0xc95f4a).hip(0, 4.4, 0, 13, 1.7, 2.6, 0x4f7f86, 0.5); q.box(0, 4.4, 0, 2.6, 3, 2.6, 0xf7ecd6).hip(0, 7.4, 0, 2.6, 1.6, 2.6, 0x4f7f86, 0.3); for (const s of [0, 2]) { q.side(s, 13, 2.6); for (let i = 0; i < 5; i++) A.win({ b: q, rng: p.rng }, -5 + i * 2.5, 0.4, 1.4, 2.6, { type: FX.alwaysWindow, frame: 0xfff6e2 }); q.fx(FX.sign, 0.1).disc(0, 6, 0.08, 0.85, 14, 0xfff4d6).fx(0).pop(); } return 9; }, { jobs: 6, garage: false, key: 'station', y: 0.9 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = -4 + s * (9.5 + i * 5.6); b.beam([x, 0.9, 139], [x, 4.3, 139], 0.24, 0x3f5a60); } for (const s of [-1, 1]) { b.box(-4 + s * 15, 4.3, 139.4, 16, 0.25, 3.8, 0x4f7f86, 0x5f949b, true); b.fx(FX.lamp, 0.3).box(-4 + s * 15, 4.15, 139.4, 11, 0.12, 0.3, 0xfff3d6, undefined, true).fx(0); p.d.lamps.push({ x: -4 + s * 15, z: 139.4, y: 4, h: 4, zone: p.blk.id, power: 0.3, r: 1, g: 0.8, b: 0.55, reach: 10 }); }
};

/** Lamps, trees, hydrants and bins along every kerb. */
const streets = (p: Planner): void => {
  const r = p.rng, d = p.d; for (const t of stopSites) d.keepClear.push({ x: t.wx, z: t.wz, r: 4.8 });
  const clear = (x: number, z: number, m = 0): boolean => !d.keepClear.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + m);
  for (const e of edges) for (const s of [1, -1] as const) {
    const s0 = crossOf(e, false) + 6.4, s1 = e.len - crossOf(e, true) - 6.4, n = Math.max(2, Math.round((s1 - s0) / (e.lanes === 2 ? 13 : 15)) + 1);
    const at = (q: number, lat: number): [number, number] => (e.axis === 0 ? [e.a.x + q, e.a.z + lat] : [e.a.x - lat, e.a.z + q]);
    const mid = at(e.len / 2, s * (e.hw + 1.5)), blk = blocks.find((k) => mid[0] > k.x0 && mid[0] < k.x1 && mid[1] > k.z0 && mid[1] < k.z1);
    p.blk = blk ?? blocks.find((k) => { const o = at(e.len / 2, -s * (e.hw + 1.5)); return o[0] > k.x0 && o[0] < k.x1 && o[1] > k.z0 && o[1] < k.z1; }) ?? blocks[0];
    const facing = e.axis === 0 ? (s > 0 ? Math.PI : 0) : s > 0 ? HALF : -HALF;
    for (let i = 0; i < n; i++) {
      const q = s0 + ((s1 - s0) * (i + (s > 0 ? 0 : 0.5))) / (n - 1); if (q > s1 + 0.1) continue;
      const [x, z] = at(q, s * (e.hw + 0.7)); if (!clear(x, z)) continue;
      p.lamp(x, z, deckHeight(e, q / e.len) + PAD_Y, 'street', facing);
    }
    if (e.hump) continue;
    const zone = blk?.zone, leafy = !zone || !['industrial', 'warehouse', 'power'].includes(zone);
    const step = zone === 'downtown' ? 6.6 : 7.4, kind: TreeKind = zone === 'downtown' ? 'tall' : zone === 'oldtown' || zone === 'park' ? 'blossom' : 'round';
    for (let q = s0 + 3; q < s1 - 1; q += step) {
      const [x, z] = at(q, s * (e.hw + 0.95)); if (!leafy || !clear(x, z, 0.6) || r.chance(0.16) || d.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 3.1)) continue;
      const b = d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.bid = 0; b.fx(0).box(x, PAD_Y, z, 1.3, 0.09, 1.3, 0xa89a88, 0x7a5d44); p.tree(x, z, kind, 0.62, PAD_Y);
    }
    const b = d.builder(`block-${p.blk.id}`); b.zone = p.blk.id; b.bid = 0; b.fx(0);
    for (const q of [s0 - 1.2, (s0 + s1) / 2 + 2.6]) { const [x, z] = at(q, s * (e.hw + 0.75)); if (!clear(x, z)) continue; if (r.chance(0.5)) b.cyl(x, PAD_Y, z, 0.24, 0.2, 0.75, 6, 0xe0483c, 0xe8604c).box(x, PAD_Y + 0.4, z, 0.65, 0.2, 0.2, 0xe0483c); else b.cyl(x, PAD_Y, z, 0.32, 0.36, 0.9, 7, 0x4b7f78, 0x35403f); }
  }
  void hasCrossing; void mixHex;
};
