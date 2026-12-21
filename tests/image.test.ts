import test from 'node:test'
import assert from 'node:assert/strict'
import {
  enhance,
  full,
  imageDimensions,
  inspect,
  isConvex,
  project,
  quarterTurn,
  type Quad,
} from '../src/services/image'

function fixture(width: number, height: number, pixel: (x: number, y: number) => number[]) {
  const out = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      out.set([...pixel(x, y), 255], 4 * (y * width + x))
    }
  return out
}

test('Reject mislabeled images, excessive dimensions and unsupported formats before decoding', () => {
  const buffer = new ArrayBuffer(44)
  const view = new DataView(buffer)
  view.setUint32(0, 0x89504e47)
  view.setUint32(4, 0x0d0a1a0a)
  view.setUint32(12, 0x49484452)
  view.setUint32(16, 4032)
  view.setUint32(20, 3024)
  assert.deepEqual(imageDimensions(buffer, 'image/png'), { width: 4032, height: 3024 })
  assert.throws(() => imageDimensions(buffer, 'image/jpeg'), /format/)
  view.setUint32(20, 16000)
  assert.throws(() => imageDimensions(buffer, 'image/png'), /size/)
  assert.throws(() => imageDimensions(new ArrayBuffer(256), 'image/png'), /format/)
  assert.throws(() => imageDimensions(new ArrayBuffer(8 * 1024 * 1024 + 1), 'image/png'), /size/)
})

test('Cropping preserves full-frame samples, including isolated dark and colored strokes', () => {
  const image = fixture(29, 21, (x, y) => (x === 10 ? [10, 10, 200] : y === 9 ? [0, 0, 0] : [252, 252, 252]))
  const out = new Uint8ClampedArray(image.length)
  project(image, 29, 21, full, out, 29, 21)
  enhance(out, 29, 21, 'original')
  assert.deepEqual(out, image)
  const reversed: Quad = [full[0], full[3], full[2], full[1]]
  assert.equal(isConvex(reversed), false)
  assert.throws(() => project(image, 29, 21, reversed, out, 29, 21), /crop/)
  assert.deepEqual(quarterTurn(full), full)
})

test('Detect a light trapezoidal page against a desk and rectify it with a homography', () => {
  const image = fixture(200, 160, (x, y) => {
    if (y < 25 || y > 135 || x < 19 + y * 0.1 || x > 182 - y * 0.1) return [68, 60, 40]
    if (x >= 50 && x <= 150 && y >= 50 && y <= 110 && y % 10 === 0) return [0, 0, 0]
    return [246, 247, 249]
  })
  const { quad, quality } = inspect(image, 200, 160)
  assert.equal(quality, 'ok')
  assert.ok(isConvex(quad))
  assert.ok(Math.abs(quad[0].x - 0.1) < 0.025 && Math.abs(quad[0].y - 0.15625) < 0.025)
  assert.ok(quad[3].x > quad[0].x && quad[2].x < quad[1].x)
  const out = new Uint8ClampedArray(100 * 70 * 4)
  project(image, 200, 160, quad, out, 100, 70)
  assert.ok(out[(35 * 100 + 6) * 4] > 230)
  assert.ok(out[(35 * 100 + 94) * 4] > 230)
  assert.equal(
    inspect(
      fixture(40, 40, () => [255, 255, 255]),
      40,
      40,
    ).quality,
    'soft',
  )
})

test('Smart enhancement brightens shadows while keeping chroma. Document filter is grayscale.', () => {
  const src = fixture(64, 48, (x, y) =>
    y === 16 ? [22, 55, 185] : x === 29 ? [15, 15, 15] : [180 + x, 180 + x, 180 + x],
  )
  const smart = src.slice(),
    doc = src.slice()
  enhance(smart, 64, 48, 'smart')
  enhance(doc, 64, 48, 'document')
  assert.ok(smart[0] > src[0] + 30)
  assert.ok(smart[16 * 64 * 4 + 2] - smart[16 * 64 * 4] > 140)
  assert.ok(smart[29 * 4] < 35)
  for (let i = 0; i < doc.length; i += 4) assert.ok(doc[i] === doc[i + 1] && doc[i] === doc[i + 2])
  assert.ok(doc[0] > 235 && doc[29 * 4] < 25)
})

test('Estimate baseline direction on a page without a visible paper edge', () => {
  const w = 300,
    h = 200
  const data = fixture(w, h, (x, y) => {
    const rowOffset = y - Math.round(0.07 * x)
    const inText =
      x > 35 && x < 266 && y > 40 && y < 160 && Math.abs((rowOffset % 15) - 6) <= 2 && x % 6 !== 0
    return inText ? [24, 24, 24] : [255, 255, 255]
  })
  const { quad } = inspect(data, w, h)
  const slope = ((quad[1].y - quad[0].y) * h) / ((quad[1].x - quad[0].x) * w)
  assert.ok(Math.abs(slope - 0.07) < 0.01)
})
