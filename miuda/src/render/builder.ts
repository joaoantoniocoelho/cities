import * as THREE from 'three';
import type { Rng } from '../core/math';

/**
 * What a surface *is*. The city shader reads this per vertex, so a whole
 * neighbourhood of windows, lamps, lawns and roads can live in one draw call.
 */
export const FX = {
  none: 0,
  homeWindow: 1,
  officeWindow: 2,
  shopWindow: 3,
  sign: 4,
  lamp: 5,
  beacon: 6,
  glass: 7,
  alwaysWindow: 8,
  grass: 9,
  asphalt: 10,
  paving: 11,
  screen: 12,
  water: 13,
  soil: 14,
  fairy: 15,
} as const;

const tmpColor = new THREE.Color();
const colorCache = new Map<number, [number, number, number]>();
/** sRGB hex → linear triplet, cached. */
export const lin = (hex: number): [number, number, number] => {
  let c = colorCache.get(hex);
  if (!c) {
    tmpColor.setHex(hex);
    c = [tmpColor.r, tmpColor.g, tmpColor.b];
    colorCache.set(hex, c);
  }
  return c;
};

/** Multiply an sRGB hex by a factor (quick shade variation). */
export const shade = (hex: number, f: number): number => {
  const r = Math.min(255, ((hex >> 16) & 255) * f);
  const g = Math.min(255, ((hex >> 8) & 255) * f);
  const b = Math.min(255, (hex & 255) * f);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
};
export const mixHex = (a: number, b: number, t: number): number => {
  const m = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
};

type V3 = readonly [number, number, number];

class Buf {
  data: Float32Array;
  n = 0;
  constructor(cap = 4096) {
    this.data = new Float32Array(cap);
  }
  push(...v: number[]): void {
    if (this.n + v.length > this.data.length) {
      const d = new Float32Array(this.data.length * 2);
      d.set(this.data);
      this.data = d;
    }
    for (const x of v) this.data[this.n++] = x;
  }
}

/** Flat-shaded, vertex-coloured geometry accumulator with a tiny transform. */
export class Builder {
  private p = new Buf();
  private nrm = new Buf();
  private c = new Buf();
  private f = new Buf();
  private idx: number[] = [];
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private cs = 1;
  private sn = 0;
  private stack: number[][] = [];
  private col: [number, number, number] = [1, 1, 1];
  fxType = 0;
  seed = 0;
  bid = 0;
  zone = 0;

  get empty(): boolean {
    return this.idx.length === 0;
  }
  get triangles(): number {
    return this.idx.length / 3;
  }

  /** Enter a local frame: translate then rotate around Y. */
  push(x: number, y: number, z: number, rot = 0): this {
    this.stack.push([this.ox, this.oy, this.oz, this.cs, this.sn]);
    const nx = this.ox + x * this.cs + z * this.sn;
    const nz = this.oz - x * this.sn + z * this.cs;
    this.ox = nx;
    this.oy += y;
    this.oz = nz;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const cs = this.cs * c - this.sn * s;
    const sn = this.sn * c + this.cs * s;
    this.cs = cs;
    this.sn = sn;
    return this;
  }
  pop(): this {
    const s = this.stack.pop();
    if (s) [this.ox, this.oy, this.oz, this.cs, this.sn] = s;
    return this;
  }
  /** Local → world. */
  world(x: number, y: number, z: number): [number, number, number] {
    return [this.ox + x * this.cs + z * this.sn, this.oy + y, this.oz - x * this.sn + z * this.cs];
  }

  color(hex: number): this {
    this.col = lin(hex);
    return this;
  }
  fx(type: number, seed = 0): this {
    this.fxType = type;
    this.seed = seed;
    return this;
  }

  private vert(v: V3, nx: number, ny: number, nz: number): number {
    const i = this.p.n / 3;
    this.p.push(this.ox + v[0] * this.cs + v[2] * this.sn, this.oy + v[1], this.oz - v[0] * this.sn + v[2] * this.cs);
    this.nrm.push(nx * this.cs + nz * this.sn, ny, -nx * this.sn + nz * this.cs);
    this.c.push(this.col[0], this.col[1], this.col[2]);
    this.f.push(this.fxType, this.seed, this.bid, this.zone);
    return i;
  }

  tri(a: V3, b: V3, c: V3): this {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    this.idx.push(this.vert(a, nx, ny, nz), this.vert(b, nx, ny, nz), this.vert(c, nx, ny, nz));
    return this;
  }
  /** Counter-clockwise quad. */
  quad(a: V3, b: V3, c: V3, d: V3): this {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const i = this.vert(a, nx, ny, nz);
    this.vert(b, nx, ny, nz);
    this.vert(c, nx, ny, nz);
    this.vert(d, nx, ny, nz);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }

  /** Axis-aligned box standing on y. `top` optionally recolours the lid. */
  box(cx: number, y: number, cz: number, w: number, h: number, d: number, hex: number, top?: number, bottom = false): this {
    const x0 = cx - w / 2, x1 = cx + w / 2, y1 = y + h, z0 = cz - d / 2, z1 = cz + d / 2;
    this.color(hex);
    this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]);
    this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]);
    this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]);
    this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]);
    if (bottom) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    if (top !== undefined) this.color(top);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    return this;
  }
  /** Horizontal rectangle facing up. */
  plane(cx: number, y: number, cz: number, w: number, d: number, hex: number): this {
    this.color(hex);
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
  }

  cyl(cx: number, y: number, cz: number, r0: number, r1: number, h: number, seg: number, hex: number, top?: number, phase = 0): this {
    const pt = (i: number, r: number, yy: number): V3 => {
      const a = (i / seg) * Math.PI * 2 + phase;
      return [cx + Math.cos(a) * r, yy, cz + Math.sin(a) * r];
    };
    this.color(hex);
    for (let i = 0; i < seg; i++) {
      if (r1 < 1e-3) this.tri(pt(i + 1, r0, y), pt(i, r0, y), [cx, y + h, cz]);
      else if (r0 < 1e-3) this.tri([cx, y, cz], pt(i, r1, y + h), pt(i + 1, r1, y + h));
      else this.quad(pt(i + 1, r0, y), pt(i, r0, y), pt(i, r1, y + h), pt(i + 1, r1, y + h));
    }
    if (r1 > 1e-3) {
      if (top !== undefined) this.color(top);
      for (let i = 0; i < seg; i++) this.tri([cx, y + h, cz], pt(i + 1, r1, y + h), pt(i, r1, y + h));
    }
    return this;
  }

  /** Vertical disc / wheel facing +z in the local frame. */
  disc(cx: number, cy: number, cz: number, r: number, seg: number, hex: number): this {
    this.color(hex);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      this.tri([cx, cy, cz], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, cz]);
    }
    return this;
  }

  /** Straight bar between two points with a square section. */
  beam(a: V3, b: V3, t: number, hex: number): this {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / l, dy / l, dz / l];
    const ref = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s = [dir[1] * ref[2] - dir[2] * ref[1], dir[2] * ref[0] - dir[0] * ref[2], dir[0] * ref[1] - dir[1] * ref[0]];
    const sl = Math.hypot(s[0], s[1], s[2]);
    s = s.map((v) => (v / sl) * (t / 2));
    const u = [s[1] * dir[2] - s[2] * dir[1], s[2] * dir[0] - s[0] * dir[2], s[0] * dir[1] - s[1] * dir[0]];
    const P = (o: V3, i: number, j: number): V3 => [o[0] + s[0] * i + u[0] * j, o[1] + s[1] * i + u[1] * j, o[2] + s[2] * i + u[2] * j];
    this.color(hex);
    const ring: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) {
      const [i, j] = ring[k];
      const [m, n] = ring[(k + 1) % 4];
      this.quad(P(a, i, j), P(b, i, j), P(b, m, n), P(a, m, n));
    }
    this.quad(P(b, -1, -1), P(b, -1, 1), P(b, 1, 1), P(b, 1, -1));
    this.quad(P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1));
    return this;
  }

  /** Gable roof; the ridge runs along X (or Z when `alongZ`). */
  gable(cx: number, y: number, cz: number, w: number, h: number, d: number, roof: number, wall: number, over = 0.35, alongZ = false): this {
    if (alongZ) {
      this.push(cx, y, cz, Math.PI / 2);
      this.gable(0, 0, 0, d, h, w, roof, wall, over);
      return this.pop();
    }
    const hw = w / 2, hd = d / 2;
    const drop = (over * h) / hd;
    const t = 0.22;
    this.color(wall);
    this.tri([cx + hw, y, cz + hd], [cx + hw, y, cz - hd], [cx + hw, y + h, cz]);
    this.tri([cx - hw, y, cz - hd], [cx - hw, y, cz + hd], [cx - hw, y + h, cz]);
    const X = hw + over, Z = hd + over, yl = y - drop, yr = y + h;
    this.color(roof);
    this.quad([cx - X, yl + t, cz + Z], [cx + X, yl + t, cz + Z], [cx + X, yr + t, cz], [cx - X, yr + t, cz]);
    this.quad([cx + X, yl + t, cz - Z], [cx - X, yl + t, cz - Z], [cx - X, yr + t, cz], [cx + X, yr + t, cz]);
    this.color(shade(roof, 0.82));
    this.quad([cx - X, yl, cz + Z], [cx + X, yl, cz + Z], [cx + X, yl + t, cz + Z], [cx - X, yl + t, cz + Z]);
    this.quad([cx + X, yl, cz - Z], [cx - X, yl, cz - Z], [cx - X, yl + t, cz - Z], [cx + X, yl + t, cz - Z]);
    for (const s of [1, -1]) {
      const x = cx + X * s;
      const a: V3 = [x, yl, cz + Z], b: V3 = [x, yl + t, cz + Z], c: V3 = [x, yr + t, cz], e: V3 = [x, yr, cz];
      const f: V3 = [x, yl, cz - Z], g: V3 = [x, yl + t, cz - Z];
      if (s > 0) { this.quad(a, e, c, b); this.quad(e, f, g, c); }
      else { this.quad(e, a, b, c); this.quad(f, e, c, g); }
    }
    return this;
  }
  /** Hipped roof (pyramid when the plan is square). */
  hip(cx: number, y: number, cz: number, w: number, h: number, d: number, roof: number, over = 0.35): this {
    const hw = w / 2 + over, hd = d / 2 + over, t = 0.2;
    this.box(cx, y - 0.05, cz, hw * 2, t, hd * 2, shade(roof, 0.82), undefined, true);
    const yy = y + t - 0.05, r = Math.min(hw, hd) * 0.96;
    const rx = hw > hd ? hw - r : 0, rz = hd > hw ? hd - r : 0, yt = yy + h;
    this.color(roof);
    this.quad([cx - hw, yy, cz + hd], [cx + hw, yy, cz + hd], [cx + rx, yt, cz + rz], [cx - rx, yt, cz + rz]);
    this.quad([cx + hw, yy, cz - hd], [cx - hw, yy, cz - hd], [cx - rx, yt, cz - rz], [cx + rx, yt, cz - rz]);
    this.quad([cx + hw, yy, cz + hd], [cx + hw, yy, cz - hd], [cx + rx, yt, cz - rz], [cx + rx, yt, cz + rz]);
    this.quad([cx - hw, yy, cz - hd], [cx - hw, yy, cz + hd], [cx - rx, yt, cz + rz], [cx - rx, yt, cz - rz]);
    return this;
  }

  /** Lumpy low-poly ball, for foliage, rocks and clouds. */
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, hex: number, rng: Rng, detail = 1, lump = 0.12, under = 0.72): this {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const pos = g.getAttribute('position');
    const memo = new Map<string, number>();
    const v: V3[] = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
      let k = memo.get(key);
      if (k === undefined) { k = 1 + rng.range(-lump, lump); memo.set(key, k); }
      v.push([cx + x * rx * k, cy + y * ry * k, cz + z * rz * k]);
    }
    for (let i = 0; i < v.length; i += 3) {
      const my = (v[i][1] + v[i + 1][1] + v[i + 2][1]) / 3;
      const t = (my - (cy - ry)) / (2 * ry);
      this.color(hex);
      const s = under + (1.06 - under) * t;
      this.col = [this.col[0] * s, this.col[1] * s, this.col[2] * s];
      this.tri(v[i], v[i + 1], v[i + 2]);
    }
    g.dispose();
    return this;
  }

  /** Extrude a counter-clockwise (seen from above, x→z) outline. */
  prism(pts: readonly (readonly [number, number])[], y0: number, y1: number, side: number, top: number): this {
    const shape = pts.map(([x, z]) => new THREE.Vector2(x, z));
    if (THREE.ShapeUtils.area(shape) < 0) shape.reverse();
    const n = shape.length;
    if (y1 > y0) {
      this.color(side);
      for (let i = 0; i < n; i++) {
        const a = shape[i], b = shape[(i + 1) % n];
        this.quad([b.x, y0, b.y], [a.x, y0, a.y], [a.x, y1, a.y], [b.x, y1, b.y]);
      }
    }
    this.color(top);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(shape, [])) {
      const A = shape[i], B = shape[j], C = shape[k];
      this.tri([A.x, y1, A.y], [C.x, y1, C.y], [B.x, y1, B.y]);
    }
    return this;
  }

  /**
   * Work on one wall of a w×d box centred on the local origin.
   * Side 0 faces +z (the street), 1 +x, 2 −z, 3 −x. u runs left→right.
   */
  side(i: number, w: number, d: number): this {
    const r = [0, Math.PI / 2, Math.PI, -Math.PI / 2][i];
    const off = i % 2 === 0 ? d / 2 : w / 2;
    return this.push(Math.sin(r) * off, 0, Math.cos(r) * off, r);
  }
  /** Panel on the current wall. */
  panel(u: number, y: number, w: number, h: number, off: number, hex: number): this {
    this.color(hex);
    return this.quad([u - w / 2, y, off], [u + w / 2, y, off], [u + w / 2, y + h, off], [u - w / 2, y + h, off]);
  }
  /** Block sticking out of the current wall. */
  bump(u: number, y: number, w: number, h: number, depth: number, hex: number, top?: number): this {
    return this.box(u, y, depth / 2, w, h, depth, hex, top, true);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.data.slice(0, this.p.n), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.data.slice(0, this.nrm.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.data.slice(0, this.c.n), 3));
    g.setAttribute('aFx', new THREE.BufferAttribute(this.f.data.slice(0, this.f.n), 4));
    const count = this.p.n / 3;
    g.setIndex(new THREE.BufferAttribute(count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
