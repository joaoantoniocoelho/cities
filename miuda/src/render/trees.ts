import * as THREE from 'three';
import type { CityData, TreeKind } from '../city/data';
import { Rng } from '../core/math';
import { Builder } from './builder';
import { cityMaterial } from './materials';

const LEAF: Record<TreeKind, number[]> = {
  round: [0x7dbb5a, 0x92c95f, 0x6aad58, 0xa7cf62, 0xe0b04c, 0xe58b52], tall: [0x6fb05e, 0x87bf62, 0x5fa35c, 0x9ac765], pine: [0x4f9468, 0x5a9f6e, 0x458a66],
  blossom: [0xf9b4c8, 0xf79ab8, 0xfdd0da, 0xf8c0d8], bush: [0x74b25a, 0x8bc263, 0x68a658, 0xe88aa8], willow: [0xa9cc62, 0x9cc45c, 0xb7d46f],
};
/** Leaves are white in the mesh (tinted per instance); the trunk keeps its own colour via a dark tint. */
const model = (k: TreeKind, v: number): THREE.BufferGeometry => {
  const b = new Builder(), r = new Rng(k.length * 31 + v * 7 + 3), W = 0xffffff, T = 0x9a7a5c;
  if (k === 'round') { b.cyl(0, 0, 0, 0.32, 0.2, 2.2, 5, T); b.blob(0, 3.6, 0, 2, 1.8, 2, W, r, 1, 0.09); b.blob(r.range(-0.9, 0.9), 4.9, r.range(-0.6, 0.6), 1.35, 1.2, 1.35, W, r, 1, 0.09); b.blob(1.2 * (v ? 1 : -1), 3.1, 0.7, 1.1, 1, 1.1, W, r, 1, 0.09); }
  else if (k === 'blossom') { b.cyl(0, 0, 0, 0.3, 0.2, 2.1, 5, T); b.beam([0, 1.7, 0], [1, 3, 0.3], 0.2, T).beam([0, 1.7, 0], [-0.9, 3, -0.3], 0.2, T); b.blob(1.05, 3.6, 0.3, 1.35, 1.1, 1.35, W, r, 1, 0.12); b.blob(-0.95, 3.7, -0.4, 1.4, 1.15, 1.4, W, r, 1, 0.12); b.blob(0.05, 4.5, 0.1, 1.5, 1.15, 1.5, W, r, 1, 0.12); }
  else if (k === 'tall') { b.cyl(0, 0, 0, 0.28, 0.18, 1.8, 5, T); b.blob(0, 4.3, 0, 1.25, 2.9, 1.25, W, r, 1, 0.07); }
  else if (k === 'pine') { b.cyl(0, 0, 0, 0.3, 0.2, 1.4, 5, T); for (const [y, R, h] of [[1.1, 1.9, 2.4], [2.5, 1.5, 2.2], [3.9, 1.05, 2.1]]) b.cyl(0, y, 0, R, 0, h, 7, W, undefined, y + v); }
  else if (k === 'willow') { b.cyl(0, 0, 0, 0.42, 0.26, 2.6, 6, T); b.blob(0, 4.2, 0, 2.5, 1.5, 2.5, W, r, 1, 0.08); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; b.blob(Math.cos(a) * 2.1, 2.9, Math.sin(a) * 2.1, 0.62, 1.7, 0.62, W, r, 0, 0.1); } }
  else { b.blob(0, 0.5, 0, 0.9, 0.7, 0.9, W, r, 1, 0.14); if (v) b.blob(0.7, 0.4, 0.3, 0.6, 0.5, 0.6, W, r, 0, 0.1); }
  return b.build();
};

/** Instanced, wind-swayed vegetation split into quadrants for culling. */
export const buildTrees = (data: CityData): THREE.Group => {
  const g = new THREE.Group(), mat = cityMaterial({ kind: 'tree', roughness: 0.95 });
  const sets = new Map<string, { k: TreeKind; v: number; list: typeof data.trees }>();
  for (const t of data.trees) {
    const v = t.hue > 0.5 ? 1 : 0, key = `${t.kind}${v}${t.x > 0 ? 1 : 0}${t.z > 0 ? 1 : 0}`;
    if (!sets.has(key)) sets.set(key, { k: t.kind, v, list: [] });
    sets.get(key)!.list.push(t);
  }
  const models = new Map<string, THREE.BufferGeometry>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const { k, v, list } of sets.values()) {
    if (!models.has(k + v)) models.set(k + v, model(k, v));
    const im = new THREE.InstancedMesh(models.get(k + v)!, mat, list.length);
    list.forEach((t, i) => {
      const f = (t.hue * 97) % 1, pal = LEAF[k];
      let idx = Math.floor(f * pal.length); if (k === 'round' && idx > 3 && (t.hue * 531) % 1 > 0.35) idx -= 3; if (k === 'bush' && idx === 3 && (t.hue * 311) % 1 > 0.4) idx = 0;
      m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.hue * 40), new THREE.Vector3(t.s, t.s * (0.92 + f * 0.2), t.s));
      im.setMatrixAt(i, m); im.setColorAt(i, c.setHex(pal[idx]).multiplyScalar(0.94 + f * 0.12));
    });
    im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
  }
  return g;
};
