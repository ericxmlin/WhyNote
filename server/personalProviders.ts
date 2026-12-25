import { z } from 'zod'
import { ApiError, chatPayload } from './providers'
import { responseSchemas } from './schemas'
import type { PersonalID } from './personalKeys'
import type { ModelTask } from './prompts'

// Each entry needs a capability review. Provider discovery alone does not verify image or JSON support.
const catalog = {
  openai: ['gpt-5.4-mini', 'gpt-6-luna', 'gpt-6.1-terra'],
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.6-flash'],
} satisfies Record<PersonalID, string[]>

export type Model = {
  id: string
  text: boolean
  image: boolean
  structured: boolean
  reasoning: boolean
}
type Connection = { provider: PersonalID; secret: string }
export type Transport = (url: string, init: RequestInit) => Promise<Response>

const openai = 'https://api.openai.com/v1'
const google = 'https://generativelanguage.googleapis.com/v1beta'
const invalid = () => new ApiError(502, 'format')

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw invalid()
  }
}

async function upstream(
  send: Transport,
  connection: Connection,
  signal: AbortSignal,
  url: string,
  payload?: object,
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (connection.provider === 'openai') headers.Authorization = 'Bearer ' + connection.secret
  else headers['x-goog-api-key'] = connection.secret
  const res = await send(url, {
    method: payload ? 'POST' : 'GET',
    body: payload && JSON.stringify(payload),
    headers,
    signal,
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
  })
  let data = ''
  if (res.body) {
    const decoder = new TextDecoder()
    const reader = res.body.getReader()
    let bytes = 0
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > 2 * 1024 * 1024) {
        await reader.cancel()
        throw invalid()
      }
      data += decoder.decode(chunk.value, { stream: true })
    }
    data += decoder.decode()
  }
  if (!res.ok) {
    // Discard provider messages. These can contain prompt fragments or parts of the credential.
    if ([401, 403].includes(res.status) || /API_KEY_(INVALID|EXPIRED|SERVICE_BLOCKED)/i.test(data))
      throw new ApiError(401, 'invalid_key')
    if (
      res.status === 402 ||
      /insufficient_quota|billing_hard_limit_reached|billing_disabled|exceeded your current quota|out of credits/i.test(
        data,
      )
    )
      throw new ApiError(429, 'quota')
    if (res.status === 429) throw new ApiError(429, 'rate')
    if ([408, 504].includes(res.status)) throw new ApiError(504, 'timeout')
    if (res.status === 404) throw new ApiError(422, 'model')
    if (res.status === 400 && /image.*not supported|unsupported_image/i.test(data))
      throw new ApiError(422, 'unsupported_image')
    if (res.status === 400) throw new ApiError(400, 'invalid')
    throw new ApiError(503, 'unavailable')
  }
  if (data.includes(connection.secret)) throw invalid()
  return parse(data)
}

const openList = z.object({ data: z.array(z.object({ id: z.string() })) })
const googleList = z.object({
  models: z.array(
    z.object({
      name: z.string(),
      supportedGenerationMethods: z.array(z.string()).optional(),
      thinking: z.boolean().optional(),
    }),
  ),
})

export async function listModels(
  send: Transport,
  connection: Connection,
  signal: AbortSignal,
  textOnly: boolean,
) {
  const usable = new Map<string, boolean>()
  if (connection.provider === 'openai') {
    const list = openList.safeParse(await upstream(send, connection, signal, openai + '/models'))
    if (!list.success) throw invalid()
    list.data.data.forEach((m) => usable.set(m.id, true))
  } else {
    const list = googleList.safeParse(
      await upstream(send, connection, signal, google + '/models?pageSize=1000'),
    )
    if (!list.success) throw invalid()
    for (const m of list.data.models) {
      if (m.name.startsWith('models/') && m.supportedGenerationMethods?.includes('generateContent'))
        usable.set(m.name.slice(7), m.thinking ?? true)
    }
  }
  const models: Model[] = catalog[connection.provider]
    .filter((id) => usable.has(id))
    .map((id) => ({ id, text: true, image: !textOnly, structured: true, reasoning: !!usable.get(id) }))
  if (!models.length) throw new ApiError(422, 'model')
  return models
}

function googlePayload(task: ModelTask) {
  const parts: object[] = [{ text: task.data }]
  task.images.forEach(({ image, role }, i) => {
    const split = image.indexOf(',')
    parts.push({ text: 'Photo ' + (i + 1) + ' (' + role + ')' })
    parts.push({ inlineData: { mimeType: image.slice(5, image.indexOf(';')), data: image.slice(split + 1) } })
  })
  return {
    systemInstruction: { parts: [{ text: task.system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: responseSchemas[task.action],
      maxOutputTokens: task.action === 'recognize' ? 8192 : 16384,
    },
  }
}
const completion = z.object({
  choices: z.array(
    z.object({
      finish_reason: z.string(),
      message: z.object({ content: z.string().nullish(), refusal: z.string().nullish() }),
    }),
  ),
})
const candidate = z.object({
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string(),
        content: z
          .object({
            parts: z.array(z.object({ thought: z.boolean().optional(), text: z.string().optional() })),
          })
          .optional(),
      }),
    )
    .optional(),
})

export async function generatePersonal(
  send: Transport,
  connection: Connection,
  signal: AbortSignal,
  model: Model,
  task: ModelTask,
) {
  if (!catalog[connection.provider].includes(model.id) || !model.text || !model.structured)
    throw new ApiError(422, 'model')
  if (!model.image && task.images.length) throw new ApiError(422, 'unsupported_image')
  if (connection.provider === 'openai') {
    const raw = await upstream(
      send,
      connection,
      signal,
      openai + '/chat/completions',
      chatPayload(task, model.id, 'developer'),
    )
    const result = completion.safeParse(raw).data?.choices[0]
    if (result?.message.refusal || result?.finish_reason === 'content_filter')
      throw new ApiError(422, 'refused')
    if (!result?.message.content || result.finish_reason !== 'stop') throw invalid()
    return parse(result.message.content)
  }
  const raw = await upstream(
    send,
    connection,
    signal,
    google + '/models/' + model.id + ':generateContent',
    googlePayload(task),
  )
  const result = candidate.safeParse(raw).data
  const first = result?.candidates?.[0]
  if (
    result?.promptFeedback?.blockReason ||
    ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST'].includes(first?.finishReason ?? '')
  )
    throw new ApiError(422, 'refused')
  if (!first?.content || first.finishReason !== 'STOP') throw invalid()
  return parse(
    first.content.parts
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join(''),
  )
}
