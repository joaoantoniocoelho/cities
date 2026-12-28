# Cities

Two living miniature cities that run entirely in the browser, each built by a different AI. Everything is generated in code with Three.js and TypeScript, with no ready-made 3D models.

**[Play with them at cities.joaostoll.com](https://cities.joaostoll.com)**

[![Miúda and Tidehaven side by side](site/img/share.jpg)](https://cities.joaostoll.com)

| City | Built by | Folder |
|---|---|---|
| **Miúda** | Claude Opus 5.6 | [`miuda`](miuda) |
| **Tidehaven** | Astra 6.3 | [`tidehaven`](tidehaven) |

## Run locally

You need Node.js 22.12 or newer. Pick a city:

```bash
cd miuda   # or: cd tidehaven
npm install
npm run dev
```

Controls and code notes are in each city's README.

## The website

The site shows both cities unchanged, plus a page to choose one and a switcher inside each. `build.mjs` puts it together from `site/` and the two projects.

```bash
npm install
npm run setup    # installs both cities
npm run build    # writes dist/
npm run deploy   # builds and publishes to Cloudflare
```
