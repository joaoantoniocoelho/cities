import * as T from 'three'
import { random, type Place } from './world'
import { Builder } from './builder'
import { metro } from './metro'
import { bench } from './streets'
const cream = '#fff4da',
  red = '#f34235',
  blue = '#2179c1',
  ink = '#354b61',
  glass = '#327491',
  lemon = '#ffb82e',
  grass = '#a1d852',
  concrete = '#a6afb8'
export const festival = { x: -12, z: 24 },
  site = { x: 60, z: -24 }
export function city(b: Builder, scene: T.Scene) {
  const r = random(521),
    pick = (colors: string[]) => colors[Math.floor(colors.length * r())]
  const places: Place[] = []
  for (const [c, row] of [
    [1, 0],
    [2, 0],
    [3, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 2],
  ])
    places.push(...metro(c, row, b))
  function place(
    name: string,
    kind: string,
    district: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
  ) {
    const p = { name, kind, district, x, z, w, d, h }
    places.push(p)
    return p
  }
  function grassLot(x: number, z: number) {
    b.box(x, 0.17, z, 17.6, 0.07, 17.6, grass)
    for (let i = 0; i < 46; i++) {
      const xx = x + r() * 16 - 8,
        zz = z + r() * 16 - 8
      b.box(xx, 0.217, zz, r() * 0.76 + 0.22, 0.024, r() * 0.39 + 0.16, pick(['#95d246', '#bde260', '#a9d75c']))
    }
  }
  function shrubs(x: number, z: number, n = 4) {
    for (let i = 0; i < n; i++) {
      const xx = x + (i - (n - 1) / 2) * 0.74
      b.ball(xx, 0.64, z, 0.64, 0.56, 0.62, pick(['#38ab50', '#68bd33', '#37a866']))
      for (const j of [-1, 1])
        b.ball(xx + 0.26 * j, 1.04, z + 0.13, 0.14, 0.15, 0.14, pick([red, cream, lemon, '#ff7d9d']))
    }
  }
  function parking(x: number, z: number, n: number) {
    b.box(x, 0.17, z, n * 2.45, 0.07, 5.76, '#778090')
    for (let i = 0; i <= n; i++) {
      const u = x + (i - n / 2) * 2.45
      b.box(u, 0.225, z - 0.33, 0.091, 0.032, 4, cream)
      if (r() < 0.34 || i === n) continue
      const c = pick([red, cream, lemon, blue, '#2da99f', ink, '#ff9357'])
      b.box(u + 1.2, 0.78, z - 0.48, 1.51, 0.62, 3, c)
      b.box(u + 1.2, 1.28, z - 0.65, 1.37, 0.42, 1.87, ink)
      b.box(u + 1.2, 1.53, z - 0.65, 1.36, 0.11, 1.61, c)
      for (const j of [-1, 1])
        for (const k of [-1, 1])
          b.cyl(u + 1.21 + j * 0.73, 0.52, z - 0.48 + k, 0.32, 0.32, 0.18, '#2d3043', 8, 0, 1.57)
    }
  }
  let id = 1
  function house(x: number, z: number, area: string, apt = false) {
    const w = apt ? 6.8 : 4.8 + r() * 1.65,
      d = apt ? 5.65 : 4 + r(),
      floors = apt ? 3 + Math.floor(r() * 3) : 1 + Math.round(r() * 0.68)
    const h = floors * 2.32 + 0.28,
      col = pick(['#fef1c9', '#ffaf62', '#ffe28e', '#f6dcd0', '#96d9c1', '#ffe5b6', '#f78966', '#87ccdc'])
    const tile = pick(['#e45a39', '#f8834f', '#ca4541', '#31768a', '#365970', '#217c7a'])
    b.box(x, h / 2 + 0.15, z, w, h, d, col)
    b.box(x, 0.42, z, w + 0.18, 0.38, d + 0.18, cream)
    for (let i = 0; i < floors; i++) {
      const y = 1.66 + i * 2.32
      if (i) b.box(x, y - 1.2, z, w + 0.19, 0.14, d + 0.19, cream)
      for (const j of [-1, 1]) {
        for (const k of [-1, 0, 1]) {
          if (!i && !k && j === 1) continue
          const a = x + k * w * 0.31
          b.box(a, y, z + (j * d) / 2, 1.24, 1.44, 0.19, cream)
          b.window(a, y, z + j * (d / 2 + 0.075), 1.01, 1.16, 0.09, glass)
          b.box(a, y, z + j * (d / 2 + 0.13), 0.078, 1.19, 0.03, cream)
          if (apt && k && i) {
            b.box(a, y - 0.71, z + j * (d / 2 + 0.45), 1.79, 0.16, 0.95, cream)
            b.box(a, y - 0.32, z + j * (d / 2 + 0.87), 1.74, 0.58, 0.1, tile)
          }
        }
        for (const k of [-1, 1]) {
          b.window(x + (j * w) / 2, y, z + k * d * 0.226, 0.14, 1.17, 1.16, glass)
          b.box(x + j * (w / 2 + 0.07), y - 0.58, z + k * d * 0.226, 0.2, 0.11, 1.32, cream)
        }
      }
    }
    b.box(x, 1.25, z + d / 2, 1.13, 2.1, 0.21, tile)
    b.window(x, 1.62, z + d / 2 + 0.11, 0.72, 0.86, 0.07, glass)
    b.box(x, 2.36, z + d / 2 + 0.43, 1.8, 0.16, 1.08, cream, 0.0, 0.12)
    b.box(x, 0.25, z + d / 2 + 1.1, 1.39, 0.09, 2.12, '#eed3ad')
    if (apt) {
      b.box(x, h + 0.29, z, w + 0.55, 0.33, d + 0.55, cream)
      b.box(x, h + 0.49, z, w - 0.11, 0.11, d - 0.11, '#8fa5a6')
      b.box(x - 0.45, h + 1, z, 2.3, 1.2, 1.9, col)
      b.box(x - 0.45, h + 1.63, z, 2.5, 0.14, 2.1, cream)
      b.cyl(x + 1.5, h + 0.91, z - 1, 0.67, 0.67, 0.94, concrete)
    } else {
      const peak = 1.62
      b.cyl(x, h + peak / 2 + 0.15, z, 0.01, 1, peak, col, 4)
      for (let j = 0; j < 9; j++) b.box(x, h + 0.19 + j * 0.17, z, w, 0.18, d * (1 - j / 9), col)
      for (const j of [-1, 1])
        b.box(
          x,
          h + peak / 2 + 0.09,
          z + j * (d / 4 + 0.13),
          w + 0.66,
          0.24,
          Math.hypot(d / 2 + 0.39, peak + 0.2),
          tile,
          0,
          j * Math.atan2(peak + 0.18, d / 2 + 0.33),
        )
      b.box(x, h + peak + 0.21, z, w + 0.68, 0.2, 0.3, tile)
      b.box(x + w * 0.28, h + 1.62, z - 0.65, 0.69, 1.92, 0.72, '#b5654a')
      b.box(x + w * 0.28, h + 2.57, z - 0.65, 0.85, 0.22, 0.89, cream)
    }
    place(area + ' ' + id++, 'residential', area, x, z, w, d, h + (apt ? 0.4 : 1.66))
  }
  for (const [x, z, area] of [
    [-60, -48, 'North Hill'],
    [-60, 24, 'Willow Bank'],
    [-60, 48, 'Southport'],
    [-36, 48, 'Garden Court'],
    [-12, 48, 'Primrose'],
    [12, 48, 'Sunset Hill'],
    [60, 24, 'Marina Heights'],
  ] as const) {
    grassLot(x, z)
    const apt = x === 60 || x === -36
    b.box(x, 0.209, z, 17.67, 0.04, 1.45, '#f2d5ab')
    for (const j of [-1, 1]) {
      for (const k of [-1, 1]) {
        house(x + 4.28 * j, z + 4.24 * k, area, apt || (x === 12 && k === -1))
        shrubs(x + 4.28 * j - 1.87, z + 4.24 * k + 3.59, 3)
      }
      for (const k of [-7, 0, 7]) b.tree(x + j * 7.96, z + k, 0.87 + r() * 0.29)
      if (!apt) {
        b.box(x + j * 8.56, 0.69, z, 0.1, 0.23, 17, cream)
        for (let k = -8; k <= 8; k++) b.box(x + j * 8.56, 0.64, z + k, 0.19, 0.93, 0.23, cream)
      }
    }
  }
  function cross(x: number, y: number, z: number) {
    b.box(x, y, z, 2.28, 0.74, 0.27, red)
    b.box(x, y, z, 0.74, 2.28, 0.29, red)
  }
  function civic(x: number, z: number, kind: string, name: string, color: string, h: number) {
    const med = kind === 'hospital',
      fire = kind === 'fire station',
      w = med ? 14 : 13
    place(name, kind, 'Civic Quarter', x, z - 2.35, w, 9, h)
    b.box(x, h / 2 + 0.14, z - 2.35, w, h, 9, med ? cream : fire ? '#ce5944' : '#e0e8dc')
    for (let i = 1; i <= Math.round(h / 2.7); i++) {
      const y = i * 2.65 - 0.82
      b.box(x, y + 1.11, z - 2.35, w + 0.35, 0.26, 9.33, color)
      for (const j of [-1, 1]) {
        for (let k = -3; k <= 3; k++) {
          if ((i === 1 || !k) && j === 1) continue
          b.window(x + k * 1.78, y, z - 2.35 + j * 4.5, 1.55, 1.5, 0.17, glass)
        }
        for (let k = -1; k <= 1; k++) b.window(x + (j * w) / 2, y, z - 2.35 + k * 2.6, 0.15, 1.53, 2.25, glass)
      }
    }
    b.box(x, h + 0.33, z - 2.35, w + 0.6, 0.4, 9.5, cream)
    b.box(x, h + 0.57, z - 2.35, w - 0.23, 0.12, 8.8, '#8d9ca9')
    for (let k = -1; k <= 1; k++) {
      b.box(x + k * 4, 1.68, z + 2.27, 3.55, 3, 0.22, fire ? '#992b30' : glass)
      if (fire)
        for (let i = 0; i < 6; i++)
          b.box(x + k * 4, 0.6 + i * 0.42, z + 2.39, 3.36, 0.24, 0.08, i === 3 ? ink : red)
      else b.box(x + k * 4, 1.69, z + 2.43, 0.16, 2.8, 0.21, cream)
      b.box(x - 4, h + 1.07, z - 2.1 + k * 2, 1.77, 0.86, 1.46, cream)
      b.cyl(x - 4, h + 1.52, z - 2.1 + k * 2, 0.57, 0.57, 0.1, ink)
    }
    b.box(x, 3.39, z + 2.84, w + 0.38, 0.43, 1.82, color)
    b.box(x, h / 2 + 2, z + 2.34, 3.1, h - 2.7, 0.57, med ? cream : color)
    if (med) {
      cross(x, h - 1.05, z + 2.72)
      b.cyl(x + 1.71, h + 0.69, z - 2.33, 3.65, 3.65, 0.18, cream, 24)
      b.cyl(x + 1.71, h + 0.81, z - 2.33, 3.26, 3.26, 0.12, '#427c80', 24)
      for (const j of [-1, 1]) b.box(x + 1.71 + j * 0.94, h + 0.9, z - 2.33, 0.53, 0.12, 3.7, cream)
      b.box(x + 1.71, h + 0.91, z - 2.33, 1.98, 0.12, 0.49, cream)
    } else {
      b.cyl(x, h - 1.03, z + 2.72, 1, 1, 0.14, lemon, fire ? 8 : 5, 1.57)
      b.box(x, h - 1, z + 2.81, 0.42, 1.17, 0.11, cream)
      b.cyl(x + 4.3, h + 2, z - 3, 0.095, 0.17, 3.6, ink)
      b.box(x + 5.1, h + 3.24, z - 3, 1.6, 0.96, 0.1, color)
    }
    if (!fire) parking(x - 1.65, z + 5.98, 5)
    for (const j of [-1, 1]) {
      b.tree(x + 7.85 * j, z + 1.47)
      b.tree(x + 7.85 * j, z - 6.3, 0.83)
    }
    shrubs(x + 6, z + 6.4, 5)
  }
  civic(36, -24, 'hospital', 'Seabreeze Hospital', '#21aaa9', 10.8)
  civic(-36, 24, 'police', 'Westbank Precinct', blue, 5.6)
  civic(12, 24, 'fire station', 'Firehouse No. 3', red, 5.6)
  for (const x of [36, 60]) {
    const z = -48
    place(x === 36 ? 'Copperworks' : 'Harbor Mills', 'industrial', 'Iron Quay', x, z, 14, 13, 6)
    b.box(x, 0.17, z, 17, 0.06, 17, '#a7a9a3')
    if (x === 60) {
      for (let j = -1; j <= 1; j++) {
        for (let k = 0; k < 3; k++) {
          const h = 2 + ((j + k) % 2)
          for (let level = 0; level < h; level++) {
            const hue = ['#df523d', '#126c9d', '#e8a528', '#418d83'][Math.abs(j + 2 * k + level) % 4]
            const cx = 60 + j * 5.23,
              cz = z + 1.34 + k * 2.59
            b.box(cx, 1.22 + level * 2, cz, 4.68, 1.96, 2.24, hue)
            for (let n = -4; n <= 4; n++) b.box(cx + n * 0.47, 1.22 + level * 2, cz, 0.085, 2.04, 2.3, hue)
            b.box(cx + 2.37, 1.22 + level * 2, cz, 0.13, 1.75, 0.065, cream)
          }
        }
      }
    }
    const depth = x === 36 ? 12 : 6
    const centerZ = x === 36 ? z - 1 : z - 4
    b.box(x - 2, 2.81, centerZ, 11, 5.32, depth, x === 36 ? '#c47652' : '#7b9aa3')
    for (let j = -1; j <= 1; j++) {
      if (x === 60) {
        if (j === 0) b.box(x - 2, 5.6, z - 4, 11.36, 0.32, 6.28, ink)
        b.window(x - 2 + j * 3.42, 4.19, z - 1, 2.88, 1.29, 0.16, glass)
        b.box(x - 2 + j * 3.42, 1.76, z - 1, 2.91, 3.13, 0.16, ink)
        if (j === 0) b.cyl(x + 5.21, 2.63, z - 4.44, 2.12, 2.12, 4.83, cream, 14)
        if (j === 0) b.cyl(x + 5.21, 5.24, z - 4.44, 1.15, 2.29, 0.56, red, 14)
        continue
      }
      b.box(x - 2, 6.27, z - 1 + j * 4, 11.4, 0.28, 4.36, '#44627a', 0, 0.35)
      b.box(x - 2, 6.1, z - 2.97 + j * 4, 10.92, 1.68, 0.21, glass)
      for (let i = -3; i <= 3; i++) b.box(x - 2 + i * 1.55, 6.1, z - 3.12 + j * 4, 0.09, 1.65, 0.14, cream)
      b.window(x - 2 + j * 3.42, 3.81, z + 5, 2.9, 1.53, 0.16, glass)
      b.box(x - 2 + j * 3.42, 1.56, z + 5, 2.9, 2.65, 0.16, ink)
      b.cyl(x + 5.96, 2.3, z + j * 3.54, 1.54, 1.54, 4.2, cream, 14)
      b.cyl(x + 5.96, 4.81, z + j * 3.54, 0.47, 1.6, 0.86, concrete, 14)
    }
    for (const j of [-1, 1]) {
      const u = x - 2 + j * 2.95
      for (let k = 0; k < 6; k++) b.cyl(u, 7.36 + k * 1.25, z - 4, 0.78, 0.78, 1.25, k % 2 ? cream : '#df6437')
      b.cyl(u, 14.26, z - 4, 0.71, 0.71, 0.22, ink)
    }
  }
  parking(60, 53, 7)
  parking(60, 43, 7)
  place('Marina Garage', 'parking', 'Southport', 60, 48, 16, 16, 1.7)
  for (const i of [-1, 1]) for (const j of [-1, 0, 1]) b.tree(60 + 7 * j, 48 + i * 0.99, 0.92)
  for (const [x, z, name] of [
    [-12, 24, 'Jubilee Gardens'],
    [36, 48, 'Lily Pond'],
    [-60, -24, 'Pier Park'],
  ] as const) {
    grassLot(x, z)
    place(name, 'park', 'Parklands', x, z, 16, 16, 0.7)
    for (const j of [-1, 1]) {
      b.box(x, 0.23, z, j === 1 ? 2 : 17.6, 0.07, j === 1 ? 17.6 : 2, '#ffe3b0')
      bench(b, x + 3 * j, z - 1.44)
      bench(b, x + 5 * j, z + 7.58)
      shrubs(x + 4 * j, z - 7.89, 7)
      for (let i = 0; i < 6; i++) {
        b.tree(x + j * (6.38 + 1.61 * r()), z + Math.sign(i - 2.5) * (1.88 + (i % 3) * 2.45), 1 + r() * 0.5)
      }
    }
    b.cyl(x, 0.27, z, 3.75, 3.75, 0.064, '#ffe3b0', 16)
    if (x === -12) {
      for (const j of [-1, 1]) {
        b.box(x - 3 + j * 1.08, 1.47, z - 4, 0.16, 2.55, 0.16, red)
        b.box(x - 3 + j * 1.08, 1.47, z - 5.8, 0.16, 2.55, 0.16, red)
      }
      b.box(x - 3, 1.86, z - 4.9, 2.58, 0.19, 2.15, lemon)
      b.cyl(x - 3, 3.26, z - 4.91, 0.22, 1.98, 1.31, red, 4)
      b.box(x - 0.53, 1.13, z - 4.9, 3.74, 0.14, 1.06, blue, 0, 0, -0.45)
      for (let j = 0; j < 5; j++) b.box(x - 4.21, 0.55 + 0.31 * j, z - 4.9, 0.14, 0.13, 1.65, cream)
      b.box(x + 3.32, 0.31, z + 4.09, 4.4, 0.18, 4.35, '#f5bc6b')
      for (const j of [-1, 1]) b.box(x + 3.3 + j * 1.73, 1.72, z + 4.1, 0.18, 2.8, 0.18, blue)
      b.box(x + 3.3, 3.09, z + 4.1, 3.68, 0.18, 0.18, lemon)
      for (const j of [-1, 1]) {
        b.box(x + 3.3 + j * 0.82, 1.05, z + 4.1, 1.15, 0.17, 0.52, red)
        for (const k of [-1, 1]) b.box(x + 3.3 + j * 0.82 + k * 0.47, 2.1, z + 4.1, 0.058, 2, 0.058, ink)
      }
      b.tree(x - 3.91, z + 4.49, 1.25)
      b.tree(x + 4.52, z - 5.05, 1.29)
    } else if (x === 36) {
      for (const i of [-1, 1]) {
        b.cyl(x + i * 1.72, 0.32, z + i * 1.64, 3.59, 3.6, 0.175, cream)
        b.cyl(x + i * 1.72, 0.423, z + i * 1.64, 3.31, 3.35, 0.12, '#32cadd')
        b.tree(x + i * 3, z - i * 6, 1.45)
        for (let j = 0; j < 5; j++)
          b.cyl(x + i * (1.8 + 2 * r()), 0.52, z + i * (1.8 + 2 * r()), 0.34, 0.34, 0.03, '#62b74e')
      }
    }
  }
  // Observation wheel with independent, level gondolas
  const wheel = new Builder(),
    cabins: T.Group[] = []
  const wx = -60,
    wz = -24
  for (const j of [-1, 1]) {
    for (const k of [-1, 1]) b.box(wx + k * 2, 4.65, wz + j * 1.47, 0.46, 9.97, 0.48, red, 0, 0, k * 0.42)
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10
      wheel.lamp(Math.cos(a) * 6.45, Math.sin(a) * 6.45, j * 1.13, 0.38, 0.38, 0.22)
      wheel.box(Math.cos(a) * 6.45, Math.sin(a) * 6.45, j * 1, 0.22, 2.12, 0.17, cream, 0, 0, a)
      wheel.box(Math.cos(a) * 3.24, Math.sin(a) * 3.24, j * 1, 6.58, 0.11, 0.13, i % 2 ? red : cream, 0, 0, a)
    }
    b.cyl(wx, 9, wz + j * 1.48, 1.25, 1.25, 0.33, red, 16, Math.PI / 2)
    b.cyl(wx, 9, wz + j * 1.74, 0.86, 0.86, 0.26, lemon, 16, Math.PI / 2)
  }
  const frame = wheel.build(scene)
  frame.position.set(wx, 9, wz)
  for (let i = 0; i < 10; i++) {
    const cab = new Builder(),
      color = [lemon, red, blue, '#36cab6', '#ff82a5'][i % 5]
    cab.box(0, -0.62, 0, 1.62, 1.52, 1.72, color)
    cab.box(0, -0.39, 0, 1.64, 0.73, 1.74, glass)
    cab.box(0, 0.21, 0, 1.82, 0.24, 1.92, cream)
    cabins.push(cab.build(scene))
  }
  const tower = place('Quayside Lofts', 'construction', 'Iron Quay', 58, -24, 11, 12, 6)
  const fence = new Builder()
  fence.box(60, 0.18, -24, 17, 0.1, 17, '#d6b383')
  for (const i of [-1, 1])
    for (let j = -8; j <= 8; j++) {
      fence.box(60 + j, 0.68, -24 + i * 8.42, 0.96, 0.99, 0.11, j % 2 ? lemon : cream)
      fence.box(60 + i * 8.42, 0.68, -24 + j, 0.11, 0.99, 0.96, j % 2 ? lemon : cream)
    }
  const barriers = fence.build(scene)
  const finish = new Builder()
  finish.box(58, 21.77, -24, 11.45, 0.45, 12.45, cream)
  finish.box(58, 22.02, -24, 10.76, 0.12, 11.78, '#7c989a')
  finish.box(56.4, 22.72, -25, 3.12, 1.38, 2.9, cream)
  finish.box(56.4, 23.51, -25, 3.54, 0.19, 3.25, ink)
  for (const j of [-1, 0, 1]) {
    finish.box(61.1, 22.46, -24 + j * 1.95, 1.9, 0.78, 1.72, cream)
    finish.cyl(61.1, 22.93, -24 + j * 1.95, 0.61, 0.61, 0.18, ink)
    finish.tree(66, 0.01 - 24 + j * 6, 1.32)
  }
  finish.box(58, 2.79, -17.35, 4, 0.24, 1.8, ink)
  const roof = finish.build(scene)
  const crane = new Builder(),
    stages: T.Group[] = []
  for (let i = 0; i < 8; i++) {
    const floor = new Builder()
    floor.box(58, 0.44, -24, 11, 0.38, 12, cream)
    for (const j of [-1, 1])
      for (const k of [-1, 0, 1]) {
        floor.box(58 + j * 5.12, 1.76, -24 + k * 5.63, 0.48, 2.43, 0.48, concrete)
        floor.box(58 + k * 5.12, 1.76, -24 + j * 5.63, 0.5, 2.43, 0.5, concrete)
      }
    stages.push(floor.build(scene))
  }
  const facade: T.Group[] = []
  for (let k = 0; k < 8; k++) {
    const panels = new Builder()
    for (const i of [-1, 1])
      for (let j = -2; j <= 2; j++) {
        panels.window(58 + i * 5.31, 1.72, -24 + j * 2.34, 0.19, 2.41, 2.21, glass)
        panels.window(58 + j * 2.13, 1.72, -24 + i * 5.78, 2.03, 2.41, 0.23, '#59a9b9')
      }
    facade.push(panels.build(scene))
  }
  for (const j of [-1, 1])
    for (const k of [-1, 1]) crane.box(66 + j * 0.83, 13, -24 + k * 0.83, 0.22, 26, 0.22, lemon)
  for (let i = 0; i < 13; i++) {
    crane.box(66, i * 2 + 1, -23.17, 0.14, 2.65, 0.16, lemon, 0, 0, i % 2 ? 0.69 : -0.69)
    crane.box(66.83, i * 2 + 1, -24, 0.15, 2.65, 0.15, lemon, i % 2 ? 0.1 : 0, i % 2 ? 0.69 : -0.69)
    crane.box(66, i * 2, -24, 2, 0.15, 2, lemon)
  }
  for (const j of [-1, 1]) crane.box(62, 26 + j * 0.55, -24, 18, 0.22, 1.18, lemon)
  for (let i = 0; i < 18; i++) crane.box(53.5 + i, 26, -24, 0.17, 1.5, 0.17, lemon, 0, 0, i % 2 ? 0.81 : -0.81)
  crane.box(69.44, 25, -24, 2.5, 1.68, 1.81, concrete)
  crane.box(65.16, 24.8, -23.6, 2, 1.71, 2, lemon)
  crane.box(65.12, 25, -23.51, 2.15, 0.92, 2.05, glass)
  const hook = new Builder()
  hook.box(0, -0.5, 0, 0.09, 1, 0.09, ink)
  const line = hook.build(scene)
  const cargo = new Builder()
  cargo.box(0, 0, 0, 2.6, 0.4, 1.45, '#bc7340')
  const lift = cargo.build(scene)
  const rig = crane.build(scene)
  return {
    places,
    tower,
    update(t: number, progress: number) {
      frame.rotation.z = t * 0.12
      cabins.forEach((g, i) => {
        const a = t * 0.12 + i * 0.62831853
        g.position.set(wx + Math.cos(a) * 6.45, 9 + Math.sin(a) * 6.45, wz)
      })
      const built = Math.min(8, progress * 10 + 2)
      stages.forEach((f, i) => {
        f.visible = built > i
        f.position.y = i * 2.66
        f.scale.y = Math.max(0.001, Math.min(1, built - i))
      })
      rig.visible = progress < 1
      rig.position.y = -10 + 10 * Math.min(1, progress / 0.6)
      roof.visible = progress >= 1
      line.visible = lift.visible = barriers.visible = rig.visible
      const top = rig.position.y + 25.4
      const drop = Math.max(0.55, top - 1.2 - built * 2.66) * (0.7 + 0.28 * Math.sin(t * 0.58))
      line.position.set(58 + 3.5 * Math.sin(t * 0.31), top, -24)
      line.scale.y = drop
      lift.position.set(line.position.x, top - drop, -24)
      facade.forEach((g, i) => {
        g.visible = (progress - 0.6) * 20 > i
        g.position.y = i * 2.66
        g.scale.y = Math.min(1, Math.max(0.001, (progress - 0.6) * 20 - i))
      })
      tower.h = built * 2.66
      tower.kind = progress >= 1 ? 'residential' : 'construction'
    },
  }
}
