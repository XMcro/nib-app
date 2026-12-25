import type { PlayOptions, PostLetter } from './scene'

/**
 * What the post's scene is made with (lib/post/scene): its clock, the papers and card it's drawn on, the ribbon's
 * satin, and the context each part is built in. Ported from the approved sketch of 14 December, numbers and all.
 */

export const DPR = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)
/** Nib's accent, the ribbon's blue. */
export const ACC = [74, 122, 140] as const

export const E = {
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  io: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in2: (t: number) => t * t,
  in3: (t: number) => t * t * t,
  lin: (t: number) => t,
  back: (t: number) => {
    const c = 1.25
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
  },
  sine: (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t),
}
export type Ease = (t: number) => number

/**
 * The scene's clock and its listeners: every frame, timer and listener the scene asks for goes through here, so
 * `stop` ends them all. A tween or wait asked for after (or cut short by) `stop` never resolves, so whatever was
 * waiting on it goes no further: a scene closed mid-animation does nothing more.
 */
export class Run {
  alive = true
  private frames = new Set<number>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private offs = new Set<() => void>()

  raf(fn: (now: number) => void): void {
    if (!this.alive) return
    const id = requestAnimationFrame((now) => {
      this.frames.delete(id)
      if (this.alive) fn(now)
    })
    this.frames.add(id)
  }

  later(fn: () => void, ms: number): void {
    if (!this.alive) return
    const id = setTimeout(() => {
      this.timers.delete(id)
      if (this.alive) fn()
    }, ms)
    this.timers.add(id)
  }

  /** `fn(eased, linear)` each frame for `ms`; resolves after the last. */
  tween(ms: number, fn: (t: number, q: number) => void, ease: Ease = E.io): Promise<void> {
    return new Promise((done) => {
      const t0 = performance.now()
      const f = (now: number) => {
        const q = Math.max(0, Math.min(1, (now - t0) / ms))
        fn(ease(q), q)
        if (q < 1) this.raf(f)
        else done()
      }
      this.raf(f)
    })
  }

  wait(ms: number): Promise<void> {
    return new Promise((done) => this.later(done, ms))
  }

  on<T extends Event = Event>(target: EventTarget, type: string, fn: (event: T) => void, options?: AddEventListenerOptions | boolean): void {
    if (!this.alive) return
    const listener = fn as EventListener
    target.addEventListener(type, listener, options)
    this.offs.add(() => target.removeEventListener(type, listener, options))
  }

  /** A clean-up to run at `stop` (an observer to disconnect). */
  also(off: () => void): void {
    if (this.alive) this.offs.add(off)
    else off()
  }

  stop(): void {
    this.alive = false
    this.frames.forEach((id) => cancelAnimationFrame(id))
    this.timers.forEach((id) => clearTimeout(id))
    this.offs.forEach((off) => off())
    this.frames.clear()
    this.timers.clear()
    this.offs.clear()
  }
}

/** Nib's pen nib, as on its icon (64 × 103.4, with its foot). */
export const BODY =
  'M31.2 0.1L32.4 0L33.5 0.3L34.3 0.9L34.9 1.6L35.3 2.4L38.6 10.6L40.5 15L43.2 20.1L45.5 24.2L48.2 28.5L52.2 34L55.6 38.1L62.6 46.2L63.2 47L63.7 48.1L64 49.5L63.8 50.9L63.4 52L59.4 57.7L57.1 61.4L55 65.1L52.7 70L50.6 75.2L49.5 78.6L48.2 83.1L47.3 87.6L47 88.1L46.6 88.4L45.9 88.6L33.8 88.8L33.6 88.7L33.5 87.4L33.5 57.8L33.9 57.1L35.7 56L36.5 55.3L37.1 54.6L38 52.8L38.2 51.9L38.2 50.7L38.1 49.6L37.8 48.8L37.3 47.7L36.6 46.9L36 46.3L34.9 45.6L33.8 45.1L32.8 44.9L31.5 44.9L30.2 45.2L28.9 45.7L27.9 46.4L27.2 47.1L26.5 48.3L26 49.6L25.8 50.7L25.8 51.9L26 52.5L26.8 54.3L27.4 55.1L28.4 56L30 57L30.3 57.4L30.4 57.8L30.4 87.3L30.3 88.7L18.4 88.7L17.7 88.6L16.9 88.1L16.6 87.6L15.7 83.1L14.4 78.6L13 74.4L11.2 70L9.3 65.8L7.2 62L4.7 57.9L0.7 52.3L0.2 51L0 49.9L0 48.9L0.3 47.8L1.2 46.3L2.2 45.1L8 38.5L11.4 34.4L14.7 30L18 24.9L21.5 18.9L23.8 14.2L26 9.1L28.8 1.9L29.2 1.3L30 0.6Z'
let nibPath: Path2D | null = null
export const NIB = (): Path2D => (nibPath ??= new Path2D(BODY))
export const MARK = `<svg viewBox="0 0 64 103.4" aria-hidden="true"><path d="${BODY}"/><rect x="10.5" y="90.1" width="42.9" height="13.3" rx="3.9"/></svg>`

/** The nib with its foot, filled where the context stands. */
export function fillNib(x: CanvasRenderingContext2D): void {
  x.fill(NIB())
  x.fillRect(10.5, 90.1, 42.9, 13.3)
}

/* ---------- Materials, made once ---------- */

interface TexOptions {
  grain: number
  fibers?: number
  fa?: [number, number]
  len?: [number, number]
  fl?: string
  fd?: string
  mottle?: number
  ma?: number
}

function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const x = c.getContext('2d')
  if (!x) throw new Error('No 2D canvas')
  return x
}

function tex(size: number, rgb: [number, number, number], o: TexOptions): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = context(c)
  x.fillStyle = 'rgb(' + rgb.join(',') + ')'
  x.fillRect(0, 0, size, size)
  for (let i = 0; i < (o.mottle || 0); i++) {
    const px = Math.random() * size,
      py = Math.random() * size,
      r = size * (0.12 + Math.random() * 0.3)
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, r)
        const a = (o.ma || 0.03) * (Math.random() < 0.5 ? 1 : -1)
        g.addColorStop(0, a > 0 ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + -a + ')')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        x.fillStyle = g
        x.fillRect(0, 0, size, size)
      }
  }
  const fa = o.fa ?? [0, 0],
    len = o.len ?? [0, 0]
  for (let i = 0; i < (o.fibers || 0); i++) {
    const light = Math.random() < 0.5,
      a = fa[0] + Math.random() * (fa[1] - fa[0])
    x.strokeStyle = light ? 'rgba(' + (o.fl || '255,255,255') + ',' + a + ')' : 'rgba(' + (o.fd || '0,0,0') + ',' + a + ')'
    x.lineWidth = 0.5 + Math.random() * 0.9
    const px = Math.random() * size,
      py = Math.random() * size,
      an = Math.random() * Math.PI * 2,
      l = len[0] + Math.random() * (len[1] - len[0])
    x.beginPath()
    x.moveTo(px, py)
    x.quadraticCurveTo(px + Math.cos(an + 0.5) * l * 0.5, py + Math.sin(an + 0.5) * l * 0.5, px + Math.cos(an) * l, py + Math.sin(an) * l)
    x.stroke()
  }
  const d = x.getImageData(0, 0, size, size),
    a = d.data,
    k = o.grain
  for (let i = 0; i < a.length; i += 4) {
    const n = (Math.random() - 0.5) * k
    a[i] += n
    a[i + 1] += n
    a[i + 2] += n
  }
  x.putImageData(d, 0, 0)
  return c
}

export type Material = 'paper' | 'back' | 'env' | 'kraft' | 'desk' | 'liner'
let made: Record<Material, HTMLCanvasElement> | null = null
let deskURL = ''

/** The papers, the card and the envelope's lining: made the first time they're asked for, then kept. */
export function materials(): Record<Material, HTMLCanvasElement> {
  if (made) return made
  const liner = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 120
    const x = context(c)
    x.fillStyle = '#2b4a56'
    x.fillRect(0, 0, 120, 120)
    x.fillStyle = 'rgba(244,236,220,.13)'
    for (const [px, py, r] of [
      [18, 14, -0.5],
      [78, 14, -0.5],
      [48, 72, -0.5],
      [108, 72, -0.5],
      [-12, 72, -0.5],
    ]) {
      x.save()
      x.translate(px, py)
      x.rotate(r)
      x.scale(0.24, 0.24)
      fillNib(x)
      x.restore()
    }
    const d = x.getImageData(0, 0, 120, 120),
      a = d.data
    for (let i = 0; i < a.length; i += 4) {
      const n = (Math.random() - 0.5) * 10
      a[i] += n
      a[i + 1] += n
      a[i + 2] += n
    }
    x.putImageData(d, 0, 0)
    return c
  })()
  made = {
    paper: tex(384, [249, 246, 238], { grain: 9, fibers: 110, fa: [0.02, 0.05], len: [5, 18], mottle: 10, ma: 0.02 }),
    back: tex(384, [238, 232, 220], { grain: 9, fibers: 110, fa: [0.02, 0.05], len: [5, 18], mottle: 10, ma: 0.025 }),
    env: tex(384, [243, 235, 221], { grain: 9, fibers: 120, fa: [0.02, 0.055], len: [5, 20], mottle: 10, ma: 0.025 }),
    kraft: tex(512, [182, 136, 88], { grain: 20, fibers: 2600, fa: [0.05, 0.15], len: [3, 13], fl: '240,205,155', fd: '85,55,25', mottle: 16, ma: 0.07 }),
    desk: tex(256, [128, 128, 128], { grain: 34, fibers: 0, mottle: 0 }),
    liner,
  }
  return made
}

/**
 * Let go when the scene closes: some three megabytes of pictures, counted against what WebKit gives a page for them,
 * and wanted again only if the letter is opened again (the audit of 15 December).
 */
export function forget(): void {
  made = null
  deskURL = ''
}

/** The desk's grain, as a picture for a background. */
export function deskImage(): string {
  if (!deskURL) deskURL = materials().desk.toDataURL()
  return deskURL
}

export function pat(x: CanvasRenderingContext2D, n: Material, scale = 0.5): CanvasPattern | string {
  const p = x.createPattern(materials()[n], 'repeat')
  if (!p) return '#f3ebdd'
  p.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0]))
  return p
}

/** A canvas `w` × `h` at the screen's density, drawn once. */
export function cv(w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(w * DPR)
  c.height = Math.round(h * DPR)
  c.style.cssText = 'position:absolute;left:0;top:0;width:' + w + 'px;height:' + h + 'px'
  const x = context(c)
  x.scale(DPR, DPR)
  draw(x, w, h)
  return c
}
export const ctx2d = context

export function rr(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number): void {
  x.beginPath()
  x.moveTo(X + r, Y)
  x.lineTo(X + w - r, Y)
  x.quadraticCurveTo(X + w, Y, X + w, Y + r)
  x.lineTo(X + w, Y + h - r)
  x.quadraticCurveTo(X + w, Y + h, X + w - r, Y + h)
  x.lineTo(X + r, Y + h)
  x.quadraticCurveTo(X, Y + h, X, Y + h - r)
  x.lineTo(X, Y + r)
  x.quadraticCurveTo(X, Y, X + r, Y)
  x.closePath()
}

/** A paper's shadow on the desk, lifted `v` (0 lying, 1 held up). */
export const SHADOW = (v: number) =>
  '0 ' +
  (1 + v * 3).toFixed(1) +
  'px ' +
  (2 + v * 5).toFixed(1) +
  'px rgba(0,0,0,.38), 0 ' +
  (5 + v * 22).toFixed(1) +
  'px ' +
  (12 + v * 34).toFixed(1) +
  'px rgba(0,0,0,' +
  (0.34 + v * 0.1).toFixed(2) +
  ')'

/** A div, absolutely placed. */
export function ab(css = '', className = ''): HTMLDivElement {
  const n = document.createElement('div')
  n.className = 'post-ab' + (className ? ' ' + className : '')
  if (css) n.style.cssText = css
  return n
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

/**
 * The scene's own markup (constants, and a letter's body, which is Nib's), put into `el`: through DOMParser, the one
 * way the page's Trusted Types policy lets HTML in (lib/trustedTypes), then brought into the page. `add` keeps what's
 * there and adds after it.
 */
export function markup(el: Element, html: string, add = false): void {
  const parsed = new DOMParser().parseFromString('<!DOCTYPE html><body>' + html, 'text/html')
  const nodes = [...parsed.body.childNodes].map((node) => document.importNode(node, true))
  if (add) el.append(...nodes)
  else el.replaceChildren(...nodes)
}

/* ---------- The ribbon's satin ---------- */

/** The accent, darker below 1 and toward white above. */
export function shade(l: number): string {
  let r = ACC[0] * l,
    g = ACC[1] * l,
    b = ACC[2] * l
  if (l > 1) {
    const k = Math.min(1, (l - 1) * 1.25) * 0.6
    r = ACC[0] + (255 - ACC[0]) * k
    g = ACC[1] + (255 - ACC[1]) * k
    b = ACC[2] + (255 - ACC[2]) * k
  }
  return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'
}

/** A point along a ribbon: `m` how far along its material, `b` its light, `w` its width there. */
export interface StripPoint {
  x: number
  y: number
  m?: number
  b?: number
  w?: number
  i?: number
}
/** The light's angle on the satin. */
const LA = -0.9

/** A length of satin ribbon along `pts`, `w` wide: shaded by how it turns to the light, its weave, its edges, and a cut end. `px`: the canvas's pixels per unit. */
export function strip(x: CanvasRenderingContext2D, pts: StripPoint[], w: number, o: { notchStart?: boolean; notchEnd?: boolean; lift?: number; px?: number } = {}): void {
  const n = pts.length
  if (n < 2) return
  const Lp: [number, number][] = [],
    Rp: [number, number][] = [],
    A: number[] = []
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)],
      c = pts[Math.min(n - 1, i + 1)]
    let dx = c.x - a.x,
      dy = c.y - a.y
    const l = Math.hypot(dx, dy) || 1
    dx /= l
    dy /= l
    A.push(Math.atan2(dy, dx))
    const hw = (pts[i].w || w) / 2
    Lp.push([pts[i].x - dy * hw, pts[i].y + dx * hw])
    Rp.push([pts[i].x + dy * hw, pts[i].y - dx * hw])
  }
  const aE = [pts[n - 1].x - Math.cos(A[n - 1]) * w * 0.55, pts[n - 1].y - Math.sin(A[n - 1]) * w * 0.55],
    aS = [pts[0].x + Math.cos(A[0]) * w * 0.55, pts[0].y + Math.sin(A[0]) * w * 0.55]
  const lift = o.lift || 0,
    px = o.px ?? DPR
  x.save()
  x.shadowColor = 'rgba(0,0,0,' + (0.5 + 0.1 * lift) + ')'
  // Shadows are measured in the canvas's own pixels, whatever it's scaled by.
  x.shadowBlur = (2.5 + 8 * lift) * px
  x.shadowOffsetX = (0.8 + 3 * lift) * px
  x.shadowOffsetY = (1.8 + 7 * lift) * px
  x.beginPath()
  x.moveTo(Lp[0][0], Lp[0][1])
  for (let i = 1; i < n; i++) x.lineTo(Lp[i][0], Lp[i][1])
  if (o.notchEnd) x.lineTo(aE[0], aE[1])
  for (let i = n - 1; i >= 0; i--) x.lineTo(Rp[i][0], Rp[i][1])
  if (o.notchStart) x.lineTo(aS[0], aS[1])
  x.closePath()
  x.fillStyle = shade(0.7)
  x.fill()
  x.restore()
  x.lineWidth = 0.8
  for (let i = 0; i < n - 1; i++) {
    const s = 0.5 + 0.5 * Math.cos(2 * (A[i] - LA)),
      l = (0.64 + 0.62 * s * s) * (pts[i].b || 1)
    x.fillStyle = x.strokeStyle = shade(l)
    x.beginPath()
    x.moveTo(Lp[i][0], Lp[i][1])
    x.lineTo(Lp[i + 1][0], Lp[i + 1][1])
    if (o.notchEnd && i === n - 2) x.lineTo(aE[0], aE[1])
    x.lineTo(Rp[i + 1][0], Rp[i + 1][1])
    x.lineTo(Rp[i][0], Rp[i][1])
    if (o.notchStart && i === 0) x.lineTo(aS[0], aS[1])
    x.closePath()
    x.fill()
    x.stroke()
  }
  if (pts[0].m !== undefined) {
    x.lineWidth = 0.7
    for (let i = 0; i < n - 1; i++) {
      const m0 = pts[i].m ?? 0,
        m1 = pts[i + 1].m ?? 0
      if (m1 <= m0) continue
      for (let k = Math.ceil(m0 / 2.2); k * 2.2 < m1; k++) {
        const t = (k * 2.2 - m0) / (m1 - m0)
        x.strokeStyle = k % 2 ? 'rgba(10,25,35,.10)' : 'rgba(255,255,255,.07)'
        x.beginPath()
        x.moveTo(Lp[i][0] + (Lp[i + 1][0] - Lp[i][0]) * t, Lp[i][1] + (Lp[i + 1][1] - Lp[i][1]) * t)
        x.lineTo(Rp[i][0] + (Rp[i + 1][0] - Rp[i][0]) * t, Rp[i][1] + (Rp[i + 1][1] - Rp[i][1]) * t)
        x.stroke()
      }
    }
  }
  x.lineWidth = w * 0.34
  x.strokeStyle = 'rgba(255,255,255,.07)'
  x.beginPath()
  x.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) x.lineTo(pts[i].x, pts[i].y)
  x.stroke()
  x.lineWidth = 1
  x.strokeStyle = 'rgba(12,28,36,.38)'
  for (const E2 of [Lp, Rp]) {
    x.beginPath()
    x.moveTo(E2[0][0], E2[0][1])
    for (let i = 1; i < n; i++) x.lineTo(E2[i][0], E2[i][1])
    x.stroke()
  }
}

/* ---------- The scene each part is built in ---------- */

/** The letter as made by lib/post/letter. */
export interface Panel {
  p: HTMLElement
  f: HTMLElement
  b: HTMLElement | null
  sd: HTMLElement
}
export interface Letter {
  w: HTMLElement
  sh: HTMLElement
  /** How deep each third of its paper is. */
  third: number
  mid: Panel
  bot: Panel
  top: Panel
  tt: number
  bt: number
  /** The letter's words laid flat over its three panels once it's unfolded: the one copy read, focused and clicked. */
  flat: HTMLElement
  tip: boolean
  seal: HTMLElement | null
}

/** Width of the scene's own space; it's 560 tall, as the sketch's stage was. */
export const FW = 360
export const FH = 560

export interface Ctx {
  run: Run
  /** No motion: everything simply appears. */
  still: boolean
  stage: HTMLElement
  /** The scene's space, FW × FH, centred in the window and scaled to fit it. */
  frame: HTMLElement
  letter: PostLetter
  options: PlayOptions
  /** The scene's scale on screen. */
  scale(): number
  /** A point on screen, in the frame's units. */
  local(clientX: number, clientY: number): { x: number; y: number }
  /** The window, in the frame's units. */
  view(): { l: number; t: number; r: number; b: number }
  /** Lay `el` over the whole window, in the frame's units, and keep it there as the window changes. */
  cover(el: HTMLElement, changed?: () => void): void
  hint(text: string | null): void
  /** The Show me card that's open: Escape closes it, and Tab stays in it. */
  card: { close(): void; el: HTMLElement } | null
  /** The letter's out and unfolded, in `layer`: flat, live, focused, and counted as read. */
  done(L: Letter, layer: HTMLElement): void
}

/**
 * How far from (px, py) along the direction (ux, uy) a thing `r` across must go to be out of the window `v`. The
 * sketch's stage was its own 560 high; in a taller or wider window what's thrown away is thrown far enough to leave it.
 */
export function exitDist(v: { l: number; t: number; r: number; b: number }, px: number, py: number, ux: number, uy: number, r: number): number {
  const l = Math.hypot(ux, uy) || 1
  ux /= l
  uy /= l
  let d = Infinity
  if (ux > 1e-6) d = Math.min(d, (v.r + r - px) / ux)
  if (ux < -1e-6) d = Math.min(d, (v.l - r - px) / ux)
  if (uy > 1e-6) d = Math.min(d, (v.b + r - py) / uy)
  if (uy < -1e-6) d = Math.min(d, (v.t - r - py) / uy)
  return Number.isFinite(d) ? Math.max(0, d) : 0
}
