import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const url = process.env.WHYBOOK_PAGES_URL || 'http://127.0.0.1:4187/WhyNote/'
const server = process.env.WHYBOOK_PAGES_URL
  ? null
  : spawn(process.execPath, ['scripts/serve.mjs', '--pages'], { env: { ...process.env, PORT: '4187' } })
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(18000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url().split('?')[0])
  })
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(url)) errors.push('Outside Pages scope')
  })
  if (server)
    await page.addInitScript(() => localStorage.setItem('whybook.demo.v1', '{"saved":[1],"done":[1]}'))
  const response = await page.goto(url)
  assert.equal(response.status(), 200)
  const entry = readFileSync('dist-pages/index.html', 'utf8').match(/src="([^"]*assets\/index-[^"]+\.js)"/)[1]
  assert((await response.text()).includes(entry), 'Different build at ' + url)
  await page.locator('.focus-card').waitFor()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const meta = await page.evaluate(async () => {
    const sw = await navigator.serviceWorker.ready
    const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json()
    for (const src of [document.querySelector('link[rel=icon]').href, ...m.icons.map((i) => i.src)]) {
      const img = new Image()
      img.src = src
      await img.decode()
    }
    await Promise.all([...document.images].map((i) => i.decode()))
    await document.fonts.ready
    return [sw.scope, sw.active.scriptURL, m.start_url, m.scope]
  })
  assert.deepEqual(meta, [url, url + 'sw.js', '/WhyNote/', '/WhyNote/'])
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await delay(85)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  if (server) {
    await page.locator('.bottom').getByRole('button', { name: 'Profile' }).click()
    await page.getByText('Previous demo progress').click()
    await page.getByText('Saved · Retry correct').waitFor()
  }
  await page.reload()
  await page.locator('.focus-card').waitFor()
  await page.locator('.recent-question').first().click()
  await page.locator('.dt-root .katex').first().waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await (await navigator.serviceWorker.ready).update()
  })
  await page.context().setOffline(true)
  await page.reload()
  await page.locator('.wordmark img').evaluate((img) => img.decode())
  await page.locator('.focus-card').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS', url, '200,', entry, 'guest, PWA scope/update, assets, layouts, math and offline reload')
} finally {
  server?.kill()
  await browser.close()
}
