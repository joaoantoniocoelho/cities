import * as THREE from 'three';

/**
 * Every lit surface in the city shares these uniforms. Weather, time of day,
 * the night light-field and reflections are applied in one place, so rain wets
 * the streets, the cars and the roofs with the same code.
 */
export const BUILDING_SLOTS = 1024;
export const ZONES = 40;

export const buildingState = new Float32Array(BUILDING_SLOTS * 4);
for (let i = 0; i < BUILDING_SLOTS; i++) {
  buildingState[i * 4] = 1000; // height clamp: buildings grow by raising it
  buildingState[i * 4 + 1] = 0; // scorch
  buildingState[i * 4 + 2] = 0; // selection glow
  buildingState[i * 4 + 3] = 1; // occupancy (0 = dark windows)
}
export const buildingStateTexture = new THREE.DataTexture(
  buildingState, BUILDING_SLOTS, 1, THREE.RGBAFormat, THREE.FloatType,
);
buildingStateTexture.needsUpdate = true;

export const setBuilding = (id: number, channel: 0 | 1 | 2 | 3, v: number): void => {
  const i = id * 4 + channel;
  if (buildingState[i] !== v) {
    buildingState[i] = v;
    buildingStateTexture.needsUpdate = true;
  }
};

const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
black.needsUpdate = true;
export const blackTexture = black;

export const G = {
  uTime: { value: 0 },
  uHour: { value: 9 },
  uNight: { value: 0 },
  uGloom: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uSnow: { value: 0 },
  uWind: { value: 0.4 },
  uCloud: { value: 0.3 },
  uCloudOff: { value: new THREE.Vector2() },
  uSkyTint: { value: new THREE.Color(0.7, 0.85, 1) },
  uFlash: { value: 0 },
  uPower: { value: new Float32Array(ZONES).fill(1) },
  uBState: { value: buildingStateTexture as THREE.Texture },
  uLight: { value: black as THREE.Texture },
  uLightHalf: { value: 170 },
  uReflect: { value: black as THREE.Texture },
  uReflMat: { value: new THREE.Matrix4() },
  uReflOn: { value: 0 },
};

const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vnoise(p)*.55+vnoise(p*2.13+7.)*.3+vnoise(p*4.7+3.)*.15; }
`;
export const NOISE_GLSL = NOISE;

const UNIFORMS = /* glsl */ `
uniform float uTime,uHour,uNight,uGloom,uWet,uRain,uSnow,uWind,uCloud,uFlash,uLightHalf,uReflOn;
uniform vec2 uCloudOff; uniform vec3 uSkyTint; uniform float uPower[${ZONES}];
uniform sampler2D uBState; uniform sampler2D uLight; uniform sampler2D uReflect; uniform mat4 uReflMat;
`;

type Kind = 'city' | 'vehicle' | 'person' | 'tree' | 'puff' | 'plain';

const VERT_PARS: Record<Kind, string> = {
  city: /* glsl */ `attribute vec4 aFx; flat varying vec4 vFx; flat varying float vLit; flat varying vec4 vBS;
    float hs(float n){ return fract(sin(n*91.345)*47453.5453); }
    /** How brightly window \`seed\` burns at hour h. */
    float windowLight(float type,float seed,float h){
      float a=hs(seed*17.3+1.), b=hs(seed*39.1+4.), c=hs(seed*71.7+9.);
      float late = h<5. ? h+24. : h;
      float on=0.;
      if(type<1.5){ // homes: cosy evenings, a short morning, the odd insomniac
        on = step(17.2+a*2.6,late)*step(late,21.2+b*4.2);
        on = max(on, step(5.4+a*1.4,h)*step(h,7.2+c*1.2)*step(.35,b));
        on = max(on, step(.965,c)*step(17.,late));
        on *= step(.18,hs(seed*5.+floor(late*.9+a*3.)));
      } else if(type<2.5){
        on = step(6.6+a*1.8,h)*step(h,17.6+b*b*5.5);
        on = max(on, step(.93,c));
      } else on = step(7.+a,h)*step(h,21.+b*2.4);
      return on;
    }`,
  vehicle: /* glsl */ `attribute float aPart; attribute vec4 iState; flat varying float vPart; varying vec4 vState;`,
  person: /* glsl */ `attribute float aPart; attribute vec2 aLimb; attribute vec4 iAnim; attribute vec3 iShirt; attribute vec3 iPants; attribute vec3 iSkin; attribute vec3 iHair;`,
  tree: '',
  puff: /* glsl */ `attribute float iGlow; flat varying float vGlow;`,
  plain: '',
};

const VERT_COLOR: Record<Kind, string> = {
  city: '', plain: '', tree: '',
  vehicle: /* glsl */ `vPart=aPart; vState=iState;
    vColor.rgb = color; if(aPart<.5) vColor.rgb*=instanceColor.rgb;`,
  person: /* glsl */ `vColor.rgb = aPart<.5?iSkin: aPart<1.5?iShirt: aPart<2.5?iPants: aPart<3.5?iHair: color;`,
  puff: /* glsl */ `vGlow=iGlow;`,
};

const VERT_POS: Record<Kind, string> = {
  city: /* glsl */ `
    vFx=aFx; vBS=texelFetch(uBState,ivec2(int(aFx.z+.5),0),0);
    if(aFx.z>.5){ float g=vBS.r; if(transformed.y>g) transformed.y=g+(transformed.y-g)*.0015; }
    vLit=0.;
    { float t=aFx.x; float pw=uPower[int(aFx.w+.5)];
      float dusk=clamp(max(uNight,uGloom*.8),0.,1.);
      if(t>.5&&t<3.5) vLit=windowLight(t,aFx.y,uHour)*pw*vBS.a*(.12+dusk);
      else if(t>3.5&&t<4.5) vLit=pw*vBS.a*(.15+dusk*1.15)*(aFx.y>.92?step(.25,fract(uTime*(.5+aFx.y)))*.9+.1:1.);
      else if(t>4.5&&t<5.5) vLit=pw*smoothstep(.22+aFx.y*.2,.3+aFx.y*.2,dusk);
      else if(t>5.5&&t<6.5) vLit=pow(max(0.,sin(uTime*2.6+aFx.y*6.28)),6.)*(.25+dusk);
      else if(t>7.5&&t<8.5) vLit=pw*vBS.a*(.12+dusk)*step(.12,hs(aFx.y*7.7));
      else if(t>11.5&&t<12.5) vLit=pw*vBS.a*(.45+dusk*.7);
      else if(t>14.5) vLit=pw*(.1+dusk*1.2)*(.65+.35*sin(uTime*3.+aFx.y*40.));
    }`,
  vehicle: '',
  person: /* glsl */ `
    { float ph=iAnim.x, amp=iAnim.y, pose=iAnim.z;
      float sw=sin(ph)*aLimb.x*amp*.85;
      if(pose>1.5&&pose<2.5&&abs(aLimb.x)>.4&&aPart<1.5&&aLimb.y>1.1) sw=-2.6+sin(ph*1.7+aLimb.x)*.45; // cheer
      if(pose>2.5&&aLimb.y<1.1&&abs(aLimb.x)>.1) sw=-1.45; // sit
      vec3 q=transformed-vec3(0.,aLimb.y,0.);
      if(aLimb.x!=0.){ float c=cos(sw),s=sin(sw); q=vec3(q.x,q.y*c+q.z*s,-q.y*s+q.z*c); }
      transformed=q+vec3(0.,aLimb.y,0.);
      transformed.y+=abs(sin(ph))*.09*amp;
      if(pose>1.5&&pose<2.5) transformed.y+=abs(sin(ph))*.32;
      if(pose>2.5) transformed.y-=.38;
    }`,
  tree: /* glsl */ `
    { vec4 wp0=instanceMatrix*vec4(transformed,1.); float k=max(transformed.y-1.,0.);
      float w=sin(uTime*1.3+wp0.x*.21+wp0.z*.17)+.5*sin(uTime*2.7+wp0.x*.5);
      transformed.x+=w*k*.014*(.5+uWind*2.2); transformed.z+=cos(uTime*1.1+wp0.z*.3)*k*.01*(.5+uWind*2.); }`,
  puff: '',
  plain: '',
};

const FRAG_PARS: Record<Kind, string> = {
  city: `flat varying vec4 vFx; flat varying float vLit; flat varying vec4 vBS;`,
  vehicle: `flat varying float vPart; varying vec4 vState;`,
  person: '', tree: '', plain: '',
  puff: `flat varying float vGlow;`,
};

/** Runs right after vertex colour is applied. */
const FRAG_COLOR: Record<Kind, string> = {
  city: /* glsl */ `
    float ft=vFx.x;
    if(ft>8.5&&ft<9.5){ float n=fbm(vWPos.xz*.16); float m=vnoise(vWPos.xz*1.7);
      diffuseColor.rgb*=.86+.26*n+.08*m; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.16,1.06,.72),smoothstep(.52,.72,n)*.5); }
    if(ft>9.5&&ft<11.5) diffuseColor.rgb*=.94+.12*vnoise(vWPos.xz*.7);
    if(ft>13.5&&ft<14.5){ float s=vnoise(vec2((vWPos.x+vWPos.z)*.5,vWPos.y*1.6)); diffuseColor.rgb*=.86+.24*s; }
    bool isGlass=(ft>.5&&ft<3.5)||(ft>6.5&&ft<8.5);
    if(isGlass){ // painted sky reflection: broad diagonal sheen across the facade
      float sheen=smoothstep(.35,.85,vnoise(vec2((vWPos.x-vWPos.z)*.07+uCloudOff.x*.02,vWPos.y*.05+(vWPos.x-vWPos.z)*.03)));
      float grad=clamp(vWPos.y*.012,0.,.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,uSkyTint,(.16+.4*sheen+grad*.5)*(1.-uNight*.75)); }
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.024,.022)*(.6+vnoise(vWPos.xz*2.+vWPos.y)*.8),clamp(vBS.g*(.55+vnoise(vec2(vWPos.x+vWPos.z,vWPos.y)*.5)*.8),0.,.93));
  `,
  vehicle: '', person: '', tree: '', plain: '', puff: '',
};

const FRAG_EMIT: Record<Kind, string> = {
  city: /* glsl */ `
    if(vLit>.001){
      float t=vFx.x, s=vFx.y; vec3 e=vec3(0.);
      if(t<1.5) e=(fract(s*13.7)>.86? vec3(.35,.55,1.)*(.55+.35*vnoise(vec2(uTime*3.,s*90.))) : mix(vec3(1.,.55,.2),vec3(1.,.74,.42),fract(s*7.3)))*1.15;
      else if(t<2.5) e=mix(vec3(1.,.83,.58),vec3(.72,.88,1.),step(.62,fract(s*5.1)))*(.7+.5*fract(s*3.3));
      else if(t<3.5) e=vec3(1.,.77,.46)*1.35;
      else if(t<4.5) e=vColor.rgb*2.6;
      else if(t<5.5) e=vec3(1.,.72,.38)*5.;
      else if(t<6.5) e=vec3(1.,.08,.05)*6.;
      else if(t<8.5) e=mix(vec3(.62,.8,.92),vec3(1.,.9,.72),step(.3,fract(s*9.1)))*.8;
      else if(t<12.5){ float bar=vWPos.y*.5+(vWPos.x-vWPos.z)*.35;
        vec3 a=.5+.5*cos(uTime*.55+s*6.+bar*.45+vec3(0.,2.1,4.2)); float cell=step(.42,vnoise(vec2((vWPos.x-vWPos.z)*.55+uTime*.8,vWPos.y*.6+s*9.)));
        e=mix(a*a,vec3(1.,.95,.9),cell*.35)*1.7; }
      else e=vColor.rgb*3.;
      totalEmissiveRadiance+=e*vLit*(1.-vBS.g);
      if(t<8.5&&t!=5.) diffuseColor.rgb*=1.-min(vLit,.8)*.8;
    }
    if(vBS.b>.001) totalEmissiveRadiance+=(diffuseColor.rgb+.04)*vBS.b*(.38+.14*sin(uTime*4.));
  `,
  vehicle: /* glsl */ `
    { float p=vPart; float bl=step(.5,fract(uTime*1.5)); float s1=step(.5,fract(uTime*2.4)); float s2=1.-s1;
      float dusk=max(uNight,uGloom*.7);
      if(p>1.5&&p<2.5) totalEmissiveRadiance+=vec3(1.,.9,.7)*vState.x*(.4+4.*dusk);
      else if(p>2.5&&p<3.5) totalEmissiveRadiance+=vec3(1.,.04,.02)*(vState.x*dusk*.9+max(vState.y,0.)*2.6);
      else if(p>3.5&&p<4.5) totalEmissiveRadiance+=vec3(1.,.42,.03)*3.2*bl*step(.5,abs(vState.z))*step(vState.z,-.5)+vec3(1.,.42,.03)*3.2*bl*step(1.5,vState.z);
      else if(p>4.5&&p<5.5) totalEmissiveRadiance+=vec3(1.,.42,.03)*3.2*bl*step(.5,vState.z);
      else if(p>5.5&&p<6.5) totalEmissiveRadiance+=vec3(1.,.05,.03)*7.*s1*vState.w;
      else if(p>6.5&&p<7.5) totalEmissiveRadiance+=vec3(.08,.25,1.)*8.*s2*vState.w;
      else if(p>7.5&&p<8.5) totalEmissiveRadiance+=vec3(1.,.8,.5)*.95*dusk*vState.x;
      else if(p>8.5) totalEmissiveRadiance+=vColor.rgb*vState.x*(.2+2.*dusk);
      if(vState.y<-.5) totalEmissiveRadiance+=diffuseColor.rgb*(.35+.15*sin(uTime*5.));
    }`,
  person: '', tree: '', plain: '',
  puff: `totalEmissiveRadiance+=vColor.rgb*vGlow;`,
};

export interface CityMaterialOptions extends THREE.MeshStandardMaterialParameters {
  kind?: Kind;
  /** Snow settles on it. */
  snow?: boolean;
}

export const cityMaterial = ({ kind = 'plain', snow = true, ...params }: CityMaterialOptions = {}): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...params });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS}\nvarying vec3 vWPos; varying vec3 vWN;\n${VERT_PARS[kind]}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${VERT_COLOR[kind]}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_POS[kind]}`)
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        { vec4 w=vec4(transformed,1.); vec3 wn=objectNormal;
          #ifdef USE_INSTANCING
            w=instanceMatrix*w; wn=mat3(instanceMatrix)*wn;
          #endif
          vWPos=(modelMatrix*w).xyz; vWN=normalize(mat3(modelMatrix)*wn); }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS}\nvarying vec3 vWPos; varying vec3 vWN;\n${NOISE}\n${FRAG_PARS[kind]}
        float gWetMask=0., gPuddle=0.;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 gN=normalize(vWN); float gUp=smoothstep(.5,.92,gN.y);
        ${FRAG_COLOR[kind]}
        bool gSoil=${kind === 'city' ? '(vFx.x>13.5&&vFx.x<14.5)' : 'false'};
        bool gRoad=${kind === 'city' ? '(vFx.x>9.5&&vFx.x<11.5)' : 'false'};
        if(!gSoil){
          gWetMask=uWet*mix(.3,1.,gUp);
          if(gRoad) gPuddle=smoothstep(.5,.66,fbm(vWPos.xz*.11+3.))*smoothstep(.25,.9,uWet);
          diffuseColor.rgb*=mix(1.,gRoad?.5:.72,gWetMask);
          ${snow ? /* glsl */ `if(uSnow>.001){ float sn=fbm(vWPos.xz*.33+vWPos.y*.1);
            float cover=gUp*smoothstep(1.02-uSnow*1.05,1.2-uSnow*.95,sn+.28);
            ${kind === 'city' ? 'if(vFx.x>9.5&&vFx.x<10.5) cover*=.42*smoothstep(.35,.7,sn);' : ''}
            ${kind === 'vehicle' ? 'cover*=.55;' : ''}
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.97),clamp(cover,0.,.96)); }` : ''}
        }`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
        ${kind === 'city' ? 'if(isGlass) roughnessFactor=.16; if(vFx.x>8.5&&vFx.x<9.5) roughnessFactor=.95;' : ''}
        roughnessFactor=mix(roughnessFactor,.28,gWetMask*.8); roughnessFactor=mix(roughnessFactor,.08,gPuddle);`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        ${FRAG_EMIT[kind]}
        if(!gSoil){ // night light-field: lamps, headlights, sirens and fires painted from above
          vec2 luv=(vWPos.xz+gN.xz*1.3)/(uLightHalf*2.)+.5;
          vec3 L=texture2D(uLight,luv).rgb*exp(-max(vWPos.y-2.2,0.)*.15);
          totalEmissiveRadiance+=diffuseColor.rgb*L*(gN.y<-.4?.3:1.);
        }`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        { float c=fbm(vWPos.xz*.012+uCloudOff); float sh=smoothstep(.62-uCloud*.32,.8-uCloud*.25,c);
          float k=1.-sh*.62*smoothstep(.02,.3,uCloud);
          reflectedLight.directDiffuse*=k; reflectedLight.directSpecular*=k;
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.75,.85,1.)*uFlash*(gUp*.6+.4); }`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        ${kind === 'city' ? /* glsl */ `if(gRoad&&uReflOn>.5&&uWet>.02&&gUp>.5){
          vec4 rp=uReflMat*vec4(vWPos,1.); vec2 ruv=rp.xy/rp.w*.5+.5;
          vec2 rip=vec2(vnoise(vWPos.xz*3.+uTime*2.5),vnoise(vWPos.zx*3.-uTime*2.1))-.5;
          ruv+=rip*(.0015+.004*uRain)*(gPuddle*.8+.5);
          vec3 r=texture2D(uReflect,ruv).rgb;
          if(gPuddle<.98){ r=mix((r*2.+texture2D(uReflect,ruv+vec2(0.,.006)).rgb+texture2D(uReflect,ruv-vec2(0.,.006)).rgb+texture2D(uReflect,ruv+vec2(.002,.012)).rgb)/5.,r,gPuddle); }
          outgoingLight=mix(outgoingLight,r,uWet*(.2+.42*gPuddle)); }` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `city-${kind}-${snow}`;
  return m;
};

/** Depth material that honours the building height clamp, so shadows grow too. */
export const cityDepthMaterial = (): THREE.MeshDepthMaterial => {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uBState = G.uBState;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aFx; uniform sampler2D uBState;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        if(aFx.z>.5){ float g=texelFetch(uBState,ivec2(int(aFx.z+.5),0),0).r; if(transformed.y>g) transformed.y=g; }`);
  };
  m.customProgramCacheKey = () => 'city-depth';
  return m;
};
