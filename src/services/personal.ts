// Intentionally separate from the library, auth, and all persistent stores.
import { useSyncExternalStore } from 'react'
import { z } from 'zod'

export const providers = {
  openai: { name: 'OpenAI', help: 'https://platform.openai.com/api-keys' },
  gemini: { name: 'Google Gemini', help: 'https://ai.google.dev/gemini-api/docs/api-key' },
}
export type Provider = keyof typeof providers
const id = z.enum(['openai', 'gemini'])
const model = z.object({
  id: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/),
  text: z.boolean(),
  image: z.boolean(),
  structured: z.boolean(),
  reasoning: z.boolean(),
})
export type Model = z.infer<typeof model>
type Selection = { provider: Provider; model: Model; failed?: boolean }
const listeners = new Set<() => void>()
let connection: (Selection & { key: string; abort: AbortController }) | undefined
let visible: Selection | undefined
export const personalAI = () => visible
export const usePersonalAI = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, personalAI)

export function validateGateway(value: string) {
  try {
    const url = new URL(value)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return ''
    const local = ['localhost', '127.0.0.1', '[::1]']
    if (
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        local.includes(url.hostname) &&
        typeof location !== 'undefined' &&
        local.includes(location.hostname))
    )
      return url.origin
  } catch {
    /* Disabled unless the operator supplied a secure origin at build time. */
  }
  return ''
}
export const gateway = validateGateway(import.meta.env?.VITE_PERSONAL_API_URL?.trim() || '')
export const validPass = (value: string) => /^wb_[A-Za-z0-9_-]{60,2048}$/.test(value)
const messages = {
  disabled: 'Personal AI is not configured on this site. You can still save and review questions.',
  invalid_key: 'The access key is invalid or expired. Create a new one on your personal gateway.',
  quota: 'Your API quota or balance is exhausted. Check billing with your provider.',
  unsupported_image: 'This model accepts text only. Type the problem and your work to continue.',
  model: 'This model is unavailable for your key. Test the connection and select another model.',
  format: 'The response was incomplete. Try again or save without analysis.',
  origin: 'Your gateway does not allow this site. Check the allowed origin.',
  network: 'Could not reach your gateway. Check your connection and try again.',
  unavailable: 'The provider is unavailable. Try again later or save without analysis.',
  rate: 'Too many requests. Wait a moment and try again.',
  timeout: 'The request timed out. Try a smaller image or save without analysis.',
  busy: 'A request is already in progress. Please wait.',
  cancelled: 'Request canceled. Your work is still here.',
  refused: 'The provider could not process this question. Review it or save without analysis.',
  unreadable: 'The photo was hard to read. Try a clearer photo or enter the text manually.',
  invalid: 'Check your question and photo sizes before trying again.',
  photo: 'A processed image is missing. Process each photo again before sending.',
  review: 'Confirm the recognized text before requesting analysis.',
  consent: 'Review the photos and confirm before sending.',
}
export class GatewayError extends Error {
  constructor(readonly code: keyof typeof messages) {
    super(messages[code])
  }
}
export function disconnect() {
  const old = connection
  connection = undefined
  visible = undefined
  old?.abort.abort()
  listeners.forEach((fn) => fn())
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', disconnect)

async function send(path: string, signal: AbortSignal, key?: string, input?: object): Promise<unknown> {
  if (!gateway) throw new GatewayError('disabled')
  if (key !== undefined && !validPass(key)) throw new GatewayError('invalid_key')
  const timer = AbortSignal.timeout(path === 'test' || path === 'providers' ? 20000 : 80000)
  try {
    const response = await fetch(gateway + '/api/personal/' + path, {
      method: key ? 'POST' : 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      ...(key
        ? {
            headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          }
        : {}),
      signal: AbortSignal.any([timer, signal]),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      const fallback =
        (
          { 401: 'invalid_key', 429: 'rate', 413: 'invalid', 504: 'timeout' } as Record<
            number,
            keyof typeof messages
          >
        )[response.status] || 'unavailable'
      throw new GatewayError(
        typeof data?.error === 'string' && Object.hasOwn(messages, data.error) ? data.error : fallback,
      )
    }
    if (!data || (key && JSON.stringify(data).includes(key))) throw new GatewayError('format')
    return data
  } catch (e) {
    if (e instanceof GatewayError) throw e
    throw new GatewayError(signal.aborted ? 'cancelled' : timer.aborted ? 'timeout' : 'network')
  }
}
export async function listProviders(signal: AbortSignal) {
  const result = z
    .object({ providers: z.array(z.object({ id })).max(2) })
    .safeParse(await send('providers', signal))
  if (!result.success || !result.data.providers.length) throw new GatewayError('disabled')
  return result.data.providers.map((p) => p.id)
}
// A test grants only the exact model IDs returned for this key. The secret is never part of the React store.
export async function testPersonal(provider: Provider, key: string, signal: AbortSignal) {
  const result = z
    .object({ models: z.array(model).max(100) })
    .safeParse(await send('test', signal, key, { provider }))
  if (!result.success) throw new GatewayError('format')
  const models = result.data.models.filter((m) => m.text && m.structured)
  if (!models.length) throw new GatewayError('model')
  return {
    models,
    connect: (name: string) => {
      const selected = models.find((m) => m.id === name)
      if (!selected || signal.aborted) throw new GatewayError('model')
      disconnect()
      visible = { model: selected, provider }
      connection = { ...visible, key, abort: new AbortController() }
      listeners.forEach((fn) => fn())
    },
  }
}

export async function personalRequest(
  action: 'solve' | 'diagnose' | 'recognize',
  input: object,
  signal?: AbortSignal,
) {
  const current = connection
  if (!current) throw new GatewayError('invalid_key')
  if (
    !current.model.image &&
    (action === 'recognize' ||
      ('image' in input && input.image) ||
      ('photos' in input && Array.isArray(input.photos) && input.photos.length))
  )
    throw new GatewayError('unsupported_image')
  const pending = signal ? AbortSignal.any([current.abort.signal, signal]) : current.abort.signal
  let response: unknown
  try {
    response = await send(action, pending, current.key, {
      provider: current.provider,
      model: current.model.id,
      input,
    })
  } catch (error) {
    if (error instanceof GatewayError && error.code === 'invalid_key' && connection === current) {
      // Forget the rejected credential but retain the personal route until the owner disconnects.
      connection = undefined
      visible = { provider: current.provider, model: current.model, failed: true }
      current.abort.abort()
      listeners.forEach((fn) => fn())
    }
    throw error
  }
  if (pending.aborted || current !== connection) throw new GatewayError('cancelled')
  return response
}
