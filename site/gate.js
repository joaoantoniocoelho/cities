// Runs inside each city before its own code. Lets the page around it pause a city that is off screen,
// so only the one being watched uses the processor, the graphics card and the speakers.
{
  const next = window.requestAnimationFrame.bind(window)
  const Audio = window.AudioContext
  const sounds = []
  let held = []
  let paused = false
  let last = 0

  const gate = (window.gate = {
    /** How many frames in a row have been on time. */
    steady: 0,
    pause() {
      paused = true
      for (const s of sounds) s.suspend()
    },
    resume() {
      paused = false
      last = 0
      for (const s of sounds) s.resume()
      for (const f of held.splice(0)) window.requestAnimationFrame(f)
    },
    /** Frees graphics memory straight away instead of waiting for the browser. */
    dispose() {
      gate.pause()
      held = []
      for (const c of document.querySelectorAll('canvas')) c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    },
  })

  window.requestAnimationFrame = (f) => {
    if (paused) return held.push(f)
    return next((t) => {
      if (paused) return held.push(f)
      if (t !== last) {
        gate.steady = last && t - last < 34 ? gate.steady + 1 : 0
        last = t
      }
      f(t)
    })
  }
  if (Audio)
    window.AudioContext = class extends Audio {
      constructor(options) {
        super(options)
        sounds.push(this)
      }
    }
}
