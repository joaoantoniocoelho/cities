# Tidehaven

A miniature coastal city with 492 residents, a working bus loop, a waterfront Ferris wheel and a downtown skyline. Three.js renders the orthographic scene, with local TypeScript simulation and procedurally constructed geometry. The camera, simulation and rendering run entirely in the browser. There are no remote assets, keys or services.

## Run

Open the supplied **Tidehaven.html** in a modern browser with WebGL 2, or use the project with Node.js 22.12+ and npm.

```sh
npm install
npm run dev
```

Follow the local URL printed by Vite. Run `npm run build` for a type-checked production build or `npm run package` to regenerate the single-file offline edition in `dist/Tidehaven.html`. Reloading starts a new session.

## Explore

- Drag to pan, right-drag or Shift-drag to rotate and tilt. Scroll to zoom toward the pointer. On a touchscreen, drag, pinch and twist.
- Select a building to inspect it. Select a pedestrian, moving vehicle, water taxi or balloon to follow it. Drag to disengage, or press **R** to restore the opening view.
- Use **Q** and **E** to turn, **+** and **−** to zoom, **Space** to pause and **H** to hide or restore the interface. A double-tap also restores it.
- Select the clock to set the time. At 1×, a city hour takes 35 seconds and a day takes 14 minutes. Changing the clock changes daylight and schedules. Construction and active emergency timers use elapsed simulation time.
- Weather starts in automatic mode. Pick a condition to hold it, or switch back to Automatic. Storms include brief lightning flashes.
- Under **Events**, start a fire or road accident. Select the responder beside the event to ride along. Select the incident name to return to the scene.
- Set the clock to Night, choose Clear skies and start a Park festival for fireworks over the water. For a quieter view, follow a water taxi at dawn.

## How it works

The main loop advances the simulation before updating the camera and drawing. Shared state and the street network live in `src/world.ts`. The modules divide the remaining work as follows.

| Files in src | Responsibility |
| --- | --- |
| builder, streets, metro, city | Instanced geometry, roads, procedural façades, rotating wheel and construction |
| traffic, citizens | Directed lane routing, signal cycles, dispatch, crossings, bus travel and individual schedules |
| simulation, effects | Daylight, weather, incident lifetimes, boats, birds, balloon and particle effects |
| render, camera, ui | Depth-based ambient occlusion, shadows, focus blur, picking and controls |

Traffic and footpaths are stylized approximations. Vehicles use lane spacing and crossing reservations. Pedestrians can overlap props or one another in crowded areas. Ordinary vehicles stalled for more than 38 simulation seconds can leave the active fleet to prevent persistent gridlock. Emergency incidents have a timeout if access stays blocked. The parking lots contain decorative cars. The model does not simulate building interiors.

The renderer caps the drawing buffer at about 2.65 million pixels and batches shared geometry. Frame rate depends on the GPU, viewport and browser. The offline package contains license notices for Three.js, Lucide and Nunito Sans.
