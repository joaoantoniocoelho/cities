import { Builder } from '../render/builder';
import type { Zone } from './plan';

export type BuildingKind =
  | 'house' | 'townhouse' | 'apartment' | 'shop' | 'office' | 'tower' | 'factory' | 'warehouse' | 'hospital'
  | 'police' | 'fire' | 'cityhall' | 'school' | 'mall' | 'cinema' | 'power' | 'station' | 'kiosk' | 'church' | 'site';

export interface Building {
  id: number; kind: BuildingKind; name: string; zone: Zone; block: number;
  x: number; z: number; rot: number; w: number; d: number; h: number;
  door: { x: number; z: number };
  homes: number; jobs: number;
  /** People currently inside, for the inspector. */
  inside: number;
  open: boolean;
}

/** Somewhere a vehicle can rest: a driveway, a marked bay or a garage door. */
export interface ParkingSpot {
  id: number; x: number; z: number; heading: number;
  /** Vehicles vanish here (garages, depots). */
  hidden: boolean;
  building: number;
  use: 'home' | 'work' | 'public' | 'service' | 'cargo';
  taken: boolean;
  /** Optional way in from the road (lot entrances and aisles). */
  via?: [number, number][];
}

export type TreeKind = 'round' | 'tall' | 'pine' | 'blossom' | 'bush' | 'willow';
export interface TreeSpec { x: number; y: number; z: number; s: number; kind: TreeKind; hue: number }
export interface LampSpec { x: number; z: number; y: number; h: number; zone: number; power: number; r: number; g: number; b: number; reach: number }

/** Everything the generators produce, consumed by the renderer and the simulation. */
export class CityData {
  buildings: Building[] = [{} as Building]; // slot 0 is "no building"
  spots: ParkingSpot[] = [];
  trees: TreeSpec[] = [];
  lamps: LampSpec[] = [];
  chimneys: { x: number; y: number; z: number; building: number; size: number }[] = [];
  benches: { x: number; z: number; rot: number; taken: boolean }[] = [];
  playspots: { x: number; z: number; y: number }[] = [];
  /** One static builder per block keeps frustum culling useful. */
  builders = new Map<string, Builder>();
  /** Footpaths: drawn on the ground and walked by citizens. */
  paths: { pts: [number, number][]; join: boolean }[] = [];
  /** Places where people linger. */
  hangouts: { x: number; z: number; r: number; kind: 'lawn' | 'play' | 'plaza' | 'stage'; y: number }[] = [];
  keepClear: { x: number; z: number; r: number }[] = [];
  sites: { building: number[]; x: number; z: number; w: number; d: number; h: number[]; crane: { x: number; z: number } }[] = [];

  builder(key: string): Builder {
    let b = this.builders.get(key);
    if (!b) { b = new Builder(); this.builders.set(key, b); }
    return b;
  }
}
