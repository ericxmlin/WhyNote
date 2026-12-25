import { asset } from '../assets'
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
import { forgetAccount, migrate, remove, saveProfile, sync, useLibrary } from '../library'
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
type Panel = 'edit' | 'theme' | 'privacy' | 'samples' | 'signout' | 'delete' | 'import'
type Props = {
  lib: Library
  t: T
  name: string
  setup: (m: SetupMode) => void
  login: () => void
  notify: (s: string) => void
}
export function Profile({ lib, t, name, setup, login, notify }: Props) {
  const { user, sync: status } = useLibrary()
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
      t('This clears your local account cache and draft. Save drafts and finish syncing first.'),
      async () => {
        if (user) {
          await signOut()
          await forgetAccount(user.id)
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
        {row(ShieldCheck, t('Data & privacy'), () => show('privacy'))}
        {examples.length > 0 &&
          row(Trash2, t('Remove sample questions'), () => show('samples'), String(examples.length), true)}
      </section>
      <small className="about">{t('WhyBook · V1.0 MVP')}</small>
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
      {panel === 'privacy' && (
        <Modal t={t} title={t('Data & privacy')} onClose={hide}>
          <div className="stack">
            <p>
              {t(
                'Guest data is stored in this browser or app. Clearing data, uninstalling, or using private browsing can erase entries. Avoid personal details on shared devices.',
              )}
            </p>
            <p>
              {t(
                'Cover full names, schools, student IDs, and exam numbers before capture. Signed-in accounts sync original and processed photos, answers, notes and settings to private cloud storage. Cropping preserves the original.',
              )}
            </p>
            <p>
              {t(
                'AI requests share question images, your work, reference answers, course details, and preferences with a third-party model. If you are under 18, review these terms with a parent or guardian. Check AI results before relying on them.',
              )}
            </p>
            <p>
              {t(
                'WhyBook is independent of the College Board. Sample questions are original. Topic labels have not been verified against annual course frameworks.',
              )}
            </p>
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
