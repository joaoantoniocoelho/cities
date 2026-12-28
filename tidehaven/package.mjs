// Embed Vite's local production bundle for offline use via a file URL.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const read = (file) => readFileSync(join('dist', file), 'utf8')
const notices = ['three', 'lucide', '@fontsource-variable/nunito-sans']
  .map((name) => name + '\n' + readFileSync(join('node_modules', name, 'LICENSE'), 'utf8'))
  .join('\n')
const html = read('index.html')
  .replace(
    /<script[^>]*src="([^"]+)"[^>]*><\/script>/,
    (_, src) => '<script type="module">' + read(src).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, src) => {
    const css = read(src).replace(
      /url\((?:["']?)\.\/([^)'"?]+\.woff2)["']?\)/g,
      (_, file) =>
        'url(data:font/woff2;base64,' + readFileSync(join('dist', 'assets', file)).toString('base64') + ')',
    )
    return '<style>' + css + '</style>'
  })
writeFileSync('dist/Tidehaven.html', html + '\n<!--\n' + notices.replaceAll('--', '- -') + '\n-->')
