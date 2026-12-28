import * as THREE from 'three';
import type { Builder } from '../render/builder';
import { cityDepthMaterial, cityMaterial } from '../render/materials';
import { buildTrees } from '../render/trees';
import { planCity, type CityPlan } from './blocks';
import { buildRoads } from './roads';
import { buildSlab, buildTerrain, buildWater } from './terrain';

/** Turns the plan into meshes. All static geometry shares one material. */
export class City {
  readonly group = new THREE.Group();
  readonly plan: CityPlan;
  readonly water: THREE.Group;
  readonly slab: THREE.Mesh;
  triangles = 0;

  constructor(scene: THREE.Scene) {
    this.plan = planCity();
    const mat = cityMaterial({ kind: 'city' }), depth = cityDepthMaterial();
    const add = (b: Builder, cast = true): THREE.Mesh => {
      this.triangles += b.triangles;
      const m = new THREE.Mesh(b.build(), mat);
      m.castShadow = cast; m.receiveShadow = true; m.customDepthMaterial = depth;
      this.group.add(m);
      return m;
    };
    add(buildRoads()); add(buildTerrain(), false); this.slab = add(buildSlab(), false);
    for (const b of this.plan.data.builders.values()) if (!b.empty) add(b);
    this.plan.data.builders.clear();
    this.water = buildWater();
    this.group.add(buildTrees(this.plan.data), this.water);
    scene.add(this.group);
  }
}
