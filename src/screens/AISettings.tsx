import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Eye, EyeOff, ShieldCheck, CircleAlert, Unplug } from 'lucide-react'
import { Modal } from '../components/UI'
import {
  disconnect,
  gateway,
  GatewayError,
  listProviders,
  providers,
  testPersonal,
  usePersonalAI,
  validPass,
  type Provider,
} from '../services/personal'
import type { T } from '../types'
import './personal.css'

type Tested = Awaited<ReturnType<typeof testPersonal>>
const instructions = 'https://github.com/ericxmlin/WhyNote/blob/main/docs/PersonalAI.md'
export function AISettings({ t, close, preferences }: { t: T; close: () => void; preferences: () => void }) {
  const active = usePersonalAI()
  const [options, setOptions] = useState<Provider[]>([])
  const [provider, choose] = useState<Provider | ''>('')
  const [result, tested] = useState<Tested>()
  const [selection, select] = useState('')
  const [visible, reveal] = useState(false)
  const [error, fail] = useState('')
  const [busy, pending] = useState(false)
  const [revision, reload] = useState(0)
  const field = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const model = active?.model || result?.models.find((m) => m.id === selection)
  const report = (e: unknown) =>
    fail(e instanceof GatewayError ? e.message : t('Unable to connect. Please try again.'))
  function clear() {
    request.current?.abort()
    if (field.current) field.current.value = ''
    pending(false)
    reveal(false)
    tested(undefined)
    select('')
    fail('')
  }
  useEffect(() => {
    const reset = () => {
      clear()
      close()
    }
    window.addEventListener('pagehide', reset)
    return () => {
      window.removeEventListener('pagehide', reset)
      request.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (!gateway || active) return
    const controller = new AbortController()
    pending(true)
    fail('')
    listProviders(controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return
        setOptions(list)
        choose(list[0])
      })
      .catch((e) => {
        if (!controller.signal.aborted) report(e)
      })
      .finally(() => {
        if (!controller.signal.aborted) pending(false)
      })
    return () => controller.abort()
  }, [revision, active])
  async function test() {
    if (!provider || busy) return
    const key = field.current?.value.trim() || ''
    if (!validPass(key)) {
      clear()
      fail(t('Use the short-lived wb_ key from your gateway. Never paste a provider API key here.'))
      return
    }
    const controller = new AbortController()
    request.current = controller
    pending(true)
    fail('')
    reveal(false)
    try {
      const candidate = await testPersonal(provider, key, controller.signal)
      if (controller.signal.aborted) return
      tested(candidate)
      select(candidate.models[0].id)
      if (field.current) field.current.value = ''
    } catch (e) {
      if (!controller.signal.aborted) report(e)
    } finally {
      if (!controller.signal.aborted) pending(false)
    }
  }
  return (
    <Modal
      title={t('AI Settings')}
      t={t}
      onClose={() => {
        clear()
        close()
      }}
    >
      <div className="stack personal-ai">
        <section className="ai-state" role="status">
          {active?.failed || error ? <CircleAlert /> : active ? <CheckCircle2 /> : <ShieldCheck />}
          <div>
            <small>{t('Connection Status')}</small>
            <strong>
              {active?.failed
                ? t('Connection failed')
                : active
                  ? t('Connected')
                  : error
                    ? t('Connection failed')
                    : result
                      ? t('Connection test passed')
                      : busy
                        ? t('Checking connection…')
                        : t('Not connected')}
            </strong>
            {active && (
              <small>
                {providers[active.provider].name} · {active.model.id}
              </small>
            )}
          </div>
        </section>
        {active?.failed && (
          <p role="alert">
            {t('Your access key is invalid or expired. Disconnect, then use a new key to reconnect.')}
          </p>
        )}
        {!gateway ? (
          <div className="stack">
            <p>
              {t(
                'Personal AI needs a private gateway. This version runs locally in your browser. You can save questions, review samples, and retry problems without a connection.',
              )}
            </p>
            <a className="btn soft" href={instructions} target="_blank" rel="noreferrer">
              {t('Set up a personal gateway')}
            </a>
          </div>
        ) : (
          <>
            {!active && options.length > 0 && (
              <>
                <label className="field">
                  {t('AI Provider')}
                  <select
                    disabled={busy}
                    value={provider}
                    onChange={(e) => {
                      clear()
                      choose(e.target.value as Provider)
                    }}
                  >
                    {options.map((p) => (
                      <option key={p} value={p}>
                        {providers[p].name}
                      </option>
                    ))}
                  </select>
                </label>
                {provider === 'gemini' && (
                  <p>
                    {t(
                      'Gemini is restricted to private professional use by adults. Do not use it for a student-facing service.',
                    )}
                  </p>
                )}
                <p>
                  {t('Your personal gateway at')} <strong>{gateway}</strong>{' '}
                  {t(
                    'receives a sealed key and uses your provider credentials only for each request. Testing checks available models without sending your questions.',
                  )}
                </p>
                {!result && (
                  <div className="field">
                    <label htmlFor="wb-access">{t('Gateway API Key')}</label>
                    <div className="ai-key">
                      <input
                        id="wb-access"
                        ref={field}
                        type={visible ? 'text' : 'password'}
                        autoComplete="off"
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        placeholder="wb_…"
                        disabled={busy}
                        maxLength={2051}
                        onChange={() => fail('')}
                      />
                      <button
                        className="icon-btn"
                        type="button"
                        onClick={() => reveal(!visible)}
                        aria-label={visible ? t('Hide key') : t('Show key')}
                      >
                        {visible ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                    <small>
                      {t('Use a temporary wb_ key. Keep your original provider key on your own machine.')}
                    </small>
                  </div>
                )}
                {result && (
                  <label className="field">
                    {t('Model')}
                    <select value={selection} onChange={(e) => select(e.target.value)}>
                      {result.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {model && (
              <small>
                {model.image ? t('Text and photos') : t('Text only. Enter the problem and work manually.')} ·{' '}
                {t('Structured output')}
                {model.reasoning ? ' · ' + t('Reasoning') : ''}
              </small>
            )}
            {error && (
              <p role="alert" className="danger-text">
                {error}
              </p>
            )}
            <div className="actions">
              {active ? (
                <button
                  className="btn soft"
                  onClick={() => {
                    clear()
                    disconnect()
                  }}
                >
                  <Unplug size={18} />
                  {t('Disconnect')}
                </button>
              ) : options.length ? (
                <>
                  <button className="btn" onClick={clear}>
                    {busy ? t('Cancel') : t('Clear key')}
                  </button>
                  {result ? (
                    <button
                      className="btn primary"
                      onClick={() => {
                        result.connect(selection)
                        tested(undefined)
                      }}
                    >
                      {t('Connect AI')}
                    </button>
                  ) : (
                    <button className="btn primary" disabled={busy} onClick={test}>
                      {t('Test Connection')}
                    </button>
                  )}
                </>
              ) : (
                error && (
                  <button className="btn" onClick={() => reload((n) => n + 1)}>
                    {t('Try again')}
                  </button>
                )
              )}
            </div>
            <small>
              {t(
                'This tab keeps the access key in memory only. Disconnect or refresh to clear it. Your key is never synced.',
              )}
            </small>
          </>
        )}
        <details>
          <summary>{t('How to get a key')}</summary>
          <p>
            {t(
              'Get your API key from the provider, then issue a temporary access key on a machine you control.',
            )}
          </p>
          <p>
            <a target="_blank" rel="noreferrer" href={providers.openai.help}>
              OpenAI
            </a>{' '}
            ·{' '}
            <a target="_blank" rel="noreferrer" href={providers.gemini.help}>
              Gemini (18+, professional use)
            </a>{' '}
            ·{' '}
            <a href={instructions} target="_blank" rel="noreferrer">
              {t('Setup guide')}
            </a>
          </p>
        </details>
        <small>
          {t(
            'Your AI provider may charge you for API usage. WhyBook does not include API credits. Subscriptions such as ChatGPT Plus are billed separately from API usage.',
          )}
        </small>
        <button
          className="btn"
          onClick={() => {
            clear()
            preferences()
          }}
        >
          {t('Explanation preferences')}
        </button>
      </div>
    </Modal>
  )
}
