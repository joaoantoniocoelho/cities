import type { Builder } from './builder'
import { type Place, random } from './world'

type Rect = { x: number; z: number; w: number; d: number }
type Side = 0 | 1 | 2 | 3 // +z, +x, -z, -x
type TowerStyle = 'exchange' | 'lagoon' | 'azure' | 'ink' | 'ivory' | 'clay'
type Tier = [width: number, depth: number, floors: number]

const cream = '#fff0cb',
  chalk = '#fff7e5',
  ink = '#324958',
  brass = '#f5ae43'
const lead = '#4a6374',
  pine = '#236959',
  jade = '#38a79b',
  red = '#ec5344'
const glazing = ['#27526c', '#30758a', '#427e93', '#35657c']
const sideIds: Side[] = [0, 1, 2, 3]
const ground = 0.14

/** Architecture is composed in local block coordinates. Each facade gets
 * its own tangent and normal so details also work as the camera rotates. */
export function metro(col: number, row: number, b: Builder): Place[] {
  const ox = -60 + col * 24,
    oz = [-48, -24, 24, 48][row]
  const places: Place[] = []
  const rand = random(476 + col * 911 + row * 579)
  const pick = (colors: string[]) => colors[Math.floor(rand() * colors.length)]
  const district = row === 2 ? 'Ferry Market' : col === 1 ? 'Old Town' : col === 2 ? 'Crown Square' : 'Eastbank'
  function register(name: string, p: Rect, h: number, kind: string) {
    places.push({ ...p, name, kind, district, x: ox + p.x, z: oz + p.z, h })
  }
  function box(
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
    b.box(ox + x, y, oz + z, w, h, d, c, ry, rx, rz)
  }
  function slab(p: Rect, y: number, h: number, c: string, extra = 0) {
    box(p.x, y, p.z, p.w + extra * 2, h, p.d + extra * 2, c)
  }
  function drum(x: number, y: number, z: number, top: number, bot: number, h: number, c: string, n = 10) {
    b.cyl(ox + x, y, oz + z, top, bot, h, c, n)
  }
  function facade(p: Rect, s: Side) {
    const nx = [0, 1, 0, -1][s],
      nz = [1, 0, -1, 0][s]
    const edge = (s % 2 ? p.w : p.d) / 2,
      length = s % 2 ? p.d : p.w
    function trim(u: number, y: number, v: number, w: number, h: number, d: number, c: string, glass = false) {
      const x = ox + p.x + nx * (edge + v) + nz * u,
        z = oz + p.z + nz * (edge + v) - nx * u
      if (glass) b.window(x, y, z, s % 2 ? d : w, h, s % 2 ? w : d, c)
      else b.box(x, y, z, s % 2 ? d : w, h, s % 2 ? w : d, c)
    }
    return { trim, length }
  }

  // Roof access sheds, extractors, and parapets.
  function roof(p: Rect, y: number, color: string, plant = true) {
    slab(p, y + 0.045, 0.09, '#9eafa9', -0.06)
    for (const s of sideIds) {
      const { trim, length } = facade(p, s)
      trim(0, y + 0.135, -0.055, length, 0.27, 0.115, color)
    }
    if (!plant) return
    const x = p.x - p.w * 0.17,
      z = p.z - p.d * 0.21
    box(x, y + 0.44, z, 1.65, 0.88, 1.5, '#ced1c1')
    box(x, y + 0.91, z, 1.75, 0.11, 1.63, chalk)
    box(x + 0.28, y + 0.36, z + 0.756, 0.51, 0.71, 0.04, lead)
    for (let k = 0; k < 2; k++) {
      const f = p.z + 0.32 + k
      box(p.x + 1.05, y + 0.225, f, 0.95, 0.45, 0.85, '#dde0d7')
      drum(p.x + 1.05, y + 0.465, f, 0.335, 0.335, 0.04, lead)
      drum(p.x + 1.05, y + 0.497, f, 0.109, 0.109, 0.035, '#91a6aa')
    }
  }
  function garden(x: number, z: number, scale = 1) {
    box(x, 0.245, z, 1.65 * scale, 0.21, 1.65 * scale, cream)
    box(x, 0.362, z, 1.43 * scale, 0.035, 1.43 * scale, '#89b84b')
    b.tree(ox + x, oz + z, scale)
  }
  function cafe(x: number, z: number, tint: string) {
    drum(x, 0.45, z, 0.062, 0.062, 0.62, ink)
    drum(x, 0.75, z, 0.49, 0.49, 0.09, chalk)
    drum(x, 1.28, z, 0.035, 0.035, 1.15, '#a0653f')
    drum(x, 1.86, z, 0.18, 0.96, 0.35, tint, 8)
    drum(x, 1.68, z, 0.96, 0.96, 0.085, chalk, 8)
    for (const dx of [-0.74, 0.74]) {
      box(x + dx, 0.33, z, 0.36, 0.39, 0.37, '#ab6740')
      box(x + dx, 0.52, z, 0.43, 0.085, 0.45, cream)
    }
  }
  function pool(x: number, z: number) {
    drum(x, 0.28, z, 1.87, 1.97, 0.28, '#b0aca3', 16)
    drum(x, 0.445, z, 1.9, 1.9, 0.12, cream, 16)
    drum(x, 0.511, z, 1.69, 1.69, 0.04, '#48cade', 16)
    drum(x, 0.83, z, 0.2, 0.37, 0.63, '#d6cfb1')
    drum(x, 1.16, z, 0.89, 0.46, 0.24, cream, 12)
    drum(x, 1.297, z, 0.82, 0.82, 0.05, '#76e2ee', 12)
    // A small brass mobile in the centre of the fountain.
    for (let i = 0; i < 3; i++)
      box(x, 1.56 + i * 0.63, z, 0.46, 0.46, 0.46, i === 2 ? brass : '#d68b35', 0.63, 0, 0.785)
  }
  function entrance(p: Rect, front: Side, trimColor: string) {
    slab(p, 1.2, 2.12, lead, -0.12)
    for (const s of sideIds) {
      const { trim, length } = facade(p, s)
      const bays = Math.max(2, Math.round(length / 1.86))
      for (let i = 0; i < bays; i++) {
        const u = ((i + 0.5) / bays - 0.5) * (length - 0.34)
        trim(u, 1.18, -0.113, (length - 0.34) / bays - 0.11, 1.89, 0.065, pick(glazing), true)
      }
      for (let i = 0; i <= bays; i++) {
        trim((i / bays - 0.5) * (length - 0.34), 1.21, -0.019, 0.21, 2.14, 0.25, trimColor)
      }
      if (s === front) {
        trim(0, 1, 0.067, 1.62, 1.72, 0.09, ink)
        for (const k of [-1, 1]) trim(k * 0.39, 1, 0.134, 0.68, 1.55, 0.055, '#538c98', true)
        trim(0, 1.99, 0.48, 3.21, 0.15, 1.09, trimColor)
        trim(0, 1.88, 0.48, 3.09, 0.065, 1.02, brass)
      }
    }
    slab(p, 2.27, 0.26, trimColor, 0.135)
  }

  function tower(name: string, x: number, z: number, tiers: Tier[], style: TowerStyle, front: Side = 0) {
    const [w, d] = tiers[0],
      base = { x, z, w, d }
    const deco = style === 'exchange'
    const vert = deco || style === 'ink'
    const masonry = style === 'clay' || style === 'ivory'
    const trimColor = {
      exchange: '#ffe5ac',
      lagoon: '#c2f3e8',
      azure: '#edf7f3',
      ink: '#628da4',
      clay: '#ffddae',
      ivory: chalk,
    }[style]
    const panels = {
      exchange: '#225364',
      lagoon: '#21919a',
      azure: '#4289a8',
      ink: '#254464',
      clay: '#da704e',
      ivory: '#ffe4c3',
    }[style]
    const glass = {
      exchange: ['#22566d', '#266479', '#367b83', '#358088'],
      lagoon: ['#399da6', '#46b7b5', '#71d6c8', '#4cc6c8'],
      azure: ['#68b6d4', '#74c6e0', '#58abc8', '#5296ae'],
      ink: ['#2b6283', '#357690', '#4284a6', '#316384'],
      clay: glazing,
      ivory: glazing,
    }[style]
    entrance(base, front, trimColor)
    let y = 2.4
    const level = deco ? 1.55 : masonry ? 1.85 : 1.62
    for (let t = 0; t < tiers.length; t++) {
      const [tw, td, floors] = tiers[t]
      const p = { x, z, w: tw, d: td }
      const h = level * floors
      slab(p, y + h / 2, h, panels)
      for (const s of sideIds) {
        const { trim, length } = facade(p, s)
        const n = Math.max(2, Math.round((length - 0.55) / (vert ? 1.1 : masonry ? 1.72 : 1.96)))
        const spacing = (length - (vert ? 0.62 : masonry ? 0.57 : 0.22)) / n
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5 - n / 2) * spacing
          for (let j = 0; j < floors; j++) {
            const cy = y + level * (j + 0.52)
            trim(
              u,
              cy,
              0.016,
              spacing * (vert ? 0.84 : masonry ? 0.59 : 0.969),
              level * (masonry ? 0.6 : vert ? 0.74 : 0.79),
              0.054,
              pick(glass),
              true,
            )
            if (masonry) trim(u, cy - 0.56, 0.071, spacing * 0.75, 0.112, 0.19, trimColor)
          }
        }
        if (vert) {
          for (let i = 0; i <= n; i++) {
            const outer = i === 0 || i === n
            trim((i - n / 2) * spacing, y + h / 2 + 0.07, 0.067, outer ? 0.28 : 0.133, h + 0.14, 0.153, trimColor)
          }
          trim(0, y + h - 0.09, 0.115, length, 0.2, 0.137, deco ? brass : ink)
        }
      }
      if (!vert)
        for (let j = 1; j < floors; j++) {
          if (masonry && j % 3) continue
          const belt = style === 'azure' && j % 3 === 0
          slab(p, y + j * level, belt ? 0.19 : 0.11, trimColor, belt ? 0.28 : 0.105)
        }
      if (deco || masonry) {
        for (const dx of [-1, 1])
          for (const dz of [-1, 1]) {
            box(x + dx * (tw / 2 - 0.117), y + h / 2, z + dz * (td / 2 - 0.117), 0.4, h, 0.4, trimColor)
          }
      }
      y += h
      slab(p, y, 0.22, trimColor, 0.15)
      y += 0.11
      if (t < tiers.length - 1) {
        slab(p, y + 0.07, 0.14, deco ? '#cdac76' : lead, -0.19)
        y += 0.14
      } else if (deco) {
        slab(p, y + 0.18, 0.36, brass, 0.015)
        slab(p, y + 0.55, 0.42, jade, -0.19)
        slab(p, y + 0.97, 0.46, pine, -0.41)
        drum(x, y + 1.56, z, 0.17, 0.55, 0.83, brass, 8)
        drum(x, y + 3.18, z, 0.048, 0.112, 2.49, cream, 8)
        drum(x, y + 4.49, z, 0.104, 0.104, 0.19, red, 8)
        y += 4.6
      } else {
        roof(p, y, trimColor)
        if (style === 'ink' || style === 'lagoon') {
          for (let i = 0; i < 2; i++) {
            const len = i ? 1.95 : 3.07
            drum(x - 0.91 + i * 0.73, y + 0.82 + len / 2, z - 1, 0.045, 0.063, len, lead, 6)
            drum(x - 0.91 + i * 0.73, y + 0.86 + len, z - 1, 0.07, 0.07, 0.17, red, 6)
          }
        }
      }
    }
    register(name, base, y, 'office')
  }

  function shop(
    name: string,
    x: number,
    z: number,
    w: number,
    d: number,
    floors: number,
    wall: string,
    canopy: string,
    front: Side,
    style: 'slate' | 'balcony' | 'loft' | 'cinema' = 'slate',
  ) {
    const p = { x, z, w, d }
    const floor = 1.78,
      eave = 2.3 + floor * floors
    const frame = style === 'loft' ? ink : cream
    slab(p, (eave + ground) / 2, eave - ground, wall)
    slab(p, 0.31, 0.31, frame, 0.048)
    slab(p, 2.19, 0.155, frame, 0.125)
    for (const s of sideIds) {
      const { trim, length } = facade(p, s)
      const n = Math.max(2, Math.floor(length / 1.55))
      const spacing = (length - 0.42) / n
      const publicSide = s === front
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 - n / 2) * spacing
        const door = publicSide && i === 0
        trim(u, 1.075, 0.016, spacing - 0.1, 1.85, 0.07, frame)
        trim(u, door ? 1.04 : 1.19, 0.055, spacing - 0.21, door ? 1.72 : 1.32, 0.065, pick(glazing), true)
        if (door) trim(u + 0.24, 0.97, 0.104, 0.06, 0.38, 0.047, brass)
        for (let j = 0; j < floors; j++) {
          const y = 3.17 + floor * j
          const wide = style === 'loft' || style === 'balcony'
          const span = spacing * (wide ? 0.74 : 0.54)
          trim(u, y, 0.016, span, 1.09, 0.076, pick(glazing), true)
          trim(u, y - 0.586, 0.075, span + 0.24, 0.11, 0.205, frame)
          if (publicSide) {
            trim(u, y + 0.56, 0.064, span + 0.17, 0.1, 0.132, frame)
            trim(u, y, 0.073, 0.057, 1.1, 0.046, frame)
            if (style === 'slate' && j === 0) {
              trim(u, y - 0.498, 0.169, span, 0.15, 0.25, pine)
              trim(u, y - 0.39, 0.169, span * 0.74, 0.07, 0.21, canopy)
            }
          }
        }
      }
      if (!publicSide) continue
      if (style === 'cinema') {
        trim(0, 2.08, 0.58, length - 0.22, 0.57, 1.22, red)
        trim(0, 2.08, 1.197, length - 0.34, 0.37, 0.06, cream)
        for (let i = -3; i <= 3; i++) trim(i * 0.47, 2.06, 1.24, 0.22, 0.21, 0.046, brass)
        const u = length / 2 - 0.46
        trim(u, 4.29, 0.45, 0.81, 4.66, 0.91, '#be3746')
        for (let j = 0; j < 5; j++) {
          trim(u, 2.89 + j * 0.73, 0.91, 0.47, 0.4, 0.07, brass, true)
        }
      } else {
        const nstripes = 2 * Math.floor((length - 0.19) / 0.87) + 1
        const stripe = (length - 0.19) / nstripes
        for (let i = 0; i < nstripes; i++) {
          const u = (i + 0.5 - nstripes / 2) * stripe
          const c = i % 2 ? chalk : canopy
          trim(u, 1.931, 0.444, stripe + 0.006, 0.129, 0.89, c)
          trim(u, 1.798, 0.839, stripe + 0.006, 0.229, 0.125, c)
        }
        if (style === 'balcony')
          for (let j = 0; j < floors; j++) {
            const y = 2.5 + floor * j
            trim(0, y, 0.348, length - 0.3, 0.145, 0.73, chalk)
            trim(0, y + 0.45, 0.689, length - 0.3, 0.068, 0.092, ink)
            for (let k = 0; k <= 6; k++)
              trim((k / 6 - 0.5) * (length - 0.38), y + 0.245, 0.689, 0.047, 0.449, 0.067, ink)
          }
      }
    }
    slab(p, eave, 0.186, cream, 0.18)
    if (style === 'slate') {
      const roofColor = pick(['#45657a', '#427c79', '#466373', '#47566e'])
      slab(p, eave + 0.56, 1.02, roofColor, -0.54)
      for (const k of [-1, 1]) {
        box(x, eave + 0.55, z + k * (d / 2 - 0.24), w + 0.02, 0.13, 1.28, roofColor, 0, k * 1.026)
        box(x + k * (w / 2 - 0.24), eave + 0.55, z, 0.13, 1.28, d - 0.85, roofColor, 0, 0, k * 0.547)
      }
      box(x + 0.95, eave + 1.28, z, 0.48, 0.85, 0.47, wall)
      box(x + 0.95, eave + 1.72, z, 0.62, 0.146, 0.58, cream)
      for (const k of [-1, 1]) {
        const { trim } = facade(p, front)
        trim(k * 0.9, eave + 0.499, -0.214, 0.764, 0.922, 0.748, cream)
        trim(k * 0.9, eave + 0.54, 0.179, 0.47, 0.626, 0.055, lead, true)
        trim(k * 0.9, eave + 0.996, -0.214, 0.911, 0.141, 0.886, ink)
      }
    } else roof(p, eave + 0.093, frame, d > 5 && w > 4.1)
    register(name, p, eave + (style === 'slate' ? 1.05 : 0.31), 'commercial')
  }

  // A copper-roofed belfry over the old customs office.
  function belfry(x: number, z: number, y: number) {
    const p = { x, z, w: 3.12, d: 3.12 }
    slab(p, y + 1.79, 3.58, '#ce6148')
    slab(p, y + 1.19, 0.26, cream, 0.19)
    slab(p, y + 3.55, 0.29, chalk, 0.32)
    for (const s of sideIds) {
      const { trim } = facade(p, s)
      for (const k of [-1, 0, 1]) {
        trim(k * 0.76, y + 2.41, 0.016, 0.51, 1.5, 0.07, '#273d4a')
        for (let j = 0; j < 4; j++) trim(k * 0.76, y + 1.87 + 0.297 * j, 0.066, 0.52, 0.075, 0.09, lead)
      }
      for (const k of [-1, 1]) trim(k * 1.423, y + 1.77, 0.032, 0.29, 3.54, 0.16, cream)
    }
    slab(p, y + 3.82, 0.29, pine, 0.18)
    // Four-sided frustums are mounted on the diagonal by default.
    drum(x, y + 4.49, z, 1.12, 1.83, 1.15, jade, 8)
    drum(x, y + 5.49, z, 0.74, 1.1, 0.97, pine, 8)
    drum(x, y + 6.23, z, 0.08, 0.87, 0.79, jade, 8)
    drum(x, y + 6.94, z, 0.043, 0.052, 0.91, brass, 6)
    b.ball(ox + x, y + 7.46, oz + z, 0.24, 0.24, 0.24, brass)
  }

  function market() {
    const x = -2.42,
      z = 2.05,
      w = 9.3,
      d = 9.58
    const p = { x, z, w, d }
    register('The Fish Hall', p, 4.35, 'commercial')
    slab(p, 0.255, 0.23, '#b87649', 0.28)
    slab(p, 1.595, 2.72, lead, -0.14)
    slab(p, 3.15, 0.61, '#246573')
    slab(p, 3.5, 0.12, '#266e7e', 0.23)
    for (const s of sideIds) {
      const { trim, length } = facade(p, s)
      const bay = (length - 0.26) / 6
      for (let i = -3; i <= 3; i++) {
        trim(i * bay, 1.81, 0, 0.226, 3.44, 0.21, cream)
        if (i === 3) continue
        trim((i + 0.5) * bay, 1.42, -0.124, bay - 0.18, 2.19, 0.06, '#478697', true)
        trim((i + 0.5) * bay, 2.77, -0.107, bay - 0.25, 0.326, 0.11, '#9cdbdc', true)
        if (s % 2 === 0 && i % 2 === 0) {
          trim((i + 1) * bay, 2.43, 0.46, 2 * bay - 0.15, 0.18, 1.14, red)
          trim((i + 1) * bay, 2.3, 1, 2 * bay - 0.15, 0.19, 0.14, cream)
        }
      }
    }
    for (let i = -1; i <= 1; i++) {
      const u = x + i * 3.1
      for (let k = 0; k < 5; k++) box(u, 3.58 + k * 0.155, z, 2.97 - k * 0.56, 0.165, d - 0.1, '#498998')
      for (const k of [-1, 1]) {
        box(u + k * 0.79, 3.96, z, 1.89, 0.14, d + 0.34, jade, 0, 0, -k * 0.473)
        box(u + k * 0.78, 4.055, z, 0.85, 0.1, d - 2.1, '#83cbcf', 0, 0, -k * 0.473)
        for (const s of [-1, 1])
          box(u + k * 0.79, 3.967, z + s * (d / 2 + 0.164), 1.9, 0.186, 0.158, cream, 0, 0, -k * 0.473)
      }
      box(u, 4.389, z, 0.174, 0.142, d + 0.38, pine)
    }
    // A gilded fish marks the entrance on the river side.
    const v = z - d / 2 + 0.51
    drum(x, 4.83, v, 0.061, 0.072, 1.04, ink, 6)
    b.ball(ox + x, 5.56, oz + v, 1.157, 0.655, 0.333, '#ffb51f')
    box(x - 1.084, 5.56, v, 0.772, 0.772, 0.21, '#e98122', 0, 0, 0.785)
    for (const k of [-1, 1]) b.ball(ox + x + 0.564, 5.65, oz + v + k * 0.24, 0.079, 0.079, 0.079, ink)
    for (let i = -1; i <= 1; i++) {
      const u = x + 3.1 * i,
        v = -5.65
      const c = [red, brass, jade][i + 1]
      box(u, 0.515, v, 2.26, 0.75, 1.04, '#c88750')
      for (const k of [-1, 1]) box(u + k * 1.043, 1.49, v, 0.09, 1.22, 0.09, ink)
      for (let k = -3; k <= 3; k++) box(u + k * 0.363, 2.088, v, 0.365, 0.203, 1.69, k % 2 === 0 ? c : chalk)
      for (let k = -2; k <= 2; k++)
        b.ball(ox + u + k * 0.4, 0.952, oz + v - 0.17, 0.21, 0.18, 0.23, pick([red, brass, '#8abc34']))
    }
  }

  if (row === 0 && col === 1) {
    tower('Old Customs House', -3.49, -3.74, [[7.04, 6.88, 4]], 'clay', 3)
    const customs = places[0]
    belfry(-3.49, -3.74, customs.h)
    customs.h += 6.57
    tower(
      'Foundry Lofts',
      4.28,
      -3.12,
      [
        [5.76, 8.25, 6],
        [4.81, 6.12, 2],
      ],
      'ink',
      1,
    )
    shop('Orchard Studios', 2.34, 4.59, 9.47, 5.05, 3, '#f59667', jade, 0, 'loft')
    pool(-5, 4.48)
    garden(-6.28, 1.41, 0.85)
    garden(-3.63, 1.54, 0.79)
    garden(-3.24, 6.64, 0.72)
  }
  if (row === 0 && col === 2) {
    tower(
      'Tidal Bank',
      1.67,
      -2.87,
      [
        [9.4, 8.77, 5],
        [8.08, 7.57, 6],
        [6.88, 5.49, 4],
      ],
      'lagoon',
      2,
    )
    tower('Beacon Press', -5.53, -2.22, [[3.58, 9.55, 6]], 'ivory', 3)
    tower('Crown Offices', -1.71, 5.02, [[10.31, 4.58, 4]], 'ink')
    garden(6.77, -5.81, 0.79)
    garden(6.89, -2.05, 0.72)
    garden(6.68, 1.07, 0.9)
    garden(6.44, 6.52, 1)
    cafe(5.41, 4.04, brass)
  }
  if (row === 0 && col === 3) {
    tower(
      'Azure Centre',
      -3.22,
      -3.1,
      [
        [7.8, 8.15, 3],
        [7.35, 7.46, 4],
        [6.31, 6.19, 4],
      ],
      'azure',
      3,
    )
    tower('The Carrick', 4.29, -2.84, [[5.54, 8.68, 6]], 'clay', 1)
    tower(
      'Lumen Design',
      2.3,
      4.51,
      [
        [9.25, 5.17, 3],
        [7.51, 4.32, 2],
      ],
      'ivory',
    )
    garden(-6.42, 2.35, 0.82)
    garden(-6.47, 6.02, 1)
    garden(-3.73, 6.52, 0.69)
    cafe(-4.35, 3.47, red)
  }
  if (row === 1 && col === 1) {
    shop('Tern & Co.', -4.89, -3.88, 4.37, 6.25, 3, '#faad57', jade, 2, 'loft')
    shop('Myrtle Books', -0.22, -3.95, 4.41, 6.1, 2, '#f6856e', red, 2)
    shop('Salt House', 4.81, -3.72, 4.97, 6.4, 3, '#f1d3ab', red, 1, 'balcony')
    shop('Poppy Patisserie', -5.05, 3.86, 4.31, 6.08, 2, '#eb7b62', '#32999f', 0)
    shop('Cooper Gallery', -0.31, 3.71, 4.56, 6.35, 3, '#7fcac2', red, 0)
    shop('The Clementine', 4.88, 3.82, 5.31, 5.96, 1, '#ffba43', '#e64654', 0, 'balcony')
  }
  if (row === 1 && col === 2) {
    tower(
      'Tidehaven Exchange',
      -2.8,
      -2.8,
      [
        [9.39, 9.39, 3],
        [7.57, 7.57, 7],
        [5.72, 5.72, 3],
        [3.97, 3.97, 2],
        [2.28, 2.28, 1],
      ],
      'exchange',
    )
    tower(
      'Meridian Trust',
      4.98,
      -3.54,
      [
        [4.61, 7.49, 7],
        [4.12, 5.47, 2],
      ],
      'azure',
      1,
    )
    shop('Ticker Café', -3.95, 5.38, 6.26, 3.79, 1, '#de7963', '#f3b529', 0, 'loft')
    pool(3.28, 4.06)
    garden(0.59, 6.21, 0.71)
    garden(6.56, 1.25, 0.92)
    garden(6.56, 6.41, 0.81)
    garden(1.44, 6.58, 0.47)
  }
  if (row === 1 && col === 3) {
    tower(
      'Mariner House',
      -3.48,
      -3.34,
      [
        [7.27, 7.66, 5],
        [5.93, 6.33, 2],
      ],
      'ivory',
      3,
    )
    tower('Reef Studios', 4.37, -2.57, [[5.64, 8.89, 4]], 'lagoon', 1)
    shop('The Coral Cinema', -4.27, 4.24, 5.89, 5.84, 2, '#73bfbe', red, 0, 'cinema')
    shop('Palette Hotel', 1.68, 4.79, 5.51, 4.65, 3, '#f79367', jade, 0, 'balcony')
    garden(6.27, 6.18, 0.93)
    cafe(6.11, 3.54, brass)
  }
  if (row === 2 && col === 4) {
    market()
    shop('Seashell Inn', 5.09, 3.48, 4.37, 7.09, 2, '#f8a55d', red, 1, 'balcony')
    garden(6.46, -6.42, 1)
    garden(2.05, -6.21, 0.77)
    garden(1.6, -1.22, 0.66)
    cafe(4.48, -4.46, jade)
    cafe(6.14, -1.91, red)
  }
  return places
}
