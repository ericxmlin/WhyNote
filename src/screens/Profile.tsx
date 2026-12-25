import { asset } from '../assets'
import { AISettings } from './AISettings'
import { usePersonalAI } from '../services/personal'
import { useState } from 'react'
import {
  BookOpen,
  ChevronRight,
  Cloud,
  CloudUpload,
  GraduationCap,
  LogOut,
  Moon,
  PenLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  UserRoundX,
} from 'lucide-react'
import { Confirm, Modal } from '../components/UI'
import { fileToImage } from '../services/image'
import { cloudEnabled, deleteAccount, signOut } from '../services/cloud'
import { forgetAccount, migrate, remove, resolveConflict, saveProfile, sync, useLibrary } from '../library'
import type { Library, T } from '../types'

// The old demo saved only three indexes. Its problems differ from the nine full samples.
function PreviousDemo() {
  try {
    const state = JSON.parse(localStorage.getItem('whybook.demo.v1') || '{}')
    const titles = [
      'Checking the domain',
      'Getting the force direction right',
      'Predicting an equilibrium shift',
    ]
    const rows = titles.map((title, i) => {
      const saved = Array.isArray(state.saved) && state.saved.includes(i)
      const done = Array.isArray(state.done) && state.done.includes(i)
      if (!saved && !done) return null
      return (
        <p key={title}>
          {title}
          <br />
          <small>{[saved && 'Saved', done && 'Retry correct'].filter(Boolean).join(' · ')}</small>
        </p>
      )
    })
    if (rows.some(Boolean))
      return (
        <details className="panel" style={{ padding: 18 }}>
          <summary>Previous demo progress</summary>
          {rows}
        </details>
      )
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return null
}

export type SetupMode = 'courses' | 'prefs' | 'onboard'
type Panel = 'conflict' | 'ai' | 'edit' | 'theme' | 'privacy' | 'samples' | 'signout' | 'delete' | 'import'
type Props = {
  lib: Library
  t: T
  name: string
  setup: (m: SetupMode) => void
  login: () => void
  notify: (s: string) => void
}
export function Profile({ lib, t, name, setup, login, notify }: Props) {
  const { user, sync: status, conflict } = useLibrary()
  const personal = usePersonalAI()
  const p = lib.profile
  const [panel, show] = useState<Panel>()
  const [nickname, setName] = useState(p.nickname)
  const [avatar, setAvatar] = useState(p.avatar)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const examples = lib.questions.filter((q) => q.demo)
  const hide = () => {
    show(undefined)
    setError('')
  }
  async function run(fn: () => Promise<unknown>, message = t('Saved')) {
    if (busy) return
    setBusy(true)
    try {
      const ok = await fn()
      hide()
      notify(ok === false ? t('No guest questions to import') : message)
    } catch {
      hide()
      notify(t('Unable to finish. Check your network or storage.'))
    } finally {
      setBusy(false)
    }
  }
  const choices = [
    ['light', t('Light')],
    ['dark', t('Dark')],
    ['system', t('System')],
  ] as const
  const row = (Icon: typeof Moon, text: string, act: () => void, extra?: string, danger = false) => (
    <button className={'setting-row' + (danger ? ' danger-text' : '')} onClick={act} disabled={busy}>
      <Icon size={20} />
      <span>{text}</span>
      <small>{extra}</small>
      <ChevronRight size={17} />
    </button>
  )
  const keepOffline = !!lib.draft || status !== 'synced'
  const confirmations = {
    samples: [
      t('Remove sample questions'),
      t(
        'Delete all sample questions, including your notes and retries on them. Your own questions will stay.',
      ),
      () => remove(examples.map((q) => q.id)),
    ],
    signout: [
      t('Sign out'),
      keepOffline
        ? t(
            'This device will keep a private account cache for your draft or pending edits. Sign back in to finish syncing.',
          )
        : t('This clears your local account cache. Your cloud data stays in your account.'),
      async () => {
        if (user) {
          await signOut()
          if (!keepOffline) await forgetAccount(user.id)
        }
      },
    ],
    delete: [
      t('Delete account'),
      t('Permanently erase this account, its data, photos and local account cache. This cannot be undone.'),
      async () => {
        if (user) {
          await deleteAccount(user.id)
          await forgetAccount(user.id)
        }
      },
    ],
    import: [
      t('Import guest questions'),
      t(
        'Copy guest entries and originals to this account and sync to the cloud. The local guest copy stays. Excludes samples and drafts. Import only your own data.',
      ),
      migrate,
    ],
  } as const
  const c = panel && panel in confirmations ? confirmations[panel as keyof typeof confirmations] : null
  return (
    <main className="wrap profile-page">
      <h1>{t('Profile')}</h1>
      {!user && <PreviousDemo />}
      <section className="panel profile-head">
        <img className="avatar" alt="" src={p.avatar || asset('/avatar.svg')} />
        <div>
          <h2>{name}</h2>
          <small>
            {user?.email || (p.nickname ? t('Guest · Stored on this device') : t('Stored on this device'))}
          </small>
        </div>
        <button
          className="btn"
          onClick={() => {
            setName(p.nickname)
            setAvatar(p.avatar)
            show('edit')
          }}
        >
          <PenLine />
          {t('Edit')}
        </button>
      </section>
      <section className="panel setting-group">
        {row(GraduationCap, t('Learning setup'), () => setup('onboard'))}
        {row(
          BookOpen,
          t('Courses'),
          () => setup('courses'),
          p.courses.length + (p.courses.length === 1 ? t(' course') : t(' courses')),
        )}
        {row(
          Sparkles,
          t('AI Settings'),
          () => show('ai'),
          personal?.failed ? t('Connection failed') : personal ? t('Connected') : '',
        )}
        {row(Sparkles, t('AI preferences'), () => setup('prefs'))}
        {row(Moon, t('Appearance'), () => show('theme'), choices.find(([key]) => key === p.theme)?.[1])}
      </section>
      <section className="panel setting-group">
        {cloudEnabled ? (
          user ? (
            <>
              {row(
                Cloud,
                t('Sync now'),
                () => sync(),
                {
                  idle: t('Pending'),
                  syncing: t('Syncing…'),
                  synced: t('Synced'),
                  error: t('Retry sync'),
                }[status],
              )}
              {conflict && row(Cloud, t('Review conflicting edits'), () => show('conflict'))}
              {row(CloudUpload, t('Import guest questions'), () => show('import'))}
              {row(LogOut, t('Sign out'), () => show('signout'))}
              {row(UserRoundX, t('Delete account'), () => show('delete'), '', true)}
            </>
          ) : (
            row(UserRound, t('Sign in or register'), login)
          )
        ) : (
          row(UserRound, t('Sign In'), login, t('Local mode'))
        )}
        {row(ShieldCheck, t('Privacy & Data'), () => show('privacy'))}
        {examples.length > 0 &&
          row(Trash2, t('Remove sample questions'), () => show('samples'), String(examples.length), true)}
      </section>
      <small className="about">{t('WhyBook · V1.1')}</small>
      {panel === 'conflict' && conflict && (
        <Modal title={t('Review conflicting edits')} t={t} onClose={hide}>
          <div className="stack" style={{ overflowWrap: 'anywhere' }}>
            <strong>{conflict.title || t('Untitled question')}</strong>
            <p>{t('Two devices edited the same fields. Choose which version to keep for these fields.')}</p>
            <p>{conflict.groups.join(', ')}</p>
            <small>
              {t('Other changes and all retry attempts will be merged. Close this window to decide later.')}
            </small>
            {(['local', 'cloud'] as const).map((side, i) => (
              <div key={side} className="stack">
                <small>
                  {new Date(side === 'local' ? conflict.local : conflict.remote).toLocaleString('en-US')}
                </small>
                {conflict.previews[i] && <p>{conflict.previews[i]}</p>}
                <button
                  className="btn"
                  disabled={status === 'syncing'}
                  onClick={() => {
                    hide()
                    void resolveConflict(conflict, side)
                  }}
                >
                  {side === 'local' ? t('Keep edits from this device') : t('Keep edits from the cloud')}
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {panel === 'edit' && (
        <Modal t={t} title={t('Edit profile')} onClose={hide}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => saveProfile({ ...p, avatar, nickname: nickname.trim() }))
            }}
          >
            <div className="avatar-edit">
              <img className="avatar" src={avatar || asset('/avatar.svg')} alt="" />
              <label className="link st-photo">
                {t('Change photo')}
                <input
                  className="st-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                      setBusy(true)
                      try {
                        setAvatar(await fileToImage(file, 256))
                        setError('')
                      } catch {
                        setError(t('Choose a JPEG, PNG or WebP under 8 MB'))
                      } finally {
                        setBusy(false)
                      }
                    }
                  }}
                />
              </label>
              {avatar && (
                <button type="button" className="link" onClick={() => setAvatar('')}>
                  {t('Remove')}
                </button>
              )}
            </div>
            <label className="field">
              {t('Display name')}
              <input
                placeholder={name}
                value={nickname}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
              />
            </label>
            {error && <small className="danger-text">{error}</small>}
            <button className="btn primary" disabled={busy}>
              {t('Save')}
            </button>
          </form>
        </Modal>
      )}
      {panel === 'theme' && (
        <Modal t={t} title={t('Appearance')} onClose={hide}>
          <div className="stack">
            {choices.map(([theme, label]) => (
              <button
                className={'btn ' + (theme === p.theme ? 'soft' : '')}
                key={theme}
                onClick={() => run(() => saveProfile({ ...p, theme }))}
              >
                {label}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {panel === 'ai' && (
        <AISettings
          t={t}
          close={hide}
          preferences={() => {
            hide()
            setup('prefs')
          }}
        />
      )}
      {panel === 'privacy' && (
        <Modal t={t} title={t('Privacy & Data')} onClose={hide}>
          <div className="stack personal-ai">
            <section>
              <h3>{t('On this device')}</h3>
              <p>
                {t(
                  'Guest questions, photos, work, notes, attempts, drafts, and preferences stay in this browser or app. Private browsing and clearing site data can erase records. Avoid shared devices.',
                )}
              </p>
            </section>
            <section>
              <h3>{t('When you sign in')}</h3>
              <p>
                {t(
                  'Account sync stores your profile, questions, original and processed photos, work, feedback, notes, favorites, attempts, and preferences in private cloud storage. Drafts stay local. Copying guest questions is optional.',
                )}
              </p>
            </section>
            <section>
              <h3>{t('Before you take a photo')}</h3>
              <p>
                {t(
                  'Cover names, schools, student IDs, and exam numbers before capture. Cropping preserves the original. Check every processed image before sharing it.',
                )}
              </p>
            </section>
            <section>
              <h3>{t('AI requests')}</h3>
              <p>
                {t(
                  'Your gateway and provider receive only the current task after confirmation. This can include processed photos you approve, the question, your steps, reference answer, course details, and explanation preferences. Personal notes and unrelated questions are excluded. Provider retention policies apply.',
                )}
              </p>
            </section>
            <section>
              <h3>{t('Access keys')}</h3>
              <p>
                {t(
                  'Issue a temporary key on your own gateway. This tab keeps it in memory until you disconnect or reload. It is never saved in your notebook or sent to Supabase. The gateway opens it only to process a request.',
                )}
              </p>
            </section>
            <section>
              <h3>{t('Delete your data')}</h3>
              <p>
                {t(
                  'Use Notebook to delete questions. Clear site data to erase all local copies, including guest records. This will not erase your cloud account. To delete your account and cloud records, sign in and select Delete account in Profile.',
                )}
              </p>
            </section>
            <small>
              {t(
                'If you are under 18, talk to a parent or guardian before using WhyBook. Follow the age requirements of your provider. Check AI results carefully. WhyBook is independent of the College Board. Sample questions are original and course labels have not been verified against annual frameworks.',
              )}
            </small>
          </div>
        </Modal>
      )}
      {c && (
        <Confirm
          t={t}
          title={c[0]}
          desc={c[1]}
          ok={t('Confirm')}
          onClose={hide}
          danger={panel !== 'import'}
          run={() => {
            hide()
            void run(c[2], t('Done'))
          }}
        />
      )}
    </main>
  )
}
