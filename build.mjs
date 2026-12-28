// Builds both cities untouched, then adds the switcher and the chooser page around them.
import { execFileSync } from 'node:child_process'
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = import.meta.dirname
const dist = join(root, 'dist')
const origin = 'https://cities.joaostoll.com'
const cities = [
  { id: 'miuda', name: 'Miúda', maker: 'Claude Opus 5.6' },
  { id: 'tidehaven', name: 'Tidehaven', maker: 'Astra 6.3' },
]

const run = (cwd, args) => execFileSync('npx', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] })
const insert = (html, before, text) => {
  if (html.split(before).length !== 2) throw new Error(`Expected exactly one ${before}`)
  return html.replace(before, () => text + before)
}
const social = (title, description, path) => `
    <link rel="canonical" href="${origin}${path}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${origin}${path}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${origin}/img/share.jpg" />
    <meta name="twitter:card" content="summary_large_image" />
`

rmSync(dist, { recursive: true, force: true })
cpSync(join(root, 'site'), dist, { recursive: true })

for (const city of cities) {
  const source = join(root, city.id)
  const out = join(dist, city.id)
  run(source, ['tsc', '--noEmit'])
  run(source, ['vite', 'build', '--base', './', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'])

  const links = cities
    .map((c) => `<a href="/${c.id}/"${c === city ? ' aria-current="page"' : ''}>${c.name}</a>`)
    .join('')
  let html = readFileSync(join(out, 'index.html'), 'utf8')
  const description = `A living miniature city in your browser, built by ${city.maker}.`
  html = insert(html, '</head>', social(city.name, description, `/${city.id}/`) + '    <link rel="stylesheet" href="/switcher.css" />\n  ')
  html = insert(html, '<div id="ui">', `<nav class="cities ${city.id}" aria-label="Choose a city">${links}</nav>\n    `)
  writeFileSync(join(out, 'index.html'), html)
}

// The chooser sets each name in that city's own typeface.
const font = (id, pattern) => {
  const file = readdirSync(join(dist, id, 'assets')).find((f) => pattern.test(f))
  if (!file) throw new Error(`Font not found for ${id}`)
  return `/${id}/assets/${file}`
}
const chooser = insert(
  readFileSync(join(dist, 'index.html'), 'utf8'),
  '</head>',
  social('Two miniature cities', 'Two living cities, each built by a different AI. Pick one and play with it.', '/'),
)
  .replace('%MIUDA_FONT%', font('miuda', /^gabarito-latin-wght.*woff2$/))
  .replace('%TIDEHAVEN_FONT%', font('tidehaven', /^nunito-sans-latin-wght.*woff2$/))
writeFileSync(join(dist, 'index.html'), chooser)
writeFileSync(join(dist, '404.html'), chooser)
console.log('Built dist/')
