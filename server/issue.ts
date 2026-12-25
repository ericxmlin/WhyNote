import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { credentialFile, issueToken, personalConfig, providerID } from './personalKeys'

async function issue() {
  if (process.argv.length !== 3) throw new Error()
  if (process.argv[2] === 'init') {
    // Refuse to overwrite any existing configuration. Never write provider keys.
    writeFileSync(
      credentialFile,
      [
        'PERSONAL_SEAL_KEY=' + randomBytes(32).toString('hex'),
        'PERSONAL_ORIGINS=http://localhost:5173,http://127.0.0.1:5173',
        'PERSONAL_PORT=8788',
        'PERSONAL_TEXT_ONLY=false',
        'PERSONAL_PRIVATE_ADULT_PROFESSIONAL_GEMINI=false',
        'PERSONAL_TRUSTED_PROXY_IPS=',
        '',
      ].join('\n'),
      { mode: 0o600, flag: 'wx' },
    )
    console.log('Created private gateway settings in ' + credentialFile)
    return
  }
  const provider = providerID.parse(process.argv[2])
  const config = personalConfig()
  if (
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    !process.stderr.isTTY ||
    (provider === 'gemini' && !config.gemini)
  )
    throw new Error()
  process.stderr.write('Enter your own ' + provider + ' API key (hidden): ')
  const rl = createInterface({ input: process.stdin, terminal: true, historySize: 0 })
  const cancel = new AbortController()
  rl.on('SIGINT', () => cancel.abort())
  try {
    const secret = (await rl.question('', { signal: cancel.signal })).trim()
    const token = issueToken(config, provider, secret)
    process.stderr.write('\nPrivate gateway token (valid for 60 minutes). Keep it secret.\n')
    process.stdout.write(token + '\n')
  } finally {
    rl.close()
  }
}
issue().catch(() => {
  console.error(
    '\nUnable to issue a token. Check your private terminal, provider and settings in docs/PersonalAI.md.',
  )
  process.exitCode = 1
})
