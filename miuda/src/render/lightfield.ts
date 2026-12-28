import * as THREE from 'three';
import type { LampSpec } from '../city/data';
import { G } from './materials';

const MAX = 1400;

/**
 * Night lighting without hundreds of real lights: every source is splatted into
 * a top-down texture that all city materials sample by world position.
 */
export class LightField {
  readonly target: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private cam: THREE.OrthographicCamera;
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a = new Float32Array(MAX * 4);
  private c = new Float32Array(MAX * 4);
  private n = 0;
  private aAttr: THREE.InstancedBufferAttribute;
  private cAttr: THREE.InstancedBufferAttribute;

  constructor(private lamps: LampSpec[], size = 1024) {
    const H = G.uLightHalf.value;
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-H, H, H, -H, 0, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aAttr = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage);
    this.cAttr = new THREE.InstancedBufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.aAttr); // x, z, reach, heading (or −10 for a round pool)
    g.setAttribute('iC', this.cAttr);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uH: { value: H } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 iA,iC; varying vec2 vP; varying vec3 vC; varying float vK; uniform float uH;
        void main(){ vC=iC.rgb; vK=step(-5.,iA.w); vec2 p=position.xy; vP=p; vec2 o;
          if(vK>.5){ vec2 f=vec2(sin(iA.w),cos(iA.w)), s=vec2(f.y,-f.x); o=f*(p.y*.5+.5)*iA.z+s*p.x*iA.z*.42; } else o=p*iA.z;
          gl_Position=vec4((iA.xy+o)/uH,0.,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vC; varying float vK;
        void main(){ float a;
          if(vK>.5){ float u=vP.y*.5+.5; float w=.16+u*.84; a=smoothstep(1.,0.,abs(vP.x)/w)*smoothstep(0.,.1,u)*pow(1.-u,1.3)*1.6; }
          else { float d=length(vP); a=pow(max(0.,1.-d),2.2); }
          gl_FragColor=vec4(vC*a,1.); }`,
    }));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    G.uLight.value = this.target.texture;
  }

  begin(): void { this.n = 0; }
  /** Round pool of light. */
  pool(x: number, z: number, reach: number, r: number, g: number, b: number): void { this.put(x, z, reach, -10, r, g, b); }
  /** Forward cone, e.g. headlights. */
  cone(x: number, z: number, reach: number, heading: number, r: number, g: number, b: number): void { this.put(x, z, reach, heading, r, g, b); }
  private put(x: number, z: number, reach: number, w: number, r: number, g: number, b: number): void {
    if (this.n >= MAX) return;
    const i = this.n++ * 4;
    this.a[i] = x; this.a[i + 1] = z; this.a[i + 2] = reach; this.a[i + 3] = w;
    this.c[i] = r; this.c[i + 1] = g; this.c[i + 2] = b;
  }
  addLamps(): void {
    const dusk = Math.min(1, Math.max(G.uNight.value, G.uGloom.value * 0.8));
    if (dusk < 0.2) return;
    for (const l of this.lamps) {
      const on = Math.min(1, Math.max(0, (dusk - 0.22 - l.power * 0.2) / 0.08)) * G.uPower.value[l.zone];
      if (on > 0) this.pool(l.x, l.z, l.reach, l.r * on * 1.35, l.g * on * 1.35, l.b * on * 1.35);
    }
  }
  render(r: THREE.WebGLRenderer): void {
    this.mesh.geometry.instanceCount = this.n;
    this.aAttr.clearUpdateRanges(); this.cAttr.clearUpdateRanges();
    this.aAttr.addUpdateRange(0, this.n * 4); this.cAttr.addUpdateRange(0, this.n * 4);
    this.aAttr.needsUpdate = true; this.cAttr.needsUpdate = true;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 1);
    r.clear(true, false, false);
    if (this.n) r.render(this.scene, this.cam);
  }
}
