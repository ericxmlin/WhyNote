import { z } from 'zod'
import { imageDimensions } from '../src/services/image'
import { field, questionFields, recognitionOutput, analysisOutput, solutionOutput } from '../src/aiSchemas'
export { recognitionOutput, analysisOutput, diagnosisOutput, solutionOutput } from '../src/aiSchemas'

const maxBytes = 8 * 1024 * 1024

/** The provider only receives a bounded, inline raster. Remote URLs and SVG are never accepted. */
export function validImage(value: string): boolean {
  if (value.length > Math.ceil(maxBytes / 3) * 4 + 32) return false
  const header = /^data:image\/(jpeg|png|webp);base64,/.exec(value)
  if (!header) return false
  const encoded = value.slice(header[0].length)
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false
  const data = Buffer.from(encoded, 'base64')
  if (data.length > maxBytes || data.length < 24) return false
  try {
    const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
    imageDimensions(bytes, 'image/' + header[1])
  } catch {
    return false
  }
  if (header[1] === 'jpeg')
    return data.readUIntBE(0, 3) === 0xffd8ff && data.readUInt16BE(data.length - 2) === 0xffd9
  if (header[1] === 'png') {
    return data.subarray(-12).toString('hex') === '0000000049454e44ae426082'
  }
  return data.readUInt32LE(4) === data.length - 8
}

const image = z.string().refine(validImage)
const course = z.strictObject({
  id: field.min(1),
  system: z.enum([
    'primary',
    'middle',
    'high',
    'china-primary',
    'china-middle',
    'china-high',
    'ap',
    'custom',
  ]),
  name: field.min(1),
  nameEn: field,
  grade: field,
  version: field,
})
const prefs = z.strictObject({
  mode: z.enum(['quick', 'detailed', 'guided']),
  inScope: z.boolean(),
  exam: z.boolean(),
  vocabulary: z.boolean(),
  alternatives: z.boolean().optional(),
  prevention: z.boolean().optional(),
  terminology: z.boolean().optional(),
})
const role = z.enum(['question', 'working', 'answer', 'reference', 'combined'])
const imageFields = {
  primaryRole: role,
  image: z.union([z.literal(''), image]),
  photos: z
    .array(
      z.strictObject({
        role,
        image,
      }),
    )
    .max(4),
}
export const recognizeInput = z
  .strictObject({ ...imageFields, courses: z.array(course).max(200) })
  .refine((q) => !!q.image || q.photos.length > 0)
export const solveInput = z
  .strictObject({
    ...imageFields,
    course,
    prefs,
    ...questionFields,
  })
  .refine(
    (q) =>
      (!!q.image && ['combined', 'question'].includes(q.primaryRole)) ||
      !!q.body.trim() ||
      !!q.diagram.trim() ||
      q.photos.some((p) => p.role === 'question' || p.role === 'combined'),
  )

export type Recognition = z.infer<typeof recognizeInput>
export type Problem = z.infer<typeof solveInput>
export type Action = 'recognize' | 'solve' | 'diagnose'
// Keep strict JSON Schema in sync with the local validator. Older model providers support
// fewer constraints, so lengths and array counts are checked again locally instead.
function portable(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(portable)
  if (schema === null || typeof schema !== 'object') return schema
  const omit = new Set(['$schema', 'maxItems', 'minItems', 'maxLength', 'minLength', 'minimum', 'maximum'])
  const result = Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => !omit.has(key))
      .map(([key, val]) => [key, portable(val)]),
  )
  // Locally accept records from older versions. New model responses must fill every property.
  if (result.type === 'object' && result.properties) result.required = Object.keys(result.properties)
  if ('const' in result) {
    result.enum = [result.const]
    delete result.const
  }
  return result
}
export const responseSchemas = {
  recognize: portable(z.toJSONSchema(recognitionOutput)),
  solve: portable(z.toJSONSchema(solutionOutput)),
  diagnose: portable(z.toJSONSchema(analysisOutput)),
}
