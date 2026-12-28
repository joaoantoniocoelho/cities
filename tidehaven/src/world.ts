import * as T from 'three'
export const XS = [-72, -48, -24, 0, 24, 48, 72],
  ZS = [-60, -36, -12, 12, 36, 60],
  BRIDGES = [-48, 0, 48]
export type Place = {
  name: string
  kind: string
  x: number
  z: number
  w: number
  d: number
  h: number
  district: string
  group?: T.Object3D
}
export type Point = { x: number; z: number }
export type Inspect = {
  name: string
  kind: string
  position: T.Vector3
  info: () => [string, string][]
  active?: () => boolean
}
export type BusStop = Point & { id: number; axis: 'x' | 'z'; dir: number }
export type State = {
  t: number
  dt: number
  day: number
  hour: number
  rain: number
  night: number
  outage: (p: Point) => boolean
  party: Point | null
  fire: Place | null
  crash: Point | null
}
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
// All ground y=0 asphalt, sidewalk top y=.14. Road half width 3, lane centers +/-1.42, RIGHT hand traffic (+x drives at z+1.42, +z at x-1.42).
// Crosswalk centers +/-4.1 from intersection, width 1.55. Walk on lines +/-4.1. No crosswalk on missing legs.
// Signal 'x' permits vehicle movement along x AND pedestrians walking parallel to x. 'all' means all red.
export type Signal = (x: number, z: number) => 'x' | 'z' | 'all'
