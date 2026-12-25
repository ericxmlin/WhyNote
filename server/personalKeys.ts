import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { isIP } from 'node:net'
import { config as load } from 'dotenv'
import { z } from 'zod'
import { ApiError } from './providers'

export const credentialFile = 'server/.env.personal'
export const providerID = z.enum(['openai', 'gemini'])
export type PersonalID = z.infer<typeof providerID>
const csv = z.string().transform((s) => [
  ...new Set(
    s
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean),
  ),
])
const settings = z.object({
  PERSONAL_SEAL_KEY: z.string().regex(/^[a-f0-9]{64}$/i),
  PERSONAL_ORIGINS: csv.pipe(
    z
      .array(
        z.url().refine((s) => {
          const url = URL.parse(s)
          return (
            !!url &&
            url.origin === s &&
            (url.protocol === 'https:' ||
              (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))
          )
        }),
      )
      .min(1),
  ),
  PERSONAL_PORT: z.coerce.number().int().min(1).max(65535).default(8788),
  PERSONAL_TRUSTED_PROXY_IPS: csv.pipe(z.array(z.string().refine((s) => !!isIP(s)))).default([]),
  PERSONAL_TEXT_ONLY: z.enum(['true', 'false']).default('false'),
  PERSONAL_PRIVATE_ADULT_PROFESSIONAL_GEMINI: z.enum(['true', 'false']).default('false'),
})
export function readPersonalConfig(raw: NodeJS.ProcessEnv) {
  const parsed = settings.safeParse(raw)
  if (!parsed.success) throw new Error('Invalid personal gateway settings. See docs/PersonalAI.md.')
  const p = parsed.data
  const gemini = p.PERSONAL_PRIVATE_ADULT_PROFESSIONAL_GEMINI === 'true'
  // Never offer Gemini on the public student site, including through a custom build.
  if (gemini && p.PERSONAL_ORIGINS.some((s) => new URL(s).hostname.endsWith('.github.io')))
    throw new Error('Gemini requires a private adult professional deployment.')
  return {
    key: Buffer.from(p.PERSONAL_SEAL_KEY, 'hex'),
    origins: p.PERSONAL_ORIGINS,
    proxyIPs: p.PERSONAL_TRUSTED_PROXY_IPS,
    port: p.PERSONAL_PORT,
    textOnly: p.PERSONAL_TEXT_ONLY === 'true',
    gemini,
  }
}
export type PersonalConfig = ReturnType<typeof readPersonalConfig>
export function personalConfig() {
  load({ path: credentialFile, quiet: true })
  return readPersonalConfig(process.env)
}

const claims = z.strictObject({
  provider: providerID,
  secret: z.string().regex(/^[\x21-\x7e]{12,1024}$/),
  expires: z.int(),
})
const context = Buffer.from('WhyBook/personal/v1')
const lifetime = 60 * 60 * 1000

// Issued on the owner's machine. No HTTP endpoint accepts an upstream key or issues credentials.
export function issueToken(config: PersonalConfig, provider: PersonalID, secret: string, now = Date.now()) {
  if (provider === 'gemini' && !config.gemini) throw new ApiError(503, 'disabled')
  const input = claims.safeParse({ provider, secret, expires: now + lifetime })
  if (!input.success || secret.startsWith('wb_') || (provider === 'openai') !== secret.startsWith('sk-'))
    throw new ApiError(401, 'invalid_key')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', config.key, iv)
  cipher.setAAD(context)
  const body = Buffer.concat([cipher.update(JSON.stringify(input.data)), cipher.final()])
  return 'wb_' + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

export function openToken(key: Buffer, header: string) {
  try {
    const encoded = /^Bearer wb_([A-Za-z0-9_-]{60,2048})$/.exec(header)?.[1]
    if (!encoded) throw new Error()
    const data = Buffer.from(encoded, 'base64url')
    if (data.toString('base64url') !== encoded) throw new Error()
    const iv = data.subarray(0, 12)
    const cipher = createDecipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(context)
    cipher.setAuthTag(data.subarray(12, 28))
    const raw = Buffer.concat([cipher.update(data.subarray(28)), cipher.final()])
    try {
      const parsed = claims.parse(JSON.parse(raw.toString('utf8')))
      if (parsed.expires <= Date.now()) throw new Error()
      return { ...parsed, id: iv.toString('hex') }
    } finally {
      raw.fill(0)
    }
  } catch {
    throw new ApiError(401, 'invalid_key')
  }
}
