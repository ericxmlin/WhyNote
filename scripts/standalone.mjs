// Offline guest-only build, independent of live deployment settings.
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const out = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  platform: 'browser',
  write: false,
  minify: true,
  format: 'iife',
  outdir: 'artifacts',
  legalComments: 'inline',
  target: 'es2022',
  define: { 'import.meta.env': '{"VITE_MODE":"demo","PROD":false}', 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' },
})
const files = (ext) => out.outputFiles.find((f) => f.path.endsWith(ext)).text
const js = files('.js').replaceAll(/<\/script/gi, '<\\/script')
let html = (await readFile('index.html', 'utf8'))
  .replace('</head>', () => '<style>' + files('.css') + '</style></head>')
  .replace('<script type="module" src="/src/main.tsx"></script>', () => '<script>' + js + '</script>')
  .replace(/<link rel="apple-touch-icon"[^>]+>/g, '')
for (const [asset, type] of [
  ['logo.svg', 'svg+xml'],
  ['favicon.svg', 'svg+xml'],
  ['avatar.svg', 'svg+xml'],
  ['notebook.webp', 'webp'],
  ['notebook.svg', 'svg+xml'],
]) {
  const data = (await readFile('public/' + asset)).toString('base64')
  html = html
    .replaceAll('/' + asset + '?wb=w', '/' + asset)
    .replaceAll('/' + asset, 'data:image/' + type + ';base64,' + data)
}
await mkdir('artifacts', { recursive: true })
await writeFile('artifacts/WhyBook-Offline.html', html)
console.log('artifacts/WhyBook-Offline.html')
