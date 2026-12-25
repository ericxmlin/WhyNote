import { useState, type FormEvent } from 'react'
import { ArrowLeft, Eye, EyeOff, MailCheck, ShieldCheck } from 'lucide-react'
import { Modal } from '../components/UI'
import { decideImport } from '../library'
import {
  cloudEnabled,
  register,
  resendVerification,
  resetPassword,
  signIn,
  updatePassword,
} from '../services/cloud'
import type { T } from '../types'

type View = 'login' | 'signup' | 'forgot' | 'recovery'
type Props = { t: T; recovery: boolean; onClose: () => void; notify: (s: string) => void }

function explain(error: unknown, t: T) {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }
  if (status === 429) return t('Too many requests. Try again later.')
  switch (code) {
    case 'invalid_credentials':
      return t('Check your email and password.')
    case 'email_not_confirmed':
      return t('Confirm your email before signing in.')
    case 'email_address_invalid':
      return t('Check your email address.')
    case 'weak_password':
      return t('Use a longer, harder-to-guess password.')
    case 'same_password':
      return t('Choose a password different from your current one.')
    case 'user_already_exists':
    case 'email_exists':
      return t('Try signing in or resetting your password.')
    case 'otp_expired':
    case 'session_expired':
    case 'session_not_found':
      return t('The link has expired. Request another one.')
    case 'signup_disabled':
      return t('Registration is currently unavailable.')
    default:
      return t('Request failed. Check your connection and try again.')
  }
}

export function Auth({ t, recovery, onClose, notify }: Props) {
  const [page, setPage] = useState<View>('login')
  const view = recovery ? 'recovery' : page
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [visible, setVisible] = useState(false)
  const [sent, setSent] = useState(false)
  const [verify, setVerify] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fresh = view === 'signup' || view === 'recovery'
  const titles = {
    login: t('Sign in'),
    signup: t('Create account'),
    forgot: t('Reset password'),
    recovery: t('Choose a new password'),
  }
  const actions = {
    login: t('Sign in'),
    signup: t('Create account'),
    forgot: t('Send reset link'),
    recovery: t('Save password'),
  }

  function move(next: View) {
    setPage(next)
    setError('')
    setSent(false)
    setVerify(false)
    setVisible(false)
    setPassword('')
    setConfirm('')
  }

  async function resend() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await resendVerification(email)
      notify(t('Check your inbox for a new verification link.'))
      setVerify(false)
      setSent(true)
      setPassword('')
      setConfirm('')
    } catch (err) {
      setError(explain(err, t))
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (fresh && password.length < 8) return setError(t('Use at least 8 characters.'))
    if (fresh && confirm !== password) return setError(t('Passwords do not match.'))
    setBusy(true)
    try {
      if (view === 'forgot') {
        await resetPassword(email)
        setSent(true)
        return
      }
      if (view === 'signup') {
        const user = await register(email, password)
        if (!user) {
          setVerify(true)
          setPassword('')
          setConfirm('')
          setSent(true)
          return
        }
        notify(t('Account created'))
      } else if (view === 'recovery') {
        await updatePassword(password)
        notify(t('Password updated'))
      } else {
        await signIn(email, password)
        notify(t('Signed in'))
      }
      onClose()
    } catch (e) {
      setError(explain(e, t))
      if ((e as { code?: string })?.code === 'email_not_confirmed') setVerify(true)
    } finally {
      setBusy(false)
    }
  }

  if (!cloudEnabled)
    return (
      <Modal title={t('Sign In')} t={t} onClose={onClose}>
        <div className="stack">
          <ShieldCheck size={32} aria-hidden color="var(--primary)" />
          <p>
            {t('This version saves your work on this device. Sign-in and cloud sync are unavailable here.')}
          </p>
          <p>
            {t(
              'To enable accounts in your own installation, connect Supabase using the setup guide included with the source code.',
            )}
          </p>
          <button className="btn primary" onClick={onClose}>
            {t('Continue as Guest')}
          </button>
        </div>
      </Modal>
    )
  const verification = verify && (
    <button type="button" className="link" disabled={busy} onClick={resend}>
      {t('Resend verification email')}
    </button>
  )
  const toggle = visible ? t('Hide password') : t('Show password')
  return (
    <Modal
      title={sent ? t('Check your email') : titles[view]}
      t={t}
      onClose={() => {
        if (!busy) onClose()
      }}
      style={{ maxWidth: 'min(430px, 96vw)' }}
    >
      {sent ? (
        <div className="stack" role="status">
          <MailCheck size={34} color="var(--primary)" aria-hidden />
          <p>
            {view === 'forgot'
              ? t(
                  'If the address is registered, follow the link in the reset email to choose a new password.',
                )
              : t('Follow the link in your confirmation email, then return to sign in.')}
          </p>
          {verification}
          {error && (
            <div className="danger-text" role="alert">
              {error}
            </div>
          )}
          <small style={{ overflowWrap: 'anywhere' }}>{email.trim()}</small>
          <button className="btn primary" disabled={busy} onClick={() => move('login')}>
            {t('Back to sign in')}
          </button>
        </div>
      ) : (
        <form className="stack" onSubmit={submit} aria-busy={busy}>
          {view === 'forgot' && <p>{t('Enter your account email to receive a password reset link.')}</p>}
          {view !== 'recovery' && (
            <label className="field">
              {t('Email')}
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                name="email"
                required
                maxLength={254}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setVerify(false)
                }}
                disabled={busy}
              />
            </label>
          )}
          {view !== 'forgot' && (
            <>
              <div className="field">
                <label htmlFor="whybook-password">
                  {view === 'recovery' ? t('New password') : t('Password')}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="whybook-password"
                    name="password"
                    type={visible ? 'text' : 'password'}
                    autoComplete={fresh ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    placeholder={fresh ? t('At least 8 characters') : t('Enter password')}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    style={{ paddingRight: 48 }}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={toggle}
                    title={toggle}
                    disabled={busy}
                    onClick={() => setVisible((v) => !v)}
                    style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)' }}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              {fresh && (
                <label className="field">
                  {t('Confirm password')}
                  <input
                    type={visible ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirm}
                    placeholder={t('Re-enter password')}
                    disabled={busy}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </label>
              )}
            </>
          )}
          {(view === 'login' || view === 'signup') && (
            <small style={{ display: 'flex', alignItems: 'flex-start', gap: 7, color: 'var(--muted)' }}>
              <ShieldCheck size={16} style={{ flexShrink: 0 }} aria-hidden />
              {t(
                'Account questions and photos sync after sign-in. Guest questions can be imported separately.',
              )}
            </small>
          )}
          {error && (
            <div className="danger-text" role="alert">
              {error}
            </div>
          )}
          {verification}
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? t('Please wait…') : actions[view]}
          </button>
          {view === 'login' ? (
            <div className="between">
              <button type="button" className="link" disabled={busy} onClick={() => move('signup')}>
                {t('Create account')}
              </button>
              <button type="button" className="link" disabled={busy} onClick={() => move('forgot')}>
                {t('Forgot password?')}
              </button>
            </div>
          ) : (
            !recovery && (
              <button type="button" className="link" disabled={busy} onClick={() => move('login')}>
                <ArrowLeft size={16} />
                {t('Back to sign in')}
              </button>
            )
          )}
        </form>
      )}
    </Modal>
  )
}

export function GuestImportPrompt({ t }: { t: T }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function choose(copy: boolean) {
    if (busy) return
    setBusy(true)
    try {
      await decideImport(copy)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={t('Copy guest questions?')} t={t} onClose={() => void choose(false)}>
      <div className="stack">
        <p>
          {t(
            'Copy your guest questions, notes, attempts, and both original and processed photos to your private cloud account? Your guest copy stays on this device.',
          )}
        </p>
        <p>
          {t(
            'Only import your own work. Samples and drafts stay here. If your new account has no learning setup, it will also use your guest profile and preferences.',
          )}
        </p>
        <small>{t('You can do this later in Profile under Import guest questions.')}</small>
        {error && <p role="alert">{t('Unable to finish. Check your network or storage.')}</p>}
        <button className="btn primary" disabled={busy} onClick={() => void choose(true)}>
          {t('Copy to my account')}
        </button>
        <button className="btn" disabled={busy} onClick={() => void choose(false)}>
          {t('Keep on this device')}
        </button>
      </div>
    </Modal>
  )
}
