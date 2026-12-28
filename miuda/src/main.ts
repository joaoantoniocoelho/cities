import './ui/style.css';
import { Soundscape } from './audio/audio';
import { City } from './city/city';
import { damp } from './core/math';
import { Engine, type Quality } from './render/engine';
import { LightField } from './render/lightfield';
import { G } from './render/materials';
import { Simulation } from './sim/simulation';
import type { WeatherKind } from './sim/weather';
import { CameraRig } from './ui/camera';
import { Director } from './ui/director';
import { Interface } from './ui/ui';

const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
/** Each step trades a little polish for speed; the city starts at the top and only steps down if it must. */
const dpr = (cap: number): number => Math.min(devicePixelRatio || 1, cap);
const LADDER: Partial<Quality>[] = [{}, { pixelRatio: dpr(1.3) }, { pixelRatio: dpr(1.1), shadow: 2048 }, { pixelRatio: dpr(1), shadow: 2048, reflect: false }, { pixelRatio: dpr(0.85), shadow: 2048, reflect: false, ao: false }];

const boot = async (): Promise<void> => {
  const q = new URLSearchParams(location.search), canvas = document.getElementById('view') as HTMLCanvasElement, cover = document.getElementById('boot')!;
  await nextFrame();
  const engine = new Engine(canvas), city = new City(engine.scene), hour = Number(q.get('hour') ?? 7.7); await nextFrame();
  const sim = new Simulation(city, engine.scene, hour, 920), rig = new CameraRig(engine.camera, canvas), field = new LightField(city.plan.data.lamps), director = new Director(sim, rig), sound = new Soundscape(), ui = new Interface(sim, rig, director, sound); ui.rigCam = engine.camera;
  engine.lightField = field; engine.scene.add(sim.ambient.sky); engine.noReflect.push(city.water, city.slab, sim.ambient.sky, sim.weather.group);
  if (q.has('weather')) { sim.weather.set(q.get('weather') as WeatherKind); if (q.has('settled')) for (let i = 0; i < 600; i++) sim.weather.update(0.05, 0, rig.target, 200, rig.azimuth); }

  // opening move: start close to the ground and pull back until the whole table is in view
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || q.has('v'), fit = (): number => Math.max(312, 356 / Math.max(0.42, innerWidth / innerHeight)); let idle = 0, look = 0; rig.far = Math.max(470, fit() * 1.15);
  rig.goal.set(Number(q.get('x') ?? 11), Number(q.get('y') ?? 0), Number(q.get('z') ?? 11)); rig.viewGoal = Number(q.get('v') ?? fit()); rig.azGoal = Number(q.get('az') ?? Math.PI / 4); rig.jump();
  if (!calm) { rig.view = 120; rig.target.set(18, 4, 26); rig.azimuth = Math.PI / 4 - 0.5; rig.ease = 0.85; }
  const touch = (): void => { idle = 0; if (rig.ease < 9 && !rig.follow) rig.ease = 9; }; for (const e of ['pointerdown', 'wheel', 'keydown'] as const) window.addEventListener(e, touch, { passive: true });
  await engine.renderer.compileAsync(engine.scene, engine.camera);

  let last = performance.now(), level = Number(q.get('q') ?? 0), slow = 0, samples = 0, frames = 0, exposure = 1; if (level) engine.setQuality(LADDER[level]); const auto = !q.has('q');
  const loop = (now: number): void => {
    const raw = (now - last) / 1000, real = Math.min(0.05, raw); last = now; frames++;
    G.uTime.value += real * (sim.speed ? Math.min(2, 0.5 + sim.speed * 0.5) : 0.25);
    idle += real; if (idle > 16 && !director.on && !rig.follow && !sim.selected && !calm) rig.azGoal += real * 0.012; // a resting city turns slowly on its table
    look -= real; if (look < 0) { look = 0.25; const s = sim.selected; rig.lift = (rig.follow && s?.kind !== 'building') || director.tracking ? (sim.hidden(rig.goal.clone().setY(rig.goal.y + 0.5), rig.toCamera(0.62)) ? 0.5 : 0) : 0; }
    director.update(real); rig.update(real); sim.update(real, rig.target, rig.view, rig.azimuth); engine.sky.update(sim.hour, sim.weather.gloom, sim.weather.flash);
    field.begin(); field.addLamps(); sim.render(field); ui.update(real); sound.update(sim, rig.view, rig.target.x, rig.target.z, real);
    exposure = damp(exposure, 1.02 + G.uNight.value * 0.22 + sim.weather.gloom * 0.06, 2, real); engine.render(rig.target, rig.view, exposure + sim.weather.flash * 0.35);
    if (auto && frames > 90 && raw < 0.2 && document.visibilityState === 'visible') { samples++; if (raw > 0.0215) slow++; if (samples === 120) { if (slow > 66 && level < LADDER.length - 1) engine.setQuality(LADDER[++level]); samples = slow = 0; } }
    requestAnimationFrame(loop);
  };
  Object.assign(window, { miuda: { sim, rig, engine, ui, director, G, get level() { return level; } } });
  requestAnimationFrame((t) => { last = t; loop(t); cover.classList.add('done'); setTimeout(() => cover.remove(), 1500); Object.assign(window, { __ready: true }); });
};
boot().catch((e: unknown) => { console.error(e); const c = document.getElementById('boot'); if (c) c.innerHTML = '<p style="max-width:30ch;text-align:center">This city needs WebGL 2. Try a current version of Chrome, Firefox or Safari with graphics acceleration turned on.</p>'; });
