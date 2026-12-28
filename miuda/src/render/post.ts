import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
const u = <T>(value: T): THREE.IUniform<T> => ({ value });

/** Miniature-photography pipeline: AO → depth-aware tilt-shift → bloom → grade. */
export class Post {
  scene!: THREE.WebGLRenderTarget;
  private ao!: THREE.WebGLRenderTarget; private ao2!: THREE.WebGLRenderTarget;
  private half!: THREE.WebGLRenderTarget; private dof!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private w = 0; private h = 0;
  aoOn = true; dofOn = true;

  private mAO = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tD; uniform vec2 uView,uPx; uniform float uRange,uRad;
    float dep(vec2 p){ return texture2D(tD,p).r*uRange; }
    vec3 pos(vec2 p){ vec2 r=vec2(textureSize(tD,0)); p=(floor(p*r)+.5)/r; return vec3((p-.5)*uView,-dep(p)); }
    void main(){ float d0=texture2D(tD,vUv).r; if(d0>.9999){ gl_FragColor=vec4(1.); return; }
      vec3 P=pos(vUv); vec2 e=uPx;
      vec3 r=pos(vUv+vec2(e.x,0.)),l=pos(vUv-vec2(e.x,0.)),t=pos(vUv+vec2(0.,e.y)),b=pos(vUv-vec2(0.,e.y));
      vec3 dx=abs(r.z-P.z)<abs(P.z-l.z)?r-P:P-l, dy=abs(t.z-P.z)<abs(P.z-b.z)?t-P:P-b;
      vec3 N=normalize(cross(dx,dy));
      float ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831;
      float o=0.; const int S=14;
      for(int i=0;i<S;i++){ float f=(float(i)+.5)/float(S); float a=float(i)*2.39996+ph; float R=uRad*f*f+uRad*.04;
        vec2 q=vUv+vec2(cos(a),sin(a))*R/uView; vec3 v=pos(q)-P; float L=length(v);
        o+=max(0.,dot(v,N)/(L+.001)-.13)*smoothstep(uRad*1.6,uRad*.3,L); }
      float ao=clamp(1.-o*2.1/float(S),0.,1.); gl_FragColor=vec4(ao,d0,0.,1.); }`,
    { tD: u<THREE.Texture | null>(null), uView: u(new THREE.Vector2()), uPx: u(new THREE.Vector2()), uRange: u(1), uRad: u(4) });
  private mBlur = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uDir; uniform float uRange;
    void main(){ vec2 c=texture2D(tA,vUv).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture2D(tA,vUv+uDir*float(i)).rg; float k=exp(-abs(q.g-c.g)*uRange*1.1)*(1.-abs(float(i))*.18); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`,
    { tA: u<THREE.Texture | null>(null), uDir: u(new THREE.Vector2()), uRange: u(1) });
  private mHalf = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tC,tD,tA; uniform vec2 uPx; uniform float uFocus,uBand,uRange,uAO,uMax; uniform vec3 uAOc;
    void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i%2==0?-.5:.5,i<2?-.5:.5)*uPx; c+=min(texture2D(tC,vUv+o).rgb,vec3(14.)); } c*=.25;
      if(uAO>.5) c*=mix(uAOc,vec3(1.),texture2D(tA,vUv).r);
      float d=texture2D(tD,vUv).r; float z=(d*uRange-uFocus)/uBand; float coc=clamp((abs(z)-.30)*1.15,0.,1.); if(d>.9999) coc=1.; gl_FragColor=vec4(c,coc*uMax); }`,
    { tC: u<THREE.Texture | null>(null), tD: u<THREE.Texture | null>(null), tA: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()), uFocus: u(0), uBand: u(100), uRange: u(1), uAO: u(1), uMax: u(1), uAOc: u(new THREE.Vector3(0.3, 0.27, 0.42)) });
  private mDof = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tH; uniform vec2 uPx; uniform float uR;
    void main(){ vec4 c=texture2D(tH,vUv); vec3 s=c.rgb; float w=1.; float ph=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*6.28; float mc=c.a;
      const int S=26; for(int i=0;i<S;i++){ float f=sqrt((float(i)+.5)/float(S)); float a=float(i)*2.39996+ph*.35; vec4 q=texture2D(tH,vUv+vec2(cos(a),sin(a))*f*uR*uPx);
        float k=smoothstep(f-.12,f+.04,max(q.a,min(q.a,c.a))); k*=1.+dot(q.rgb,vec3(.18)); s+=q.rgb*k; w+=k; mc+=q.a*.4; }
      gl_FragColor=vec4(s/w,clamp(max(c.a,mc/(1.+float(S)*.4)),0.,1.)); }`, { tH: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()), uR: u(8) });
  private mDown = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tH; uniform vec2 uPx; uniform float uFirst;
    vec3 g(vec2 o){ vec3 c=texture2D(tH,vUv+o*uPx).rgb; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,2.1,l); } return c; }
    void main(){ gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(1,1))+g(vec2(-1,1))+g(vec2(1,-1))+g(vec2(-1,-1)))/8.,1.); }`, { tH: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()), uFirst: u(0) });
  private mUp = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tH; uniform vec2 uPx; uniform float uK;
    void main(){ vec3 c=vec3(0.); c+=texture2D(tH,vUv+vec2(-2,0)*uPx).rgb+texture2D(tH,vUv+vec2(2,0)*uPx).rgb+texture2D(tH,vUv+vec2(0,2)*uPx).rgb+texture2D(tH,vUv+vec2(0,-2)*uPx).rgb;
      c+=2.*(texture2D(tH,vUv+vec2(1,1)*uPx).rgb+texture2D(tH,vUv+vec2(-1,1)*uPx).rgb+texture2D(tH,vUv+vec2(1,-1)*uPx).rgb+texture2D(tH,vUv+vec2(-1,-1)*uPx).rgb); gl_FragColor=vec4(c/12.*uK,1.); }`, { tH: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()), uK: u(1) });
  private mFinal = pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tC,tA,tF,tB; uniform float uAO,uDof,uBloom,uTime,uNight,uExp; uniform vec3 uAOc; uniform vec2 uRes;
    vec3 neutral(vec3 c){ const float S=.8-.04, D=.15; float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<S) return c; float d=1.-S; float n=1.-d*d/(p+d-S); c*=n/p; float g=1.-1./(D*(p-n)+1.); return mix(c,vec3(n),g); }
    void main(){ vec3 c=texture2D(tC,vUv).rgb; if(uAO>.5) c*=mix(uAOc,vec3(1.),texture2D(tA,vUv).r);
      if(uDof>.5){ vec2 e=1.7/uRes; vec4 f=(texture2D(tF,vUv+e)+texture2D(tF,vUv-e)+texture2D(tF,vUv+vec2(e.x,-e.y))+texture2D(tF,vUv+vec2(-e.x,e.y)))*.25; c=mix(c,f.rgb,smoothstep(.06,.34,f.a)); }
      c+=texture2D(tB,vUv).rgb*uBloom; c*=uExp;
      float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,mix(1.14,.93,uNight));
      c=mix(c,c*vec3(1.03,1.,.965),1.-uNight); c+=vec3(.004,.004,.014)*uNight;
      c=neutral(max(c,0.)); vec2 q=vUv-.5; q.x*=min(uRes.x/uRes.y,1.6)*.72; c*=1.-smoothstep(.42,1.02,length(q))*.34;
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
      float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)*.014; gl_FragColor=vec4(c,1.); }`,
    { tC: u<THREE.Texture | null>(null), tA: u<THREE.Texture | null>(null), tF: u<THREE.Texture | null>(null), tB: u<THREE.Texture | null>(null), uAO: u(1), uDof: u(1), uBloom: u(0.5), uTime: u(0), uNight: u(0), uExp: u(1), uAOc: this.mHalf.uniforms.uAOc, uRes: u(new THREE.Vector2()) });

  constructor(private r: THREE.WebGLRenderer) { this.quad.frustumCulled = false; }

  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const t of [this.scene, this.ao, this.ao2, this.half, this.dof, ...this.mips]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const F = THREE.HalfFloatType;
    this.scene = new THREE.WebGLRenderTarget(w, h, { type: F, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    this.ao = new THREE.WebGLRenderTarget(hw, hh, { type: F, depthBuffer: false });
    this.ao2 = this.ao.clone();
    this.half = new THREE.WebGLRenderTarget(hw, hh, { type: F, depthBuffer: false });
    this.dof = this.half.clone();
    this.mips = [];
    for (let i = 0, a = hw, b = hh; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: F, depthBuffer: false })); }
  }
  private draw(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.quad, this.cam);
  }

  render(cam: THREE.OrthographicCamera, o: { focus: number; band: number; time: number; night: number; blur: number; exposure: number; bloom: number }): void {
    const { w, h } = this, range = cam.far - cam.near, vw = (cam.right - cam.left) / cam.zoom, vh = (cam.top - cam.bottom) / cam.zoom;
    const D = this.scene.depthTexture, auto = this.r.autoClear; this.r.autoClear = false;
    if (this.aoOn) {
      const a = this.mAO.uniforms; a.tD.value = D; a.uView.value.set(vw, vh); a.uPx.value.set(1 / w, 1 / h); a.uRange.value = range; a.uRad.value = Math.min(4.5, 1.2 + vh * 0.016);
      this.draw(this.mAO, this.ao);
      const b = this.mBlur.uniforms; b.uRange.value = range; b.tA.value = this.ao.texture; b.uDir.value.set(2 / w, 0); this.draw(this.mBlur, this.ao2);
      b.tA.value = this.ao2.texture; b.uDir.value.set(0, 2 / h); this.draw(this.mBlur, this.ao);
    }
    const q = this.mHalf.uniforms; q.tC.value = this.scene.texture; q.tD.value = D; q.tA.value = this.ao.texture; q.uPx.value.set(1 / w, 1 / h); q.uFocus.value = o.focus - cam.near; q.uBand.value = o.band; q.uRange.value = range; q.uAO.value = this.aoOn ? 1 : 0; q.uMax.value = this.dofOn ? 1 : 0;
    this.draw(this.mHalf, this.half);
    if (this.dofOn) { const d = this.mDof.uniforms; d.tH.value = this.half.texture; d.uPx.value.set(2 / w, 2 / h); d.uR.value = (h / 1000) * o.blur; this.draw(this.mDof, this.dof); }
    let src = this.dofOn ? this.dof : this.half;
    this.mips.forEach((m, i) => { const d = this.mDown.uniforms; d.tH.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1; this.draw(this.mDown, m); src = m; });
    const up = this.mUp; up.blending = THREE.CustomBlending; up.blendSrc = THREE.OneFactor; up.blendDst = THREE.OneFactor; up.transparent = true;
    for (let i = this.mips.length - 1; i > 0; i--) { up.uniforms.tH.value = this.mips[i].texture; up.uniforms.uPx.value.set(0.5 / this.mips[i].width, 0.5 / this.mips[i].height); up.uniforms.uK.value = 0.85; this.draw(up, this.mips[i - 1]); }
    const f = this.mFinal.uniforms; f.tC.value = this.scene.texture; f.tA.value = this.ao.texture; f.tF.value = this.dof.texture; f.tB.value = this.mips[0].texture; f.uAO.value = this.aoOn ? 1 : 0; f.uDof.value = this.dofOn ? 1 : 0; f.uBloom.value = o.bloom; f.uTime.value = o.time; f.uNight.value = o.night; f.uExp.value = o.exposure; f.uRes.value.set(w, h);
    this.draw(this.mFinal, null);
    this.r.autoClear = auto;
  }
}
