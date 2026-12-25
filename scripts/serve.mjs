// Local-only zero-dependency reader for the bundled dist folder.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
const types = {
  '.zip': 'application/zip',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
}
const pages = process.argv.includes('--pages')
const base = pages ? '/WhyNote/' : '/'
const root = resolve(pages ? 'dist-pages' : 'dist')
const port = Number(process.env.PORT || 4173)
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    if (!url.pathname.startsWith(base)) throw Error()
    const file = resolve(root, decodeURIComponent(url.pathname.slice(base.length)) || 'index.html')
    const type = types[extname(file)]
    if (!file.startsWith(root + sep) || !type || !['GET', 'HEAD'].includes(req.method)) throw Error()
    const data = await readFile(file)
    res.writeHead(200, {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    })
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})
server.listen(port, '127.0.0.1', () => console.log('WhyBook · http://127.0.0.1:' + port + base))
