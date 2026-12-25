import { personalConfig } from './personalKeys'
import { createPersonalApp } from './personalApp'

try {
  const config = personalConfig()
  const server = createPersonalApp(config).listen(config.port, '127.0.0.1', () => {
    console.log('WhyBook personal gateway is listening on 127.0.0.1:' + config.port)
  })
  server.requestTimeout = 90_000
  server.headersTimeout = 15_000
} catch {
  console.error('Check the personal gateway settings in docs/PersonalAI.md.')
  process.exitCode = 1
}
