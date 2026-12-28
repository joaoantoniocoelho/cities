import { CROSS_OFF, crossOf, STOP_OFF } from '../city/roads';
import { deckHeight, DIRS, edges, hasCrossing, nodes, type RoadEdge, type RoadNode } from '../city/plan';
import type { ParkingSpot } from '../city/data';
import type { Vehicle } from './traffic';

export interface Lane {
  id: number; edge: RoadEdge; fwd: boolean; k: number; ed: number;
  x: number; z: number; dx: number; dz: number; len: number;
  /** Distance from node a to the lane start, for deck height. */
  off: number; lat: number;
  cars: Vehicle[]; inbound: number;
  out: Connector[];
}
export interface Connector {
  id: number; node: RoadNode; from: Lane; to: Lane; turn: -1 | 0 | 1; dirIn: number; dirOut: number;
  pts: Float32Array; len: number; cars: Vehicle[]; conflicts: Connector[];
}
export interface Crossing { node: RoadNode; dir: number; x: number; z: number; walkers: Walker[]; waiting: number; busy: number; time: number }
export interface Walker { x: number; z: number; h: number }

export const PTS = 12;
/** Directed edge → its lanes, inner lane first. */
export const lanesOf: Lane[][] = [];
export const lanes: Lane[] = [];
export const connectors: Connector[] = [];
export const connAt: Connector[][] = nodes.map(() => []);
export const crossings: (Crossing | null)[][] = nodes.map((n) => [0, 1, 2, 3].map((d) => hasCrossing(n, d)
  ? { node: n, dir: d, x: n.x + DIRS[d][0] * (n.hx + CROSS_OFF), z: n.z + DIRS[d][1] * (n.hz + CROSS_OFF), walkers: [], waiting: 0, busy: 0, time: ((d % 2 ? n.hx : n.hz) * 2 + 1.5) / 2.3 } : null));

export const headNode = (ed: number): RoadNode => (ed % 2 ? edges[ed >> 1].a : edges[ed >> 1].b);
export const tailNode = (ed: number): RoadNode => (ed % 2 ? edges[ed >> 1].b : edges[ed >> 1].a);
export const dirOf = (ed: number): number => edges[ed >> 1].axis + (ed % 2 ? 2 : 0);

for (const e of edges) for (const back of [0, 1]) {
  const ed = e.id * 2 + back, d = DIRS[e.axis + back * 2], tail = back ? e.b : e.a;
  const c0 = crossOf(e, !!back) + STOP_OFF, c1 = crossOf(e, !back) + STOP_OFF, list: Lane[] = [];
  for (let k = 0; k < e.lanes; k++) {
    const lat = e.lanes === 1 ? 2 : k === 0 ? 1.8 : 5.05;
    list.push({ id: lanes.length + k, edge: e, fwd: !back, k, ed, x: tail.x + d[0] * c0 - d[1] * lat, z: tail.z + d[1] * c0 + d[0] * lat, dx: d[0], dz: d[1], len: e.len - c0 - c1, off: c0, lat, cars: [], inbound: 0, out: [] });
  }
  lanes.push(...list); lanesOf[ed] = list;
}
/** Is somebody on this crossing about to be in the way of a car using this lane? */
export const pedBlocks = (x: Crossing | null, l: Lane): boolean => {
  if (!x) return false; const ux = -l.dz, uz = l.dx;
  for (const w of x.walkers) { const q = (w.x - l.x) * ux + (w.z - l.z) * uz, to = Math.sin(w.h) * ux + Math.cos(w.h) * uz; if (Math.abs(q) < 2.2 || (q * to < 0 && Math.abs(q) < 5)) return true; } return false;
};
export const laneHeight = (l: Lane, s: number): number => (l.edge.hump ? deckHeight(l.edge, (l.fwd ? l.off + s : l.edge.len - l.off - s) / l.edge.len) : 0);

for (const n of nodes) {
  for (let din = 0; din < 4; din++) { // travelling towards the node along arm (din+2)%4
    const inE = n.arms[(din + 2) % 4]; if (!inE) continue;
    const inEd = inE.id * 2 + (inE.b === n ? 0 : 1);
    for (let dout = 0; dout < 4; dout++) {
      const outE = n.arms[dout]; if (!outE || dout === (din + 2) % 4) continue;
      const outEd = outE.id * 2 + (outE.a === n ? 0 : 1), rel = (dout - din + 4) % 4, turn = rel === 0 ? 0 : rel === 1 ? 1 : -1;
      for (const a of lanesOf[inEd]) for (const b of lanesOf[outEd]) {
        const x0 = a.x + a.dx * a.len, z0 = a.z + a.dz * a.len, D = Math.hypot(b.x - x0, b.z - z0), h = turn === 0 ? D / 3 : D * 0.42, pts = new Float32Array((PTS + 1) * 3);
        let len = 0;
        for (let i = 0; i <= PTS; i++) {
          const t = i / PTS, m = 1 - t, q0 = m * m * m, q1 = 3 * m * m * t, q2 = 3 * m * t * t, q3 = t * t * t;
          pts[i * 3] = q0 * x0 + q1 * (x0 + a.dx * h) + q2 * (b.x - b.dx * h) + q3 * b.x; pts[i * 3 + 1] = q0 * z0 + q1 * (z0 + a.dz * h) + q2 * (b.z - b.dz * h) + q3 * b.z;
          if (i) len += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2]); pts[i * 3 + 2] = len;
        }
        const c: Connector = { id: connectors.length, node: n, from: a, to: b, turn: turn as -1 | 0 | 1, dirIn: din, dirOut: dout, pts, len, cars: [], conflicts: [] };
        connectors.push(c); a.out.push(c); connAt[n.id].push(c);
      }
    }
  }
  const cs = connAt[n.id];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i], b = cs[j]; if (a.from === b.from) continue;
    let hit = a.to === b.to;
    for (let p = 0; p <= PTS && !hit; p++) for (let q = 0; q <= PTS; q++) if (Math.hypot(a.pts[p * 3] - b.pts[q * 3], a.pts[p * 3 + 1] - b.pts[q * 3 + 1]) < 2.35) { hit = true; break; }
    if (hit) { a.conflicts.push(b); b.conflicts.push(a); }
  }
}

/** Position and heading at arc length s of a sampled curve. */
export const sample = (pts: Float32Array, n: number, s: number, out: { x: number; z: number; h: number }): void => {
  let i = 0; while (i < n - 1 && pts[(i + 1) * 3 + 2] < s) i++;
  const a = i * 3, b = a + 3, l = pts[b + 2] - pts[a + 2] || 1, t = Math.max(0, Math.min(1, (s - pts[a + 2]) / l));
  out.x = pts[a] + (pts[b] - pts[a]) * t; out.z = pts[a + 1] + (pts[b + 1] - pts[a + 1]) * t;
  const h0 = Math.atan2(pts[b] - pts[a], pts[b + 1] - pts[a + 1]); let h1 = h0;
  if (i < n - 1) h1 = Math.atan2(pts[b + 3] - pts[b], pts[b + 4] - pts[b + 1]);
  let d = h1 - h0; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; out.h = h0 + d * t * 0.5 + (i > 0 ? 0 : 0);
};

/* ------------------------------------------------------------- signals */
export const YELLOW = 2, ALL_RED = 1.6;
export type Light = 'g' | 'y' | 'r' | 'off';
export const signal = (n: RoadNode, axis: number, t: number): { c: Light; left: number } => {
  const [g0, g1] = n.green, cyc = g0 + g1 + 2 * (YELLOW + ALL_RED); let p = (t + n.phaseOffset) % cyc;
  if (axis === 1) p = (p - g0 - YELLOW - ALL_RED + cyc) % cyc;
  const g = axis === 0 ? g0 : g1;
  if (p < g) return { c: 'g', left: g - p };
  if (p < g + YELLOW) return { c: 'y', left: g + YELLOW - p };
  return { c: 'r', left: cyc - p };
};

/* ------------------------------------------------------------- routing */
/** Extra seconds per directed edge: jams, crashes, closures. */
export const penalty = new Float32Array(edges.length * 2);
const nextOf: { ed: number; turn: number }[][] = [];
for (let ed = 0; ed < edges.length * 2; ed++) {
  const n = headNode(ed), din = dirOf(ed), list: { ed: number; turn: number }[] = [];
  for (let d = 0; d < 4; d++) { const e = n.arms[d]; if (!e || d === (din + 2) % 4) continue; const rel = (d - din + 4) % 4; list.push({ ed: e.id * 2 + (e.a === n ? 0 : 1), turn: rel === 0 ? 0 : rel === 1 ? 1 : -1 }); }
  nextOf.push(list);
}
export const neighbours = (ed: number): { ed: number; turn: number }[] => nextOf[ed];
/** Dijkstra over directed edges. Returns the list of edges, start included. */
export const findRoute = (from: number, to: number, allowSame = true): number[] | null => {
  if (from === to && allowSame) return [from];
  const N = edges.length * 2, dist = new Float32Array(N).fill(1e9), prev = new Int16Array(N).fill(-1), done = new Uint8Array(N);
  for (const q of nextOf[from]) { const c = cost(q.ed, q.turn); if (c < dist[q.ed]) { dist[q.ed] = c; prev[q.ed] = from; } }
  for (;;) {
    let u = -1, best = 1e9; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0) return null; done[u] = 1;
    if (u === to) break;
    for (const q of nextOf[u]) { const c = dist[u] + cost(q.ed, q.turn); if (c < dist[q.ed]) { dist[q.ed] = c; prev[q.ed] = u; } }
  }
  const out = [to]; let u = prev[to]; while (u !== from && out.length < 80) { out.push(u); u = prev[u]; } out.push(from); return out.reverse();
};
const cost = (ed: number, turn: number): number => { const e = edges[ed >> 1]; return e.len / (e.lanes === 2 ? 12 : 9) + (turn < 0 ? 4 : turn > 0 ? 2 : 1) + penalty[ed] + Math.random() * 1.2; };

/** Where a parking spot meets the road, and the curve that leads into it. */
export interface Access { lane: Lane; s: number; pts: Float32Array; n: number; len: number }
const cache = new Map<number, Access | null>();
export const accessOf = (sp: ParkingSpot): Access | null => {
  const hit = cache.get(sp.id); if (hit !== undefined) return hit;
  const first = sp.via?.[0] ?? [sp.x, sp.z]; let ox: number, oz: number;
  if (sp.via && sp.via.length > 1) { ox = sp.via[0][0] - sp.via[1][0]; oz = sp.via[0][1] - sp.via[1][1]; } else { ox = -Math.sin(sp.heading); oz = -Math.cos(sp.heading); }
  const ax = Math.abs(ox) > Math.abs(oz) ? 1 : 0, sg = Math.sign(ax ? ox : oz); let best: RoadEdge | null = null, bd = 60;
  for (const e of edges) {
    if (e.axis !== ax) continue; const p = ax ? first[1] - e.a.z : first[0] - e.a.x; if (p < 2 || p > e.len - 2) continue;
    const d = ((ax ? e.a.x - first[0] : e.a.z - first[1]) * sg); if (d > 0 && d < bd) { bd = d; best = e; }
  }
  let res: Access | null = null;
  if (best) {
    // The plot must be on the driver's right: +z of an eastbound lane, −x of a southbound one.
    const fwd = ax === 0 ? first[1] > best.a.z : first[0] < best.a.x, ls = lanesOf[best.id * 2 + (fwd ? 0 : 1)], lane = ls[ls.length - 1];
    const along = (first[0] - lane.x) * lane.dx + (first[1] - lane.z) * lane.dz, s = Math.max(1.5, Math.min(lane.len - 3.5, along - 5.6));
    const ctl: [number, number][] = [[lane.x + lane.dx * s, lane.z + lane.dz * s]], fx = Math.sin(sp.heading), fz = Math.cos(sp.heading);
    const bez = (p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], k: number, out: [number, number][]): void => { for (let i = 1; i <= k; i++) { const t = i / k, m = 1 - t; out.push([m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0], m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]]); } };
    let p: [number, number] = ctl[0], hx = lane.dx, hz = lane.dz; const pts: [number, number][] = [p], stops: [number, number, number, number][] = [];
    if (sp.via) for (let i = 0; i < sp.via.length; i++) { const v = sp.via[i], nx = i + 1 < sp.via.length ? sp.via[i + 1] : ([sp.x - fx * 2, v[1]] as [number, number]), l = Math.hypot(nx[0] - v[0], nx[1] - v[1]) || 1; stops.push([v[0], v[1], i + 1 < sp.via.length ? (nx[0] - v[0]) / l : -ox / (Math.abs(ox) + Math.abs(oz)) * 0, i + 1 < sp.via.length ? (nx[1] - v[1]) / l : 0]); }
    if (sp.via) { // through the entrance, along the aisle, into the bay
      const [ex, ez] = sp.via[0], [, az] = sp.via[1], dir = Math.sign(sp.x - ex) || 1, d = Math.hypot(ex - p[0], ez - p[1]); bez(p, [p[0] + hx * d * 0.45, p[1] + hz * d * 0.45], [ex, ez + 3], [ex, ez], 8, pts);
      const lead = Math.abs(sp.x - ex) > 3.5 ? sp.x - dir * 2.6 : ex; if (lead !== ex) { bez([ex, ez], [ex, az + 1.2], [ex + dir * 0.6, az], [ex + dir * 2.4, az], 5, pts); pts.push([lead, az]); bez([lead, az], [lead + dir * 2, az], [sp.x, az + fz * 0.6], [sp.x, sp.z], 6, pts); } else bez([ex, ez], [ex, az + 1], [sp.x, az + 1], [sp.x, sp.z], 7, pts);
    } else { const d = Math.hypot(sp.x - p[0], sp.z - p[1]) * 0.45; bez(p, [p[0] + hx * d, p[1] + hz * d], [sp.x - fx * d, sp.z - fz * d], [sp.x, sp.z], 12, pts); }
    void stops; const f = new Float32Array(pts.length * 3); let len = 0; pts.forEach(([x, z], i) => { if (i) len += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]); f[i * 3] = x; f[i * 3 + 1] = z; f[i * 3 + 2] = len; });
    res = { lane, s, pts: f, n: pts.length - 1, len };
  }
  cache.set(sp.id, res); return res;
};
