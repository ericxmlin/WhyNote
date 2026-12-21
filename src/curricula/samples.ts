import type { Diagnosis, Question } from '../types'
import { catalog, systems } from './catalog'
import { apSamples } from './samples-ap'
import { quadratic, schoolSamples } from './samples-school'

type Step = [status: 'correct' | 'incorrect', content: string, feedback: string]
export type Example = Pick<
  Question,
  | 'title'
  | 'body'
  | 'unit'
  | 'topic'
  | 'type'
  | 'objective'
  | 'difficulty'
  | 'concepts'
  | 'vocabulary'
  | 'myAnswer'
> &
  Pick<
    Diagnosis,
    'mistakeCategory' | 'mistakeTitle' | 'evidence' | 'whyItHappened' | 'howToFix' | 'takeaway'
  > & {
    courseId: string
    work: Step[]
    solution: Pick<
      NonNullable<Question['solution']>,
      'analysis' | 'approach' | 'steps' | 'final' | 'mistakes' | 'examAnswer' | 'hints'
    >
    options?: string[]
  }

// Each fixture owns a named problem and the work that the feedback refers to.
// There is intentionally no lookup by title, photo or inferred course.
export function samples(userId: string, now = new Date()): Question[] {
  const courses = systems.flatMap(catalog)
  return [quadratic, ...apSamples, ...schoolSamples].map((example, i) => {
    const {
      courseId,
      work,
      solution,
      options = [],
      mistakeCategory,
      mistakeTitle,
      evidence,
      whyItHappened,
      howToFix,
      takeaway,
      ...fields
    } = example
    const course = courses.find((c) => c.id === courseId)
    if (!course) throw new Error('Missing demo course ' + courseId)
    const createdAt = new Date(now.valueOf() - i * 86_400_000).toISOString()
    const steps = work.map(([status, content, feedback], index) => ({
      stepNumber: index + 1,
      content,
      status,
      feedback,
    }))
    const firstIncorrectStep = steps.find((step) => step.status === 'incorrect')?.stepNumber ?? null
    const myWork = steps.map((step) => step.content).join('\n')
    return {
      ...fields,
      id: 'dbeee217-261a-4fd3-9b40-cb67123bd00' + i,
      userId,
      course: { ...course },
      createdAt,
      updatedAt: createdAt,
      favorite: false,
      demo: true,
      originalLang: 'en',
      options: [...options],
      vocabulary: [...fields.vocabulary],
      concepts: [...fields.concepts],
      diagram: '',
      uncertain: [],
      solution: {
        ...solution,
        steps: [...solution.steps],
        hints: [...solution.hints],
        vocabulary: [...fields.vocabulary],
        concepts: fields.concepts.join(' · '),
        summary: takeaway,
      },
      diagnosis: {
        version: 1,
        analysisStatus: firstIncorrectStep ? 'mistake_identified' : 'correct',
        course: course.name,
        topic: fields.topic,
        studentAnswer: fields.myAnswer,
        correctAnswer: solution.final,
        steps,
        firstIncorrectStep,
        mistakeCategory,
        mistakeTitle,
        evidence,
        whyItHappened,
        howToFix,
        takeaway,
        keyConcepts: [...fields.concepts],
        needsClarification: false,
      },
      original: '',
      enhanced: '',
      photos: [],
      retries: [],
      status: firstIncorrectStep ? 'Needs Correction' : 'Unreviewed',
      source: course.system === 'ap' ? 'AP Practice' : 'Homework',
      myWork,
      submission: { myWork, myAnswer: fields.myAnswer },
      answer: solution.final,
      answerSource: 'demo',
      prefs: {
        contrast: true,
        mode: 'detailed',
        inScope: true,
        exam: true,
        vocabulary: true,
        collapse: false,
      },
      mistake: mistakeCategory ?? '',
      note: '',
    }
  })
}
