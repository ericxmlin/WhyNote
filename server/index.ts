import { config as load } from 'dotenv'
import { createApp } from './app'
import { readConfig, services } from './providers'

load({ path: ['server/.env', '.env'], quiet: true })
try {
  const env = readConfig(process.env)
  const app = createApp(services(env), { origins: env.AI_ALLOWED_ORIGINS, proxyIPs: env.TRUSTED_PROXY_IPS })
  const server = app.listen(env.PORT, '0.0.0.0', () =>
    console.log('WhyBook AI service is listening on port ' + env.PORT),
  )
  server.requestTimeout = 90_000
  server.headersTimeout = 15_000
} catch (err) {
  console.error(err instanceof Error ? err.message : 'Invalid AI service configuration.')
  process.exitCode = 1
}
