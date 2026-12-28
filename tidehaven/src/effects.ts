import * as T from 'three'
import { Builder } from './builder'
import { random, clamp, type State, type Inspect } from './world'
import { festival } from './city'
const white = '#fff9e2'
function balloon(scene: T.Scene) {
  const b = new Builder()
  b.box(0, 0.35, 0, 1.68, 1.22, 1.68, '#be6630')
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      b.box(0.76 * i, 2.1, 0.76 * j, 0.068, 2.8, 0.068, '#735139')
      b.ball(i * 0.86, 0.48, j * 0.83, 0.26, 0.45, 0.27, '#f4be6a')
    }
  b.box(0.3, 1.32, 0.32, 0.51, 0.83, 0.51, '#1bbacd')
  b.ball(0.3, 1.93, 0.32, 0.36, 0.38, 0.36, '#ffb777')
  b.cyl(0, 3.4, 0, 1.38, 1.07, 0.57, '#eb4b2f')
  const group = b.build(scene)
  const shape = [
    [1.33, 3.68],
    [2.65, 5.5],
    [3.61, 7.4],
    [3.94, 9.2],
    [3.5, 10.8],
    [2.43, 12.1],
    [1.1, 12.76],
    [0, 12.92],
  ]
  const geometry = new T.LatheGeometry(
    shape.map(([x, y]) => new T.Vector2(x, y)),
    16,
  ).toNonIndexed()
  const colors = [],
    points = geometry.attributes.position
  for (let i = 0; i < points.count; i++) {
    const band = Math.floor(i / 42)
    const c = new T.Color(band % 2 === 0 ? '#ff492e' : white)
    colors.push(c.r, c.g, c.b)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const shell = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
  )
  shell.castShadow = true
  group.add(shell)
  return group
}
function launch(scene: T.Scene, i: number) {
  const b = new Builder(),
    color = ['#ff532f', '#ffb400', '#197eb6', '#00a699'][i % 4]
  b.box(0, 0.19, 0, 4.54, 0.56, 1.78, color)
  b.box(0, 0.58, 0, 4.66, 0.25, 1.85, white)
  b.box(-0.3, 1, 0, 2.45, 0.66, 1.39, '#284e67')
  for (const k of [-1, 1]) b.box(k * 0.79 - 0.3, 1, 0, 0.11, 0.72, 1.46, white)
  b.box(-0.3, 1.43, 0, 2.68, 0.22, 1.56, white)
  b.box(-0.3, 1.61, 0, 1.12, 0.18, 1.27, color)
  b.box(1.5, 0.74, 0, 0.67, 0.18, 1.26, '#d59254')
  for (const k of [-1, 1])
    for (let j = 0; j < 6; j++)
      b.box(-2 - j * 0.65, 0.042, k * (0.86 + j * 0.23), 0.83, 0.051, 0.21, '#b9ffff', k * 0.36)
  const group = b.build(scene)
  if (i % 2) group.rotation.y = Math.PI
  return group
}
export function effects(scene: T.Scene) {
  const rand = random(99),
    air = balloon(scene),
    boats = Array.from({ length: 8 }, (_, i) => launch(scene, i))
  const inspect: Inspect[] = [
    {
      name: 'Sunrise Express',
      kind: 'Balloon',
      position: new T.Vector3(),
      info: () => [
        ['Flight', 'Scenic tour'],
        ['Passengers', '1'],
      ],
    },
  ]
  boats.forEach((g, i) =>
    inspect.push({
      name: 'Water taxi · 0' + (i + 1),
      kind: 'Boat',
      position: g.position,
      info: () => [
        ['Route', i % 2 ? 'Westbound' : 'Eastbound'],
        ['Service', i < 4 ? 'River shuttle' : 'Coastal line'],
      ],
    }),
  )
  const flock = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ color: 0xfff9dc }), 40)
  const smoke = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshLambertMaterial({ color: 0xfff8ea, opacity: 0.47, transparent: true, depthWrite: false }),
    40,
  )
  const cloud = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ color: 0xfff6ec, opacity: 0.68, transparent: true, depthWrite: false }),
    55,
  )
  const wisps = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ color: 0xfffaff, opacity: 0.125, transparent: true, depthWrite: false }),
    16,
  )
  const rain = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0xd4eeff, opacity: 0.54, transparent: true, depthWrite: false }),
    10500,
  )
  const flame = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), 85)
  const water = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.96),
    new T.MeshBasicMaterial({ color: 0x83e8ff }),
    57,
  )
  const sparks = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), 600)
  const palette = ['#ff6a45', '#ffde67', '#50efff', '#ff5cb8', '#fcf8ca'].map((c) => new T.Color(c))
  const ash = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshLambertMaterial({ color: 0x383645, opacity: 0.79, transparent: true, depthWrite: false }),
    32,
  )
  for (const m of [flock, smoke, cloud, wisps, rain, flame, ash, water, sparks]) {
    scene.add(m)
    m.frustumCulled = false
  }
  const obj = new T.Object3D()
  const drops = Array.from({ length: 10500 }, () => [rand() * 200 - 100, rand() * 55, rand() * 168 - 84])
  function put(m: T.InstancedMesh, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.z = roll
    obj.updateMatrix()
    m.setMatrixAt(m.count++, obj.matrix)
  }
  const bunting = new Builder()
  for (const k of [-1, 1]) {
    for (const j of [-1, 1]) bunting.cyl(festival.x + j * 5, 2.54, festival.z + k * 2, 0.075, 0.09, 4.85, '#e7694b')
    for (let j = -7; j <= 7; j++) {
      const x = festival.x + j * 0.66,
        y = 4.35 + j * j * 0.014,
        z = festival.z + k * 2
      bunting.box(x, y, z, 0.73, 0.062, 0.072, '#42546b', 0, 0, j * 0.045)
      bunting.cyl(
        x,
        y - 0.28,
        z,
        0.36,
        0.01,
        0.53,
        ['#ffae32', '#eb4338', '#36b2d2', '#fbf1db'][Math.abs(j) % 4],
        4,
      )
      bunting.lamp(x, y, z, 0.13, 0.19, 0.19)
    }
  }
  const party = bunting.build(scene)
  const ember = ['#ff2f0c', '#ff8c14', '#ffda33'].map((c) => new T.Color(c))
  const crashMarker = new Builder()
  for (const k of [-1, 1]) {
    crashMarker.cyl(k * 1.4, 0.57, 0, 0.07, 0.29, 0.93, '#ff6526', 6)
    crashMarker.cyl(k * 1.4, 0.57, 0, 0.15, 0.2, 0.19, white, 6)
  }
  const cones = crashMarker.build(scene)
  return {
    inspect,
    update(s: State, help: T.Vector3 | null) {
      const { t } = s
      party.visible = !!s.party
      cones.visible = !!s.crash
      if (s.crash) cones.position.set(s.crash.x, 0, s.crash.z)
      air.position.set(-41 + 28 * Math.sin(t * 0.014), 20 + Math.sin(t * 0.33) * 1.23, 27 + 9 * Math.sin(t * 0.021))
      air.rotation.z = Math.sin(t * 0.63) * 0.033
      inspect[0].position.copy(air.position)
      inspect[0].position.y += 8
      boats.forEach((g, i) => {
        g.position.set(
          (((i * 67 + 76 + t * (3.6 + (i % 2))) % 260) - 130) * (i % 2 ? -1 : 1),
          -2.03 + Math.sin(i + t * 2) * 0.065,
          i < 4 ? (i % 2 ? -2.42 : 2.42) : i % 2 ? -74 : 74,
        )
        g.rotation.z = Math.sin(i + t * 2) * 0.023
      })
      for (const m of [flock, smoke, cloud, wisps, rain, flame, ash, water, sparks]) m.count = 0
      for (let i = 0; i < 20; i++) {
        const step = i % 5,
          phase = Math.floor(i / 5) * 1.52 + t * 0.055
        const x = 59 * Math.cos(phase) - step * 1.52,
          z = 39 * Math.sin(phase * 1.49) + step * 1.31
        for (const k of [-1, 1])
          put(
            flock,
            x + k * 0.37,
            20 + (i % 3) + 5 * Math.sin(phase),
            z,
            0.84,
            0.12,
            0.26,
            k * (0.55 * Math.sin(t * 7 + i) + 0.19),
          )
      }
      for (let i = 0; i < 40; i++) {
        const f = (t * 0.22 + i * 0.1) % 1,
          a = 0.56 + f * 0.65
        put(
          smoke,
          (i < 20 ? 34 : 58) + (i % 20 < 10 ? -2.95 : 2.95) + f * f * 6,
          14.4 + f * 6,
          -52 + Math.sin(f * 6) * 0.28,
          a * (1 - f * f),
          a * (1 - f * f),
          a * (1 - f * f),
        )
      }
      for (let i = 0; i < 11; i++) {
        const x = ((t * 1.45 + i * 43) % 320) - 160,
          z = i % 2 ? 84 + i * 2 : -72 - i * 2
        for (let j = -2; j <= 2; j++) put(cloud, x + j * 3, 19 + (i % 4) * 3, z, 4, 3.4 - Math.abs(j), 3.55)
      }
      for (let j = 0; j < 2; j++) {
        const x = (((t * 1.08 + 14 + j * 32) % 340) - 170) * (j ? 1 : -1)
        for (let i = 0; i < 8; i++)
          put(wisps, x + i * 2.3, 42 + Math.sin(i * 2), j * 62 - 22 + Math.sin(i * 4) * 2, 4, 2.2, 3.8)
      }
      for (let i = 0; i < s.rain * drops.length; i++) {
        const [x, y, z] = drops[i],
          h = (y + 55 - ((t * 34) % 55)) % 55
        put(rain, x - h * 0.205, h, z, 0.045, 0.98, 0.045, -0.205)
      }
      const p = s.fire
      if (p || s.crash) {
        const x = p?.x ?? s.crash!.x,
          z = p?.z ?? s.crash!.z,
          y = p?.h ?? 1
        if (p && help)
          for (let j = 0; j < 55; j++) {
            const f = (t * 1.38 + j / 55) % 1
            put(
              water,
              help.x * (1 - f) + (x + Math.sin(t * 3)) * f,
              2.23 * (1 - f) + y * f + f * (1 - f) * 16,
              help.z * (1 - f) + z * f,
              0.14,
              0.17,
              0.14,
            )
          }
        for (let i = 0; i < 28; i++) {
          const f = (t * 0.26 + i / 28) % 1,
            a = (0.54 + 1.74 * Math.sin(f * 3.14)) * (p ? 1 : 0.27)
          put(
            ash,
            x + f * f * 6 + Math.cos(i * 4.7) * 1.4,
            y + (p ? 2 + f * 11 : f * 3),
            z + Math.cos(i) * 1.1,
            a,
            a,
            a,
          )
        }
        if (p)
          for (let i = 0; i < 65; i++) {
            const f = (t * 0.88 + i * 0.113) % 1,
              r = (1 - f * 0.87) * (help ? 0.61 : 1)
            flame.setColorAt(i, ember[i % 3])
            put(
              flame,
              x + Math.sin(i * 5) * 1.92,
              y + f * 3 * r + f * 1.5,
              z + Math.cos(i * 1.47) * 1.74,
              r,
              2 * r,
              r,
            )
          }
      }
      // A riverside fireworks show on clear festival nights.
      if (s.party && s.night > 0.46 && s.rain < 0.3) {
        for (let group = 0; group < 3; group++) {
          const time = t + group * 1.29,
            cycle = Math.floor(time / 4.65),
            life = time % 4.65
          const x = -18 + group * 5 + Math.sin(cycle) * 2,
            z = 4 + Math.sin(group * 2 + cycle) * 2
          const top = 12 + group * 2.4,
            color = palette[(cycle + group * 2) % palette.length]
          if (life < 1) {
            sparks.setColorAt(sparks.count, palette[4])
            put(sparks, x, life * top, z, 0.11, 0.47, 0.11)
          } else if (life < 3.22) {
            const age = life - 1,
              radius = 5.1 * (1 - Math.exp(-age * 2.06)),
              size = 0.21 * (1 - age / 2.3)
            for (let i = 0; i < 132; i++) {
              const a = i * 2.39996,
                h = i / 66 - 1,
                d = radius * Math.sqrt(1 - h * h)
              sparks.setColorAt(sparks.count, i % 4 ? color : palette[4])
              put(
                sparks,
                x + Math.cos(a) * d,
                top + h * radius - 1.7 * age * age,
                z + Math.sin(a) * d,
                size,
                size * 1.2,
                size,
              )
            }
          }
        }
        if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
      }
      if (flame.instanceColor) flame.instanceColor.needsUpdate = true
      for (const m of [flock, smoke, cloud, wisps, rain, flame, ash, water, sparks])
        m.instanceMatrix.needsUpdate = true
    },
  }
}
