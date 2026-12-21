import type { Course, AnalysisResult, Question, ScanResult, Solution, T } from '../types'

const base = import.meta.env?.VITE_AI_API_URL?.trim().replace(/\/+$/, '') || ''
function secureApi(url: string) {
  try {
    const parsed = new URL(url)
    return (
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash &&
      (parsed.protocol === 'https:' ||
        (parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)))
    )
  } catch {
    return false
  }
}
export const aiEnabled = import.meta.env?.VITE_MODE === 'live' && secureApi(base)

const errors: Record<string, string> = {
  disabled: 'AI is not configured. Enter the question manually.',
  auth: 'Sign in to use AI.',
  invalid: 'Check your question and use JPEG, PNG or WebP files up to 8 MB each. Try smaller photos.',
  unreadable: 'We could not read the problem. Retake the photo or enter it manually.',
  timeout: 'The request timed out. Try again or enter the question manually.',
  rate: 'Too many requests. Try again shortly.',
  busy: 'A request is already in progress. Wait for it to finish.',
  cancelled: 'Canceled.',
  refused: 'We could not process this problem. Review it or enter it manually.',
  unavailable: 'AI is unavailable. Try again later or continue manually.',
  network: 'Check your connection or continue manually.',
}
class AIError extends Error {
  constructor(public readonly code: string) {
    super(errors[code] || errors.unavailable)
  }
}
export function aiError(error: unknown, t: T): string {
  const code = error instanceof AIError ? error.code : 'unavailable'
  return t(errors[code] || errors.unavailable)
}

async function request<T>(
  action: 'recognize' | 'solve' | 'diagnose',
  input: object,
  token: string,
  signal?: AbortSignal,
): Promise<T> {
  if (!aiEnabled) throw new AIError('disabled')
  if (!token) throw new AIError('auth')
  if (signal?.aborted) throw new AIError('cancelled')
  const controller = new AbortController()
  const cancel = () => controller.abort()
  const timer = setTimeout(cancel, 80_000)
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const response = await fetch(base + '/api/' + action, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    })
    if (!response.ok) {
      const code = (
        {
          401: 'auth',
          409: 'busy',
          400: 'invalid',
          413: 'invalid',
          422: 'unreadable',
          429: 'rate',
          504: 'timeout',
        } as Record<number, string>
      )[response.status]
      const details = await response.json().catch(() => null)
      throw new AIError(details?.error === 'refused' ? 'refused' : code || 'unavailable')
    }
    return (await response.json()) as T
  } catch (error) {
    if (error instanceof AIError) throw error
    if (signal?.aborted) throw new AIError('cancelled')
    throw new AIError(controller.signal.aborted ? 'timeout' : 'network')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

// Allowlist fields. The original photo may contain identifying details outside the crop.
function courseMeta({ id, system, name, nameEn, grade, version }: Course) {
  return { id, system, name, nameEn, grade, version }
}
export function photoData(q: Question) {
  return {
    image: q.enhanced || q.original,
    primaryRole: q.primaryRole ?? 'combined',
    photos: q.photos.map(({ role, enhanced, original }) => ({ role, image: enhanced || original })),
  }
}

export function recognize(q: Question, courses: Course[], token: string, signal?: AbortSignal) {
  return request<ScanResult>(
    'recognize',
    {
      ...photoData(q),
      courses: courses.map(courseMeta),
    },
    token,
    signal,
  )
}

export function problemData(q: Question) {
  const { mode, inScope, exam, vocabulary } = q.prefs
  return {
    ...photoData(q),
    concepts: q.concepts,
    myWork: q.myWork,
    myAnswer: q.myAnswer,
    answer: q.answerSource === 'manual' || q.answerSource === 'image' ? q.answer : '',
    course: courseMeta(q.course),
    prefs: { mode, inScope, exam, vocabulary },
    title: q.title,
    body: q.body,
    options: q.options,
    originalLang: q.originalLang,
    unit: q.unit,
    topic: q.topic,
    objective: q.objective,
    type: q.type,
    difficulty: q.difficulty,
    vocabulary: q.vocabulary,
    diagram: q.diagram,
    uncertain: q.uncertain,
  }
}
export function solve(question: Question, token: string, signal?: AbortSignal) {
  return request<Solution>('solve', problemData(question), token, signal)
}
export function diagnose(question: Question, token: string, signal?: AbortSignal) {
  return request<AnalysisResult>('diagnose', problemData(question), token, signal)
}
