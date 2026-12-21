import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
page.setDefaultTimeout(7500)
page.on('pageerror', (e) => {
  console.error(e)
  errors.push(e.message)
})
page.on('request', (r) => {
  if (r.url().startsWith('http') && r.url() !== 'http://127.0.0.1/offline') errors.push('Remote URL')
})
try {
  await page.context().setOffline(true)
  await page.route('http://127.0.0.1/offline', (route) =>
    route.fulfill({ path: 'artifacts/WhyBook-Offline.html', contentType: 'text/html; charset=utf-8' }),
  )
  await page.goto('http://127.0.0.1/offline')
  await page.locator('.hero-actions').waitFor()
  await page.locator('.pad-art').evaluate((i) => i.decode())
  await page.getByRole('button', { name: 'Enter Manually', exact: true }).first().click()
  await page.getByLabel('Question text').fill('Offline formula $x^2+1$')
  await page.getByLabel('Title').fill('Local Offline Test')
  await page.getByText('Save Without Analysis', { exact: true }).click()
  await page.getByText('View details').click()
  await page.locator('.dt-root .katex').first().waitFor()
  await page.reload()
  await page.locator('.recent-question').filter({ hasText: 'Local Offline Test' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Single HTML test passed without network, including image, KaTeX and IndexedDB reload.')
} finally {
  await browser.close()
}
