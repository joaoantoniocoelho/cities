import { tick, s, sim } from './simulation'
import { draw } from './render'
import { cam, hud } from './ui'
let previous = performance.now()
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.1, (now - previous) / 1000))
  previous = now
  tick(dt)
  cam.update(dt)
  draw(s, sim.flash)
  hud()
  requestAnimationFrame(frame)
}
frame(previous)
