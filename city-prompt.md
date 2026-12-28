Build a beautiful, interactive 3D miniature city simulation that runs entirely in the browser.

The goal is to create a living, breathing city that is genuinely entertaining to watch, even without user interaction. Think of a highly detailed digital diorama with hundreds of small, interconnected events happening simultaneously.

You have complete creative freedom over the implementation, architecture, and artistic direction, as long as you respect the following requirements.

## Visual direction

- Stylized low-poly 3D graphics with a polished, charming aesthetic.
- Isometric perspective with an orthographic camera.
- Vibrant but cohesive color palette.
- Soft shadows, ambient occlusion, warm lighting and subtle atmospheric effects.
- A miniature, toy-like appearance with a subtle tilt-shift effect.
- Procedurally generated buildings with architectural variety and recognizable details.
- Everything should feel intentionally designed, visually cohesive and alive.

The city should look impressive from the very first frame.

## City

Create a complete city containing:

- Residential neighborhoods
- Commercial districts
- Downtown skyscrapers
- Industrial areas
- Parks and playgrounds
- A river with bridges
- A hospital
- A police station
- A fire station
- Pedestrian crossings
- Traffic lights
- Bus stops
- Streetlights
- Trees, benches, fences and other street details
- Construction sites
- Parking lots

Avoid repetitive layouts and identical buildings. Give each neighborhood its own visual identity.

## Traffic simulation

Implement a functioning traffic system with autonomous vehicles.

- Cars following roads and respecting lanes
- Working traffic lights
- Vehicles stopping at intersections
- Vehicles yielding to pedestrians
- Traffic congestion
- Buses following routes and stopping at bus stops
- Trucks transporting goods
- Emergency vehicles with flashing lights
- Occasional traffic accidents
- Ambulances responding to accidents
- Traffic recovering after incidents

Vehicles should have destinations and follow logical routes rather than moving randomly.

## Citizens

Simulate individual citizens with daily routines.

- Walking along sidewalks
- Crossing streets at pedestrian crossings
- Going to work
- Returning home
- Visiting parks
- Waiting for buses
- Entering and leaving buildings
- Reacting to weather and nearby events

Citizens should have individual destinations, behaviors and schedules.

## Dynamic world

Implement a continuous day and night cycle.

- Sunrise and sunset
- Moving shadows
- Streetlights turning on at night
- Individual building windows lighting up
- Vehicle headlights and taillights
- Changing traffic patterns throughout the day
- Rain with visible effects on the environment
- Clouds moving across the city
- Occasional thunderstorms
- Birds flying over the city

The city should feel noticeably different at different times of day.

## Emergent events

Create occasional events that produce visible consequences throughout the simulation.

Examples:

- A building catches fire and firefighters respond
- A traffic accident creates congestion
- An ambulance navigates through traffic
- A construction project gradually becomes a finished building
- Rush hour creates traffic jams
- Rain causes pedestrians to change their behavior
- A power outage affects part of the city
- A public event attracts a crowd to a park

Events should interact with other systems whenever possible.

## Interaction

Allow the user to:

- Pan, rotate and zoom the camera smoothly
- Click on buildings, vehicles and citizens to inspect them
- Follow an individual vehicle or citizen
- Change simulation speed
- Pause and resume the simulation
- Change the weather
- Control the time of day
- Trigger events manually
- Hide the entire interface for cinematic viewing

## Interface

Create a minimal, elegant interface that complements the visual style of the city.

Include:

- Current simulation time
- Population
- Traffic conditions
- Weather
- Active events
- Simulation speed controls

Keep the city as the main focus. Avoid large dashboards, unnecessary panels and excessive text.

## Technical requirements

- Use Three.js and TypeScript.
- Use Vite for local development.
- Run entirely in the browser.
- No backend or external API keys.
- Generate all 3D models and geometry programmatically.
- Do not download or use pre-made 3D models.
- Use instanced rendering and other optimization techniques where appropriate.
- Target smooth performance at 60 FPS on a modern laptop.
- Support responsive layouts.
- Make the project runnable with npm install and npm run dev.

## Priorities

In order of importance:

1. Exceptional visual quality.
2. A convincing sense of life and movement.
3. Interesting interactions between simulation systems.
4. Smooth animations and performance.
5. Depth and complexity of the simulation.
6. Clean and maintainable code.

If necessary, prioritize the quality of implemented features over the total number of features.

## Execution

Work autonomously until the project is complete.

You may use subagents, install dependencies, run commands, inspect the browser, take screenshots and iterate on your implementation.

Do not ask me questions or wait for approval. Make reasonable creative and technical decisions yourself.

Regularly inspect the rendered result in the browser. Identify visual problems, improve the composition, fix broken behaviors and refine the overall experience.

Do not stop after producing a basic functional prototype. Continue improving the city until it feels like a polished, cohesive and visually impressive simulation.

The final result should be something people would stop scrolling to watch on social media.

Surprise me.
