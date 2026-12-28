import {
  createElement,
  Sun,
  Sunset,
  Moon,
  CloudRain,
  CloudLightning,
  CloudSun,
  UsersRound,
  CarFront,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Pause,
  Play,
  Zap,
  Minus,
  Plus,
  Scan,
  Clock3,
  Flame,
  Ambulance,
  PartyPopper,
  LightbulbOff,
  Construction,
  X,
  Focus,
  LocateFixed,
  Check,
  RotateCcw,
  RotateCw,
  CircleHelp,
  MapPin,
  type IconNode,
} from 'lucide'
import { sim, s, event, town, citizens, traffic, objects, weather, type EventName } from './simulation'
import { controls } from './camera'
import { orbit, camera } from './render'
import { type Inspect, type Place } from './world'
import '@fontsource-variable/nunito-sans'
import './style.css'
const root = document.getElementById('ui')!
function icon(path: IconNode, size = 19, c = '') {
  const el = createElement(path, { width: size, height: size, 'stroke-width': 2.25 })
  if (c) el.classList.add(c)
  return el.outerHTML
}
function button(id: string, label: string, inner: string, cls = '') {
  return (
    '<button id="' +
    id +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '" class="' +
    cls +
    '">' +
    inner +
    '</button>'
  )
}
const actions: { [k in EventName]: [string, IconNode, string] } = {
  fire: ['Building fire', Flame, '#ee623e'],
  accident: ['Road accident', Ambulance, '#e14a58'],
  festival: ['Park festival', PartyPopper, '#965bd3'],
  power: ['Power outage', LightbulbOff, '#5862ac'],
  construction: ['Quayside Lofts', Construction, '#e79024'],
}
const icons = [Sun, CloudRain, CloudLightning],
  sky = ['Sunny', 'Rain', 'Storm']
const speeds = [1, 2, 5]
const $ = (id: string) => document.getElementById(id)!
const show = (id: string, html: string) => {
  if ($(id).innerHTML !== html) $(id).innerHTML = html
}
const logo = `<svg width="46" height="46" viewBox="0 0 48 48"><defs><linearGradient id="tile" x2=".6" y2="1"><stop stop-color="#49c4fb"/><stop offset="1" stop-color="#1476db"/></linearGradient></defs>
<rect fill="url(#tile)" width="48" height="48" rx="14"/><circle cx="33.5" cy="12.5" r="5.3" fill="#ffdd6b"/><path d="M9 29V19l7-2v12m3 1V10l8-3v24m3 0V20l8 2v7" fill="white"/><path d="M7 32q6-3 16 1t18-1M9 37q6-3 15 1t15-1" stroke="#fff" fill="none" stroke-width="2.6" stroke-linecap="round"/></svg>`
root.innerHTML = `
<section id="brand" class="glass">${logo}<div><h1>Tidehaven</h1><div class="stats">
<span title="Population">${icon(UsersRound, 15)} ${citizens.population}</span><i></i><span title="Traffic conditions">${icon(CarFront, 16)}<b id="congestion"></b></span></div></div></section>
<div id="top">
${button('weather', 'Change weather', '', 'glass pill')}
${button('events', 'City events', icon(Zap, 19, 'bolt') + '<span>Events</span>' + icon(ChevronDown, 14), 'glass pill')}
${button('hide', 'Cinematic view (H)', icon(EyeOff, 20), 'glass square')}
</div>
<div id="activity"></div>
<div id="dock" class="glass">
${button('clock', 'Set time of day', '<span id="dial"></span><span id="time"></span>')}
<i></i>${button('play', 'Pause (Space)', icon(Pause, 18))}
<div id="speeds">${speeds.map((v) => button('s' + v, v + '× speed', v + '×')).join('')}</div></div>
<div id="navigation">
${button('reset', 'Reset camera (R)', icon(Scan, 21), 'glass square')}
<div id="zoom" class="glass">${button('in', 'Zoom in', icon(Plus, 20))}<hr>${button('out', 'Zoom out', icon(Minus, 20))}</div>
</div>
<div id="left">
${button('help', 'Controls and shortcuts', icon(CircleHelp, 21), 'glass square')}
<div id="turn" class="glass">${button('ccw', 'Rotate left (Q)', icon(RotateCcw, 17))}<div id="needle"><svg viewBox="0 0 28 28" width="25" height="25"><path fill="#f54f44" d="M14 1l6 13H8z"/><path fill="#8fabc4" d="M14 27l6-13H8z"/></svg></div>${button('cw', 'Rotate right (E)', icon(RotateCw, 17))}</div>
</div>
<div id="panel" class="glass" hidden></div><div id="inspection" class="glass" hidden></div>
<div id="marker" hidden>${icon(MapPin, 26)}</div>`
const panel = $('panel')
let menu = '',
  selection: Inspect | Place | null = null,
  hidden = false
function close() {
  menu = ''
  panel.hidden = true
}
const isObject = (v: Inspect | Place): v is Inspect => 'position' in v
function inspect(o: Inspect | Place | null) {
  close()
  if (hidden) o = null
  selection = o
  $('inspection').hidden = $('marker').hidden = !o
  if (!o) return
  const el = $('inspection')
  el.innerHTML =
    button('dismiss', 'Close', icon(X, 16), 'cross') +
    '<small>' +
    o.kind +
    '</small><h2>' +
    o.name +
    '</h2><div id="facts"></div>' +
    button('follow', 'Focus selection', '', 'primary')
  $('dismiss').onclick = () => {
    cam.track(null)
    inspect(null)
  }
  $('follow').onclick = () => {
    if (isObject(o)) cam.track(cam.following ? null : o)
    else cam.center(o, Math.max(30, o.h * 2.4), o.h * 0.5)
  }
  refreshInfo()
}
export const cam = controls(objects, town.places, inspect)
function refreshInfo() {
  const o = selection
  if (!o) return
  const details = isObject(o)
    ? o.info()
    : [
        ['District', o.district],
        [
          'Status',
          o === s.fire
            ? traffic.fireHelp
              ? 'Fire crew on scene'
              : 'On fire'
            : s.outage(o)
              ? 'Without power'
              : o === town.tower && sim.progress < 1
                ? Math.floor(sim.progress * 100) + '% built'
                : o.kind === 'park' && s.party?.x === o.x
                  ? 'Festival underway'
                  : 'Open',
        ],
        ...(o.h > 2 ? [['Height', Math.round(o.h * 1.5) + ' m']] : []),
      ]
  show('facts', details.map(([a, b]) => '<div>' + a + '<strong>' + b + '</strong></div>').join(''))
  show(
    'follow',
    isObject(o)
      ? cam.following
        ? icon(X, 16) + 'Stop following'
        : icon(LocateFixed, 17) + 'Follow'
      : icon(Focus, 17) + 'Look closer',
  )
}
let lastSky = '',
  lastTime = '',
  lastTraffic = '',
  lastActive = '',
  lastPlay = ''
function playback() {
  const a = $('play'),
    label = sim.paused ? 'Resume (Space)' : 'Pause (Space)'
  if (label !== lastPlay) {
    a.innerHTML = icon(sim.paused ? Play : Pause, 18)
    a.title = label
    a.setAttribute('aria-label', label)
    lastPlay = label
  }
  for (const v of speeds) $('s' + v).classList.toggle('selected', v === sim.speed)
}
function open(name: string) {
  if (menu === name) {
    close()
    return
  }
  inspect(null)
  cam.track(null)
  menu = name
  panel.hidden = false
  panel.className = 'glass ' + name
  function card(title: string, contents: string) {
    panel.innerHTML = button('close', 'Close', icon(X, 16), 'cross') + '<h2>' + title + '</h2>' + contents
    $('close').onclick = close
  }
  if (name === 'weather') {
    card(
      'Weather',
      [-1, 0, 1, 2]
        .map((i) =>
          button(
            'w' + i,
            i < 0 ? 'Automatic' : sky[i],
            icon(i < 0 ? CloudSun : icons[i]) +
              (i < 0 ? 'Automatic' : i === 0 ? 'Clear skies' : sky[i]) +
              ((i === -1 ? sim.auto : !sim.auto && sim.weather === i) ? icon(Check, 17, 'check') : ''),
            'row',
          ),
        )
        .join(''),
    )
    for (const i of [-1, 0, 1, 2])
      $('w' + i).onclick = () => {
        weather(i)
        close()
      }
  }
  if (name === 'events') {
    card(
      'City events',
      Object.entries(actions)
        .map(([key, [label, i, color]]) =>
          button(
            key,
            label,
            '<span style="color:' + color + '">' + icon(i) + '</span>' + label + icon(ChevronRight, 16, 'chev'),
            'row',
          ),
        )
        .join(''),
    )
    for (const key of Object.keys(actions) as EventName[]) $(key).onclick = () => visit(key)
  }
  if (name === 'clock') {
    card(
      'Time of day',
      '<input aria-label="Time of day" type="range" id="slider" min="0" max="1439" value="' +
        Math.floor(s.hour * 60) +
        '"><div id="presets">' +
        ['Dawn', 'Noon', 'Dusk', 'Night']
          .map((label, i) => button('p' + i, label, icon([Sun, Sun, Sunset, Moon][i], 17) + label))
          .join('') +
        '</div>',
    )
    const input = $('slider') as HTMLInputElement
    input.oninput = () => {
      s.hour = Number(input.value) / 60
    }
    ;[6, 12, 18, 22].forEach(
      (h, i) =>
        ($('p' + i).onclick = () => {
          s.hour = h
          input.value = String(h * 60)
        }),
    )
  }
  if (name === 'help') {
    card(
      'Explore Tidehaven',
      '<div id="guide">' +
        [
          ['Pan', 'Drag'],
          ['Rotate & tilt', 'Right drag or ⇧ drag'],
          ['Zoom', 'Scroll or pinch'],
          ['Inspect', 'Select an object'],
          ['Pause', 'Space'],
          ['Reset view', 'R'],
          ['Hide or show interface', 'H or double-tap'],
        ]
          .map(([a, b]) => '<div>' + a + '<strong>' + b + '</strong></div>')
          .join('') +
        '</div>',
    )
  }
}
function visit(name: EventName) {
  const pt = event(name)
  if (!pt) return
  close()
  inspect(null)
  cam.track(null)
  const height = name === 'fire' ? s.fire!.h * 0.56 : name === 'construction' ? 9 : name === 'power' ? 7 : 1
  if (name === 'festival' && s.night > 0.46) {
    cam.center({ x: -12, z: 15 }, 64, 6)
    return
  }
  cam.center(pt, name === 'power' ? 95 : name === 'construction' ? 58 : 44, height)
}
for (const k of ['events', 'weather', 'clock', 'help']) $(k).onclick = () => open(k)
$('reset').onclick = () => {
  inspect(null)
  cam.reset()
}
$('in').onclick = () => cam.zoom(0.75)
$('out').onclick = () => cam.zoom(1.3333)
$('cw').onclick = () => cam.rotate(Math.PI / 4)
$('ccw').onclick = () => cam.rotate(-Math.PI / 4)
$('play').onclick = () => {
  sim.paused = !sim.paused
  playback()
}
for (const v of speeds)
  $('s' + v).onclick = () => {
    sim.speed = v
    sim.paused = false
    playback()
  }
function cinematic() {
  hidden = !hidden
  root.hidden = hidden
  if (hidden) {
    close()
    const hint = document.createElement('div')
    hint.id = 'hint'
    hint.textContent = 'Double-tap or press H to show controls'
    document.body.append(hint)
    setTimeout(() => hint.remove(), 2600)
  } else document.getElementById('hint')?.remove()
}
$('hide').onclick = cinematic
let tap = 0
window.addEventListener('pointerup', () => {
  if (hidden && performance.now() - tap < 340) cinematic()
  tap = performance.now()
})
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return
  const k = e.key.toLowerCase()
  if (k === 'escape') {
    if (hidden) cinematic()
    else if (menu) close()
    else {
      inspect(null)
      cam.track(null)
    }
  }
  if (k === 'h') cinematic()
  if (k === ' ') {
    e.preventDefault()
    $('play').click()
  }
  if (k === 'r') $('reset').click()
  if (k === 'q' || k === 'e') $(k === 'e' ? 'cw' : 'ccw').click()
  if (k === '+' || k === '=') $('in').click()
  if (k === '-') $('out').click()
})
playback()
function activity() {
  const active: EventName[] = []
  if (s.fire) active.push('fire')
  if (s.crash) active.push('accident')
  if (s.party) active.push('festival')
  if (sim.blackout) active.push('power')
  if (sim.progress < 1) active.push('construction')
  const pct = Math.floor(100 * sim.progress)
  const key = active.join() + pct + traffic.fireHelp + traffic.crashHelp
  if (key === lastActive) return
  lastActive = key
  $('activity').innerHTML = active
    .map((k) => {
      const [title, i, color] = actions[k]
      const caption =
        k === 'construction'
          ? pct + '%'
          : k === 'fire' && traffic.fireHelp
            ? 'On scene'
            : k === 'accident' && traffic.crashHelp
              ? 'On scene'
              : ''
      const locate = button(
        'a' + k,
        title,
        '<span style="color:' +
          color +
          '">' +
          icon(i, 17) +
          '</span>' +
          title +
          '<b>' +
          caption +
          '</b>' +
          icon(ChevronRight, 14),
        'pill glass',
      )
      if (k !== 'fire' && k !== 'accident') return locate
      const vehicle = k === 'fire' ? 'Fire engine' : 'Ambulance'
      return (
        '<div class="dispatch">' +
        locate +
        button('d' + k, 'Follow ' + vehicle.toLowerCase(), icon(LocateFixed, 16) + vehicle, 'glass') +
        '</div>'
      )
    })
    .join('')
  for (const k of active) {
    $('a' + k).onclick = () => visit(k)
    if (k === 'fire' || k === 'accident')
      $('d' + k).onclick = () => {
        const o = objects.find((v) => v.name === (k === 'fire' ? 'Fire engine' : 'Ambulance'))!
        inspect(o)
        cam.track(o)
      }
  }
}
let frames = 0
export function hud() {
  if (hidden) return
  $('needle').style.transform = 'rotate(' + -orbit.angle + 'rad)'
  if (selection) {
    const o = selection
    const point = isObject(o) ? o.position.clone() : camera.position.clone().set(o.x, o.h + 1, o.z)
    if (isObject(o)) point.y += 1.4
    point.project(camera)
    $('marker').style.transform =
      'translate(calc(' + (point.x + 1) * 50 + 'vw - 50%),calc(' + (1 - point.y) * 50 + 'vh - 100%))'
  }
  if (++frames % 9 === 0) refreshInfo()
  const h = Math.floor(s.hour),
    m = Math.floor((s.hour % 1) * 60)
  const label = (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h >= 12 ? 'PM' : 'AM')
  if (label !== lastTime) {
    $('time').innerHTML = '<small>Day ' + s.day + '</small>' + label
    lastTime = label
    $('dial').innerHTML = icon(s.night > 0.65 ? Moon : Clock3, 21)
    if (menu === 'clock' && document.activeElement !== $('slider'))
      ($('slider') as HTMLInputElement).value = String(h * 60 + m)
  }
  const skyName = sim.weather === 0 && s.night > 0.6 ? 'Clear' : sky[sim.weather]
  if (lastSky !== skyName) {
    $('weather').innerHTML =
      icon(skyName === 'Clear' ? Moon : icons[sim.weather], 22, skyName === 'Sunny' ? 'sun' : 'cloud') +
      '<span>' +
      skyName +
      '</span>' +
      icon(ChevronDown, 14)
    lastSky = skyName
  }
  const c = traffic.congestion,
    condition = c < 0.41 ? 'Light' : c < 0.67 ? 'Moderate' : 'Heavy'
  if (condition !== lastTraffic) {
    $('congestion').textContent = condition
    $('congestion').style.color = c < 0.41 ? '#128356' : c < 0.67 ? '#bc7117' : '#c73f2e'
    lastTraffic = condition
  }
  activity()
}
