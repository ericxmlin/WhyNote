// Generate every launcher asset from the same transparent, square W master.
// Leave app icon corners to the OS. Only browser tabs need a pre-rounded tile.
import sharp from 'sharp'
import { readFile, writeFile } from 'node:fs/promises'
const source = await readFile('public/logo.svg', 'utf8')
const mark = source.slice(source.indexOf('>') + 1, source.lastIndexOf('</svg>'))
function tile(favicon = false, maskable = false) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 392 392" width="1024" height="1024">
  <defs><linearGradient id="paper" x1="0" y1="0" x2=".06" y2="1">
    <stop stop-color="#fff"/><stop offset=".66" stop-color="#fdfdff"/><stop offset="1" stop-color="#f2f4fb"/>
  </linearGradient></defs>
  <rect width="392" height="392" rx="${favicon ? 90 : 0}" fill="url(#paper)"/>
  <g fill="none" transform="${maskable ? 'translate(196 196) scale(0.78) translate(-196 -196)' : 'scale(1)'}">${mark}</g></svg>`)
}
await writeFile('public/favicon.svg', tile(true))
for (const size of [180, 192, 512, 1024]) {
  await sharp(tile(), { density: 144 })
    .resize(size, size)
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile('public/icon-' + size + '.png')
}

// Keep the ribbon tips inside the central safe circle of a maskable PWA tile.
await sharp(tile(false, true))
  .resize(512, 512)
  .removeAlpha()
  .png({ compressionLevel: 9 })
  .toFile('public/icon-maskable.png')
