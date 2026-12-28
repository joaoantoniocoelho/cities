import * as THREE from 'three';
import { G, blackTexture } from './materials';
import { Post } from './post';
import { Sky } from './sky';
import type { LightField } from './lightfield';

const SKY_FS = /* glsl */ `varying vec2 vUv; uniform vec3 uTop,uBot; uniform float uNight,uAspect,uTime,uFlash; uniform vec4 uShadow; uniform vec2 uAx;
  float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ vec2 p=(vUv-.5)*vec2(uAspect,1.); float r=length(p-vec2(-.12,.16)); vec3 c=mix(uTop,uBot,smoothstep(0.,1.15,r));
    float cl=vn(p*2.1+uTime*.006)*.6+vn(p*4.6-uTime*.01)*.4; c*=.95+cl*.1;
    vec2 g=p*46.; float s=h(floor(g)); vec2 o=fract(g)-vec2(h(floor(g)+3.),h(floor(g)+7.)); c+=vec3(.8,.88,1.)*step(.955,s)*smoothstep(.09,.0,length(o))*(.55+.45*sin(uTime*1.5+s*400.))*smoothstep(.6,1.,uNight);
    vec2 q=(p-uShadow.xy)/uShadow.zw; float sh=smoothstep(1.15,.25,length(q)); c*=1.-sh*.3*(1.-uNight*.4);
    gl_FragColor=vec4(c,1.); }`;

export interface Quality { pixelRatio: number; reflect: boolean; ao: boolean; dof: boolean; shadow: number }

/** Owns the renderer, the camera optics and the frame graph. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1100);
  readonly sky: Sky;
  readonly post: Post;
  lightField?: LightField;
  /** Excluded from the mirror pass. */
  readonly noReflect: THREE.Object3D[] = [];
  private mirror = new THREE.OrthographicCamera();
  private reflectRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private bg: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
  width = 1; height = 1;
  quality: Quality = { pixelRatio: Math.min(window.devicePixelRatio || 1, 1.6), reflect: true, ao: true, dof: true, shadow: 4096 };
  blur = 5.5;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.sky = new Sky(this.scene);
    this.post = new Post(this.renderer);
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: SKY_FS, depthWrite: false, depthTest: false,
      uniforms: { uTop: { value: this.sky.top }, uBot: { value: this.sky.bot }, uNight: G.uNight, uTime: G.uTime, uFlash: G.uFlash, uAspect: { value: 1 }, uShadow: { value: new THREE.Vector4(0, 0, 1, 1) }, uAx: { value: new THREE.Vector2() } },
    }));
    this.bg.renderOrder = -10; this.bg.frustumCulled = false;
    this.scene.add(this.bg);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    this.width = window.innerWidth; this.height = window.innerHeight;
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    const w = Math.max(2, Math.floor(this.width * this.quality.pixelRatio)), h = Math.max(2, Math.floor(this.height * this.quality.pixelRatio));
    this.post.resize(w, h);
    this.reflectRT.setSize(Math.ceil(w * 0.4), Math.ceil(h * 0.4));
  }
  setQuality(q: Partial<Quality>): void {
    Object.assign(this.quality, q);
    this.post.aoOn = this.quality.ao; this.post.dofOn = this.quality.dof;
    const s = this.sky.sun.shadow;
    if (s.mapSize.x !== this.quality.shadow) { s.mapSize.set(this.quality.shadow, this.quality.shadow); s.map?.dispose(); s.map = null; }
    this.resize();
  }

  render(target: THREE.Vector3, viewHeight: number, exposure: number): void {
    const r = this.renderer, cam = this.camera;
    r.info.reset();
    this.lightField?.render(r);

    const aspect = this.width / this.height, vw = viewHeight * aspect;
    this.sky.fit(target, Math.hypot(vw, viewHeight * 1.75) * 0.56 + 34);

    // backdrop blob shadow under the slab, in screen space
    const c = new THREE.Vector3(0, -34, 0).project(cam);
    this.bg.material.uniforms.uAspect.value = aspect;
    this.bg.material.uniforms.uShadow.value.set((c.x * aspect) / 2, c.y / 2, 250 / viewHeight, 175 / viewHeight);

    // mirror pass: one flipped render serves the river and every wet street
    G.uReflect.value = blackTexture; G.uReflOn.value = 0;
    if (this.quality.reflect) {
      const m = this.mirror;
      m.copy(cam, false);
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      m.position.set(cam.position.x, -cam.position.y, cam.position.z);
      m.up.set(up.x, -up.y, up.z);
      m.lookAt(m.position.x + f.x, m.position.y - f.y, m.position.z + f.z);
      m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      this.bg.visible = false; r.setClearColor(G.uSkyTint.value.clone().lerp(new THREE.Color(0.25, 0.55, 0.75), 0.45 * (1 - G.uNight.value)), 1);
      const vis = this.noReflect.map((o) => o.visible);
      this.noReflect.forEach((o) => { o.visible = false; });
      r.clippingPlanes = [this.clip];
      r.setRenderTarget(this.reflectRT); r.clear();
      r.render(this.scene, m);
      r.clippingPlanes = []; this.bg.visible = true;
      this.noReflect.forEach((o, i) => { o.visible = vis[i]; });
      r.shadowMap.autoUpdate = false; // the main pass reuses this frame's shadow map
      G.uReflMat.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
      G.uReflect.value = this.reflectRT.texture; G.uReflOn.value = 1;
    }
    r.setRenderTarget(this.post.scene); r.clear();
    r.render(this.scene, cam);
    r.shadowMap.autoUpdate = true;
    this.post.render(cam, { focus: cam.position.distanceTo(target), band: 46 + viewHeight * 0.72, time: G.uTime.value, night: G.uNight.value, blur: this.blur, exposure, bloom: 0.34 + G.uNight.value * 0.3 });
  }
}
