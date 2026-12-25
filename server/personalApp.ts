import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { prepare } from './app'
import { ApiError } from './providers'
import { openToken, providerID, type PersonalConfig } from './personalKeys'
import { generatePersonal, listModels, type Transport } from './personalProviders'
import type { Action } from './schemas'

const testRequest = z.strictObject({ provider: providerID })
const taskRequest = z.strictObject({
  provider: providerID,
  model: z.string().min(1).max(80),
  input: z.unknown(),
})
type Options = { send?: Transport; timeoutMs?: number }

// Isolated from the managed app, its database credentials, model key, logs and configuration.
export function createPersonalApp(
  config: PersonalConfig,
  { send = fetch, timeoutMs = 60_000 }: Options = {},
) {
  const app = express()
  app.disable('x-powered-by')
  if (config.proxyIPs.length) app.set('trust proxy', config.proxyIPs)
  const limit = {
    windowMs: 60_000,
    standardHeaders: 'draft-7' as const,
    legacyHeaders: false,
    message: { error: 'rate' },
  }
  const byIP = rateLimit({ ...limit, limit: 60 })
  const bySession = rateLimit({ ...limit, limit: 12, keyGenerator: (_req, res) => res.locals.sessionId })
  const inflight = new Set<string>()
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    })
    const origin = req.get('origin')
    if (req.originalUrl.includes('?')) throw new ApiError(400, 'invalid')
    if ((origin && !config.origins.includes(origin)) || (!origin && req.method !== 'GET'))
      throw new ApiError(403, 'origin')
    if (
      !req.secure &&
      !(
        req.socket.remoteAddress === '127.0.0.1' &&
        !req.headers['x-forwarded-proto'] &&
        (!origin || /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin))
      )
    )
      throw new ApiError(403, 'origin')
    next()
  })
  app.use(
    cors({
      origin: config.origins,
      methods: ['GET', 'POST'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    }),
  )
  app.use(byIP)
  app.get('/api/personal/providers', (_req, res) => {
    const providers = [{ id: 'openai', name: 'OpenAI' }]
    if (config.gemini) providers.push({ id: 'gemini', name: 'Google Gemini' })
    res.json({ providers })
  })
  const authenticate: RequestHandler = (req, res, next) => {
    const connection = openToken(config.key, req.get('authorization') ?? '')
    if (connection.provider === 'gemini' && !config.gemini) throw new ApiError(503, 'disabled')
    res.locals.sessionId = connection.id
    next()
  }

  const handle =
    (action: Action | 'test'): RequestHandler =>
    async (req, res) => {
      const connection = openToken(config.key, req.get('authorization') ?? '')
      const parsed = (action === 'test' ? testRequest : taskRequest).safeParse(req.body)
      if (!parsed.success) throw new ApiError(400, 'invalid')
      if (parsed.data.provider !== connection.provider) throw new ApiError(401, 'invalid_key')
      if (inflight.has(connection.id)) throw new ApiError(409, 'busy')
      const queued = action === 'test' ? null : prepare(action, req.body.input)
      if (queued?.task?.images.length && config.textOnly) throw new ApiError(422, 'unsupported_image')
      inflight.add(connection.id)
      const controller = new AbortController()
      const cancel = () => controller.abort()
      const timer = setTimeout(cancel, timeoutMs)
      res.once('close', cancel)
      try {
        const models = await listModels(send, connection, controller.signal, config.textOnly)
        if (!queued) {
          res.json({ models })
          return
        }
        const model = models.find((candidate) => candidate.id === req.body.model)
        if (!model) throw new ApiError(422, 'model')
        const value = queued.task
          ? await generatePersonal(send, connection, controller.signal, model, queued.task)
          : null
        let result
        try {
          result = queued.check(value)
        } catch (err) {
          if (err instanceof ApiError && err.status === 502) throw new ApiError(502, 'format')
          throw err
        }
        res.json(result)
      } catch (err) {
        if (controller.signal.aborted) throw new ApiError(504, 'timeout')
        throw err
      } finally {
        connection.secret = ''
        clearTimeout(timer)
        res.off('close', cancel)
        inflight.delete(connection.id)
      }
    }
  for (const action of ['test', 'recognize', 'diagnose', 'solve'] as const) {
    app.post(
      '/api/personal/' + action,
      authenticate,
      bySession,
      express.json({ limit: action === 'test' ? '1kb' : '16mb', inflate: false }),
      handle(action),
    )
  }
  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.destroyed || res.headersSent) return
    if (error instanceof ApiError) res.status(error.status).json({ error: error.code })
    else if ([400, 413, 415].includes(error?.status)) res.status(error.status).json({ error: 'invalid' })
    else res.status(503).json({ error: 'unavailable' })
  }
  app.use(errors)
  return app
}
