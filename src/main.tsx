import { asset } from './assets'
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import { useTranslation } from 'react-i18next'
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  CircleCheck,
  House,
  ImagePlus,
  PenLine,
  Plus,
  Bookmark,
  UserRound,
} from 'lucide-react'
import './style.css'
import './views.css'
import { translate } from './locales'
import { backupEdit, clearEdits, readEdit, type EditBackup } from './services/editDraft'
import {
  uid,
  boot,
  draft,
  favorite,
  newQuestion,
  remove,
  saveProfile,
  saveQuestion,
  useLibrary,
} from './library'
import { accessToken, cloudEnabled } from './services/cloud'
import { disconnect, personalAI, usePersonalAI } from './services/personal'
import { aiEnabled, diagnose, recognize, solve } from './services/ai'
import { courseName, systems, systemName } from './curricula'
import { Home } from './screens/Home'
import { Setup } from './screens/Setup'
import { Notebook } from './screens/Notebook'
import { Profile, type SetupMode } from './screens/Profile'
import { Editor } from './screens/Editor'
import { Detail } from './screens/Detail'
import { Scan } from './screens/Scan'
import { Auth, GuestImportPrompt } from './screens/Auth'
import { Confirm, Modal } from './components/UI'
import type { Course, Images, Library, Question } from './types'

const pages = { home: House, book: BookOpen, favorites: Bookmark, profile: UserRound }
type Tab = keyof typeof pages
type Add = 'camera' | 'album' | 'text'
type Overlay = SetupMode | 'system' | 'add' | 'attach' | 'discard' | 'auth' | 'new' | 'success'
type EditState = { initial: Question; editing: boolean; revision?: number; basedOn?: string }
const managedToken = async () => (personalAI() ? '' : (await accessToken()) || '')
const onSolve = async (q: Question, signal: AbortSignal) => solve(q, await managedToken(), signal)
const onDiagnose = async (q: Question, signal: AbortSignal) => diagnose(q, await managedToken(), signal)
const toTop = () => window.scrollTo(0, 0)

function Shell({ lib }: { lib: Library }) {
  const { user, id, recovery, localError, sync, offerImport } = useLibrary()
  const p = lib.profile
  const t = translate(p.lang)
  const { t: tr } = useTranslation()
  const name = p.nickname || user?.email?.split('@')[0] || t('Guest')
  const [tab, setTab] = useState<Tab>('home')
  const [filter, setFilter] = useState<string>()
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set(['home']))
  const [revision, bump] = useState(0)
  const [active, setActive] = useState<string>()
  const [overlay, show] = useState<Overlay>()
  const [recoverEdit, recover] = useState<EditBackup>()
  const [editor, setEditor] = useState<EditState>()
  const [camera, scan] = useState<'camera' | 'album'>()
  const [toast, message] = useState('')
  const [deletion, confirmDelete] = useState<{ ids: string[]; done: () => void }>()
  const addRequest = useRef<{ via: Add; course?: Course; file?: File }>({ via: 'text' })
  const attached = useRef<Question | undefined>(undefined)
  const scroll = useRef(0)
  const initialized = useRef(false)
  const current = lib.questions.find((q) => q.id === active)
  const sorted = [...lib.questions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const qs = sorted.filter((q) => p.active === 'all' || p.active === q.course.system)
  const personal = usePersonalAI()
  const hasAI = personal ? !personal.failed : !!user && aiEnabled && cloudEnabled
  useEffect(() => () => disconnect(), [id])
  const close = () => show(undefined)
  const time = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  function notify(s: string) {
    clearTimeout(time.current)
    message(s)
    time.current = setTimeout(() => message(''), 2700)
  }
  const failed = () => notify(t('Save failed. Check device storage.'))
  useEffect(() => {
    if (initialized.current || recovery || offerImport || (user && sync !== 'synced')) return
    initialized.current = true
    if (
      !p.ready &&
      (import.meta.env.VITE_MODE === 'live' || Capacitor.isNativePlatform() || location.hash === '#setup')
    )
      show('onboard')
  }, [user, sync, p.ready, recovery, offerImport])
  useEffect(() => {
    document.documentElement.dataset.contrast = p.prefs.contrast ? 'high' : 'normal'
  }, [p.prefs.contrast])
  useEffect(() => {
    const prefers = matchMedia('(prefers-color-scheme: dark)')
    const change = () => {
      document.documentElement.dataset.theme =
        p.theme === 'system' ? (prefers.matches ? 'dark' : 'light') : p.theme
    }
    change()
    prefers.addEventListener('change', change)
    return () => prefers.removeEventListener('change', change)
  }, [p.theme])
  useEffect(
    () => () => {
      clearTimeout(time.current)
    },
    [],
  )
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    const listener = NativeApp.addListener('backButton', () => {
      const modal = document.querySelector('dialog[open]')
      if (modal) {
        modal.dispatchEvent(new Event('cancel', { cancelable: true }))
        return
      }
      if (document.querySelector('.st-box')) {
        document
          .querySelector('.st-box')!
          .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true }))
        return
      }
      if (overlay || camera || editor || current) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
        return
      }
      if (tab !== 'home') navigate('home')
      else void NativeApp.minimizeApp()
    })
    return () => {
      void listener.then((l) => l.remove())
    }
  })
  function navigate(next: Tab, initial?: string) {
    setTab(next)
    setVisited((old) => (old.has(next) ? old : new Set([...old, next])))
    if (next === 'book' && (initial !== undefined || arguments.length === 2)) {
      bump((n) => n + 1)
      setFilter(initial)
    }
    setEditor(undefined)
    setActive(undefined)
    close()
    toTop()
  }
  function open(q: Question) {
    scroll.current = window.scrollY
    setActive(q.id)
    toTop()
  }
  function back() {
    setActive(undefined)
    requestAnimationFrame(() => window.scrollTo(0, scroll.current))
  }
  function star(q: Question) {
    void favorite([q.id]).catch(failed)
  }
  function start(via: Add, course?: Course, overwrite = false, file?: File) {
    addRequest.current = { via, course, file }
    if (lib.draft && !overwrite) {
      show('new')
      return
    }
    attached.current = undefined
    close()
    if (via === 'text') {
      setEditor({ initial: newQuestion(id, p, course), editing: false })
      toTop()
    } else scan(via)
  }
  useEffect(() => {
    if (editor || current || camera || overlay || deletion || recovery) return
    function available() {
      return !document.querySelector('dialog[open],.st-box,.scan-overlay')
    }
    function paste(e: ClipboardEvent) {
      if (
        !available() ||
        (e.target instanceof HTMLElement && e.target.closest('input,textarea,[contenteditable]'))
      )
        return
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'))
      if (file) {
        e.preventDefault()
        start('album', undefined, false, file)
      }
    }
    function drag(e: DragEvent) {
      if (!e.dataTransfer?.types.includes('Files') || !available()) return
      e.preventDefault()
      if (e.type === 'drop') {
        const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'))
        if (file) start('album', undefined, false, file)
        else notify(t('Choose a JPEG, PNG, or WebP image.'))
      }
    }
    function keyboard(e: KeyboardEvent) {
      if (
        !available() ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return
      if (e.key === '/') {
        e.preventDefault()
        navigate('book')
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('.book input[type=search]')?.focus(),
        )
      }
    }
    window.addEventListener('paste', paste)
    window.addEventListener('dragover', drag)
    window.addEventListener('drop', drag)
    window.addEventListener('keydown', keyboard)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('dragover', drag)
      window.removeEventListener('drop', drag)
      window.removeEventListener('keydown', keyboard)
    }
  })
  function resume() {
    if (lib.draft) {
      close()
      setEditor({ initial: lib.draft, editing: false })
      toTop()
    }
  }
  function keep(q: Question) {
    if (editor?.editing) void backupEdit(q, editor.basedOn || editor.initial.updatedAt).catch(failed)
    else void draft(q).catch(failed)
  }
  function attach(images: Images) {
    addRequest.current.file = undefined
    scan(undefined)
    const old = attached.current
    const base = old || newQuestion(id, p, addRequest.current.course)
    const q: Question = {
      ...base,
      ...(base.original || base.enhanced
        ? { photos: [...base.photos, { ...images, role: 'working' as const }] }
        : { ...images, primaryRole: base.primaryRole || 'combined' }),
      outdated: base.diagnosis || base.solution ? true : base.outdated,
    }
    keep(q)
    setEditor({
      initial: q,
      basedOn: editor?.basedOn,
      editing: !!editor?.editing,
      revision: (editor?.revision || 0) + 1,
    })
    toTop()
  }
  function navBtn(key: Tab) {
    const Icon = pages[key]
    return (
      <button
        key={key}
        className={tab === key ? 'on' : ''}
        aria-current={tab === key ? 'page' : undefined}
        onClick={() => navigate(key)}
      >
        <Icon />
        {tr(key)}
      </button>
    )
  }
  const navHidden = !!editor || !!current
  const deleteNow = async () => {
    if (!deletion) return
    try {
      await remove(deletion.ids)
      deletion.done()
      notify(t('Deleted'))
    } catch {
      failed()
    } finally {
      confirmDelete(undefined)
    }
  }
  function switchView(system: typeof p.active) {
    void saveProfile({ ...p, active: system })
      .then(() => navigate('home'))
      .catch(failed)
  }
  const onSave = async (q: Question) => {
    const changed =
      editor?.editing &&
      editor.basedOn &&
      editor.basedOn !== lib.questions.find((item) => item.id === q.id)?.updatedAt
    const source = q.id
    if (changed) q = { ...q, id: uid() }
    await saveQuestion(q)
    if (editor?.editing) await clearEdits(id, [source]).catch(failed)
    setEditor(undefined)
    setActive(q.id)
    toTop()
    if (editor?.editing)
      notify(
        changed
          ? t('The saved question changed. Your edit was saved as a separate copy.')
          : t('Changes saved'),
      )
    else {
      scroll.current = 0
      if (q.diagnosis || q.solution) notify(t('Saved to Notebook'))
      else show('success')
    }
  }

  return (
    <>
      <div
        hidden={navHidden}
        inert={!!camera || overlay === 'onboard' || overlay === 'prefs' || overlay === 'courses'}
      >
        <header className="topbar">
          <div className="wrap">
            <div className="brand">
              <button className="wordmark" onClick={() => navigate('home')}>
                <img src={asset('/logo.svg?wb=w')} alt="" />
                <span>{tr('brand')}</span>
              </button>
            </div>
            <nav className="nav">
              {navBtn('home')}
              {navBtn('book')}
              <button onClick={() => start('camera')}>
                <Camera />
                {tr('scan')}
              </button>
              {navBtn('favorites')}
            </nav>
            <div className="user-tools">
              <button
                className="course-select"
                onClick={() => show('system')}
                aria-label={t('Switch curriculum')}
              >
                <span className="ellipsis">
                  {p.active === 'all' ? t('All courses') : systemName(p.active, t)}
                </span>
                <ChevronDown size={15} />
              </button>
              <button className="profile-btn" onClick={() => navigate('profile')} aria-label={tr('profile')}>
                <img src={p.avatar || asset('/avatar.svg')} alt="" />
                <span className="ellipsis">{name}</span>
                <ChevronDown size={16} />
              </button>
            </div>
          </div>
        </header>
        {tab === 'home' && (
          <Home
            {...{ t, lib, qs, open, resume }}
            setup={() => show('onboard')}
            courses={() => show('courses')}

            view={(course, stars) => navigate(stars ? 'favorites' : 'book', course)}
            add={(via) => start(via)}
            discard={() => show('discard')}
          />
        )}
        {(['book', 'favorites'] as const)
          .filter((which) => visited.has(which))
          .map((which) => (
            <div key={which} hidden={tab !== which}>
              <Notebook
                key={p.active + '-' + (which === 'book' ? revision : 'fav')}
                {...{ t, p, open, star }}
                qs={sorted}
                initial={which === 'book' ? filter : undefined}
                favorites={which === 'favorites'}
                add={(course) => {
                  addRequest.current = { via: 'text', course }
                  show('add')
                }}
                batch={(ids, action, done) =>
                  action === 'del'
                    ? confirmDelete({ ids, done })
                    : void favorite(ids, action === 'star')
                        .then(() => {
                          done()
                          notify(t('Favorites updated'))
                        })
                        .catch(failed)
                }
              />
            </div>
          ))}
        {tab === 'profile' && (
          <Profile
            {...{ lib, t, name, notify }}
            setup={show}

            login={() => show('auth')}
          />
        )}
        <nav className="nav bottom">
          {navBtn('home')}
          {navBtn('book')}
          <button aria-label={tr('scan')} className="big-scan" onClick={() => start('camera')}>
            <span>
              <Camera />
            </span>
          </button>
          {navBtn('favorites')}
          {navBtn('profile')}
        </nav>
      </div>
      {current && !editor && (
        <Detail
          key={current.id}
          q={current}
          {...{ t, back, hasAI, notify, onSolve, onDiagnose }}
          edit={async () => {
            const stored = await readEdit(current).catch(() => undefined)
            if (stored) {
              recover(stored)
              return
            }
            setEditor({ initial: current, basedOn: current.updatedAt, editing: true })
            toTop()
          }}
          remove={() => confirmDelete({ ids: [current.id], done: back })}
          star={() => star(current)}
          save={saveQuestion}
        />
      )}
      {recoverEdit && current?.id === recoverEdit.question.id && (
        <Modal t={t} title={t('Resume unsaved changes?')} onClose={() => recover(undefined)}>
          <p>
            {recoverEdit.basedOn === current.updatedAt
              ? t('This device has an unfinished edit. The saved question is unchanged.')
              : t(
                  'This question changed on another device. Saving the recovered edit will create a separate copy.',
                )}
          </p>
          <footer className="actions">
            <button
              className="btn"
              onClick={async () => {
                await clearEdits(id, [current.id])
                recover(undefined)
                setEditor({ initial: current, basedOn: current.updatedAt, editing: true })
                toTop()
              }}
            >
              {t('Discard edits')}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setEditor({
                  initial: recoverEdit.question,
                  basedOn: recoverEdit.basedOn,
                  editing: true,
                  revision: 1,
                })
                recover(undefined)
                toTop()
              }}
            >
              {t('Resume edit')}
            </button>
          </footer>
        </Modal>
      )}
      {editor && (
        <Editor
          key={editor.initial.id + '-' + editor.revision}
          {...editor}
          profile={p}
          {...{ t, hasAI, onSolve, onDiagnose, onSave }}
          onRecognize={async (q, signal) => recognize(q, p.courses, await managedToken(), signal)}
          onClose={() => {
            if (editor.editing) void clearEdits(id, [editor.initial.id]).catch(failed)
            setEditor(undefined)
            toTop()
          }}
          onDraft={keep}
          onImage={(q) => {
            if ((q.original || q.enhanced) && q.photos.length >= 4) {
              notify(t('Up to five photos per question.'))
              return
            }
            attached.current = q
            show('attach')
          }}
        />
      )}
      {camera && (
        <Scan
          mode={camera}
          file={attached.current ? undefined : addRequest.current.file}
          t={t}
          onClose={() => {
            addRequest.current.file = undefined
            scan(undefined)
          }}
          onConfirm={attach}
        />
      )}
      {overlay === 'onboard' || overlay === 'courses' || overlay === 'prefs' ? (
        <Setup
          profile={p}
          mode={overlay}
          onLogin={() => show('auth')}
          onClose={close}
          onDone={async (profile) => {
            await saveProfile(profile)
            close()
            if (overlay === 'onboard') navigate('home')
            notify(t('Settings saved'))
          }}
        />
      ) : null}
      {overlay === 'system' && (
        <Modal title={t('Switch curriculum')} t={t} onClose={close}>
          <div className="choices">
            {(['all', ...systems] as const)
              .filter(
                (s) =>
                  s === 'all' ||
                  p.courses.some((c) => c.system === s) ||
                  lib.questions.some((q) => q.course.system === s),
              )
              .map((s) => (
                <button
                  className={'btn ' + (s === p.active ? 'soft' : '')}
                  key={s}
                  onClick={() => switchView(s)}
                >
                  {s === 'all' ? t('All courses') : systemName(s, t)}
                  {s === p.active && <Check />}
                </button>
              ))}
            <button className="btn" onClick={() => show('courses')}>
              <Plus />
              {t('Manage courses')}
            </button>
          </div>
        </Modal>
      )}
      {(overlay === 'add' || overlay === 'attach') && (
        <Modal t={t} onClose={close} title={overlay === 'add' ? t('Add question') : t('Add photo')}>
          <div className="stack">
            {(['camera', 'album', 'text'] as const).map((via, i) => {
              if (via === 'text' && overlay === 'attach') return null
              const Icon = [Camera, ImagePlus, PenLine][i]
              return (
                <button
                  key={via}
                  className={'btn ' + (i === 0 ? 'primary' : '')}
                  onClick={() => {
                    if (overlay === 'attach' && via !== 'text') {
                      close()
                      scan(via)
                    } else start(via, addRequest.current.course)
                  }}
                >
                  <Icon />
                  {[t('Scan'), t('Import Photo'), t('Enter Manually')][i]}
                </button>
              )
            })}
          </div>
        </Modal>
      )}
      {overlay === 'new' && (
        <Modal title={t('Unsaved draft')} t={t} onClose={close}>
          <p>{t('Resume the draft or discard it to start over.')}</p>
          <footer className="actions">
            <button
              className="btn danger-text"
              onClick={() =>
                draft()
                  .then(() =>
                    start(addRequest.current.via, addRequest.current.course, true, addRequest.current.file),
                  )
                  .catch(failed)
              }
            >
              {t('Discard & start')}
            </button>
            <button className="btn primary" onClick={resume}>
              {t('Resume')}
            </button>
          </footer>
        </Modal>
      )}
      {overlay === 'discard' && (
        <Confirm
          t={t}
          danger
          title={t('Discard draft?')}
          desc={t('The draft and photos will be deleted.')}
          ok={t('Discard')}
          onClose={close}
          run={() => draft().then(close).catch(failed)}
        />
      )}
      {overlay === 'success' && current && (
        <Modal t={t} onClose={close} title={t('Question saved')}>
          <div className="success">
            <CircleCheck />
            <h3>{current.title}</h3>
            <small>
              {courseName(current.course, t)} · {t('Saved on this device')}
            </small>
          </div>
          <footer className="actions">
            <button className="btn" onClick={() => navigate('book', current.course.id)}>
              {t('Notebook')}
            </button>
            <button className="btn primary" onClick={close}>
              {t('View details')}
            </button>
          </footer>
        </Modal>
      )}
      {deletion && (
        <Confirm
          t={t}
          title={t('Delete questions?')}
          desc={
            deletion.ids.length === 1
              ? t('Permanently delete this question, including photos, attempts and notes?')
              : t('Permanently delete all selected questions, including photos, attempts and notes?')
          }
          ok={t('Delete')}
          danger
          onClose={() => confirmDelete(undefined)}
          run={deleteNow}
        />
      )}
      {user &&
        offerImport &&
        sync === 'synced' &&
        !recovery &&
        !overlay &&
        !editor &&
        !camera &&
        !current && <GuestImportPrompt t={t} />}
      {(overlay === 'auth' || recovery) && (
        <Auth
          t={t}
          recovery={recovery}
          notify={notify}
          onClose={() => {
            useLibrary.setState({ recovery: false })
            close()
          }}
        />
      )}
      {(toast || localError) && (
        <div className="toast" role="status">
          {localError ? t('Local write failed. Check storage and retry.') : toast}
        </div>
      )}
    </>
  )
}
function App() {
  const { id, lib, fail } = useLibrary()
  if (fail)
    return (
      <div className="empty">
        <p>{translate('en')('Allow browser storage and retry.')}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          {translate('en')('Retry')}
        </button>
      </div>
    )
  if (!lib)
    return (
      <div id="launch">
        <img src={asset('/logo.svg?wb=w')} width="76" alt="" />
        WhyBook
      </div>
    )
  return <Shell key={id} lib={lib} />
}
void boot()
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(asset('/sw.js'), { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch(() => {})
  })
}
