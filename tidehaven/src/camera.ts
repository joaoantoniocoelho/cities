import * as T from 'three'
import { camera, orbit, focus, renderer } from './render'
import { clamp, type Point, type Inspect, type Place } from './world'

export function controls(objects: Inspect[], buildings: Place[], pick: (p: Place | Inspect | null) => void) {
  const el = renderer.domElement
  const target = focus.clone(),
    goal = { ...orbit }
  const ray = new T.Raycaster(),
    box = new T.Box3(),
    p = new T.Vector3()
  const pointers = new Map<number, T.Vector2>()
  let drag = false,
    rotating = false,
    walk = 0,
    follow: Inspect | null = null
  function hit(x: number, y: number) {
    ray.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera)
    let item: Inspect | Place | null = null,
      closest = Infinity
    function test(it: Inspect | Place, x: number, y: number, z: number, w: number, h: number, d: number) {
      box.min.set(x - w, y - h, z - d)
      box.max.set(x + w, y + h, z + d)
      if (!ray.ray.intersectBox(box, p)) return
      const distance = ray.ray.origin.distanceTo(p)
      if (distance < closest) {
        item = it
        closest = distance
      }
    }
    for (const b of buildings) {
      test(b, b.x, b.h * 0.5, b.z, b.w * 0.5, b.h * 0.5, b.d * 0.5)
      if (b.name === 'Pier Park') test(b, b.x, 9, b.z, 6.6, 6.6, 2)
    }
    for (const o of objects) {
      if (o.active && !o.active()) continue
      const { x, y, z } = o.position
      const r = Math.max(
        (orbit.width / innerWidth) * 5,
        o.kind === 'Balloon' ? 3.6 : o.kind === 'Citizen' ? 0.39 : o.kind === 'Boat' ? 1.83 : 1.12,
      )
      test(o, x, y, z, r, r + 0.13, r)
    }
    return item
  }
  function move(dx: number, dy: number) {
    const scale = orbit.width / innerWidth,
      c = Math.cos(orbit.angle),
      s = Math.sin(orbit.angle)
    dy /= Math.sin(orbit.elevation)
    target.x = clamp(target.x - scale * (dx * c + dy * s), -90, 90)
    target.z = clamp(target.z - scale * (dy * c - dx * s), -82, 82)
  }
  function zoom(factor: number, x = innerWidth / 2, y = innerHeight / 2) {
    const next = clamp(goal.width * factor, 9, Math.max(225, (167 * innerWidth) / innerHeight))
    if (!follow)
      move(
        ((x - innerWidth / 2) * (next - goal.width)) / orbit.width,
        ((y - innerHeight / 2) * (next - goal.width)) / orbit.width,
      )
    goal.width = next
  }
  function rotate(a: number) {
    goal.angle += a
  }
  function reset() {
    follow = null
    target.set(-6, 4, -15)
    goal.angle = orbit.angle + Math.atan2(Math.sin(0.645 - orbit.angle), Math.cos(0.645 - orbit.angle))
    goal.elevation = 0.633
    goal.width = clamp((innerWidth / innerHeight) * 92, innerWidth < 650 ? 81 : 132, 195)
  }
  reset()
  Object.assign(orbit, goal)
  focus.copy(target)
  el.oncontextmenu = (e) => e.preventDefault()
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(Math.exp(clamp(e.deltaY * (e.ctrlKey ? 0.007 : 0.0015), -0.47, 0.47)), e.clientX, e.clientY)
    },
    { passive: false },
  )
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId)
    if (!pointers.size) {
      walk = 0
      rotating = e.button !== 0 || e.shiftKey
    }
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    drag = true
    el.style.cursor = 'grabbing'
  }
  el.onpointermove = (e) => {
    const old = pointers.get(e.pointerId),
      now = new T.Vector2(e.clientX, e.clientY)
    if (!old) {
      if (!drag) el.style.cursor = hit(now.x, now.y) ? 'pointer' : 'grab'
      return
    }
    const dx = now.x - old.x,
      dy = now.y - old.y
    walk += old.distanceTo(now)
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((v) => v !== old)!
      const d = old.distanceTo(other),
        d2 = now.distanceTo(other)
      if (d > 2 && d2 > 2) zoom(d / d2)
      const a = Math.atan2(old.y - other.y, old.x - other.x) - Math.atan2(now.y - other.y, now.x - other.x)
      rotate(Math.atan2(Math.sin(a), Math.cos(a)))
      move(dx * 0.5, dy * 0.5)
      walk = 40
    } else if (rotating) {
      rotate(-dx * 0.007)
      goal.elevation = clamp(goal.elevation + dy * 0.005, 0.27, 1.31)
    } else if (walk > 3) {
      follow = null
      move(dx, dy)
    }
    old.copy(now)
  }
  el.onpointerup = el.onpointercancel = (e) => {
    pointers.delete(e.pointerId)
    drag = !!pointers.size
    if (!drag) {
      el.style.cursor = 'grab'
      if (walk < 5 && !rotating && e.type === 'pointerup') {
        follow = null
        pick(hit(e.clientX, e.clientY))
      }
    }
  }
  function center(pt: Point, width: number, y = 1.4) {
    follow = null
    goal.width = width
    target.set(pt.x, y, pt.z)
  }
  function track(o: Inspect | null) {
    follow = o
    if (o) goal.width = Math.min(goal.width, o.kind === 'Citizen' ? 19 : 32)
  }
  return {
    zoom,
    rotate,
    reset,
    center,
    track,
    get following() {
      return follow
    },
    update(dt: number) {
      if (follow) {
        target.copy(follow.position)
        target.y += 0.9
        if (follow.kind === 'Vehicle' && follow.active && !follow.active()) follow = null
      }
      const rate = 1 - Math.exp(-dt * 11)
      focus.lerp(target, rate)
      for (const k of ['width', 'angle', 'elevation'] as const) orbit[k] += (goal[k] - orbit[k]) * rate
      if (!follow && goal.width > 103) target.y += (4 - target.y) * rate
    },
  }
}
