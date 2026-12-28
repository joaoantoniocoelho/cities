import { nodes } from './plan';
import { lanesOf, type Lane } from '../sim/network';

/** Bus lines: [node column, node row, heading, stop name]. The stop sits on the kerb lane leaving that node. */
export const LINES: { name: string; color: number; stops: [number, number, number, string][] }[] = [
  { name: 'Line A', color: 0xf2b84b, stops: [[3, 3, 3, 'City Hall'], [3, 2, 3, 'Central'], [3, 1, 0, 'Meridian'], [4, 1, 1, 'The Bijou'], [4, 2, 1, 'Market Hall'], [4, 3, 0, 'Watch House'], [5, 4, 1, 'Maple School'], [5, 5, 2, 'Garden Court'], [3, 5, 1, 'Sunday Terraces'], [3, 6, 2, 'Central Station'], [2, 6, 3, 'Brick Row'], [2, 5, 0, 'Old Town']] },
  { name: 'Line B', color: 0x3d9b8f, stops: [[2, 4, 2, 'Fern Bank'], [1, 4, 3, 'Switchyard'], [1, 3, 3, 'The Depots'], [2, 2, 0, 'Riverside'], [3, 2, 0, 'The Needle'], [4, 2, 0, 'Saint Clover'], [5, 2, 1, 'Emergency Square'], [5, 4, 2, 'Carousel Park'], [4, 4, 2, 'Long Meadow'], [3, 4, 2, 'Church Lane']] },
];
export interface StopSite { name: string; line: number; i: number; lane: Lane; s: number; wx: number; wz: number; dx: number; dz: number; rx: number; rz: number; side: number; face: number }
export const stopSites: StopSite[] = LINES.flatMap((L, line) => L.stops.map(([i, j, d, name], k) => {
  const n = nodes[j * 7 + i], e = n.arms[d]; if (!e) throw new Error(`bus stop ${name} has no road`);
  const ls = lanesOf[e.id * 2 + (e.a === n ? 0 : 1)], lane = ls[ls.length - 1], s = lane.len * 0.56, rx = -lane.dz, rz = lane.dx, side = lane.edge.hw - lane.lat;
  return { name, line, i: k, lane, s, rx, rz, side, wx: lane.x + lane.dx * (s + 2) + rx * (side + 1.3), wz: lane.z + lane.dz * (s + 2) + rz * (side + 1.3), dx: lane.dx, dz: lane.dz, face: Math.atan2(-rx, -rz) };
}));
