# Miúda

A living miniature city that runs entirely in the browser. Around 920 residents with homes, jobs and habits share 30 blocks with buses, lorries, trains, weather and the occasional disaster.

```bash
npm install
npm run dev
```

`npm run build` type-checks and produces a static site in `dist/`.

## Controls

| | |
|---|---|
| Drag / right-drag / wheel | Pan / orbit / zoom (touch: drag, twist, pinch) |
| `W A S D`, `Q E`, `+ -` | Pan, rotate, zoom |
| Click | Inspect a building, vehicle, citizen, boat or train |
| `F` | Follow the selection |
| `Space`, `1 2 3` | Pause, speeds 1×, 3×, 8× |
| `C` | Cinema camera: films whatever is happening |
| `H` | Hide the interface |
| `M` | Sound |

## How it fits together

- `src/city` plans the town and builds every mesh: streets, buildings, trees, the slab and its underground.
- `src/sim` is the simulation. `traffic` drives vehicles over the lane graph in `network`; `citizens` keep schedules and choose between walking, driving and the bus; `services` runs freight and taxis; `events` stages fires, collisions, power cuts and festivals; `simulation` advances it all in fixed slices.
- `src/render` holds the shared materials, the light map that lets hundreds of lamps and headlights glow cheaply, the mirror pass for river and wet roads, and the tilt-shift post-processing chain.
- `src/ui` is the overlay, the camera and the automatic director. `src/audio` synthesises the soundscape.

There are no model, texture or sound files: geometry, shading and audio are generated in code. The only bundled asset is the Gabarito typeface.

If a machine cannot hold its frame rate, resolution and effects step down automatically. Add `?q=0` to `?q=4` to pin a level, or `?hour=21&weather=rain` to choose how the city opens.
