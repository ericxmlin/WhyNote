import type { AnalysisResult, Diagnosis, Solution } from '../src/types'
import { submittedSteps } from './prompts'
import { ApiError } from './providers'
import { analysisOutput, solutionOutput, type Problem } from './schemas'

function invalidProvider(): never {
  throw new ApiError(502, 'unavailable')
}

export function checkSolution(raw: unknown, input: Problem): Solution {
  const result = solutionOutput.safeParse(raw)
  if (!result.success || !result.data.final.trim()) invalidProvider()
  const solution = result.data
  if (!input.prefs.vocabulary) solution.vocabulary = []
  if (!input.prefs.exam) solution.examAnswer = ''
  if (!input.prefs.alternatives && solution.alternatives) solution.alternatives = []
  if (input.prefs.prevention === false && solution.checklist) solution.checklist = []
  if (input.prefs.mode === 'guided' && !solution.hints.some((h) => h.trim())) invalidProvider()
  return solution
}

export function unresolved(
  q: Pick<
    Problem,
    'body' | 'diagram' | 'options' | 'myAnswer' | 'myWork' | 'answer' | 'uncertain' | 'teacherComments'
  >,
) {
  return (
    q.uncertain.some((s) => s.trim()) ||
    [q.body, q.diagram, ...q.options, q.myAnswer, q.myWork, q.answer, q.teacherComments || ''].some((s) =>
      s.includes('[?]'),
    )
  )
}

export function clarification(input: Problem, general?: Solution): AnalysisResult {
  const message = general
    ? 'Add your answer or working to get feedback on your reasoning.'
    : 'Check the unclear symbols against your photo, correct the text and confirm it before analysis.'
  const diagnosis: Diagnosis = {
    version: 1,
    analysisStatus: general ? 'insufficient_evidence' : 'recognition_uncertain',
    course: input.course.nameEn || input.course.name,
    topic: input.topic,
    studentAnswer: input.myAnswer,
    correctAnswer: general?.final || '',
    steps: submittedSteps(input).map((content, i) => ({
      stepNumber: i + 1,
      content,
      status: content.includes('[?]') ? 'uncertain' : 'unknown',
      feedback: 'Awaiting confirmation.',
    })),
    firstIncorrectStep: null,
    mistakeCategory: null,
    mistakeTitle: '',
    evidence: '',
    whyItHappened: '',
    howToFix: message,
    takeaway: general?.summary || '',
    keyConcepts: input.concepts,
    needsClarification: true,
  }
  const solution: Solution = general || {
    analysis: message,
    concepts: '',
    approach: '',
    steps: [],
    final: message,
    mistakes: '',
    summary: '',
    examAnswer: '',
    hints: [message],
    vocabulary: [],
  }
  return { diagnosis, solution }
}

// Enforce evidence and indexing invariants independently of the model.
// These checks cannot prove mathematical correctness.
export function checkAnalysis(raw: unknown, input: Problem): AnalysisResult {
  if (unresolved(input)) return clarification(input)
  const result = analysisOutput.safeParse(raw)
  if (!result.success) invalidProvider()
  const solution = checkSolution(result.data.solution, input)
  const lines = submittedSteps(input)
  if (!lines.length && !input.myAnswer.trim()) return clarification(input, solution)
  const d = result.data.diagnosis
  const state = d.analysisStatus
  if (
    d.steps.length !== lines.length ||
    d.steps.some(
      (step, i) => step.stepNumber !== i + 1 || !step.feedback.trim() || step.content.trim() !== lines[i],
    )
  )
    invalidProvider()
  const first = d.steps.find((s) => s.status === 'incorrect')?.stepNumber ?? null
  if (first !== d.firstIncorrectStep || (first !== null) !== (state === 'mistake_identified'))
    invalidProvider()
  if (state === 'mistake_identified') {
    if (
      !d.mistakeCategory ||
      d.mistakeCategory === 'Insufficient Evidence' ||
      [d.mistakeTitle, d.evidence, d.whyItHappened, d.howToFix, d.takeaway].some((v) => !v.trim())
    )
      invalidProvider()
  }
  if (
    state === 'correct' &&
    (d.mistakeCategory || d.mistakeTitle.trim() || d.steps.some((s) => s.status !== 'correct'))
  )
    invalidProvider()
  if (state !== 'mistake_identified' && state !== 'correct') {
    d.needsClarification = true
    // Tentative explanations are never saved as confirmed mistake categories.
    d.mistakeCategory = null
    if (!lines.length && state === 'possible_mistake') {
      d.howToFix = [d.howToFix, 'Include your working to help check where the reasoning changed.']
        .filter(Boolean)
        .join(' ')
    }
  }
  if (state === 'recognition_uncertain') return clarification(input)
  d.studentAnswer = input.myAnswer
  d.course = input.course.nameEn || input.course.name
  d.correctAnswer = state === 'incomplete_question' ? '' : solution.final
  return { diagnosis: d, solution }
}
