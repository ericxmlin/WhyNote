import { z } from 'zod'
import { imageDimensions } from '../src/services/image'
import { mistakes, type AnalysisResult, type Diagnosis, type ScanResult, type Solution } from '../src/types'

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
const field = z.string().max(500)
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
})
const questionFields = {
  concepts: z.array(field).max(100),
  myWork: z.string().max(20_000),
  myAnswer: z.string().max(5000),
  answer: z.string().max(20_000),
  title: field,
  body: z.string().max(20_000),
  options: z.array(z.string().max(2_000)).max(30),
  originalLang: z.string().max(60),
  unit: field,
  topic: field,
  objective: field,
  type: z.string().max(120),
  difficulty: z.int().min(1).max(5),
  vocabulary: z.array(field).max(100),
  diagram: z.string().max(5_000),
  uncertain: z.array(field).max(50),
}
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
export const recognitionOutput: z.ZodType<ScanResult> = z.strictObject({
  ...questionFields,
  courseIds: z.array(field).max(10),
  suggestedCourse: field,
  suggestedCurriculum: field,
  suggestedGrade: field,
})
const paragraph = z.string().max(12_000)
export const solutionOutput: z.ZodType<Solution> = z.strictObject({
  analysis: paragraph,
  concepts: paragraph,
  approach: paragraph,
  steps: z.array(paragraph).max(60),
  final: paragraph.min(1),
  mistakes: paragraph,
  summary: paragraph,
  examAnswer: paragraph,
  hints: z.array(paragraph).max(8),
  vocabulary: z.array(field).max(100),
})

export const diagnosisOutput: z.ZodType<Diagnosis> = z.strictObject({
  version: z.literal(1),
  analysisStatus: z.enum([
    'correct',
    'mistake_identified',
    'possible_mistake',
    'insufficient_evidence',
    'incomplete_question',
    'recognition_uncertain',
  ]),
  course: field,
  topic: field,
  studentAnswer: z.string().max(5000),
  correctAnswer: paragraph,
  steps: z
    .array(
      z.strictObject({
        stepNumber: z.int().min(1),
        content: z.string().min(1).max(20_000),
        status: z.enum(['correct', 'incorrect', 'uncertain', 'unknown']),
        feedback: paragraph.min(1),
      }),
    )
    .max(60),
  firstIncorrectStep: z.int().min(1).nullable(),
  mistakeCategory: z.enum(mistakes).nullable(),
  mistakeTitle: field,
  evidence: paragraph,
  whyItHappened: paragraph,
  howToFix: paragraph,
  takeaway: paragraph,
  keyConcepts: z.array(field).max(100),
  needsClarification: z.boolean(),
})
export const analysisOutput: z.ZodType<AnalysisResult> = z.strictObject({
  diagnosis: diagnosisOutput,
  solution: solutionOutput,
})

// Keep strict JSON Schema in sync with the local validator. Older model providers support
// fewer constraints, so lengths and array counts are checked again locally instead.
function portable(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(portable)
  if (schema === null || typeof schema !== 'object') return schema
  const omit = new Set(['$schema', 'maxItems', 'minItems', 'maxLength', 'minLength', 'minimum', 'maximum'])
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => !omit.has(key))
      .map(([key, val]) => [key, portable(val)]),
  )
}
export const responseSchemas = {
  recognize: portable(z.toJSONSchema(recognitionOutput)),
  solve: portable(z.toJSONSchema(solutionOutput)),
  diagnose: portable(z.toJSONSchema(analysisOutput)),
}
