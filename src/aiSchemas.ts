import { z } from 'zod'
import { mistakes, type AnalysisResult, type Diagnosis, type ScanResult, type Solution } from './types'

export const field = z.string().max(500)
export const questionFields = {
  concepts: z.array(field).max(100),
  myWork: z.string().max(20_000),
  myAnswer: z.string().max(5000),
  answer: z.string().max(20_000),
  teacherComments: z.string().max(5000).optional(),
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
  alternatives: z.array(paragraph).max(8).optional(),
  checklist: z.array(paragraph).max(8).optional(),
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
