import { edges, nodes, surfaceHeight } from '../city/plan';
import { crossings, type Crossing } from './network';
import type { CityData } from '../city/data';

export interface WalkNode { x: number; z: number; links: { to: number; len: number; cross: Crossing | null }[] }
export interface WayPoint { x: number; z: number; cross: Crossing | null }
export interface Attach { a: number; b: number; x: number; z: number; da: number; db: number }

/** Pavements, zebra crossings and park paths as one walkable graph. */
export class Walkways {
  readonly nodes: WalkNode[] = [];
  private kerbs: [number, number][] = [];

  constructor(data: CityData) {
    const O = 1.6, S = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const n of nodes) for (const [sx, sz] of S) this.nodes.push({ x: n.x + sx * (n.hx + O), z: n.z + sz * (n.hz + O), links: [] });
    const id = (n: number, q: number): number => n * 4 + q;
    for (const n of nodes) { const pair = [[0, 3], [0, 1], [1, 2], [3, 2]]; for (let d = 0; d < 4; d++) { const c = crossings[n.id][d]; if (c) this.link(id(n.id, pair[d][0]), id(n.id, pair[d][1]), c); else if (!n.arms[d]) this.kerb(id(n.id, pair[d][0]), id(n.id, pair[d][1])); } }
    for (const e of edges) { const a = e.a.id, b = e.b.id; if (e.axis === 0) { this.kerb(id(a, 0), id(b, 1)); this.kerb(id(a, 3), id(b, 2)); } else { this.kerb(id(a, 0), id(b, 3)); this.kerb(id(a, 1), id(b, 2)); } }
    for (const p of data.paths) {
      let prev = -1;
      p.pts.forEach(([x, z], i) => {
        let k = this.nodes.findIndex((n, j) => j >= nodes.length * 4 && Math.hypot(n.x - x, n.z - z) < 1.3);
        if (k < 0) { k = this.nodes.length; this.nodes.push({ x, z, links: [] }); if (p.join && (i === 0 || i === p.pts.length - 1)) this.join(k); }
        if (prev >= 0 && prev !== k) this.link(prev, k, null); prev = k;
      });
    }
  }
  private link(a: number, b: number, cross: Crossing | null): void { const l = Math.hypot(this.nodes[a].x - this.nodes[b].x, this.nodes[a].z - this.nodes[b].z); this.nodes[a].links.push({ to: b, len: l, cross }); this.nodes[b].links.push({ to: a, len: l, cross }); }
  private kerb(a: number, b: number): void { this.link(a, b, null); this.kerbs.push([a, b]); }
  private join(k: number): void {
    const n = this.nodes[k], at = this.attach(n.x, n.z); if (Math.hypot(at.x - n.x, at.z - n.z) > 6) return;
    const m = this.nodes.length; this.nodes.push({ x: at.x, z: at.z, links: [] }); const i = this.kerbs.findIndex(([a, b]) => a === at.a && b === at.b); this.kerbs.splice(i, 1);
    const cut = (p: number, q: number): void => { this.nodes[p].links = this.nodes[p].links.filter((l) => l.to !== q); }; cut(at.a, at.b); cut(at.b, at.a); this.kerb(at.a, m); this.kerb(m, at.b); this.link(m, k, null);
  }
  /** Closest pavement point. */
  attach(x: number, z: number): Attach {
    let best: Attach | null = null, bd = 1e9;
    for (const [a, b] of this.kerbs) { const A = this.nodes[a], B = this.nodes[b], dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz; if (l2 < 0.01) continue; const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / l2)), px = A.x + dx * t, pz = A.z + dz * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; const l = Math.sqrt(l2); best = { a, b, x: px, z: pz, da: t * l, db: (1 - t) * l }; } }
    return best!;
  }
  /** Closest path node, used inside parks. */
  nearNode(x: number, z: number): { i: number; d: number } { let i = 0, d = 1e9; this.nodes.forEach((n, k) => { const q = Math.hypot(n.x - x, n.z - z); if (q < d) { d = q; i = k; } }); return { i, d }; }

  /** Shortest walk between two points; includes the first and last steps off the pavement. */
  route(x0: number, z0: number, x1: number, z1: number): { pts: WayPoint[]; len: number } {
    const N = this.nodes.length, dist = new Float32Array(N).fill(1e9), prev = new Int16Array(N).fill(-1), done = new Uint8Array(N), ends = new Float32Array(N).fill(1e9);
    const seed = (x: number, z: number, arr: Float32Array): Attach | null => { const p = this.nearNode(x, z), at = this.attach(x, z), da = Math.hypot(at.x - x, at.z - z); if (p.i >= nodes.length * 4 && p.d < da + 0.5) { arr[p.i] = p.d; return null; } arr[at.a] = at.da + da; arr[at.b] = at.db + da; return at; };
    const s = seed(x0, z0, dist), t = seed(x1, z1, ends); const direct = s && t && s.a === t.a && s.b === t.b;
    if (direct) return { pts: [{ x: s.x, z: s.z, cross: null }, { x: t.x, z: t.z, cross: null }, { x: x1, z: z1, cross: null }], len: Math.abs(s.da - t.da) };
    let end = -1, bestEnd = 1e9; const heap: [number, number][] = []; for (let i = 0; i < N; i++) if (dist[i] < 1e8) heap.push([dist[i], i]);
    while (heap.length) {
      let k = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[k][0]) k = i; const [d, u] = heap[k]; heap[k] = heap[heap.length - 1]; heap.pop(); if (done[u]) continue; done[u] = 1; if (d >= bestEnd) break;
      if (ends[u] < 1e8 && d + ends[u] < bestEnd) { bestEnd = d + ends[u]; end = u; }
      for (const l of this.nodes[u].links) { const c = d + l.len + (l.cross ? 7 : 0); if (c < dist[l.to]) { dist[l.to] = c; prev[l.to] = u; heap.push([c, l.to]); } }
    }
    const pts: WayPoint[] = []; if (end >= 0) { const chain: number[] = []; for (let u = end; u >= 0 && chain.length < 200; u = prev[u]) chain.push(u); chain.reverse(); if (s) pts.push({ x: s.x, z: s.z, cross: null }); chain.forEach((u, i) => pts.push({ x: this.nodes[u].x, z: this.nodes[u].z, cross: i ? this.nodes[chain[i - 1]].links.find((l) => l.to === u)?.cross ?? null : null })); if (t) pts.push({ x: t.x, z: t.z, cross: null }); }
    pts.push({ x: x1, z: z1, cross: null }); return { pts, len: bestEnd };
  }
}
export const footHeight = (x: number, z: number): number => 0.22 + surfaceHeight(x, z);
