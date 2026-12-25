import '../../post.css'
import { E, FH, FW, Run, ab, deskImage, forget, markup, type Ctx, type Letter } from './kit'
import { envelope, type Item } from './envelope'
import { flatten, letterHtml, liftL, makeLetter, openFlat } from './letter'
import { parcel } from './parcel'
import { armShow, keepSwitch } from './inside'

/**
 * What's New as post: after an update Nib's letter waits in the mailbox (components/Mailbox). A regular update comes
 * as an envelope sealed with red wax, a big one as a parcel tied with a ribbon; opened, a letter rises and
 * unfolds, its "Show me ›" rows slide out cards where the features run, and the 1.20.0 letter asks whether to keep
 * letters on. Ported from the sketch the owner approved frame by frame (14 December): kit (clock, papers, satin),
 * letter, seal, envelope, rope and parcel, inside (the cards, the switches, the seal and confetti), and this, the
 * stage they're played on.
 */

export type FeatureKey = 'ribbon' | 'submissions'
export interface PostLetter {
  version: string
  tier: 'parcel' | 'envelope'
  title: string
  /**
   * The letter's body under its head: paragraphs, the .bx box of rows, the signature. A row with a demo is
   * <div class="r"><span>Label</span><span class="go" data-show="ribbon|kinds|undo|tracker|todos|menu">Show me ›</span></div>. Trusted (ours).
   */
  body: string
  /** The envelope's front: the 'Update 1.20.1' line under Nib. Envelope tier only. */
  front?: string
  /** How deep each third of its paper is, where its words want more than the sketch's 110 (lib/post/letter). Envelope tier only, and at most 146: folded, it fits in the envelope. */
  third?: number
}
export interface PlayOptions {
  letter: PostLetter
  /** The mail's box on screen in the mailbox's icon, for the fly-out; null starts it in the middle, still. */
  from: DOMRect | null
  /** Opened before: the letter already out and unfolded, no envelope or parcel. */
  reread: boolean
  /** lib/motion's motion(): 0 is no motion, everything simply appears; anything more animates. */
  motion: number
  /** The most the scene is scaled up where the window has the room: an iPad's 1.5. Left out, never larger than the sketch. */
  grow?: number
  /** A new feature's own switch on its Show me card: read and set here, never kept by the scene. */
  feature: { on(key: FeatureKey): boolean; set(key: FeatureKey, on: boolean): void }
  /** The keep question under the letter (only the 1.20.0 letter asks): on as set, null when never answered. */
  keep: { on: boolean | null; set(on: boolean): void } | null
  /** Once, when the letter has come out and finished unfolding (at once on a reread): it then counts as read. */
  opened(): void
  /** The writer closed it: the × button, or Escape when no Show me card is open. The caller then calls destroy(). */
  close(): void
}
export interface Player {
  destroy(): void
}

/** The narrowest the scene is laid out at before it's scaled down: the envelope and a little room. */
const MINW = 330
/** Grown, the scene takes at most this much of the room there is, so it never stands edge to edge in a short window. */
const GROWN = 0.92
const FOCUSABLE = 'button, [tabindex]:not([tabindex="-1"]), a[href]'
const DIALOG: [string, string][] = [
  ['role', 'dialog'],
  ['aria-modal', 'true'],
  ['aria-label', 'A letter from Nib'],
]

/** Play `options.letter` in `stage`, an empty full-window element the caller made and will remove after `destroy`. */
export function playLetter(stage: HTMLElement, options: PlayOptions): Player {
  const run = new Run()
  const was = DIALOG.map(([name]) => [name, stage.getAttribute(name)] as const)
  /** The stage as it was given: nothing of the scene's running, listening or on it, and its papers let go. */
  const clear = () => {
    run.stop()
    try {
      stage.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    } catch {
      // No Web Animations here: nothing to cancel.
    }
    stage.replaceChildren()
    stage.classList.remove('post-stage', 'post-still', 'post-away')
    for (const [name, value] of was) {
      if (value === null) stage.removeAttribute(name)
      else stage.setAttribute(name, value)
    }
    forget()
  }
  // A scene that can't be drawn (WebKit out of room for its pictures) is cleared as a closed one is: its keys were
  // listened for before its parcel was made, and stayed so, every Tab and Escape in Nib taken (the audit of 15 December).
  try {
    build(stage, options, run)
  } catch (error) {
    clear()
    throw error
  }
  return {
    destroy() {
      if (run.alive) clear()
    },
  }
}

function build(stage: HTMLElement, options: PlayOptions, run: Run): void {
  const still = !(options.motion > 0)
  for (const [name, value] of DIALOG) stage.setAttribute(name, value)
  stage.classList.add('post-stage')
  if (still) stage.classList.add('post-still')

  const desk = ab('', 'post-desk')
  const grain = ab('', 'post-grain')
  grain.style.backgroundImage = 'url(' + deskImage() + ')'
  desk.appendChild(grain)
  const view = document.createElement('div')
  view.className = 'post-view'
  const frame = document.createElement('div')
  frame.className = 'post-frame'
  view.appendChild(frame)
  const hint = ab('', 'post-hint')
  hint.setAttribute('aria-live', 'polite')
  frame.appendChild(hint)
  const closer = document.createElement('button')
  closer.type = 'button'
  closer.className = 'post-close'
  closer.setAttribute('aria-label', 'Close')
  markup(
    closer,
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  )
  const safe = document.createElement('div')
  safe.className = 'post-safe'
  stage.append(desk, view, closer, safe)

  /* ---------- Fitting the scene to the window ---------- */
  let s = 1,
    fl = 0,
    ft = 0,
    Wv = FW,
    Hv = FH
  const covered = new Map<HTMLElement, (() => void) | undefined>()
  const place = (el: HTMLElement) => {
    el.style.left = -fl + 'px'
    el.style.top = -ft + 'px'
    el.style.width = Wv + 'px'
    el.style.height = Hv + 'px'
  }
  function layout() {
    const W = stage.clientWidth || window.innerWidth,
      H = stage.clientHeight || window.innerHeight
    const cs = getComputedStyle(safe),
      st = parseFloat(cs.paddingTop) || 0,
      sr = parseFloat(cs.paddingRight) || 0,
      sb = parseFloat(cs.paddingBottom) || 0,
      sl = parseFloat(cs.paddingLeft) || 0
    // Never larger than the sketch's stage; smaller to fit a short or narrow window. Where it may grow (an iPad, where
    // it was a phone's letter in the middle of the screen): up to that, and to no more than GROWN of what would fit.
    const fit = Math.min((H - st - sb) / FH, (W - sl - sr) / MINW)
    s = Math.max(0.3, Math.min(fit, Math.max(1, Math.min(options.grow ?? 1, fit * GROWN))))
    Wv = W / s
    Hv = H / s
    fl = (sl + (W - sl - sr - FW * s) / 2) / s
    ft = (st + (H - st - sb - FH * s) / 2) / s
    view.style.width = Wv + 'px'
    view.style.height = Hv + 'px'
    view.style.transform = 'scale(' + s + ')'
    frame.style.left = fl + 'px'
    frame.style.top = ft + 'px'
    covered.forEach((changed, el) => {
      if (!el.isConnected) return void covered.delete(el)
      place(el)
      changed?.()
    })
  }
  layout()
  run.on(window, 'resize', layout)
  if (typeof ResizeObserver === 'function') {
    let seen = ''
    const ro = new ResizeObserver(() => {
      const size = stage.clientWidth + 'x' + stage.clientHeight
      if (size !== seen) {
        seen = size
        layout()
      }
    })
    ro.observe(stage)
    run.also(() => ro.disconnect())
  }

  /* ---------- The context the parts are built in ---------- */
  let opened = false,
    item: Item | null = null,
    letterEl: Letter | null = null
  const ctx: Ctx = {
    run,
    still,
    stage,
    frame,
    letter: options.letter,
    options,
    scale: () => s,
    local: (x, y) => {
      const r = frame.getBoundingClientRect()
      return { x: (x - r.left) / s, y: (y - r.top) / s }
    },
    view: () => ({ l: -fl, t: -ft, r: Wv - fl, b: Hv - ft }),
    cover: (el, changed) => {
      covered.set(el, changed)
      place(el)
      changed?.()
    },
    hint: (text) => {
      if (text !== null) hint.textContent = text
      hint.style.opacity = text === null ? '0' : '1'
    },
    card: null,
    done: (L: Letter, layer: HTMLElement) => {
      if (opened) return
      opened = true
      letterEl = L
      flatten(L)
      const keep = options.keep ? keepSwitch(ctx, layer, L, options.keep) : null
      armShow(ctx, L, keep)
      ctx.hint(null)
      // The letter is what's read now: focus moves to it from the parcel or envelope, which goes.
      L.flat.focus({ preventScroll: true })
      item?.hit.remove()
      options.opened()
      if (!keep) return
      if (still) keep.style.opacity = '1'
      else
        void run.tween(
          420,
          (t) => {
            keep.style.opacity = String(t)
            keep.style.transform = 'translateY(' + 8 * (1 - t) + 'px)'
          },
          E.out,
        )
    },
  }

  /* ---------- Keys: Escape, and Tab kept inside ---------- */
  const visible = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert]')
  /** What Tab goes round, in order: a Show me card's controls and Close while it's out, else everything on the stage. */
  const focusables = () =>
    (ctx.card ? [...ctx.card.el.querySelectorAll<HTMLElement>(FOCUSABLE), closer] : [...stage.querySelectorAll<HTMLElement>(FOCUSABLE)]).filter(visible)
  /** Where focus belongs when it's lost: the parcel or envelope, the letter once it's out, or Close. */
  const home = (): HTMLElement => (item?.hit.isConnected ? item.hit : opened && letterEl ? letterEl.flat : closer)
  run.on<KeyboardEvent>(
    document,
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (ctx.card) ctx.card.close()
        else options.close()
        return
      }
      if (e.key !== 'Tab') return
      e.preventDefault()
      const list = focusables()
      if (!list.length) return
      const i = list.indexOf(document.activeElement as HTMLElement)
      const j = i === -1 ? (e.shiftKey ? list.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length
      list[j].focus({ preventScroll: true })
    },
    true,
  )
  run.on<FocusEvent>(document, 'focusin', (e) => {
    if (e.target instanceof Node && !stage.contains(e.target)) home().focus({ preventScroll: true })
  })
  run.on(closer, 'click', () => options.close())

  /* ---------- What's played ---------- */
  if (options.reread) {
    desk.style.opacity = '1'
    const L = makeLetter(frame, letterHtml(options.letter), options.letter.third)
    L.w.style.top = '28px'
    L.w.style.zIndex = '20'
    openFlat(L)
    liftL(L, 0.35)
    ctx.done(L, frame)
  } else {
    const it = (item = options.letter.tier === 'parcel' ? parcel(ctx) : envelope(ctx))
    if (!options.from || still) {
      desk.style.opacity = '1'
      it.show()
      it.land()
    } else {
      // No focus ring flying in with it.
      stage.classList.add('post-away')
      void deliver(ctx, it, options.from, desk).then(() => {
        stage.classList.remove('post-away')
        it.land()
      })
    }
    // Shown now (deliver shows it at once), so it can take focus.
    it.hit.focus({ preventScroll: true })
  }
}

/**
 * The mail leaves the box: small, where it showed in the mailbox's icon, it comes to the middle along a curve,
 * growing, front first, as the desk comes up behind it.
 */
async function deliver(ctx: Ctx, it: Item, from: DOMRect, desk: HTMLElement): Promise<void> {
  const { run } = ctx
  const n = it.node,
    p = ctx.local(from.left + from.width / 2, from.top + from.height / 2),
    sx = p.x,
    sy = p.y,
    s0 = Math.max(0.01, from.width / ctx.scale() / it.w)
  if (it.origin) n.style.transformOrigin = it.origin
  const put = (x: number, y: number, sc: number, r: number) => {
    n.style.transform = 'translate(' + (x - it.ox).toFixed(2) + 'px,' + (y - it.oy).toFixed(2) + 'px) rotate(' + r.toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')'
  }
  put(sx, sy, s0, 0)
  n.style.opacity = '0'
  it.show()
  void run.tween(
    950,
    (t) => {
      desk.style.opacity = String(t)
    },
    E.io,
  )
  const cx = sx - 60,
    cy = it.oy - 70
  await run.tween(
    1150,
    (t, q) => {
      const u = 1 - t,
        x = u * u * sx + 2 * u * t * cx + t * t * it.ox,
        y = u * u * sy + 2 * u * t * cy + t * t * it.oy
      put(x, y, s0 + (1 - s0) * t, -8 * Math.sin(Math.PI * t))
      n.style.opacity = String(Math.min(1, q * 8))
      it.lift?.(Math.sin(Math.PI * t))
    },
    E.io,
  )
  await run.tween(
    320,
    (t) => {
      put(it.ox, it.oy, 1 + 0.025 * Math.sin(Math.PI * t), 0)
      it.lift?.(0)
    },
    E.out,
  )
  n.style.transform = 'none'
  n.style.transformOrigin = ''
  n.style.opacity = ''
}
