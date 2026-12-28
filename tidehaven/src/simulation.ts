import { scene } from './render'
import { Builder, lighting } from './builder'
import { streets, busStops } from './streets'
import { city, festival } from './city'
import { Traffic } from './traffic'
import { Citizens } from './citizens'
import { effects } from './effects'
import { type State, type Point, clamp } from './world'

const b = new Builder(),
  signals = streets(b, scene)
export const town = city(b, scene)
export const traffic = new Traffic(scene, town.places)
busStops(b, traffic.stops)
b.build(scene)
export const citizens = new Citizens(
  scene,
  town.places,
  traffic.stops,
  traffic.walkSignal,
  (id) => traffic.busAt(id),
  (id) => traffic.busPosition(id),
)
const fx = effects(scene)
const engine = traffic.inspectables.find((o) => o.name === 'Fire engine')!
export const objects = [...traffic.inspectables, ...citizens.inspectables, ...fx.inspect]
export const s: State = {
  hour: 9.2,
  dt: 0,
  t: 0,
  night: 0,
  rain: 0,
  day: 1,
  fire: null,
  crash: null,
  party: null,
  outage: (p) => !!sim.blackout && Math.hypot(p.x - sim.blackout.x, p.z - sim.blackout.z) < 29,
}
export const sim = {
  speed: 1,
  paused: false,
  weather: 0,
  auto: true,
  progress: 0.21,
  blackout: null as Point | null,
  flash: 0,
}
export type EventName = 'fire' | 'accident' | 'power' | 'festival' | 'construction'
const end = { fire: 0, accident: 0, power: 0, festival: 0 }
let next = 52,
  forecast = 102,
  lightning = 0,
  manualSky = -1
export function weather(i: number) {
  sim.auto = i < 0
  sim.weather = i < 0 ? 0 : i
  forecast = s.t + 73
  lightning = s.t + 1
  manualSky = performance.now()
}
export function event(name: EventName): Point | null {
  if (name === 'fire') {
    if (!s.fire) {
      const choices = town.places.filter(
        (p) => ['residential', 'commercial', 'industrial'].includes(p.kind) && p.h < 9 && Math.abs(p.z) < 40,
      )
      s.fire = choices[Math.floor(Math.random() * choices.length)]
      traffic.respond(s.fire)
      end.fire = s.t + 110
    }
    return s.fire
  }
  if (name === 'accident') {
    if (!s.crash) {
      s.crash = traffic.startCrash()
      end.accident = s.t + 110
    }
    return s.crash
  }
  if (name === 'power') {
    if (!sim.blackout) {
      sim.blackout = { x: -12, z: -29 }
      end.power = s.t + 58
      lighting.outage.value.set(-12, -29, 29)
    }
    return sim.blackout
  }
  if (name === 'festival') {
    if (!s.party) {
      s.party = festival
      end.festival = s.t + 105
    }
    return s.party
  }
  return town.tower
}
export function tick(real: number) {
  const dt = (s.dt = sim.paused ? 0 : real * sim.speed)
  s.t += dt
  s.hour += dt / 35
  if (s.hour >= 24) {
    s.hour -= 24
    s.day++
  }
  s.night = 1 - clamp((Math.sin(((s.hour - 6) * Math.PI) / 12) + 0.16) * 3)
  if (s.t > forecast && sim.auto) {
    sim.weather = sim.weather === 0 ? (Math.random() < 0.37 ? 2 : 1) : 0
    forecast = s.t + (sim.weather ? 40 : 115) + Math.random() * 32
  }
  const amount = [0, 0.63, 1][sim.weather]
  s.rain +=
    (amount - s.rain) *
    (1 - Math.exp(-Math.max(dt, performance.now() - manualSky < 2700 && manualSky >= 0 ? real : 0) * 2.2))
  if (sim.weather === 2 && s.t > lightning) {
    sim.flash = 2.8
    lightning = s.t + 5 + Math.random() * 9
  }
  sim.flash *= Math.exp(-real * 12)
  if (s.t > next) {
    const list: EventName[] = s.night > 0.52 ? ['power', 'accident', 'fire'] : ['festival', 'accident', 'fire']
    event(list[Math.floor(Math.random() * list.length)])
    next = s.t + 48 + Math.random() * 56
  }
  if (s.fire) {
    if (traffic.fireHelp) end.fire = Math.min(end.fire, s.t + (s.rain > 0.33 ? 6 : 11))
    if (s.t > end.fire) s.fire = null
  }
  if (s.crash) {
    if (traffic.crashHelp) end.accident = Math.min(end.accident, s.t + 9)
    if (s.t > end.accident) s.crash = null
  }
  if (s.t > end.power) {
    sim.blackout = null
    lighting.outage.value.z = 0
  }
  if (s.t > end.festival) s.party = null
  sim.progress = Math.min(1, 0.21 + s.t / 490)
  citizens.update(s)
  traffic.update(s, citizens.crossing)
  signals(traffic.signal)
  town.update(s.t, sim.progress)
  fx.update(s, traffic.fireHelp ? engine.position : null)
}
