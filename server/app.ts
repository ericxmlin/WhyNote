import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { questionTypes } from '../src/curricula/catalog'
import type { AnalysisResult, ScanResult, Solution } from '../src/types'
import { recognitionTask, solutionTask, diagnosisTask, submittedSteps, type ModelTask } from './prompts'
import { checkAnalysis, checkSolution, clarification, unresolved } from './analysis'
import { ApiError, type Services } from './providers'
import { recognizeInput, recognitionOutput, solveInput, type Action, type Recognition } from './schemas'

/** Keep the original text untouched. Only classify against the student's actual choices. */
export function checkRecognition(raw: unknown, input: Recognition): ScanResult {
  const parsed = recognitionOutput.safeParse(raw)
  if (!parsed.success) throw new ApiError(502, 'unavailable')
  const scan = parsed.data
  if (
    ![scan.body, scan.diagram, scan.myWork, scan.myAnswer, scan.answer, scan.teacherComments || ''].some(
      (s) => s.trim(),
    )
  )
    throw new ApiError(422, 'unreadable')
  if (unresolved(scan) && !scan.uncertain.some((s) => s.trim()))
    scan.uncertain = ['Check the symbols marked [?] against the photo.']
  const byId = new Map(input.courses.map((c) => [c.id, c]))
  scan.courseIds = [...new Set(scan.courseIds.filter((id) => byId.has(id)))]
  const matches = input.courses.filter((c) => scan.courseIds.includes(c.id))
  if (
    matches.some((c) => c.system === 'ap') ||
    /\bAP\b|Advanced Placement/i.test(scan.suggestedCurriculum + ' ' + scan.suggestedCourse)
  ) {
    // Unverified catalogue. Strip numbering from classifications, never from a transcription.
    for (const key of ['unit', 'topic', 'objective'] as const) {
      scan[key] = scan[key]
        .replace(
          /^\s*(?:(?:unit|topic|LO|learning objective)\s*\d+(?:\.\d+)*(?:[. ):：-]+|$)|\d+(?:\.\d+)*[.) :：]+)/i,
          '',
        )
        .trim()
    }
    if (matches.length && !matches.some((c) => questionTypes(c, (s) => s).includes(scan.type))) {
      scan.type = ''
    }
  }
  return scan
}

export function prepare(
  action: Action,
  input: unknown,
): { task: ModelTask | null; check: (result: unknown) => ScanResult | Solution | AnalysisResult } {
  if (action === 'recognize') {
    const r = recognizeInput.safeParse(input)
    if (!r.success) throw new ApiError(400, 'invalid')
    return { task: recognitionTask(r.data), check: (value) => checkRecognition(value, r.data) }
  }
  const q = solveInput.safeParse(input)
  if (!q.success) throw new ApiError(400, 'invalid')
  if (action === 'diagnose') {
    const problem = q.data
    if (submittedSteps(problem).length > 60) throw new ApiError(400, 'invalid')
    if (unresolved(problem)) return { task: null, check: () => clarification(problem) }
    if (!problem.myAnswer.trim() && !problem.myWork.trim()) {
      return {
        task: solutionTask(problem),
        check: (value) => clarification(problem, checkSolution(value, problem)),
      }
    }
    return { task: diagnosisTask(problem), check: (value) => checkAnalysis(value, problem) }
  }
  if (unresolved(q.data)) return { task: null, check: () => clarification(q.data).solution }
  return { task: solutionTask(q.data), check: (value) => checkSolution(value, q.data) }
}

type Options = { origins: string[]; proxyIPs?: string[]; timeoutMs?: number }
export function createApp(api: Services, { origins, proxyIPs = [], timeoutMs = 60_000 }: Options) {
  const app = express()
  app.disable('x-powered-by')
  if (proxyIPs.length) app.set('trust proxy', proxyIPs)
  app.use((req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    const origin = req.get('origin')
    if (origin && !origins.includes(origin)) throw new ApiError(403, 'origin')
    next()
  })
  app.use(
    cors({ origin: origins, methods: ['GET', 'POST'], allowedHeaders: ['Authorization', 'Content-Type'] }),
  )
  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })

  const limit = {
    windowMs: 60_000,
    standardHeaders: 'draft-7' as const,
    legacyHeaders: false,
    message: { error: 'rate' },
  }
  const ipLimit = rateLimit({ ...limit, limit: 60 })
  const accountLimit = rateLimit({ ...limit, limit: 12, keyGenerator: (_req, res) => res.locals.userId })
  const authenticate: RequestHandler = async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1]
    if (!token) throw new ApiError(401, 'auth')
    res.locals.userId = await api.authenticate(token)
    res.locals.token = token
    next()
  }
  const inFlight = new Set<string>()
  const handle =
    (action: Action): RequestHandler =>
    async (req, res) => {
      const key = res.locals.userId + ':' + action
      if (inFlight.has(key)) throw new ApiError(409, 'busy')
      const { task, check } = prepare(action, req.body)
      inFlight.add(key)
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      const disconnected = () => controller.abort()
      res.once('close', disconnected)
      let status: 'success' | 'error' | 'timeout' = 'error'
      try {
        const output = task ? await api.generate(task, controller.signal) : null
        const answer = check(output)
        status = 'success'
        res.json(answer)
      } catch (error) {
        if (controller.signal.aborted) {
          status = 'timeout'
          if (res.destroyed) return
          throw new ApiError(504, 'timeout')
        }
        throw error
      } finally {
        inFlight.delete(key)
        clearTimeout(timer)
        res.off('close', disconnected)
        // Metadata only. A log outage should never discard a completed explanation.
        void api.log(res.locals.token, res.locals.userId, action, status).catch(() => {
          console.warn('Unable to record AI usage. Check database permissions.')
        })
      }
    }
  const json = express.json({ limit: '36mb', inflate: false })
  for (const action of ['recognize', 'solve', 'diagnose'] as const) {
    app.post('/api/' + action, ipLimit, authenticate, accountLimit, json, handle(action))
  }
  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.destroyed || res.headersSent) return
    if (error instanceof ApiError) res.status(error.status).json({ error: error.code })
    else if (error?.status === 413) res.status(413).json({ error: 'invalid' })
    else if ([400, 415].includes(error?.status)) res.status(400).json({ error: 'invalid' })
    else if (error?.name === 'TimeoutError') res.status(504).json({ error: 'timeout' })
    else res.status(503).json({ error: 'unavailable' })
  }
  app.use(errors)
  return app
}
