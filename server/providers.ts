import { setTimeout as delay } from 'node:timers/promises'
import { isIP } from 'node:net'
import { z } from 'zod'
import { responseSchemas, type Action } from './schemas'
import type { ModelTask } from './prompts'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code)
  }
}
export interface Services {
  authenticate(token: string): Promise<string>
  generate(task: ModelTask, signal: AbortSignal): Promise<unknown>
  log(token: string, userId: string, action: Action, status: 'success' | 'error' | 'timeout'): Promise<void>
}
function endpoint(value: string) {
  try {
    const url = new URL(value)
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && local))
    )
  } catch {
    return false
  }
}
const address = z
  .string()
  .trim()
  .refine(endpoint)
  .transform((value) => value.replace(/\/+$/, ''))
const list = z.string().transform((v) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)
const envSchema = z.object({
  SUPABASE_URL: address,
  SUPABASE_ANON_KEY: z.string().trim().min(1),
  AI_BASE_URL: address.default('https://api.openai.com/v1'),
  AI_API_KEY: z.string().trim().min(1),
  AI_MODEL: z.string().trim().min(1).default('gpt-5.4-mini'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  AI_ALLOWED_ORIGINS: list.pipe(
    z
      .array(
        z.string().refine((v) => v === 'capacitor://localhost' || (endpoint(v) && new URL(v).origin === v)),
      )
      .min(1),
  ),
  TRUSTED_PROXY_IPS: list.pipe(z.array(z.string().refine((v) => !!isIP(v)))).default([]),
})
export function readConfig(raw: NodeJS.ProcessEnv) {
  const parsed = envSchema.safeParse(raw)
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]))
    throw new Error(
      'Configure the following fields in server/.env per server/.env.example. ' +
        Array.from(fields).join(', '),
    )
  }
  return parsed.data
}
export type Config = ReturnType<typeof readConfig>

export function chatPayload(
  { action, system, data, images }: ModelTask,
  model: string,
  instructionRole: 'developer' | 'system' = 'system',
) {
  const content: object[] = [{ type: 'text', text: data }]
  images.forEach(({ image, role }, i) => {
    content.push({ type: 'text', text: 'Photo ' + (i + 1) + ' (' + role + ')' })
    content.push({ type: 'image_url', image_url: { url: image, detail: 'high' } })
  })
  return {
    model,
    store: false,
    messages: [
      { role: instructionRole, content: system },
      { role: 'user', content },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'whybook_' + action, strict: true, schema: responseSchemas[action] },
    },
    max_completion_tokens: action === 'recognize' ? 4096 : 8192,
  }
}

// OpenAI-compatible Chat Completions. Model credentials never cross the app boundary.
export function services(config: Config): Services {
  const authHeaders = (token: string) => ({
    apikey: config.SUPABASE_ANON_KEY,
    Authorization: 'Bearer ' + token,
  })
  return {
    async authenticate(token) {
      const response = await fetch(config.SUPABASE_URL + '/auth/v1/user', {
        headers: authHeaders(token),
        signal: AbortSignal.timeout(8_000),
        redirect: 'error',
      })
      if ([401, 403].includes(response.status)) throw new ApiError(401, 'auth')
      if (!response.ok) throw new ApiError(503, 'unavailable')
      const account = z
        .object({ id: z.uuid(), is_anonymous: z.boolean().optional() })
        .safeParse(await response.json())
      if (!account.success || account.data.is_anonymous) throw new ApiError(401, 'auth')
      return account.data.id
    },
    async generate(task, signal) {
      const request: RequestInit = {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { Authorization: 'Bearer ' + config.AI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(chatPayload(task, config.AI_MODEL)),
      }
      const url = config.AI_BASE_URL + '/chat/completions'
      let response = await fetch(url, request)
      // One retry only for explicit upstream service failures. The deadline never resets.
      if ([502, 503].includes(response.status)) {
        await response.body?.cancel()
        await delay(350, undefined, { signal })
        response = await fetch(url, request)
      }
      if (response.status === 429) throw new ApiError(429, 'rate')
      if (!response.ok) throw new ApiError(502, 'unavailable')
      const completion = await response.json()
      const choice = completion?.choices?.[0]
      if (choice?.message?.refusal || choice?.finish_reason === 'content_filter')
        throw new ApiError(422, 'refused')
      if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string')
        throw new ApiError(502, 'unavailable')
      try {
        return JSON.parse(choice.message.content)
      } catch {
        throw new ApiError(502, 'unavailable')
      }
    },
    async log(token, userId, action, status) {
      const response = await fetch(config.SUPABASE_URL + '/rest/v1/ai_requests', {
        method: 'POST',
        signal: AbortSignal.timeout(4_000),
        redirect: 'error',
        headers: { ...authHeaders(token), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: userId, action, status }),
      })
      if (!response.ok) throw new Error('Could not record AI request metadata')
    },
  }
}
