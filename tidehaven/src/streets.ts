import * as T from 'three'
import { Builder, lighting } from './builder'
import { XS, ZS, BRIDGES, type BusStop, type Signal, random } from './world'
const white = '#fff8dd',
  asphalt = '#566377',
  curb = '#faeed4',
  steel = '#375064',
  road = '#646f80'
export function bench(b: Builder, x: number, z: number) {
  for (let i = -1; i <= 1; i++) b.box(x, 0.57, z + i * 0.23, 2, 0.12, 0.2, '#c57540')
  for (const i of [-1, 1]) {
    b.box(x + i * 0.77, 0.35, z, 0.12, 0.44, 0.52, steel)
    b.box(x + i * 0.77, 0.85, z - 0.35, 0.12, 0.65, 0.11, steel)
  }
  b.box(x, 1, z - 0.34, 2, 0.35, 0.1, '#dc9153')
}
export function streets(b: Builder, scene: T.Scene) {
  const r = random(18)
  const pools: number[][] = []
  const signalHeads: { x: number; z: number; axis: string; index: number }[] = []
  for (const sign of [-1, 1]) {
    b.box(0, -1.58, sign * 36.8, 156, 3.16, 59.6, '#b9a291')
    for (const x of [-60, -36, -12, 12, 36, 60])
      for (const z of [24, 48]) b.box(x, 0.07, sign * z, 18, 0.14, 18, '#e9dfcd')
    for (const j of [-1, 1]) b.box(j * 76.5, 0.07, sign * 36.65, 3, 0.14, 59.25, '#e9dfcd')
    b.box(0, 0.07, sign * 64.65, 150, 0.14, 3.3, '#e9dfcd')
    for (const x of [-72, -24, 24, 72]) b.box(x, 0.07, sign * 8, 6, 0.14, 2, '#e9dfcd')
    for (const x of [-60, -36, -12, 12, 36, 60]) b.box(x, 0.07, sign * 8, 18, 0.14, 2, '#e9dfcd')
    for (const z of [sign * 7.08, sign * 66.17]) {
      if (Math.abs(z) > 9) b.box(0, 0.21, z, 155.8, 0.23, 0.3, '#fff1d7')
      for (let x = -77; x <= 77; x += 2) {
        if (Math.abs(z) < 9 && BRIDGES.some((i) => Math.abs(x - i) < 4.9)) continue
        b.box(x, 0.56, z, 0.12, 0.9, 0.12, steel)
        if (Math.abs(z) > 9 || !BRIDGES.some((i) => Math.abs(x + 1 - i) < 5))
          b.box(x + 1, 0.92, z, 2, 0.09, 0.09, steel)
      }
    }
    for (let z = 9; z < 66; z += 3) {
      b.box(sign * 77.8, 0.39, z, 0.26, 0.52, 2.9, curb)
      b.box(sign * 77.8, 0.39, -z, 0.26, 0.52, 2.9, curb)
    }
    for (let x = -74; x < 76; x += 8) {
      b.tree(x, sign * 65.2, 0.74)
      if (!BRIDGES.some((i) => Math.abs(x - i) < 6) && Math.abs(x) % 24 > 6) b.tree(x, sign * 7.66, 0.56)
      if (!BRIDGES.some((i) => Math.abs(x - i) < 5)) b.box(x, -0.75, sign * 6.95, 0.34, 1.95, 0.5, '#dfc5a7')
    }
  }
  function lamp(x: number, z: number, axis: string, side: number) {
    b.cyl(x, 0.43, z, 0.14, 0.19, 0.63, steel, 7)
    b.cyl(x, 1.84, z, 0.068, 0.09, 3.4, steel, 7)
    const dx = axis === 'z' ? -side : 0,
      dz = axis === 'x' ? -side : 0
    b.box(x + dx * 0.55, 3.51, z + dz * 0.55, 0.15 + Math.abs(dx) * 1.15, 0.13, 0.15 + Math.abs(dz) * 1.15, steel)
    pools.push([x + dx, z + dz])
    b.lamp(x + dx, 3.39, z + dz, 0.38 + Math.abs(dx) * 0.4, 0.16, 0.38 + Math.abs(dz) * 0.4)
  }
  for (const x of XS)
    for (const z of ZS) {
      b.box(x, 0.054, z, 6, 0.096, 6, asphalt)
      const legs = [
        x !== 72,
        x !== -72,
        z !== 60 && (z !== -12 || BRIDGES.includes(x)),
        z !== -60 && (z !== 12 || BRIDGES.includes(x)),
      ]
      for (let k = 0; k < 4; k++) {
        const a = k < 2,
          side = k % 2 === 0 ? 1 : -1
        const box = (u: number, v: number, y: number, w: number, d: number, h: number, c: string) =>
          b.box(x + (a ? u * side : v), y, z + (a ? v : u * side), a ? w : d, h, a ? d : w, c)
        if (!legs[k]) {
          box(3.09, 0, 0.132, 0.2, 6, 0.065, curb)
          continue
        }
        if (side === 1) {
          const span = 24,
            mid = span / 2
          box(mid, 0, 0.026, span - 6, 6, 0.125, road)
          for (const i of [-1, 1]) {
            box(mid, i * 2.86, 0.095, span - 6, 0.085, 0.01, white)
            box(mid, i * 3.05, 0.132, span - 6, 0.15, 0.068, curb)
            if (a || z !== -12) {
              lamp(x + (a ? mid + i * 4 : i * 3.42), z + (a ? i * 3.42 : mid + i * 4), a ? 'x' : 'z', i)
              const X = x + (a ? mid - i * 5 : i * 3.51),
                Z = z + (a ? i * 3.51 : mid - i * 5)
              if ((a ? Math.abs(Z) > 8 : Math.abs(X) < 77) && r() > 0.12) b.tree(X, Z, 0.56 + r() * 0.18)
            }
          }
          for (let i = 6; i < span - 5; i += 2.5) box(i, 0, 0.102, 1.38, 0.105, 0.02, '#fff2bd')
        }
        for (let i = -3; i <= 3; i++) box(4.06, i * 0.77, 0.107, 1.48, 0.41, 0.015, white)
        box(5.25, (a ? -1 : 1) * side * 1.44, 0.104, 0.16, 2.68, 0.02, white)
        const px = x + (a ? 3.36 : 3.36) * side,
          pz = z + (a ? -3.36 : 3.36) * side
        b.cyl(px, 1.36, pz, 0.064, 0.086, 2.5, steel, 7)
        b.box(px, 2.6, pz, a ? 0.26 : 0.48, 1.12, a ? 0.48 : 0.26, '#223846')
        signalHeads.push({ x, z, axis: a ? 'x' : 'z', index: signalHeads.length })
        for (const j of [0, 1])
          bulbs.push([px + (a ? 0.15 : 0) * side, 2.87 - j * 0.54, pz + (a ? 0 : 0.15) * side])
      }
    }
  for (const x of BRIDGES) {
    b.box(x, -0.18, 0, 9.7, 0.32, 14.5, '#d9bd9d')
    const center = x === 0,
      c = center ? '#ee4933' : '#3b8794',
      accent = center ? '#ff7b49' : '#64b2b2'
    for (const side of [-1, 1]) {
      const u = x + side * 4.65
      b.box(x + side * 3.96, 0.015, 0, 1.9, 0.25, 14.25, curb)
      b.box(u, -0.14, 0, 0.45, 0.52, 14.4, c)
      b.box(u, 0.78, 0, 0.15, 0.15, 14.35, accent)
      for (let j = -9; j <= 9; j++) b.box(u, 0.45, j * 0.75, 0.09, 0.79, 0.09, c)
      if (center) {
        for (const j of [-1, 1]) {
          b.box(u, 2.55, j * 4.6, 0.51, 6, 0.55, c)
          b.box(u, 5.63, j * 4.6, 0.66, 0.21, 0.67, accent)
          b.lamp(u, 5.87, j * 4.6, 0.28, 0.36, 0.28)
          b.box(u, 3.13, j * 5.97, 0.16, 5.05, 0.16, accent, 0, -j * 0.54)
        }
      }
      const curve = (j: number) => (center ? 2.36 + 2.64 * (j / 4.6) ** 2 : 1.05 + 1.44 * (1 - (j / 7) ** 2))
      for (let j = center ? -4.5 : -7; j < (center ? 4.5 : 7); j += 0.5) {
        const h = curve(j),
          g = curve(j + 0.5)
        b.box(u, (h + g) / 2, j + 0.25, 0.25, 0.21, Math.hypot(0.5, g - h) + 0.04, c, 0, -Math.atan2(g - h, 0.5))
        if (j % 1 === 0) b.lamp(u, h + 0.12, j, 0.19, 0.19, 0.19)
        b.box(u, h / 2, j, 0.105, h, 0.105, accent)
      }
    }
  }
  const glow = new T.InstancedMesh(
    new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: lighting,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 p;varying vec2 center;
  void main(){p=uv-.5;center=instanceMatrix[3].xz;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float night; uniform vec3 outage;varying vec2 p,center;
  void main(){float intensity=pow(max(0.,1.-2.*length(p)),2.)*smoothstep(.22,.8,night)*step(outage.z,distance(center,outage.xy));
  gl_FragColor=vec4(.88,.54,.16,.5*intensity);}`,
    }),
    pools.length,
  )
  pools.forEach(([x, z], i) => glow.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.169, z)))
  scene.add(glow)
  const lights = new T.InstancedMesh(new T.SphereGeometry(0.14, 6, 4), new T.MeshBasicMaterial(), bulbs.length)
  bulbs.forEach(([x, y, z], i) => lights.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, z)))
  scene.add(lights)
  const colors = ['#ff3328', '#531f1c', '#1dfa94', '#194539'].map((c) => new T.Color(c))
  return (signal: Signal) => {
    for (const { x, z, axis, index } of signalHeads) {
      const { x: cx, y: cz, z: r } = lighting.outage.value
      if (Math.hypot(cx - x, cz - z) < r) {
        lights.setColorAt(index * 2, colors[1])
        lights.setColorAt(index * 2 + 1, colors[3])
        continue
      }
      const go = signal(x, z) === axis
      lights.setColorAt(index * 2, colors[go ? 1 : 0])
      lights.setColorAt(index * 2 + 1, colors[go ? 2 : 3])
    }
    lights.instanceColor!.needsUpdate = true
  }
}
const bulbs: number[][] = []
export function busStops(b: Builder, stops: BusStop[]) {
  for (const { x, z, axis, dir } of stops) {
    const a = axis === 'x'
    const box = (u: number, v: number, y: number, w: number, d: number, h: number, c: string) =>
      b.box(x + (a ? u : -v) * dir, y, z + (a ? v : u) * dir, a ? w : d, h, a ? d : w, c)
    box(0, 0, 2.32, 4.6, 1.83, 0.21, '#169fab')
    box(0, 0.72, 1.22, 4.2, 0.11, 2, '#77bdc7')
    box(0, 0.24, 0.62, 3.8, 0.56, 0.19, '#e89a4d')
    for (const j of [-2, 2]) box(j, 0.53, 1.24, 0.12, 0.15, 2.15, steel)
    box(2.64, -0.4, 1.45, 0.12, 0.12, 2.7, steel)
    box(2.64, -0.4, 2.61, 0.66, 0.22, 0.71, '#2a75d1')
    box(2.64, -0.52, 2.64, 0.38, 0.03, 0.28, white)
    box(-1, 0.61, 1.51, 0.95, 0.15, 1.1, '#fff1cc')
    box(-1, 0.52, 1.51, 0.75, 0.02, 0.86, '#fb6a46')
  }
}
