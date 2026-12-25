import assert from 'node:assert/strict'
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
const base = '/WhyNote/'
const dir = 'dist-pages/'
const read = (p) => readFileSync(dir + p, 'utf8')
const files = readdirSync(dir, { recursive: true }).filter((p) => !lstatSync(dir + p).isDirectory())
for (const path of files) {
  assert(lstatSync(dir + path).isFile())
  assert(
    /^(?:\.nojekyll|index\.html|(?:sw|workbox-[\w-]+)\.js|manifest\.webmanifest|(?:avatar|favicon|notebook|logo)\.svg|notebook\.webp|icon-(?:\d+|maskable)\.png|assets\/[\w.-]+\.(?:css|js|woff2?|ttf))$/.test(
      path,
    ),
    'Unexpected file: ' + path,
  )
  if (/\.(html|js|webmanifest|svg|css)$/.test(path)) {
    assert(
      !/(?:sk-(?:proj-)?[A-Za-z0-9_-]{25,}|AIza[\w-]{32}|-----BEGIN .*PRIVATE KEY|github_pat_|ghp_[a-zA-Z0-9]{30}|sb_secret_[A-Za-z0-9_-]{12}|wb_[A-Za-z0-9_-]{35})/.test(
        read(path),
      ),
      'Inspect credentials in ' + path,
    )
  }
}
function asset(path) {
  assert(path.startsWith(base) && files.includes(path.slice(base.length).split('?')[0]), path)
}
for (const m of read('index.html').matchAll(/(?:href|src)="([^"]+)"/g)) asset(m[1])
for (const file of files.filter((f) => f.endsWith('.css'))) {
  for (const m of read(file).matchAll(/url\(["']?([^"')]+)["']?\)/g))
    if (!m[1].startsWith('data:')) asset(m[1])
}
const manifest = JSON.parse(read('manifest.webmanifest'))
for (const field of ['id', 'scope', 'start_url']) assert.equal(manifest[field], base)
manifest.icons.forEach((icon) => asset(icon.src))
assert(read('sw.js').includes(base + 'index.html'))
writeFileSync(dir + '.nojekyll', '')
console.log('Validated Pages assets, CSS, manifest, navigation, and public file list.')
