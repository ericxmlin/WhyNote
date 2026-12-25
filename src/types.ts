export type Lang = 'en'
export type T = (en: string) => string
export type SystemId =
  'primary' | 'middle' | 'high' | 'ap' | 'china-primary' | 'china-middle' | 'china-high' | 'custom'
export type Prefs = {
  contrast: boolean
  mode: 'quick' | 'detailed' | 'guided'
  inScope: boolean
  exam: boolean
  vocabulary: boolean
  collapse: boolean
  terminology?: boolean
  alternatives?: boolean
  prevention?: boolean
}
export type Course = {
  id: string
  system: SystemId
  name: string
  nameEn: string
  grade: string
  version: string
  prefs?: Prefs
}
export type Profile = {
  nickname: string
  avatar: string
  lang: Lang
  theme: 'light' | 'dark' | 'system'
  courses: Course[]
  prefs: Prefs
  active: SystemId | 'all'
  ready: boolean
}
export type Solution = {
  analysis: string
  concepts: string
  approach: string
  steps: string[]
  final: string
  mistakes: string
  summary: string
  examAnswer: string
  hints: string[]
  alternatives?: string[]
  checklist?: string[]
  vocabulary: string[]
}
export type Question = {
  id: string
  userId: string
  course: Course
  createdAt: string
  updatedAt: string
  favorite: boolean
  demo: boolean
  pendingRecognition?: boolean
  pendingCourseIds?: string[]
  title: string
  body: string
  options: string[]
  originalLang: string
  unit: string
  topic: string
  objective: string
  type: string
  difficulty: number
  vocabulary: string[]
  teacherComments?: string
  diagram: string
  uncertain: string[]
  original: string
  enhanced: string
  photos: Photo[]
  primaryRole?: PhotoRole
  concepts: string[]
  status: Correction
  retries: Retry[]
  submission?: { myWork: string; myAnswer: string }
  diagnosis?: Diagnosis
  outdated?: boolean
  categoryReview?: 'accepted' | 'rejected' | 'edited'

  source: string
  myAnswer: string
  myWork: string
  answer: string
  answerSource: 'manual' | 'ai' | 'image' | 'none' | 'demo'
  solution?: Solution
  prefs: Prefs
  mistake: string
  note: string
}
export type Library = {
  profile: Profile
  questions: Question[]
  deleted: Record<string, string>
  draft?: Question
  profileUpdatedAt: string
}
export type ScanResult = Pick<
  Question,
  | 'title'
  | 'body'
  | 'options'
  | 'originalLang'
  | 'unit'
  | 'topic'
  | 'objective'
  | 'type'
  | 'difficulty'
  | 'vocabulary'
  | 'teacherComments'
  | 'diagram'
  | 'uncertain'
  | 'concepts'
  | 'myAnswer'
  | 'myWork'
  | 'answer'
> & { courseIds: string[]; suggestedCourse: string; suggestedCurriculum: string; suggestedGrade: string }
export type Images = { original: string; enhanced: string }
export type PhotoRole = 'question' | 'working' | 'answer' | 'reference' | 'combined'
export type Photo = Images & { role: PhotoRole }
export const corrections = ['Unreviewed', 'Needs Correction', 'Corrected'] as const
export type Correction = (typeof corrections)[number]
export type Retry = { id: string; createdAt: string; myWork: string; myAnswer: string; corrected: boolean }
export const mistakes = [
  'Conceptual Error',
  'Calculation Error',
  'Formula Misuse',
  'Formula Misapplication',
  'Unit Error',
  'Misreading the Question',
  'Sign Error',
  'Misread Question',
  'Missing Condition',
  'Incorrect Assumption',
  'Logical Reasoning Error',
  'Unit Conversion Error',
  'Incorrect Scientific Model',
  'Incomplete Explanation',
  'Missing Evidence',
  'Vocabulary Misunderstanding',
  'Language Comprehension Error',
  'Notation Error',
  'Knowledge Gap',
  'Other',
  'Insufficient Evidence',
] as const
export type Diagnosis = {
  version: 1
  analysisStatus:
    | 'correct'
    | 'mistake_identified'
    | 'possible_mistake'
    | 'insufficient_evidence'
    | 'incomplete_question'
    | 'recognition_uncertain'
  course: string
  topic: string
  studentAnswer: string
  correctAnswer: string
  steps: {
    stepNumber: number
    content: string
    status: 'correct' | 'incorrect' | 'uncertain' | 'unknown'
    feedback: string
  }[]
  firstIncorrectStep: number | null
  mistakeCategory: (typeof mistakes)[number] | null
  mistakeTitle: string
  evidence: string
  whyItHappened: string
  howToFix: string
  takeaway: string
  keyConcepts: string[]
  needsClarification: boolean
}
export type AnalysisResult = { diagnosis: Diagnosis; solution: Solution }

export function displayCategory(q: Question) {
  return q.mistake || (!q.categoryReview && !q.outdated && q.diagnosis?.mistakeCategory) || ''
}
