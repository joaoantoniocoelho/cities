import * as T from 'three'
import { clamp, type State } from './world'
import { lighting } from './builder'
export const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
document.getElementById('view')!.append(renderer.domElement)
export const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 520)
export const focus = new T.Vector3(-5, 4, -10)
export const orbit = { angle: 0.57, elevation: 0.633, width: 139 }
const target = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1), samples: 4 })
const sun = new T.DirectionalLight(0xffe2b9, 2.05),
  sky = new T.HemisphereLight(0xfffaff, 0xe2bde3, 1.9)
scene.add(sky, sun)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -106, right: 106, top: 95, bottom: -95, near: 4, far: 400 })
sun.shadow.mapSize.set(4096, 4096)
sun.shadow.normalBias = 0.049
sun.shadow.bias = -0.00018
sun.shadow.radius = 3.7
renderer.shadowMap.autoUpdate = false
const sea = new T.Mesh(
  new T.PlaneGeometry(1200, 1200),
  new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, night: lighting.night, rain: { value: 0 } },
    vertexShader: `varying vec3 wp; void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader: `varying vec3 wp;uniform float time,night,rain;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 void main(){
 vec2 p=wp.xz;vec2 q=abs(p);
 float d=max(q.x-78.,max(q.y-66.,7.-q.y));
 float a=sin(p.x*.39+time*.7+sin(p.y*1.6))+sin(p.y*.45-time*.72)+sin(p.x*.57+p.y*.82);
 vec3 c=mix(vec3(.055,.55,.55),vec3(.014,.333,.53),smoothstep(0.,22.,d+a));
 c+=.012*a; if(q.y<7.)c*=.59+.41*smoothstep(4.3,6.,min(q.x,abs(q.x-48.)));
 c+=.27*(1.-smoothstep(.03,.29,abs(d-.42+a*.12)));
 vec2 w=p*vec2(.51,4.)+vec2(time*.41,sin(p.x*.4+time)*.47);
 float glint=hash(floor(w));
 c+=.55*step(.961,glint)*smoothstep(.1,.8,sin(glint*943.+time*2.+floor(w.y)))*step(.27,fract(w.y));
 c=mix(c,vec3(.16,.33,.47),rain*.6);
 c*=mix(vec3(1.),vec3(.035,.08,.18),night);
 if(q.y<7.&&q.x<78.){
   float beam=pow(.5+.5*sin(p.x*.81+sin(p.y*13.+time*1.4)*.6),6.);
   c+=night*beam*(q.y/7.)*vec3(.49,.22,.075);
 }
 gl_FragColor=vec4(c,1.);
 }`,
  }),
)
sea.rotation.x = -Math.PI / 2
sea.position.y = -2.04
scene.add(sea)
const post = new T.Scene(),
  ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
const uniforms = {
  night: lighting.night,
  tex: { value: target.texture },
  depth: { value: target.depthTexture },
  texel: { value: new T.Vector2() },
  scale: { value: 1 },
}
post.add(
  new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 v; uniform sampler2D tex,depth;uniform vec2 texel;uniform float scale,night;
 float depthAt(vec2 p){return texture2D(depth,p).x*519.;}
 void main(){
 float center=depthAt(v),ao=0.;vec3 glow=vec3(0.);
 vec3 c=texture2D(tex,v).rgb;
 float blur=smoothstep(.25,.56,abs(v.y-.48))*2.15;
 vec2 dir=vec2(.91,.4146);
 for(int i=0;i<6;i++){
   dir=mat2(.866,.5,-.5,.866)*dir;
   vec2 delta=dir*texel*clamp(scale*(.27+float(i)*.091),2.,17.);
   float a=center-depthAt(v+delta),b=center-depthAt(v-delta);
   ao+=clamp((a+b-.08)*1.7,0.,1.)*(1.-smoothstep(.8,3.,max(abs(a),abs(b))));
   if(night>.15){
     vec2 offset=dir*texel*(3.+float(i)*1.81);
     glow+=max(vec3(0.),texture2D(tex,v+offset).rgb-.3)+max(vec3(0.),texture2D(tex,v-offset).rgb-.3);
   }
   if(blur>.06)c+=texture2D(tex,v+dir*texel*blur).rgb+texture2D(tex,v-dir*texel*blur).rgb;
 }
 if(blur>.06)c/=13.;
 c*=1.-ao*.072;
 c+=glow*night*.031;
 c=mix(c,vec3(.67,.88,.92),smoothstep(232.,340.,center)*.16*(1.-night));
 c*=1.045-.22*dot(v-.5,v-.5);
 c=mix(vec3(dot(c,vec3(.24,.62,.14))),c,1.09);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  ),
)
export function resize() {
  const dpr = Math.min(2, devicePixelRatio, Math.sqrt(2650000 / (innerWidth * innerHeight)))
  renderer.setPixelRatio(dpr)
  renderer.setSize(innerWidth, innerHeight)
  const size = renderer.getDrawingBufferSize(new T.Vector2())
  target.setSize(size.x, size.y)
  uniforms.texel.value.set(1 / size.x, 1 / size.y)
}
resize()
window.addEventListener('resize', resize)
let lastHour = -1,
  shadow = -1
const cold = new T.Color('#889fff'),
  daylight = new T.Color('#fff9ff'),
  sunset = new T.Color('#ff9566')
export function draw(s: State, flash: number) {
  const { width, angle, elevation } = orbit,
    height = (width * innerHeight) / innerWidth
  camera.left = -width / 2
  camera.right = width / 2
  camera.top = height / 2
  camera.bottom = -height / 2
  camera.position.setFromSphericalCoords(225, Math.PI / 2 - elevation, angle).add(focus)
  camera.lookAt(focus)
  camera.updateProjectionMatrix()
  const a = ((s.hour - 6) / 12) * Math.PI,
    level = Math.sin(a),
    gold = 1 - clamp((level - 0.02) * 2.3)
  lighting.night.value = s.night
  lighting.rain.value = s.rain
  sea.material.uniforms.time.value = s.t
  sea.material.uniforms.rain.value = s.rain
  sky.color
    .copy(daylight)
    .lerp(sunset, gold * 0.38)
    .lerp(cold, s.night)
  sky.intensity = (1.54 - 0.34 * s.rain) * (1 - 0.68 * s.night) + flash
  sun.color.set('#fff1cf').lerp(sunset, gold).lerp(cold, s.night)
  sun.intensity = (2.43 - 1.97 * s.rain) * (1 - s.night * 0.85)
  if (Math.abs(s.t - shadow) > 0.12 || Math.abs(lastHour - s.hour) > 0.1 || shadow < 0 || Math.abs(s.dt) > 0.12) {
    sun.position.set(-135 * Math.cos(a), 55 + Math.max(0, level) * 106, 47)
    renderer.shadowMap.needsUpdate = true
    lastHour = s.hour
    shadow = s.t
  }
  uniforms.scale.value = target.width / width
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  renderer.render(post, ortho)
}
