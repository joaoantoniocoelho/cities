import * as THREE from 'three';
import { clamp, smooth } from '../core/math';

/**
 * The master plan: road lines, river, neighbourhood blocks and the road graph.
 * Everything else (meshes, traffic, people) is derived from this file.
 */
export const XS = [-130, -88, -42, 2, 50, 92, 130] as const;
export const ZS = [-130, -90, -46, 0, 42, 86, 130] as const;
export const SLAB = 153;
export const RAIL = 144.5;
export const SIDEWALK = 3;
export const WATER_Y = -2.7;
export const PAD_Y = 0.2;

const AVENUE_X = new Set([3]);
const AVENUE_Z = new Set([2, 4]);
const STREET_HW = 4;
const AVENUE_HW = 7;

export const hwOfX = (i: number): number => (AVENUE_X.has(i) ? AVENUE_HW : STREET_HW);
export const hwOfZ = (j: number): number => (AVENUE_Z.has(j) ? AVENUE_HW : STREET_HW);

export type Zone =
  | 'industrial' | 'warehouse' | 'power' | 'river' | 'downtown' | 'civic' | 'hospital'
  | 'mall' | 'emergency' | 'suburbWarm' | 'suburbPastel' | 'oldtown' | 'townhouse'
  | 'park' | 'apartments' | 'school' | 'cottage' | 'mixed';

export interface Block {
  id: number;
  zone: Zone;
  name: string;
  c: number; r: number; cs: number; rs: number;
  /** Outer kerb rectangle (sidewalk included). */
  x0: number; z0: number; x1: number; z1: number;
}

const B = (zone: Zone, name: string, c: number, r: number, cs = 1, rs = 1): Omit<Block, 'id' | 'x0' | 'z0' | 'x1' | 'z1'> =>
  ({ zone, name, c, r, cs, rs });

export const blocks: Block[] = [
  B('industrial', 'Foundry Yards', 0, 0, 1, 2),
  B('river', 'North Reach', 1, 0, 1, 2),
  B('downtown', 'Glasshouse Row', 2, 0),
  B('downtown', 'Meridian', 3, 0),
  B('downtown', 'Crane Quarter', 4, 0),
  B('downtown', 'Lantern Point', 5, 0),
  B('downtown', 'Riverside Exchange', 2, 1),
  B('downtown', 'Central', 3, 1),
  B('mixed', 'Cinema Corner', 4, 1),
  B('hospital', 'Saint Clover', 5, 1),
  B('warehouse', 'The Depots', 0, 2),
  B('river', 'Heron Bend', 1, 2),
  B('river', 'Willow Bend', 2, 2),
  B('civic', 'City Hall Square', 3, 2),
  B('mall', 'Market Hall', 4, 2),
  B('emergency', 'Watch House', 5, 2),
  B('power', 'Switchyard', 0, 3),
  B('cottage', 'Fern Bank', 1, 3),
  B('river', 'Stepping Stones', 2, 3),
  B('river', 'Long Meadow', 3, 3, 2, 1),
  B('river', 'East Weir', 5, 3),
  B('suburbWarm', 'Terracotta Hill', 0, 4, 1, 2),
  B('suburbPastel', 'Sorbet Lane', 1, 4),
  B('oldtown', 'Old Town', 2, 4),
  B('park', 'Carousel Park', 3, 4, 2, 1),
  B('school', 'Maple School', 5, 4, 1, 2),
  B('suburbPastel', 'Little Harbour', 1, 5),
  B('townhouse', 'Brick Row', 2, 5),
  B('apartments', 'Sunday Terraces', 3, 5),
  B('apartments', 'Garden Court', 4, 5),
].map((b, id) => ({
  ...b, id,
  x0: XS[b.c] + hwOfX(b.c), x1: XS[b.c + b.cs] - hwOfX(b.c + b.cs),
  z0: ZS[b.r] + hwOfZ(b.r), z1: ZS[b.r + b.rs] - hwOfZ(b.r + b.rs),
}));

export const blockAt = (x: number, z: number): Block | undefined =>
  blocks.find((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
export const nearestBlock = (x: number, z: number): Block => {
  let best = blocks[0], bd = Infinity;
  for (const b of blocks) {
    const d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
    if (d < bd) { bd = d; best = b; }
  }
  return best;
};

/* ------------------------------------------------------------------ river */

const riverCurve = new THREE.CatmullRomCurve3(
  [[-64, -172], [-64, -150], [-65, -128], [-71, -108], [-59, -78], [-64, -50], [-62, -30], [-44, -23], [-27, -21], [-20, -8],
    [-20, 6], [-15, 19], [2, 21.5], [22, 16.5], [48, 25], [72, 17], [92, 21], [112, 22], [132, 21], [152, 21], [176, 21]]
    .map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5);
export const RIVER_N = 420;
export const riverPts = riverCurve.getSpacedPoints(RIVER_N);
export const riverLength = riverCurve.getLength();
export const riverHalf = (t: number): number => 8 + 1.3 * Math.sin(t * 23) - 0.9 * Math.sin(t * 51 + 1);

/** Distance to the river centreline, normalised position along it and local half width. */
export const riverAt = (x: number, z: number): { d: number; t: number; half: number } => {
  let best = Infinity, bi = 0;
  for (let i = 0; i <= RIVER_N; i++) {
    const p = riverPts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  const t = bi / RIVER_N;
  return { d: Math.sqrt(best), t, half: riverHalf(t) };
};

/** Natural ground height: flat city, carved river valley. */
export const terrainHeight = (x: number, z: number): number => {
  const { d, half } = riverAt(x, z);
  const base = -0.06;
  if (d > half + 6) return base;
  if (d > half) return base + (WATER_Y - base) * (1 - smooth(half - 0.5, half + 6, d));
  return WATER_Y - 2.6 * smooth(half, half * 0.35, d);
};

/* ------------------------------------------------------------- road graph */

export interface RoadNode {
  id: number; i: number; j: number; x: number; z: number;
  hx: number; hz: number;
  /** Edge per direction: 0 = +x, 1 = +z, 2 = −x, 3 = −z. */
  arms: (RoadEdge | null)[];
  degree: number;
  signal: boolean;
  phaseOffset: number;
  green: number[];
}
export interface RoadEdge {
  id: number; a: RoadNode; b: RoadNode; axis: 0 | 1;
  hw: number; lanes: number; len: number;
  hump: number;
  style: 'none' | 'stone' | 'steel' | 'cable';
}

export const DIRS: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const removedH = new Set(['0,1', '1,1', '5,5', '0,5']); // c,j
const removedV = new Set(['4,3', '4,4']); // i,r

export const nodes: RoadNode[] = [];
export const edges: RoadEdge[] = [];
const nodeAt = (i: number, j: number): RoadNode => nodes[j * XS.length + i];

for (let j = 0; j < ZS.length; j++) for (let i = 0; i < XS.length; i++) {
  nodes.push({
    id: nodes.length, i, j, x: XS[i], z: ZS[j], hx: hwOfX(i), hz: hwOfZ(j),
    arms: [null, null, null, null], degree: 0, signal: false, phaseOffset: 0, green: [9, 9],
  });
}
const link = (a: RoadNode, b: RoadNode, axis: 0 | 1): void => {
  const hw = axis === 0 ? a.hz : a.hx;
  const e: RoadEdge = {
    id: edges.length, a, b, axis, hw, lanes: hw > 5 ? 2 : 1,
    len: axis === 0 ? b.x - a.x : b.z - a.z, hump: 0, style: 'none',
  };
  let near = Infinity;
  for (let k = 0; k <= 30; k++) {
    const t = k / 30;
    const r = riverAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    near = Math.min(near, r.d - r.half);
  }
  if (near < -3) {
    e.hump = 2.2;
    e.style = e.lanes === 2 ? 'cable' : e.id % 3 === 0 ? 'steel' : 'stone';
  }
  edges.push(e);
  a.arms[axis === 0 ? 0 : 1] = e;
  b.arms[axis === 0 ? 2 : 3] = e;
};
for (let j = 0; j < ZS.length; j++) for (let i = 0; i < XS.length - 1; i++)
  if (!removedH.has(`${i},${j}`)) link(nodeAt(i, j), nodeAt(i + 1, j), 0);
for (let i = 0; i < XS.length; i++) for (let j = 0; j < ZS.length - 1; j++)
  if (!removedV.has(`${i},${j}`)) link(nodeAt(i, j), nodeAt(i, j + 1), 1);

for (const n of nodes) {
  n.degree = n.arms.filter(Boolean).length;
  const wide = n.hx > 5 || n.hz > 5;
  n.signal = n.degree === 4 || (n.degree === 3 && wide);
  n.phaseOffset = (n.i * 5.3 + n.j * 7.1) % 24;
  // green[0]: traffic along x, green[1]: along z. Wide roads need longer to cross on foot.
  n.green = [n.hz > 5 ? 11 : 9, n.hx > 5 ? 11 : 9];
}

/** Zebra crossings exist on every arm of a real junction, plus two mid-block ones. */
export const hasCrossing = (n: RoadNode, dir: number): boolean => {
  if (!n.arms[dir]) return false;
  if (n.degree >= 3) return true;
  const straight = (n.arms[0] && n.arms[2]) || (n.arms[1] && n.arms[3]);
  if (straight) return (n.i === 4 && n.j === 4 && dir === 0) || (n.i === 1 && n.j === 1 && dir === 1);
  return true; // ring-road corners
};

/** Height of a road (or its sidewalk) at fraction t along an edge. */
export const deckHeight = (e: RoadEdge, t: number): number => {
  if (!e.hump) return 0;
  const s = Math.min(t, 1 - t) * e.len;
  return e.hump * smooth(8.5, e.len * 0.5 - 1.5, s) * 1.0;
};
/** Height for any world point that sits on the road network or its sidewalks. */
export const surfaceHeight = (x: number, z: number): number => {
  for (const e of humpEdges) {
    if (e.axis === 0) {
      if (Math.abs(z - e.a.z) < e.hw + SIDEWALK + 0.4 && x > e.a.x && x < e.b.x) return deckHeight(e, (x - e.a.x) / e.len);
    } else if (Math.abs(x - e.a.x) < e.hw + SIDEWALK + 0.4 && z > e.a.z && z < e.b.z) return deckHeight(e, (z - e.a.z) / e.len);
  }
  return 0;
};
export const humpEdges = edges.filter((e) => e.hump > 0);

export const inCity = (x: number, z: number): boolean => Math.abs(x) < SLAB && Math.abs(z) < SLAB;
export const clampCity = (v: number): number => clamp(v, -SLAB, SLAB);
