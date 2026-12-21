// Local, deterministic resampling only. No generative inpainting or text reconstruction.
export type Point = { x: number; y: number }
export type Quad = [Point, Point, Point, Point]
export type Filter = 'original' | 'smart' | 'document'
export type Quality = 'soft' | 'glare' | 'edge' | 'ok'
export const full: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]
const limit = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const norm = (x: number, y: number) => ({ x: limit(x), y: limit(y) })
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
const luminance = (data: Uint8ClampedArray, i: number) =>
  (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8
const maxInput = 8 * 1024 * 1024

// Verify the container and encoded dimensions before attempting to allocate a canvas.
export function imageDimensions(buf: ArrayBuffer, mime: string) {
  const v = new DataView(buf)
  const str = (i: number, n: number) => String.fromCharCode(...new Uint8Array(buf, i, n))
  if (buf.byteLength < 26 || buf.byteLength > maxInput) throw Error('size')
  let type = '',
    width = 0,
    height = 0
  if (v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && str(12, 4) === 'IHDR') {
    type = 'image/png'
    width = v.getUint32(16)
    height = v.getUint32(20)
  } else if (str(0, 4) === 'RIFF' && str(8, 4) === 'WEBP') {
    type = 'image/webp'
    const tag = str(12, 4)
    if (tag === 'VP8X' && buf.byteLength >= 30 && !(v.getUint8(20) & 2)) {
      width = (v.getUint32(24, true) & 0xffffff) + 1
      height = (v.getUint32(26, true) >>> 8) + 1
    } else if (tag === 'VP8 ' && buf.byteLength >= 30) {
      width = v.getUint16(26, true) & 0x3fff
      height = v.getUint16(28, true) & 0x3fff
    } else if (tag === 'VP8L') {
      const size = v.getUint32(21, true)
      width = (size & 0x3fff) + 1
      height = ((size >>> 14) & 0x3fff) + 1
    }
  } else if (v.getUint16(0) === 0xffd8) {
    type = 'image/jpeg'
    for (let i = 2; i + 9 < v.byteLength && v.getUint8(i) === 255;) {
      const marker = v.getUint8(i + 1)
      if (marker === 255) {
        i++
        continue
      }
      if (marker === 0xda || marker === 0xd9) break
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        width = v.getUint16(i + 7)
        height = v.getUint16(i + 5)
        break
      }
      i += 2 + v.getUint16(i + 2)
    }
  }
  if (!type || !width || !height || (mime && mime !== type)) throw Error('format')
  if (width * height > 48000000 || Math.max(width, height) > 16384) throw Error('size')
  return { width, height }
}

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw Error('canvas')
  return ctx
}

async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

function jpeg(ctx: CanvasRenderingContext2D) {
  for (const q of [0.96, 0.89, 0.8, 0.68]) {
    const out = ctx.canvas.toDataURL('image/jpeg', q)
    if (out.startsWith('data:image/jpeg;') && out.length < Math.floor((5 * 1024 * 1024 * 4) / 3)) return out
  }
  throw Error('size')
}

// Produce an unfiltered master with normalized EXIF orientation. Canvas serialization
// also removes GPS and other metadata. Never overwrite it during an edit.
export async function fileToImage(file: File, maxSide = 2560) {
  if (!file.size || file.size > maxInput) throw Error('size')
  imageDimensions(await file.arrayBuffer(), file.type)
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const { naturalWidth: w, naturalHeight: h } = image
    if (!w || !h || w * h > 48000000) throw Error('size')
    const scale = Math.min(1, limit(maxSide, 1, 2560) / Math.max(w, h))
    const ctx = surface(w * scale, h * scale)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
    return jpeg(ctx)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function isConvex(quad: Quad) {
  return quad.every(
    (v, i) =>
      v.x >= 0 &&
      v.x <= 1 &&
      v.y >= 0 &&
      v.y <= 1 &&
      cross(v, quad[(i + 1) % 4], quad[(i + 2) % 4]) > 0.001 &&
      distance(v, quad[(i + 1) % 4]) > 0.018,
  )
}

export function quarterTurn(q: Quad): Quad {
  return [q[3], q[0], q[1], q[2]].map(({ x, y }) => ({ x: 1 - y, y: x })) as Quad
}

export async function orient(source: string, turns: number, side = 2560) {
  const image = await loadImage(source)
  const scale = Math.min(1, side / Math.max(image.width, image.height))
  const w = image.width * scale,
    h = image.height * scale
  const ctx = surface(turns % 2 ? h : w, turns % 2 ? w : h)
  ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2)
  ctx.rotate((turns * Math.PI) / 2)
  ctx.drawImage(image, -w / 2, -h / 2, w, h)
  ctx.resetTransform()
  return ctx.canvas
}

// Otsu foreground split: select the largest bright connected component.
// Reject unreliable small, concave or irregular estimates and fall back to ink bounds.
function paper(luma: Uint8Array, w: number, h: number): Quad | undefined {
  const hist = new Uint32Array(256)
  let total = 0
  for (const n of luma) {
    hist[n]++
    total += n
  }
  let count = 0,
    sum = 0,
    best = 0,
    threshold = 0,
    contrast = 0
  for (let n = 0; n < 255; n++) {
    count += hist[n]
    sum += n * hist[n]
    if (!count || count === luma.length) continue
    const diff = (total - sum) / (luma.length - count) - sum / count
    const score = count * (luma.length - count) * diff * diff
    if (score > best) {
      best = score
      threshold = n
      contrast = diff
    }
  }
  if (contrast < 35) return
  const seen = new Uint8Array(luma.length)
  const queue = new Int32Array(luma.length)
  let largest = 0
  let result: Quad | undefined
  function visit(i: number, tail: number) {
    if (!seen[i] && luma[i] > threshold) {
      seen[i] = 1
      queue[tail++] = i
    }
    return tail
  }
  for (let i = 0; i < luma.length; i++) {
    if (seen[i] || luma[i] <= threshold) continue
    let tail = visit(i, 0)
    const scores = [-Infinity, -Infinity, -Infinity, -Infinity]
    const corners = [] as unknown as Quad
    for (let head = 0; head < tail; head++) {
      const p = queue[head],
        x = p % w,
        y = (p / w) | 0
      if (x > 0) tail = visit(p - 1, tail)
      if (x < w - 1) tail = visit(p + 1, tail)
      if (y > 0) tail = visit(p - w, tail)
      if (y < h - 1) tail = visit(p + w, tail)
      for (let k = 0; k < 4; k++) {
        const s = (k === 1 || k === 2 ? x : -x) + (k < 2 ? -y : y)
        if (s > scores[k]) {
          scores[k] = s
          corners[k] = { x, y }
        }
      }
    }
    if (tail <= Math.max(largest, 0.2 * luma.length)) continue
    largest = tail
    const q = corners.map(({ x, y }) => norm((x + 0.5) / w, (y + 0.5) / h)) as Quad
    const area = (cross(q[0], q[1], q[2]) + cross(q[0], q[2], q[3])) / 2
    const coverage = tail / (area * luma.length)
    if (!isConvex(q) || area > 0.95 || coverage < 0.68 || coverage > 1.07) continue
    const center = q.reduce((p, v) => ({ x: p.x + v.x / 4, y: p.y + v.y / 4 }), { x: 0, y: 0 })
    result = q.map((v) => norm(v.x + (v.x - center.x) * 0.025, v.y + (v.y - center.y) * 0.025)) as Quad
  }
  return result
}

function inkBox(points: Point[], w: number, h: number): Quad {
  if (points.length < 12) return full
  // Deskew only when projection onto rows gives a strong, unambiguous improvement.
  const rows = new Uint32Array(h + 2 * w + 2)
  let best = 0,
    baseline = 0,
    slope = 0
  for (let deg = -8; deg <= 8; deg += 0.5) {
    rows.fill(0)
    const m = Math.tan((deg * Math.PI) / 180)
    for (const p of points) rows[Math.round(p.y - p.x * m + w)]++
    let score = 0
    for (const n of rows) score += n * n
    if (deg === 0) baseline = score
    if (score > best) {
      best = score
      slope = m
    }
  }
  if (best < baseline * 1.28 || points.length < 100) slope = 0
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  for (const p of points) {
    const x = p.x + p.y * slope,
      y = p.y - p.x * slope
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const pad = Math.max(5, Math.min(w, h) * 0.06)
  const corner = (x: number, y: number) =>
    norm((x - y * slope) / (1 + slope * slope) / w, (y + x * slope) / (1 + slope * slope) / h)
  const box: Quad = [
    corner(x0 - pad, y0 - pad),
    corner(x1 + pad, y0 - pad),
    corner(x1 + pad, y1 + pad),
    corner(x0 - pad, y1 + pad),
  ]
  return isConvex(box) && cross(box[0], box[1], box[2]) > 0.08 ? box : full
}

// The warnings are heuristics, never a claim that all conditions have been captured.
export function inspect(data: Uint8ClampedArray, w: number, h: number): { quad: Quad; quality: Quality } {
  const luma = new Uint8Array(w * h)
  let clipped = 0,
    bright = 0,
    edges = 0,
    edgeRisk = 0,
    sharpness = 0
  for (let i = 0; i < w * h; i++) {
    luma[i] = luminance(data, 4 * i)
    if (luma[i] >= 252) clipped++
    if (luma[i] >= 180 && luma[i] < 246) bright++
  }
  const points: Point[] = []
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        n = luma[i]
      const diff = luma[i - 1] + luma[i + 1] + luma[i - w] + luma[i + w] - 4 * n
      if (Math.abs(diff) > 15) {
        sharpness += Math.abs(diff)
        edges++
      }
      const radius = Math.min(5, x, y, w - x - 1, h - y - 1)
      const local = Math.max(luma[i - radius], luma[i + radius], luma[i - w * radius], luma[i + w * radius])
      if (local - n > 26 && diff > 1) {
        if (x < 3 || x > w - 4 || y < 3 || y > h - 4) edgeRisk++
        points.push({ x, y })
      }
    }
  const quad = paper(luma, w, h) ?? inkBox(points, w, h)
  const quality: Quality =
    points.length < 10 || !edges || sharpness / edges < 34
      ? 'soft'
      : clipped > w * h * 0.018 && clipped < w * h * 0.3 && bright > w * h * 0.35
        ? 'glare'
        : edgeRisk > 6
          ? 'edge'
          : 'ok'
  return { quad, quality }
}

// Inverse projective mapping from a rectangle into an ordered quadrilateral.
// Bilinear sampling preserves fractional positions of thin strokes.
export function project(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  q: Quad,
  dst: Uint8ClampedArray,
  W: number,
  H: number,
) {
  if (!isConvex(q)) throw Error('crop')
  const [p0, p1, p2, p3] = q
  const dx1 = p1.x - p2.x,
    dx2 = p3.x - p2.x,
    dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y,
    dy2 = p3.y - p2.y,
    dy3 = p0.y - p1.y + p2.y - p3.y
  const det = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / det,
    k = (dx1 * dy3 - dx3 * dy1) / det
  const a = p1.x * (1 + g) - p0.x,
    b = p3.x * (1 + k) - p0.x,
    d = p1.y * (1 + g) - p0.y,
    e = p3.y * (1 + k) - p0.y
  for (let row = 0; row < H; row++) {
    const v = (row + 0.5) / H
    for (let col = 0; col < W; col++) {
      const u = (col + 0.5) / W,
        z = 1 + u * g + v * k
      const x = limit(((a * u + b * v + p0.x) * w) / z - 0.5, 0, w - 1)
      const y = limit(((d * u + e * v + p0.y) * h) / z - 0.5, 0, h - 1)
      const ix = x | 0,
        iy = y | 0,
        fx = x - ix,
        fy = y - iy
      const i = 4 * (ix + iy * w),
        right = ix < w - 1 ? 4 : 0,
        down = iy < h - 1 ? 4 * w : 0
      const out = (row * W + col) * 4
      for (let c = 0; c < 3; c++) {
        const s = i + c
        dst[out + c] =
          (src[s] * (1 - fx) + src[s + right] * fx) * (1 - fy) +
          (src[s + down] * (1 - fx) + src[s + down + right] * fx) * fy
      }
      dst[out + 3] = 255
    }
  }
}

// Estimate local paper brightness at the 85th percentile of each tile, then
// interpolate between tiles. Avoid chroma correction and hard thresholding in smart mode.
export function enhance(data: Uint8ClampedArray, w: number, h: number, mode: Filter) {
  if (mode === 'original') return
  const y = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) y[i] = luminance(data, 4 * i)
  const step = Math.max(12, Math.round(Math.min(w, h) / 14))
  const cols = Math.ceil(w / step),
    rows = Math.ceil(h / step),
    bg = new Uint8Array(cols * rows)
  const hist = new Uint32Array(256)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      hist.fill(0)
      let count = 0
      for (let j = r * step; j < Math.min((r + 1) * step, h); j += 2) {
        for (let i = c * step; i < Math.min((c + 1) * step, w); i += 2) {
          hist[y[j * w + i]]++
          count++
        }
      }
      let n = 255,
        remaining = count * 0.15
      while (n > 134 && (remaining -= hist[n]) > 0) n--
      bg[r * cols + c] = n
    }
  for (let j = 0; j < h; j++) {
    const ty = limit((j + 0.5) / step - 0.5, 0, rows - 1),
      r = ty | 0,
      fy = ty - r
    const next = r < rows - 1 ? cols : 0
    for (let i = 0; i < w; i++) {
      const tx = limit((i + 0.5) / step - 0.5, 0, cols - 1),
        c = tx | 0,
        fx = tx - c
      const p = r * cols + c,
        right = c < cols - 1 ? 1 : 0
      const paper =
        (bg[p] * (1 - fx) + bg[p + right] * fx) * (1 - fy) +
        (bg[p + next] * (1 - fx) + bg[p + next + right] * fx) * fy
      const pixel = j * w + i,
        n = y[pixel],
        at = 4 * pixel
      let diff = 0
      if (i && j && i < w - 1 && j < h - 1)
        diff = n - (y[pixel - 1] + y[pixel + 1] + y[pixel - w] + y[pixel + w]) * 0.25
      // Mild smoothing for sensor noise, bounded unsharp mask on larger edges.
      const clean = n + (Math.abs(diff) < 6 ? -diff * 0.35 : limit(diff * 0.2, -14, 14))
      if (mode === 'document') {
        const value = limit((clean / paper - 0.76) * 7.5 + 0.5)
        data[at] = data[at + 1] = data[at + 2] = 255 * value
      } else {
        const chroma =
          Math.max(data[at], data[at + 1], data[at + 2]) - Math.min(data[at], data[at + 1], data[at + 2])
        const gain = 1 + (254 / paper - 1) * 0.88 * (1 - 0.72 * limit(chroma / 48))
        const delta = (clean * gain - 180) * 1.07 + 182 - n
        for (let l = 0; l < 3; l++) data[at + l] += delta
      }
    }
  }
}

export function renderCrop(canvas: HTMLCanvasElement, q: Quad, mode: Filter, maxSide = 2200) {
  const { width: w, height: h } = canvas
  const p = q.map(({ x, y }) => ({ x: x * w, y: y * h }))
  const width = Math.max(distance(p[0], p[1]), distance(p[3], p[2]))
  const height = Math.max(distance(p[0], p[3]), distance(p[1], p[2]))
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const ctx = surface(width * scale, height * scale)
  const output = ctx.createImageData(ctx.canvas.width, ctx.canvas.height)
  const source = canvas.getContext('2d')!.getImageData(0, 0, w, h)
  project(source.data, w, h, q, output.data, output.width, output.height)
  enhance(output.data, output.width, output.height, mode)
  ctx.putImageData(output, 0, 0)
  return jpeg(ctx)
}
