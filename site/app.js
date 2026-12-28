const names = { miuda: 'Miúda', tidehaven: 'Tidehaven' }
const $ = (s) => document.querySelector(s)
const home = $('#home')
const stage = $('#stage')
const nav = $('#switcher')
const label = $('#loader p')
const frames = {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
// Phones and tablets keep one city in memory at a time. Computers load both, so switching is instant.
const single = matchMedia('(pointer: coarse)').matches
const homeTitle = document.title
let active = null
let busy = false

const wanted = () => (names[location.pathname.split('/')[1]] ? location.pathname.split('/')[1] : null)

/** Moves the sunrise and the bar. Only opacity and transform change, so they glide even while a city is being built. */
function progress(to, ms) {
  home.style.setProperty('--d', `${ms}ms`)
  home.style.setProperty('--p', to)
  home.classList.toggle('light', to > 0.6)
}

function built(frame) {
  const win = frame.contentWindow
  const doc = frame.contentDocument
  if (!win?.gate || doc.readyState !== 'complete') return false
  if (doc.querySelector('#boot p')) return true // the city is showing its own error message
  return !!doc.querySelector('#ui')?.childElementCount && !doc.querySelector('#boot:not(.done)')
}

/** Loads a city behind the loader and runs it until its frames are smooth. */
async function wake(id) {
  const frame = document.createElement('iframe')
  frame.title = names[id]
  frame.allow = 'fullscreen; autoplay'
  frame.src = `/city/${id}/`
  stage.append(frame)
  let limit = performance.now() + 60000
  while (!built(frame)) {
    if (performance.now() > limit) {
      frame.remove()
      throw new Error(`${names[id]} did not load`)
    }
    await sleep(40)
  }
  const { gate } = frame.contentWindow
  gate.steady = 0
  limit = performance.now() + 5000
  while (gate.steady < 30 && performance.now() < limit) await sleep(40)
  gate.pause()
  frames[id] = frame
}

/** Miúda opens with a camera move. Warming up used it, so play it again for the visitor. */
function replayOpening(id) {
  const rig = frames[id].contentWindow.miuda?.rig
  if (!rig || calm) return
  rig.view = 120
  rig.target.set(18, 4, 26)
  rig.azimuth = Math.PI / 4 - 0.5
  rig.ease = 0.85
}

function view(name) {
  document.body.dataset.view = name
  home.inert = name === 'city'
  nav.inert = name !== 'city'
}

function show(id) {
  if (active && active !== id) frames[active]?.contentWindow.gate.pause()
  active = id
  for (const [key, frame] of Object.entries(frames)) frame.classList.toggle('on', key === id)
  for (const a of nav.querySelectorAll('[data-city]')) a.dataset.city === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')
  document.title = names[id]
  view('city')
  frames[id].contentWindow.gate.resume()
  frames[id].contentWindow.focus()
}

async function load(id) {
  const queue = single ? [id] : [id, ...Object.keys(names).filter((c) => c !== id)]
  if (single)
    for (const key of Object.keys(frames)) {
      frames[key].contentWindow.gate.dispose()
      frames[key].remove()
      delete frames[key]
      active = null
    }
  progress(0, 0)
  label.textContent = `Waking up ${names[id]}`
  home.scrollTo(0, 0)
  view('loading')
  await Promise.all([sleep(650), ...[...document.querySelectorAll('.day img')].map((i) => ((i.loading = 'eager'), i.decode().catch(() => {})))])
  for (const [i, city] of queue.entries()) {
    label.textContent = `Waking up ${names[city]}`
    progress((i + 0.85) / queue.length, 1500)
    await Promise.all([wake(city), sleep(1100)])
  }
  progress(1, 600)
  await sleep(700)
  replayOpening(id)
}

/** Shows whatever the address asks for. */
async function route() {
  if (busy) return
  busy = true
  try {
    for (let id = wanted(); ; id = wanted()) {
      if (!id) {
        if (active) frames[active]?.contentWindow.gate.pause()
        document.title = homeTitle
        progress(0, 0)
        view('home')
      } else {
        if (!frames[id]) await load(id)
        if (id === wanted()) show(id)
      }
      if (id === wanted()) break
    }
  } catch {
    label.textContent = 'The city did not load. Check your connection and reload the page.'
  }
  busy = false
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-go]')
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
  e.preventDefault()
  if (busy) return
  if (link.pathname !== location.pathname) history.pushState(null, '', link.pathname)
  route()
})
window.addEventListener('popstate', route)

// The switcher steps aside when a city hides its interface, or opens a panel over it on a small screen.
const small = matchMedia('(max-width: 980px)')
setInterval(() => {
  const doc = active && document.body.dataset.view === 'city' && frames[active]?.contentDocument
  if (!doc) return
  const hidden = doc.querySelector('#ui.hidden, #ui[hidden]')
  const covered = small.matches && doc.querySelector('.card:not([hidden]), .menu, #panel:not([hidden]), #inspection:not([hidden])')
  nav.classList.toggle('away', !!(hidden || covered))
}, 120)

const gl = document.createElement('canvas').getContext('webgl2')
gl?.getExtension('WEBGL_lose_context')?.loseContext()
if (gl) route()
else {
  $('#open').replaceWith(Object.assign(document.createElement('p'), { className: 'sorry', textContent: 'These cities need WebGL 2. Try a current browser with graphics acceleration turned on.' }))
}
