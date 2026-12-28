import * as T from 'three'
import { random } from './world'

export const lighting = { night: { value: 0 }, rain: { value: 0 }, outage: { value: new T.Vector3(0, 0, 0) } }
type Batch = { geo: T.BufferGeometry; matrices: T.Matrix4[]; colors: T.Color[]; type: string }
const colorCache = new Map<string, T.Color>()
const obj = new T.Object3D()
function material(type: string) {
  const m = new T.MeshStandardMaterial({ roughness: 0.85 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lighting)
    shader.vertexShader =
      'varying vec3 origin, local, wp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n origin=instanceMatrix[3].xyz;local=position;wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 origin, local, wp; uniform float rain,night;uniform vec3 outage;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
    float seed=fract(sin(dot(floor(origin*10.),vec3(12.458,57.426,19.8)))*6743.12);
    float power=step(outage.z,distance(origin.xz,outage.xy));
    diffuseColor.rgb*=.78+.22*smoothstep(.14,2.8,wp.y)+.08*smoothstep(5.,26.,wp.y);
    ${
      type === 'lamp'
        ? `
     totalEmissiveRadiance+=power*smoothstep(.22,.65,night)*vec3(1.9,1.4,.68);
    `
        : type === 'window'
          ? `
     diffuseColor.rgb*=.74+(.2+seed*.32)*(.6+local.y);
     totalEmissiveRadiance+=vec3(.055,.13,.17)*smoothstep(1.,23.,wp.y)*(1.-night)*(.6+local.y);
     totalEmissiveRadiance+=power*smoothstep(seed,seed+.13,night*.67)*mix(vec3(.71,.25,.061),vec3(1.15,.89,.47),seed*1.38);
    `
          : `
     if(rain>.0&&wp.y<.16&&wp.y>.075){
       diffuseColor.rgb*=1.-rain*.33;
       float sheen=sin(wp.z*1.4+sin(wp.x*1.7))+cos(wp.x*.9+wp.z);
       totalEmissiveRadiance+=rain*vec3(.09,.14,.18)*smoothstep(.6,1.85,sheen)*(.8-.58*night);
     }
    `
    }`,
      )
  }
  m.customProgramCacheKey = () => (type === 'lamp' || type === 'window' ? type : 'plain')
  return m
}
export class Builder {
  batches = new Map<string, Batch>()
  rng = random(608)
  put(
    type: string,
    geo: () => T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    let batch = this.batches.get(type)
    if (!batch) this.batches.set(type, (batch = { geo: geo(), colors: [], matrices: [], type }))
    obj.position.set(x, y, z)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    obj.scale.set(w, h, d)
    obj.updateMatrix()
    if (!colorCache.has(c)) colorCache.set(c, new T.Color(c))
    batch.colors.push(colorCache.get(c)!)
    batch.matrices.push(obj.matrix.clone())
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, ry = 0, rx = 0, rz = 0) {
    this.put('box', () => new T.BoxGeometry(), x, y, z, w, h, d, c, ry, rx, rz)
  }
  window(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    this.put('window', () => new T.BoxGeometry(), x, y, z, w, h, d, c)
  }
  lamp(x: number, y: number, z: number, w: number, h: number, d: number) {
    this.put('lamp', () => new T.BoxGeometry(), x, y, z, w, h, d, '#fff6c4')
  }
  cyl(x: number, y: number, z: number, r1: number, r2: number, h: number, c: string, sides = 10, rx = 0, rz = 0) {
    const r = Math.max(r1, r2),
      a = r1 / r,
      b = r2 / r
    this.put(
      'cyl' + sides + '_' + a.toFixed(2) + '_' + b.toFixed(2),
      () => new T.CylinderGeometry(a, b, 1, sides),
      x,
      y,
      z,
      r,
      h,
      r,
      c,
      0,
      rx,
      rz,
    )
  }
  ball(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    this.put('ball', () => new T.IcosahedronGeometry(1, 0), x, y, z, w, h, d, c, this.rng() * 6)
  }
  tree(x: number, z: number, size = 1) {
    const r = this.rng,
      s = size * (0.8 + r() * 0.4)
    this.cyl(x, 1.15 * s, z, 0.125 * s, 0.21 * s, 2.25 * s, '#89563f', 6)
    const colors = ['#52b86b', '#86c641', '#42aa70', '#b4d941', '#219c72', '#66b847', '#9dcc39', '#ffb831']
    const c = colors[Math.floor(r() * colors.length)]
    if (r() < 0.2) {
      this.cyl(x, 2.3 * s, z, 0.04 * s, 1.25 * s, 2.7 * s, '#14876b', 8)
      this.cyl(x, 3.35 * s, z, 0.04 * s, 1 * s, 2.4 * s, '#2ba373', 8)
    } else {
      const a = r() * 1.15 + 1.32
      this.ball(x, (1.47 + a * 0.7) * s, z, 1.48 * s, a * s, 1.42 * s, c)
      if (r() > 0.47) this.ball(x + 0.68 * s, 2.19 * s, z + 0.37 * s, 1.04 * s, 1.2 * s, 1.03 * s, c)
    }
  }
  build(scene: T.Object3D) {
    const g = new T.Group()
    for (const { geo, colors, matrices, type } of this.batches.values()) {
      const m = new T.InstancedMesh(geo, material(type), matrices.length)
      matrices.forEach((v, i) => {
        m.setMatrixAt(i, v)
        m.setColorAt(i, colors[i])
      })
      m.receiveShadow = true
      m.castShadow = type !== 'window' && type !== 'lamp'
      g.add(m)
    }
    scene.add(g)
    this.batches.clear()
    return g
  }
}
