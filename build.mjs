// Builds both cities from their untouched source and puts the website around them.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = import.meta.dirname
const dist = join(root, 'dist')
const origin = 'https://cities.joaostoll.com'
const summary = 'Two AIs got the same request: build a miniature city that lives on its own in the browser. See what each one made.'
const cities = [
  { id: 'miuda', title: 'Miúda', text: 'A living miniature city in your browser, built by Claude Opus 5.6.' },
  { id: 'tidehaven', title: 'Tidehaven', text: 'A living miniature city in your browser, built by GPT-6.3 Astra.' },
]

const run = (cwd, args) => execFileSync('npx', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] })
const swap = (html, from, to) => {
  if (html.split(from).length !== 2) throw new Error(`Expected exactly one ${from}`)
  return html.replace(from, () => to)
}

rmSync(dist, { recursive: true, force: true })
cpSync(join(root, 'site'), dist, { recursive: true })
mkdirSync(join(dist, 'fonts'))
cpSync(
  join(root, 'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2'),
  join(dist, 'fonts/bricolage.woff2'),
)

for (const { id } of cities) {
  const source = join(root, id)
  const out = join(dist, 'city', id)
  run(source, ['tsc', '--noEmit'])
  run(source, ['vite', 'build', '--base', './', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'])
  const page = join(out, 'index.html')
  writeFileSync(page, swap(readFileSync(page, 'utf8'), '<head>', '<head>\n    <script src="/gate.js"></script>'))
}

// The same page answers at /, /miuda/ and /tidehaven/, so every address can be shared.
const template = readFileSync(join(root, 'site/index.html'), 'utf8')
const page = (path, title, text, view) => {
  const head = `
    <meta name="description" content="${text}" />
    <link rel="canonical" href="${origin}${path}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${origin}${path}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${text}" />
    <meta property="og:image" content="${origin}/img/share.jpg" />
    <meta name="twitter:card" content="summary_large_image" />
  </head>`
  return swap(swap(template, '</head>', head.trimStart()), '%VIEW%', view)
}
const front = page('/', 'One prompt, two cities', summary, 'home')
writeFileSync(join(dist, 'index.html'), front)
writeFileSync(join(dist, '404.html'), front)
for (const { id, title, text } of cities) {
  mkdirSync(join(dist, id))
  writeFileSync(join(dist, id, 'index.html'), page(`/${id}/`, title, text, 'loading'))
}
console.log('Built dist/')
