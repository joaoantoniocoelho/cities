# Miúda: what's in the city

A miniature city that lives on its own in the browser. Every model, light and sound is generated in code, with no ready-made 3D models, textures or audio.

## Highlights

1. **Every resident is a person.** There are 920 of them, each with a different name, an age and a home. Click someone to see who they are, where they live and what they are doing, such as "Bento Rocha, designer, 47, enjoying the square".
2. **The systems react to each other.** In a crash, the car in front brakes and the one behind sees it too late. Traffic steers around it, onlookers stop, the ambulance pushes through, the police arrive and a tow truck clears the road.
3. **Rain at night.** Wet asphalt reflects signs, headlights and streetlights, and many people open umbrellas.
4. **Cinema mode.** Press `C` and the camera becomes a director: it looks for what is happening, follows buses and people, and cuts between shots by itself.
5. **The city is a cutaway model.** The sides show layers of earth, the metro passing through its tunnel, a fossil and a hidden treasure chest. The river ends in a waterfall.
6. **Buildings that really go up.** Two sites grow floor by floor, with cranes and workers. Steel deliveries speed up the work. Finished buildings are later demolished to make way for the next project.
7. **Power cuts with consequences.** Part of the city goes dark and its traffic lights flash until the repair truck arrives. Lightning can cause one too.

## In numbers

| | |
|---|---|
| Residents | 920, with 521 in day jobs and 42 on the night shift |
| Occupations | 37 |
| Dogs out with their owners | 71 |
| Blocks | 30 |
| Buildings and houses | 79 |
| Vehicles | 201, of 15 types |
| Trees | 828 |
| Streetlights | 289 |
| Code | about 4,700 lines of TypeScript |

## Everything in it

### City
- Neighbourhoods with their own character: houses, terraces, apartment blocks, old town, skyscrapers, shops and industry
- Hospital, police station, fire station, school, city hall, church, cinema, shopping centre, power plant and train station
- A river with different styles of bridge, parks, playgrounds, a duck pond, a sports court and a football pitch
- Ferris wheel, carousel, windmill and concert stage

### Traffic
- Cars with destinations and routes that change lanes, avoid obstacles and park
- Traffic lights, pedestrian crossings and right of way for people crossing
- Two bus lines with 22 stops, queues, boarding and alighting
- Taxis, delivery trucks and an ice cream van
- Morning and late-afternoon rush hours
- Sirens clear the way: cars pull over and junctions are held open

### Residents
- They work, study, eat out, visit the park and go home
- They choose between walking, driving and the bus, and give up if the bus takes too long
- They stop to watch fires, crashes and fireworks
- Anyone without an umbrella may run back home

### Weather and time
- A full day in 12 minutes, with sunrise, sunset and moving shadows
- Windows, streetlights and headlights that come on at night
- Clear skies, clouds, rain, thunderstorms with lightning, and snow that settles

### Events
- Fires with an evacuation, fire engines, water jets and building repairs
- Crashes, power cuts, park concerts, fireworks and construction
- They happen on their own or when you trigger them

### Details to look for
- A train that circles the city and calls at the station
- Boats on the river, flocks of birds and a balloon on calm days
- Rooftop signs shaped like a pizza, a flower and a musical note

### Controls and interface
- Smooth pan, rotate and zoom
- Click for details, and follow any person or vehicle
- Pause, or speed up to 8×
- Choose the time and the weather
- Hide everything for recording
- Ambient sound generated in code: traffic, rain, sirens, birds, thunder and the concert music

### Technology
- Three.js, TypeScript and Vite, with no backend
- Miniature effect made with depth-based blur
- 60 frames per second on a MacBook Air M5. Quality steps down by itself on slower machines

## Development in numbers

Measured from the session log, from the request being sent to the city being delivered, on 28 December 2026. This document is not included.

| | |
|---|---|
| Model | Claude Opus 5.6, high effort, in Claude Code |
| User requests | 1, with no questions or corrections along the way |
| Total time | 46 minutes |
| Model calls | 44 |
| Subagents | none |
| Actions run | 72: 44 commands, 26 image reads and 2 auxiliary |
| Commands with a browser test or capture | 19 |
| Automatic context summaries | 1, when the conversation grew too long |
| Final code | 35 TypeScript files, about 4,700 lines |

### Tokens and cost

| Type | Tokens | Price per million | Cost |
|---|---:|---:|---:|
| New input | 1,834 | US$4.00 | US$0.01 |
| Cache write (1 hour) | 607,953 | US$8.00 | US$4.86 |
| Cache read | 9,259,521 | US$0.20 | US$1.85 |
| Output | 344,044 | US$20.00 | US$6.88 |
| **Total** | **10,213,352** | | **US$13.60** |

- The cost is an estimate from the public API price list, not a charge. Subscription plans do not pay per token.
- About 91% of the tokens are cache reads: the same conversation read again at each step.
- 71,438 of the output tokens were reasoning.
- No other paid service was used.

## Good scenes to record

| Scene | How to get it |
|---|---|
| Rainy night downtown | Set the weather to Storm and the clock to about 22:00, then zoom in on the skyscrapers |
| Concert in the park | Star menu, Park concert, at about 20:00 |
| A whole day in seconds | 8× speed, wide view |
| Fireworks | Star menu, Fireworks, at night |
| Hands-free video | Press `C` |

## Limitations

- Tested at a simulated phone size, not on a real device
- Long queues still form at rush hour, and emergency services are sometimes slow to arrive
