import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor } from '@capacitor/core'
import {
  AlertTriangle,
  Aperture,
  Camera as CameraIcon,
  Check,
  Crop,
  Eye,
  Focus,
  ImagePlus,
  LoaderCircle,
  Minus,
  Plus,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  SquareDashed,
  Upload,
  X,
  Contrast,
  Image as ImageIcon,
  Move,
} from 'lucide-react'
import type { Images, T } from '../types'
import {
  fileToImage,
  full,
  inspect,
  isConvex,
  orient,
  quarterTurn,
  renderCrop,
  type Filter,
  type Quality,
  type Quad,
} from '../services/image'
import './scan.css'

type Mode = 'camera' | 'album'
type Source = { master: string; quad: Quad; quality: Quality }
type Props = {
  mode: Mode
  t: T
  file?: File
  original?: string
  onConfirm: (images: Images) => void
  onClose: () => void
}
const accept = 'image/jpeg,image/png,image/webp'
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
const native = Capacitor.isNativePlatform()

function Busy({ children }: { children: string }) {
  return (
    <div role="status" className="scan-busy">
      <LoaderCircle />
      {children}
    </div>
  )
}

function Header({
  label,
  onClose,
  closeLabel,
  extra,
}: {
  label: string
  onClose: () => void
  closeLabel: string
  extra?: React.ReactNode
}) {
  return (
    <div className="scan-header">
      <button className="icon-btn" aria-label={closeLabel} onClick={onClose}>
        <X size={21} />
      </button>
      <h2>{label}</h2>
      <div>{extra}</div>
    </div>
  )
}

function CameraView({
  t,
  onFile,
  openGallery,
  openCamera,
}: {
  t: T
  onFile: (file: File) => void
  openGallery: () => void
  openCamera: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<'error' | 'ready' | 'waiting' | 'pending'>(
    native ? 'pending' : 'waiting',
  )
  const [attempt, setAttempt] = useState(0)
  const [capturing, setCapturing] = useState(false)
  useEffect(() => {
    if (native) return
    let closed = false
    let stream: MediaStream | undefined
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    const start = async () => {
      setStatus('waiting')
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
        })
        if (closed || !video.current) {
          stop()
          return
        }
        video.current.srcObject = stream
        stream.getVideoTracks().forEach((track) => {
          track.onended = () => {
            if (!closed) setStatus('error')
          }
        })
        await video.current.play()
        if (!closed) setStatus('ready')
      } catch {
        stop()
        if (!closed) setStatus('error')
      }
    }
    void start()
    return () => {
      closed = true
      stop()
    }
  }, [attempt])
  const snap = () => {
    const v = video.current
    if (!v?.videoWidth || status !== 'ready' || capturing) return
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 2560 / Math.max(v.videoWidth, v.videoHeight))
    canvas.width = v.videoWidth * ratio
    canvas.height = v.videoHeight * ratio
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setStatus('error')
      return
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
    setCapturing(true)
    canvas.toBlob(
      (blob) => {
        if (!video.current) return
        setCapturing(false)
        if (blob) onFile(new File([blob], 'photo.jpg', { type: blob.type }))
        else setStatus('error')
      },
      'image/jpeg',
      0.96,
    )
  }
  return (
    <>
      <div className="scan-camera">
        <video ref={video} autoPlay playsInline muted />
        <div className="scan-frame" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </div>
        {status !== 'ready' && (
          <div className="scan-camera-message">
            <Aperture size={45} strokeWidth={1.5} />
            <strong>
              {status === 'error'
                ? t('Camera unavailable')
                : status === 'pending'
                  ? t('Capture one complete question')
                  : t('Allow camera access')}
            </strong>
            <span>
              {status === 'error'
                ? t('Enable camera access in your browser settings or select a photo.')
                : t('Keep the paper flat and avoid shadows or glare.')}
            </span>
            {status === 'error' && <button onClick={() => setAttempt((n) => n + 1)}>{t('Try again')}</button>}
          </div>
        )}
        {status === 'ready' && (
          <span className="scan-camera-help">{t('Keep the entire question in focus')}</span>
        )}
      </div>
      <div className="scan-capture">
        <button onClick={openGallery}>
          <ImagePlus size={22} />
          {t('Gallery')}
        </button>
        {status === 'ready' ? (
          <button className="scan-shutter" disabled={capturing} aria-label={t('Capture')} onClick={snap}>
            <span />
          </button>
        ) : (
          <button className="btn primary" onClick={openCamera}>
            <CameraIcon size={19} />
            {t('Open camera')}
          </button>
        )}
      </div>
    </>
  )
}

function ImageEditor({
  src,
  t,
  onConfirm,
  onClose,
  replace,
  mode,
}: Omit<Props, 'mode'> & { src: Source; replace: () => void; mode: Mode }) {
  const [rotation, setRotation] = useState(0)
  const [filter, setFilter] = useState<Filter>('smart')
  const [quad, setQuad] = useState(src.quad)
  const [preview, setPreview] = useState(false)
  const [url, setUrl] = useState('')
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [viewport, setViewport] = useState({ w: 1, h: 1 })
  const [zoom, setZoom] = useState(1)
  const [working, setWorking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; index: number; x: number; y: number; q: Quad }>(undefined)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useLayoutEffect(() => {
    const el = host.current!
    const measure = () => setViewport({ w: el.clientWidth, h: el.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let ignore = false
    setError('')
    setWorking(true)
    // The editor works on a reduced-size copy. Only confirmation resamples the master.
    void orient(src.master, rotation, preview ? 1200 : 1600)
      .then((canvas) => {
        if (ignore) return
        const next = preview ? renderCrop(canvas, quad, filter, 1200) : canvas.toDataURL('image/jpeg', 0.96)
        setUrl(next)
        setWorking(false)
      })
      .catch(() => {
        if (!ignore) {
          setWorking(false)
          setError(t('Processing failed. Try again or use another image.'))
        }
      })
    return () => {
      ignore = true
    }
    // While adjusting the corners we only move SVG points, without decoding again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src.master, rotation, preview, preview ? quad : null, preview ? filter : null])
  const commit = async () => {
    setSaving(true)
    setError('')
    try {
      await nextPaint()
      if (!alive.current) return
      const canvas = await orient(src.master, rotation)
      const enhanced = renderCrop(canvas, quad, filter)
      if (alive.current) onConfirm({ original: src.master, enhanced })
    } catch {
      if (alive.current) {
        setError(t('Unable to process the image. Try another crop or photo.'))
        setSaving(false)
      }
    }
  }
  const edit = () => {
    setPreview(false)
    setZoom(1)
  }
  const auto = () => {
    let q = src.quad
    for (let i = 0; i < rotation; i++) q = quarterTurn(q)
    setQuad(q)
    edit()
  }
  const rotate = () => {
    setRotation((r) => (r + 1) % 4)
    setQuad(quarterTurn)
    setZoom(1)
  }
  const move = (q: Quad, index: number, dx: number, dy: number) => {
    const subset = index === 4 ? q : [q[index]]
    const bounded = (d: number, vals: number[]) =>
      Math.max(-Math.min(...vals), Math.min(1 - Math.max(...vals), d))
    dx = bounded(
      dx,
      subset.map((p) => p.x),
    )
    dy = bounded(
      dy,
      subset.map((p) => p.y),
    )
    const next = q.map((p, i) => (i === index || index === 4 ? { x: p.x + dx, y: p.y + dy } : p)) as Quad
    if (isConvex(next)) setQuad(next)
  }
  const start = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, index: i, x: e.clientX, y: e.clientY, q: quad }
  }
  const update = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !area.current) return
    const rect = area.current.getBoundingClientRect()
    move(d.q, d.index, (e.clientX - d.x) / rect.width, (e.clientY - d.y) / rect.height)
  }
  const scale = Math.max(0.001, Math.min((viewport.w - 44) / size.w, (viewport.h - 44) / size.h)) * zoom
  const width = size.w * scale,
    height = size.h * scale
  const prevSize = useRef({ width, height, zoom })
  useLayoutEffect(() => {
    const el = host.current
    const previous = prevSize.current
    if (el && zoom !== previous.zoom) {
      // Keep the center of the visible part in view as the magnification changes.
      const adjust = (offset: number, view: number, from: number, to: number) => {
        const center = from + 44 > view ? (offset + view / 2 - 22) / from : 0.5
        return 22 + to * center - view / 2
      }
      el.scrollLeft = adjust(el.scrollLeft, viewport.w, previous.width, width)
      el.scrollTop = adjust(el.scrollTop, viewport.h, previous.height, height)
    }
    prevSize.current = { width, height, zoom }
  }, [height, width, viewport, zoom])
  const points = quad.map((v) => v.x * width + ',' + v.y * height).join(' ')
  const center = quad.reduce((m, p) => ({ x: m.x + p.x * 0.25, y: m.y + p.y * 0.25 }), { x: 0, y: 0 })
  const warn = {
    soft: t('The image may be blurry or contain little text. Check focus and retake if needed.'),
    glare: t('Possible glare. Check symbols, numbers and conditions.'),
    edge: t('Text near an edge. Check for missing conditions.'),
    ok: t('Check that all formulas, diagrams and details are visible.'),
  }
  const filters = [
    { id: 'original', label: t('Original'), Icon: ImageIcon },
    { id: 'smart', label: t('Smart Enhance'), Icon: Sparkles },
    { id: 'document', label: t('Document'), Icon: Contrast },
  ] as const
  return (
    <>
      <Header
        label={t('Crop & enhance')}
        onClose={onClose}
        closeLabel={t('Close')}
        extra={
          <button className="scan-link" onClick={replace} disabled={saving}>
            {mode === 'camera' ? t('Retake') : t('Replace')}
          </button>
        }
      />
      <div className="scan-edit">
        <div className="scan-edit-top">
          <div className="scan-edit-view">
            <button aria-pressed={!preview} onClick={edit}>
              <Crop size={16} />
              {t('Crop')}
            </button>
            <button
              aria-pressed={preview}
              onClick={() => {
                setPreview(true)
                setZoom(1)
              }}
            >
              <Eye size={16} />
              {t('Preview')}
            </button>
          </div>
          <div className="scan-zoom">
            <button aria-label={t('Zoom out')} disabled={zoom <= 1} onClick={() => setZoom((z) => z - 0.5)}>
              <Minus size={17} />
            </button>
            <button aria-label={t('Fit view')} onClick={() => setZoom(1)}>
              {zoom * 100}%
            </button>
            <button aria-label={t('Zoom in')} disabled={zoom >= 4} onClick={() => setZoom((z) => z + 0.5)}>
              <Plus size={17} />
            </button>
          </div>
        </div>
        <div className="scan-stage" ref={host}>
          <div
            className="scan-stage-inner"
            style={{ width: Math.max(viewport.w, width + 44), height: Math.max(viewport.h, height + 44) }}
          >
            <div ref={area} className="scan-area" style={{ width, height }}>
              {url && (
                <img
                  draggable={false}
                  alt={t('Question image')}
                  src={url}
                  onLoad={(e) =>
                    setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
                  }
                />
              )}
              {url && !preview && !working && (
                <>
                  <svg height={height} width={width} className="scan-mask" aria-hidden>
                    <path
                      fillRule="evenodd"
                      d={`M0 0 H${width} V${height} H0 Z M${points} Z`}
                      fill="#05112280"
                    />
                    <polygon points={points} fill="none" stroke="#5676FF" strokeWidth="2.4" />
                  </svg>
                  {[...quad, center].map((p, i) => (
                    <button
                      key={i}
                      aria-label={i === 4 ? t('Move crop') : t('Move corner ') + (i + 1)}
                      className={'scan-point' + (i === 4 ? ' scan-move' : '')}
                      style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
                      onPointerDown={(e) => start(e, i)}
                      onPointerMove={update}
                      onLostPointerCapture={() => {
                        drag.current = undefined
                      }}
                      onKeyDown={(e) => {
                        if (!e.key.startsWith('Arrow')) return
                        e.preventDefault()
                        move(
                          quad,
                          i,
                          e.key === 'ArrowLeft' ? -0.01 : e.key === 'ArrowRight' ? 0.01 : 0,
                          e.key === 'ArrowUp' ? -0.01 : e.key === 'ArrowDown' ? 0.01 : 0,
                        )
                      }}
                    >
                      {i === 4 ? <Move size={18} /> : <span />}
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
        <div className="scan-stage-tools">
          <button onClick={rotate}>
            <RotateCw />
            {t('Rotate')}
          </button>
          <button onClick={auto}>
            <Focus />
            {t('Auto crop')}
          </button>
          <button
            onClick={() => {
              setQuad(full)
              edit()
            }}
          >
            <SquareDashed />
            {t('Full image')}
          </button>
        </div>
        {working && <Busy>{t('Processing…')}</Busy>}
      </div>
      <div className="scan-bottom">
        <div className="scan-filters">
          {filters.map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-pressed={id === filter}
              onClick={() => {
                setFilter(id)
                setPreview(true)
                setZoom(1)
              }}
            >
              <Icon size={19} />
              {label}
            </button>
          ))}
        </div>
        <div className={'scan-tip' + (src.quality !== 'ok' ? ' scan-warning' : '')} role="status">
          {src.quality !== 'ok' ? <AlertTriangle size={16} /> : <ScanLine size={16} />}
          {src.quality === 'ok' && !preview
            ? t('Drag the corners to include the full question.')
            : warn[src.quality]}
        </div>
        {error && (
          <div className="scan-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn primary scan-confirm" onClick={commit} disabled={saving || working}>
          <Check size={20} />
          {t('Confirm image')}
        </button>
      </div>
      {saving && <Busy>{t('Preparing image…')}</Busy>}
    </>
  )
}

export function Scan({ mode: initialMode, t, onConfirm, onClose, file, original }: Props) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [src, setSrc] = useState<Source>()
  const [error, setError] = useState('')
  const [dragged, setDragged] = useState(false)
  const [pending, setPending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const capture = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const open = useRef(true)
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    open.current = true
    const target = document.activeElement as HTMLElement | null
    root.current?.focus()
    return () => {
      document.body.style.overflow = previous
      open.current = false
      target?.focus()
    }
  }, [])
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [onClose])
  const load = async (input?: File | string) => {
    if (!input) return
    setPending(true)
    setError('')
    try {
      const master = typeof input === 'string' ? input : await fileToImage(input)
      if (!/^data:image\/(?:jpeg|png|webp);base64,/.test(master)) throw Error('format')
      const canvas = await orient(master, 0, 480)
      const { width, height } = canvas
      const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
      if (open.current) setSrc({ master, ...inspect(data, width, height) })
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'size'
          ? t('Choose a valid image up to 8 MB and 48 MP.')
          : t('Unable to read this file. Choose a JPEG, PNG or WebP image.'),
      )
    } finally {
      setPending(false)
    }
  }
  const choose = async (which: Mode) => {
    if (!native) {
      const el = which === 'camera' ? capture.current : input.current
      el?.click()
      return
    }
    setError('')
    setPending(true)
    try {
      const photo = await Camera.getPhoto({
        source: which === 'camera' ? CameraSource.Camera : CameraSource.Photos,
        resultType: CameraResultType.Uri,
        quality: 96,
        width: 2560,
        height: 2560,
        correctOrientation: true,
        saveToGallery: false,
      })
      if (!photo.webPath) throw Error('path')
      const blob = await (await fetch(photo.webPath)).blob()
      await load(new File([blob], 'photo.jpg', { type: blob.type.startsWith('image/') ? blob.type : '' }))
    } catch (e) {
      if (!/cancel|dismiss|no image picked/i.test(String(e)))
        setError(t('Check your camera and photo permissions in device settings.'))
    } finally {
      setPending(false)
    }
  }
  // Enter the platform picker from the user's tap. Keep the drop zone and
  // explicit chooser available after cancel or if the browser blocks the picker.
  useLayoutEffect(() => {
    if (file || original) void load(file || original)
    else if (initialMode === 'album' || native) void choose(initialMode)
  }, [initialMode, file, original])
  useEffect(() => {
    if (pending || src || native) return
    const paste = (event: ClipboardEvent) => {
      const image = Array.from(event.clipboardData?.files ?? []).find((item) =>
        item.type.startsWith('image/'),
      )
      if (!image || event.defaultPrevented) return
      event.preventDefault()
      setMode('album')
      void load(image)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  const change = (next: Mode) => {
    setMode(next)
    setError('')
  }
  return (
    <div
      className="scan-overlay"
      role="dialog"
      tabIndex={-1}
      ref={root}
      aria-modal="true"
      aria-label={t('Add from image')}
      onKeyDown={(e) => {
        if (e.key === 'Tab' && root.current) {
          const buttons = root.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
          const first = buttons[0],
            last = buttons[buttons.length - 1]
          if (e.shiftKey && document.activeElement === first) {
            last?.focus()
            e.preventDefault()
          }
          if (!e.shiftKey && document.activeElement === last) {
            first?.focus()
            e.preventDefault()
          }
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={'scan-sheet' + (src ? ' scan-cropping' : '')}>
        {src ? (
          <ImageEditor
            src={src}
            t={t}
            mode={mode}
            onClose={onClose}
            onConfirm={onConfirm}
            replace={() => setSrc(undefined)}
          />
        ) : (
          <>
            <Header
              label={mode === 'album' ? t('Import a photo') : t('Scan a question')}
              onClose={onClose}
              closeLabel={t('Close')}
            />
            <div className="scan-source">
              <div className="scan-privacy">
                <ShieldCheck size={19} />
                <span>
                  {t(
                    'Cover names, schools, student IDs and exam numbers first. The original photo is saved too.',
                  )}
                </span>
              </div>
              {mode === 'album' ? (
                <>
                  <div
                    className={'scan-drop' + (dragged ? ' scan-dragging' : '')}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragged(true)
                    }}
                    onDragLeave={() => setDragged(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragged(false)
                      if (!pending) void load(e.dataTransfer.files[0])
                    }}
                  >
                    <div className="scan-upload-icon">
                      <ImagePlus size={37} strokeWidth={1.7} />
                    </div>
                    <strong>{t('Choose a photo of one question')}</strong>
                    <span>{t('JPEG, PNG or WebP, up to 8 MB')}</span>
                    <button className="btn primary" onClick={() => choose('album')}>
                      <Upload size={18} />
                      {t('Choose image')}
                    </button>
                    {!native && <small>{t('Drop a photo here or paste a screenshot.')}</small>}
                  </div>
                  <button className="scan-alternative" onClick={() => change('camera')}>
                    <CameraIcon size={18} />
                    {t('Use camera instead')}
                  </button>
                </>
              ) : (
                <CameraView
                  t={t}
                  onFile={load}
                  openGallery={() => change('album')}
                  openCamera={() => choose('camera')}
                />
              )}
              {error && (
                <div role="alert" className="scan-error">
                  {error}
                </div>
              )}
              <input
                ref={input}
                hidden
                type="file"
                accept={accept}
                onChange={(e) => {
                  void load(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <input
                ref={capture}
                hidden
                type="file"
                accept={accept}
                capture="environment"
                onChange={(e) => {
                  void load(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            {pending && <Busy>{t('Loading photo…')}</Busy>}
          </>
        )}
      </div>
    </div>
  )
}
