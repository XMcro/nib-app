import type { FeatureKey, PlayOptions } from './scene'
import { DPR, E, FW, SHADOW, ab, ctx2d, cv, markup, materials, strip, type Ctx, type Letter } from './kit'
import { SEAL } from './seal'

/**
 * Inside the letter: its "Show me ›" rows, each sliding out a paper-clipped card where the feature runs (and, for a
 * new feature, its own switch), and the 1.20.0 letter's keep question, whose answer presses a wax seal on the letter
 * (with confetti) or peels it off.
 */

/**
 * Words appearing as if inked: each letter rises, sharpens and darkens in turn. The letters are for the eye. Each an
 * element of its own, VoiceOver would have read and stepped through them one at a time: it's given the words whole,
 * once, as the last letter comes down (the audit of 15 December).
 */
export function ink(el: HTMLElement, str: string, still: boolean): void {
  el.textContent = ''
  if (still) {
    el.textContent = str
    return
  }
  const letters = document.createElement('span')
  letters.setAttribute('aria-hidden', 'true')
  let i = 0,
    last: Animation | null = null
  for (const word of str.split(' ')) {
    const w = document.createElement('span')
    w.style.whiteSpace = 'nowrap'
    for (const ch of word) {
      const c = document.createElement('span')
      c.textContent = ch
      c.style.display = 'inline-block'
      last = c.animate(
        [
          { opacity: 0, transform: 'translateY(4px)', filter: 'blur(3px)' },
          { opacity: 1, transform: 'none', filter: 'blur(0)' },
        ],
        { duration: 420, delay: i++ * 13, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      )
      w.appendChild(c)
    }
    if (letters.firstChild) letters.appendChild(document.createTextNode(' '))
    letters.appendChild(w)
    i++
  }
  el.appendChild(letters)
  // Unless other words have been written over these meanwhile.
  const whole = () => {
    if (letters.parentNode === el) el.textContent = str
  }
  if (last) last.onfinish = whole
  else whole()
}

type Kind = 'ribbon' | 'kinds' | 'undo' | 'tracker' | 'todos' | 'menu'
const KINDS: Kind[] = ['ribbon', 'kinds', 'undo', 'tracker', 'todos', 'menu']

/** The card's kicker, title and caption. */
const tipWords = (kind: Kind, version: string): [string, string, string] =>
  ({
    ribbon: ['New in ' + version, 'A ribbon on new notes', 'Give the ribbon a tug. Each tug brings a new way to begin.'],
    kinds: ['New in ' + version, 'Ideas for how you write', 'Pick how you write, and the ribbon’s ideas lean that way.'],
    undo: ['Better in ' + version, 'Undo keeps your place', 'Tap Undo. Your words come back, and so does your place.'],
    // 1.21.0's (copy draft §49).
    tracker: ['Better in ' + version, 'Keeping track of where it goes', 'Sent a piece off? Tap Sent it? at the top of it, and Nib keeps where it went and reminds you to follow up. With Nib Plus.'],
    todos: ['Better in ' + version, 'To-dos, a calm list', 'Tick one, and a line runs through it before it folds into Done. Today shows how much of the day is done.'],
    menu: ['Better in ' + version, 'A menu on every note', 'Tap ••• at the top of a note, or on its card. Everything you can do with it is there.'],
  })[kind] as [string, string, string]

const CLIP =
  '<svg class="clip" viewBox="0 0 22 56" aria-hidden="true"><path d="M7 50V13a5 5 0 0 1 10 0v33a7 7 0 0 1-14 0V9a9 9 0 0 1 18 0v29" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2.6" stroke-linecap="round" transform="translate(.8 1.2)"/><path d="M7 50V13a5 5 0 0 1 10 0v33a7 7 0 0 1-14 0V9a9 9 0 0 1 18 0v29" fill="none" stroke="#a9b1b5" stroke-width="2.2" stroke-linecap="round"/><path d="M3 46V9a9 9 0 0 1 9-9" fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".8" stroke-linecap="round" transform="translate(.2 .4)"/></svg>'

/**
 * A new feature's own switch, on its card: the feature each card shows, and the switch's words (off, then on). And the
 * tracker's, though it's 1.21.0's improvement, since from then it starts off (copy draft §49).
 */
const FEAT_OF: Partial<Record<Kind, FeatureKey>> = { ribbon: 'ribbon', kinds: 'ribbon', tracker: 'submissions' }
const FEAT_WORDS: Record<FeatureKey, [string, string, string]> = {
  ribbon: ['A ribbon on new notes', 'Off till you turn it on. Also in Settings → Features.', 'On for every new note. Also in Settings → Features.'],
  submissions: ['Submissions', 'Off till you turn it on. Also in Settings → Features.', 'On, in the library’s bar and at the top of your writing. Also in Settings → Features.'],
}

/** More room on a card whose words run longer than the 1.20.0 cards' (1.21.0's): its switch's row, and the card. */
const ROOM: Partial<Record<Kind, { row: number; card: number }>> = { tracker: { row: 12, card: 32 }, todos: { row: 0, card: 16 } }

/** A Show me card while it's out: `react` is its demo's answer to the switch. */
interface Card {
  alive: boolean
  react?: (on: boolean) => void
}

let ids = 0

/** Make the letter's "Show me ›" rows live: each opens its card. */
export function armShow(ctx: Ctx, L: Letter, keep: HTMLElement | null): void {
  L.flat.querySelectorAll<HTMLElement>('.r').forEach((r) => {
    const go = r.querySelector<HTMLElement>('.go[data-show]')
    const kind = go?.dataset.show as Kind | undefined
    if (!go || !kind || !KINDS.includes(kind)) return
    const label = r.firstElementChild?.textContent ?? ''
    go.classList.add('live')
    go.setAttribute('role', 'button')
    go.tabIndex = 0
    go.setAttribute('aria-label', 'Show me: ' + label)
    const fire = (e: Event) => {
      e.stopPropagation()
      void showMe(ctx, L, kind, r, keep, go)
    }
    ctx.run.on(go, 'click', fire)
    ctx.run.on<KeyboardEvent>(go, 'keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        fire(e)
      }
    })
  })
}

function featSwitch(ctx: Ctx, key: FeatureKey, card: Card): HTMLElement {
  const { run, still } = ctx
  const feature = ctx.options.feature
  const [label, offL, onL] = FEAT_WORDS[key],
    id = 'post-fs' + ++ids,
    row = document.createElement('div')
  row.className = 'fs'
  markup(
    row,
    '<div class="fw"><b id="' +
    id +
    '">' +
    label +
    '</b><small aria-live="polite"></small></div><button class="post-tsw" role="switch" aria-labelledby="' +
    id +
    '"><span class="fi"></span><span class="kn"></span></button>',
  )
  const sw = row.querySelector<HTMLElement>('.post-tsw')!,
    fi = sw.querySelector<HTMLElement>('.fi')!,
    kn = sw.querySelector<HTMLElement>('.kn')!,
    line = row.querySelector<HTMLElement>('small')!
  let cur = feature.on(key)
  const set = (on: boolean) => {
    sw.classList.toggle('on', on)
    sw.setAttribute('aria-checked', String(on))
  }
  set(cur)
  line.textContent = cur ? onL : offL
  run.on(sw, 'click', () => {
    const on = !cur
    cur = on
    feature.set(key, on)
    set(on)
    ink(line, on ? onL : offL, still)
    if (still) return
    kn.animate(
      on
        ? [{ transform: 'translateX(0)' }, { transform: 'translateX(19px) scaleX(1.3)', offset: 0.45 }, { transform: 'translateX(15.5px) scaleX(.9)', offset: 0.75 }, { transform: 'translateX(17px)' }]
        : [{ transform: 'translateX(17px)' }, { transform: 'translateX(-2px) scaleX(1.3)', offset: 0.45 }, { transform: 'translateX(1px) scaleX(.92)', offset: 0.75 }, { transform: 'translateX(0)' }],
      { duration: 440, easing: 'cubic-bezier(.3,.7,.3,1)' },
    )
    fi.animate(
      on
        ? [
            { transform: 'scaleX(0)', transformOrigin: '0 50%' },
            { transform: 'scaleX(1)', transformOrigin: '0 50%' },
          ]
        : [
            { transform: 'scaleX(1)', transformOrigin: '100% 50%' },
            { transform: 'scaleX(0)', transformOrigin: '100% 50%' },
          ],
      { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)' },
    )
    row.animate(
      on
        ? [
            { boxShadow: 'inset 0 0 0 1px rgba(74,122,140,.28),0 0 0 0 rgba(61,107,125,.45)', background: '#eef4f6' },
            { boxShadow: 'inset 0 0 0 1px rgba(74,122,140,.28),0 0 0 7px rgba(61,107,125,0)', background: '#fff' },
          ]
        : [{ background: '#f4f1ea' }, { background: '#fff' }],
      { duration: 620, easing: 'ease-out' },
    )
    if (on) {
      const cx = row.offsetWidth - 10 - 21,
        cy = row.offsetHeight / 2
      for (let i = 0; i < 10; i++) {
        const d = document.createElement('span')
        d.className = 'dot'
        d.style.left = cx + 'px'
        d.style.top = cy + 'px'
        row.appendChild(d)
        const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4,
          r = 18 + Math.random() * 10,
          sz = 0.6 + Math.random() * 0.7
        d.animate(
          [
            { transform: 'translate(0,0) scale(' + sz + ')', opacity: 1 },
            { transform: 'translate(' + Math.cos(a) * r + 'px,' + Math.sin(a) * r + 'px) scale(0)', opacity: 0.2 },
          ],
          { duration: 520 + Math.random() * 200, delay: 120, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' },
        ).onfinish = () => d.remove()
      }
    }
    run.later(() => {
      if (card.alive) card.react?.(on)
    }, 260)
  })
  return row
}

function tipFace(w: number, h: number): HTMLCanvasElement {
  return cv(w, h, (x) => {
    const p = x.createPattern(materials().paper, 'repeat')
    if (p) p.setTransform(new DOMMatrix([0.8, 0, 0, 0.8, 0, 0]))
    x.fillStyle = p ?? '#f9f6ee'
    x.fillRect(0, 0, w, h)
    const g = x.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(255,255,255,.10)')
    g.addColorStop(1, 'rgba(0,0,0,.04)')
    x.fillStyle = g
    x.fillRect(0, 0, w, h)
  })
}

/** The card for `kind` slides out from behind the letter, from its row, and comes up over it; Back (or Escape) returns it. */
async function showMe(ctx: Ctx, L: Letter, kind: Kind, row: HTMLElement, keep: HTMLElement | null, go: HTMLElement): Promise<void> {
  if (L.tip) return
  L.tip = true
  const { run, still } = ctx
  const card: Card = { alive: true }
  const par = L.w.parentElement ?? ctx.frame,
    lz = parseInt(L.w.style.zIndex) || 10,
    W = 252,
    feat = FEAT_OF[kind],
    room = ROOM[kind] ?? { row: 0, card: 0 },
    Hc = (feat ? 364 : 310) + room.card,
    rr = row.getBoundingClientRect()
  const y0 = ctx.local(rr.left, rr.top + rr.height / 2).y - Hc / 2,
    y1 = 40,
    [k, tt, cap] = tipWords(kind, ctx.letter.version)
  if (!still) {
    row.animate([{ background: 'rgba(74,122,140,.2)' }, { background: 'rgba(74,122,140,0)' }], { duration: 600, easing: 'ease-out' })
    go.animate([{ transform: 'none' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' })
  }
  const dim = ab('opacity:0', 'post-tdim')
  dim.style.zIndex = String(lz + 4)
  par.appendChild(dim)
  ctx.cover(dim)
  const cd = ab('', 'post-tip')
  cd.setAttribute('role', 'dialog')
  cd.setAttribute('aria-modal', 'true')
  cd.setAttribute('aria-label', tt)
  cd.dataset.kind = kind
  cd.style.cssText = 'left:' + (FW / 2 - W / 2) + 'px;top:0;width:' + W + 'px;height:' + Hc + 'px;z-index:' + (lz - 1) + ';opacity:0;box-shadow:' + SHADOW(0.8)
  cd.appendChild(tipFace(W, Hc))
  markup(cd, CLIP + '<div class="k"></div><div class="tt"></div><div class="dm"></div><div class="cap"></div><button class="bk">‹ Back to the letter</button>', true)
  cd.querySelector('.k')!.textContent = k
  cd.querySelector('.tt')!.textContent = tt
  cd.querySelector('.cap')!.textContent = cap
  const dm = cd.querySelector<HTMLElement>('.dm')!,
    bk = cd.querySelector<HTMLElement>('.bk')!
  if (feat) {
    cd.querySelector<HTMLElement>('.cap')!.style.top = 288 + room.row + 'px'
    const row = featSwitch(ctx, feat, card)
    row.style.height = 50 + room.row + 'px'
    dm.after(row)
  }
  par.appendChild(cd)
  // The letter and its keep question out of reach of Tab and VoiceOver under the card: WebKit lets VoiceOver behind a
  // dialog that's in another, and the keep question could be answered there unseen.
  // The focus onto the card first: held with the focus still on its Show me, the letter dropped it, on nothing till the
  // card had landed (the audit of 15 December). The card itself, not its Back: the Space that opened it, let go there,
  // would press it.
  cd.tabIndex = -1
  cd.focus({ preventScroll: true })
  const under = keep ? [L.w, keep] : [L.w]
  for (const el of under) el.inert = true
  const at = (x: number, y: number, r: number, sc: number) => {
    cd.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + r + 'deg) scale(' + sc + ')'
  }
  if (keep) {
    keep.style.pointerEvents = 'none'
    keep.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 0 : 200, fill: 'forwards' })
  }
  let closing = false
  const close = async () => {
    if (closing) return
    closing = true
    card.alive = false
    const settle = () => {
      cd.remove()
      dim.remove()
      L.w.style.scale = L.w.style.translate = ''
      L.tip = false
      ctx.card = null
      if (keep) {
        keep.getAnimations().forEach((a) => a.cancel())
        if (!still) keep.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 })
        keep.style.pointerEvents = ''
      }
      for (const el of under) el.inert = false
      go.focus({ preventScroll: true })
    }
    if (still) return settle()
    await run.tween(
      380,
      (t) => {
        at(150 * t, y1 + (y0 - y1) * t, -2 + 9 * t, 1 - 0.16 * t)
        dim.style.opacity = String(1 - t)
        L.w.style.scale = String(0.95 + 0.05 * t)
        L.w.style.translate = '0 ' + 10 * (1 - t) + 'px'
      },
      E.in2,
    )
    cd.style.zIndex = String(lz - 1)
    await run.tween(
      260,
      (t) => {
        at(150 * (1 - t), y0, 7 * (1 - t), 0.84)
        cd.style.opacity = String(1 - t)
      },
      E.out,
    )
    settle()
  }
  ctx.card = { close: () => void close(), el: cd }
  run.on(dim, 'click', () => void close())
  run.on(bk, 'click', () => void close())
  if (still) {
    cd.style.zIndex = String(lz + 5)
    cd.style.opacity = '1'
    at(0, y1, 0, 1)
    dim.style.opacity = '1'
  } else {
    at(0, y0, 0, 0.84)
    // Sent back while it's still coming out (a second tap, Escape), its going has the card and the letter from then: this
    // went on moving both, and left the letter small and low after the going had put it back (the audit of 15 December).
    await run.tween(
      300,
      (t) => {
        if (closing) return
        cd.style.opacity = String(Math.min(1, t * 3))
        at(150 * t, y0, 7 * t, 0.84)
      },
      E.out,
    )
    if (closing) return
    cd.style.zIndex = String(lz + 5)
    await run.tween(
      560,
      (t) => {
        if (closing) return
        at(150 * (1 - t), y0 + (y1 - y0) * t, 7 - 9 * t, 0.84 + 0.16 * t)
        dim.style.opacity = String(Math.min(1, t))
        L.w.style.scale = String(1 - 0.05 * Math.min(1, t))
        L.w.style.translate = '0 ' + 10 * Math.min(1, t) + 'px'
      },
      E.back,
    )
  }
  if (closing) return
  bk.focus({ preventScroll: true })
  ;({ ribbon: demoRibbon, kinds: demoKinds, undo: demoUndo, tracker: demoTracker, todos: demoTodos, menu: demoMenu })[kind](ctx, dm, card)
}

/**
 * The ribbon, as on a new note: it hangs from under the top of the page and runs on up behind it, so a pull slides
 * more of it out and it never comes loose; let go and it springs back and sways. A pull (or a tap) brings an idea.
 */
function demoRibbon(ctx: Ctx, dm: HTMLElement, card: Card): void {
  const { run, still } = ctx
  const W = 216,
    Hh = 158,
    c = document.createElement('canvas')
  c.width = W * DPR
  c.height = Hh * DPR
  c.style.cssText = 'position:absolute;inset:0;width:' + W + 'px;height:' + Hh + 'px;cursor:grab'
  dm.appendChild(c)
  const x = ctx2d(c)
  const idea = document.createElement('div')
  idea.className = 'idea'
  idea.setAttribute('aria-live', 'polite')
  dm.appendChild(idea)
  const IDEAS = ['Which ordinary part of today would you miss if it stopped?', 'The stranger who returns your umbrella knows your name. What next?', 'Begin with: “The note on the fridge wasn’t mine…”']
  let k = -1
  /* TOP: where it is held, well above the page's edge; MAXP: how far a pull slides it out, always less than TOP's
     depth, so the ribbon still comes out from under the edge. */
  const n = 26,
    sp = 5,
    px0 = 176,
    TOP = -42,
    MAXP = 32,
    L = (n - 1) * sp,
    /** How far under the page's edge its end stays while it's held. */
    UNDER = 4,
    HID = Math.ceil(-TOP / sp) + 1
  interface P {
    x: number
    y: number
    px: number
    py: number
    on: boolean
    pin?: boolean
  }
  const pts: P[] = []
  for (let i = 0; i < n; i++) pts.push({ x: px0, y: TOP + Math.min(i, HID) * sp, px: px0, py: TOP + Math.min(i, HID) * sp, on: i <= HID })
  let rel = HID + 1,
    acc = 0,
    pin = 0,
    pv = 0,
    pullTo = 0,
    pullTill = 0,
    auto = performance.now() + 1300,
    last = performance.now(),
    hand: { x: number; y: number; ox: number; oy: number } | null = null,
    down: { x: number; y: number } | null = null,
    pulled = 0
  const say = () => {
    k = (k + 1) % IDEAS.length
    const show = () => {
      idea.textContent = IDEAS[k]
      if (!still)
        idea.animate(
          [
            { clipPath: 'inset(0 100% 0 0)', opacity: 0.4 },
            { clipPath: 'inset(0 0 0 0)', opacity: 1 },
          ],
          { duration: 750, easing: 'cubic-bezier(.3,.6,.2,1)' },
        )
    }
    if (idea.textContent && !still) idea.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).onfinish = show
    else show()
  }
  /** How near plumb the ribbon counts as still: within half a point all down it for a second (a sway passes through
     plumb), which it comes to some eighteen seconds after a tug. */
  const STILL = 0.5
  let going = false,
    calm = 0
  /** Drawn again from now, till it hangs still. Not with no motion: it's drawn once, hanging straight. */
  const wake = () => {
    calm = performance.now()
    if (still || going) return
    going = true
    last = performance.now()
    run.raf(tick)
  }
  const kick = (v: number) => {
    for (let i = HID; i < n; i++) {
      const q = pts[i]
      if (q.on) q.px -= (v * (i - HID)) / (n - HID) / 480
    }
  }
  const tug = () => {
    pullTo = 20
    pullTill = performance.now() + 170
    kick((Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 50))
    say()
    wake()
  }
  card.react = (on) => {
    if (on) {
      auto = 0
      tug()
    }
  }
  const at = (e: PointerEvent) => {
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * Hh) / r.height }
  }
  const near = (q: { x: number; y: number }) => pts.some((p) => p.on && p.y > -4 && Math.hypot(p.x - q.x, p.y - q.y) < 30)
  run.on<PointerEvent>(c, 'pointerdown', (e) => {
    const q = at(e)
    if (rel < n || !near(q)) return
    auto = 0
    down = q
    hand = { x: pts[n - 1].x, y: pts[n - 1].y, ox: pts[n - 1].x - q.x, oy: pts[n - 1].y - q.y }
    pulled = 0
    wake()
    try {
      c.setPointerCapture(e.pointerId)
    } catch {
      // A pointer that's already gone.
    }
    c.style.cursor = 'grabbing'
  })
  run.on<PointerEvent>(c, 'pointermove', (e) => {
    const q = at(e)
    if (!hand) {
      c.style.cursor = near(q) ? 'grab' : 'default'
      return
    }
    hand.x = q.x + hand.ox
    hand.y = q.y + hand.oy
  })
  const up = () => {
    if (!hand || !down) return
    c.style.cursor = 'grab'
    const moved = Math.hypot(hand.x - hand.ox - down.x, hand.y - hand.oy - down.y)
    hand = null
    pts[n - 1].pin = false
    if (still || moved < 5) tug()
    else if (pulled > 9) say()
  }
  run.on(c, 'pointerup', up)
  run.on(c, 'pointercancel', up)
  const step = (dt: number) => {
    acc += dt
    while (rel < n && acc > 0.016) {
      acc -= 0.016
      const q = pts[rel],
        p = pts[rel - 1]
      q.on = true
      q.x = p.x
      q.y = p.y
      q.px = q.x - 0.3
      q.py = q.y - 1.6
      rel++
    }
    let target = performance.now() < pullTill ? pullTo : 0
    if (hand) {
      const reach = Math.hypot(hand.x - px0, hand.y - TOP) - L
      target = Math.max(0, Math.min(MAXP, reach + 2))
      pin = pin + (target - pin) * Math.min(1, dt * 30)
      pv = 0
      pulled = Math.max(pulled, pin)
    } else {
      pv += (target - pin) * 110 * dt - pv * 15.5 * dt
      pv = Math.max(-170, Math.min(170, pv))
      pin += pv * dt
    }
    pts[0].x = px0
    pts[0].y = TOP + pin
    pts[0].px = pts[0].x
    pts[0].py = pts[0].y
    for (let i = 1; i < n; i++) {
      const q = pts[i]
      if (!q.on) continue
      const vx = (q.x - q.px) * 0.9992,
        vy = (q.y - q.py) * 0.9992
      q.px = q.x
      q.py = q.y
      q.x += vx
      q.y += vy + 1100 * dt * dt
    }
    const tail = pts[n - 1]
    if (hand && tail.on) {
      // Held, its end stays under the page's edge, in sight, as a new note's does (lib/ribbonCloth): a finger over the
      // card's top takes it along the edge, no higher. Drawn up behind the page it was let go out of sight, or caught
      // there (the owner's word on build 76, 16 December).
      const a = pts[0],
        reach = L - 0.5,
        dx = hand.x - a.x,
        dy = Math.max(UNDER, hand.y) - a.y,
        d = Math.hypot(dx, dy) || 1,
        s = Math.min(1, reach / d)
      tail.pin = true
      tail.x = a.x + dx * s
      tail.y = a.y + dy * s
      if (tail.y < UNDER) {
        const wide = Math.sqrt(reach * reach - (UNDER - a.y) ** 2)
        tail.x = a.x + Math.max(-wide, Math.min(wide, dx))
        tail.y = UNDER
      }
    }
    // Above the edge it runs straight up into the top, as under the bar it hangs from.
    for (let i = 1; i < n; i++) {
      const q = pts[i]
      if (q.on && !q.pin && q.y < -1) q.x += (px0 - q.x) * 0.5
    }
    for (let it = 0; it < 14; it++) {
      const fwd = it % 2 === 0
      for (let j = 0; j < n - 1; j++) {
        const i = fwd ? j : n - 2 - j,
          a = pts[i],
          b = pts[i + 1]
        if (!b.on || !a.on) continue
        const wa = i === 0 || a.pin ? 0 : 1,
          wb = b.pin ? 0 : 1,
          w = wa + wb
        if (!w) continue
        const dx = b.x - a.x,
          dy = b.y - a.y,
          l = Math.hypot(dx, dy) || 1e-6,
          f = (l - sp) / l / w
        a.x += dx * f * wa
        a.y += dy * f * wa
        b.x -= dx * f * wb
        b.y -= dy * f * wb
      }
      // A little stiffness across each bend: satin curves, it doesn't kink.
      if (it === 13)
        for (let i = 1; i < n - 1; i++) {
          const a = pts[i - 1],
            q = pts[i],
            b = pts[i + 1]
          if (!b.on || q.pin) continue
          q.x += ((a.x + b.x) / 2 - q.x) * 0.05
          q.y += ((a.y + b.y) / 2 - q.y) * 0.05
        }
    }
    // Never up over the page's edge, but for the length that runs straight up behind it from where it's held, as on a new
    // note (lib/ribbonCloth). Flung up there it folded on itself where it runs straight, and a fold there never falls
    // out: it stayed up out of sight, with nothing to take hold of (seen on the test iPhone, 16 December). Half a link of
    // give, which it comes to only thrown up there, not hanging, swaying or tugged: a fold is two links out.
    for (let i = 1; i < n; i++) {
      const q = pts[i]
      if (q.on) q.y = Math.max(q.y, Math.min(0, pts[0].y + i * sp) - sp / 2)
    }
  }
  /** For how long, let go and all of it out, its end has been short of where it hangs. A sway passes through plumb, its
     end at its place, within a second (it swings like a pendulum of 83, there and back in 1.7 s); caught up (bunched at
     the page's edge after being held there, or its end stood at the edge on the loop under it, at half its length, kept
     there by its own stiffness: seen with the machine busy, as a slower phone is), it never gets there. */
  let short = 0
  /** Caught up for longer than a sway takes, it slips back down to hang: whatever it was caught on, it's never left so. */
  const slip = (dt: number) => {
    short = !hand && rel >= n && pts[n - 1].y < pts[0].y + L - sp * 1.5 ? short + dt : 0
    if (short < 1.2) return
    const k = Math.min(1, dt * 6)
    for (let i = 1; i < n; i++) {
      const q = pts[i],
        gx = (px0 - q.x) * k,
        gy = (pts[0].y + i * sp - q.y) * k
      q.x += gx
      q.px += gx
      q.y += gy
      q.py += gy
    }
  }
  const draw = () => {
    x.setTransform(DPR, 0, 0, DPR, 0, 0)
    x.clearRect(0, 0, W, Hh)
    x.fillStyle = '#b9b2a5'
    x.font = '600 13px Georgia,serif'
    x.fillText('Untitled', 14, 26)
    const on = pts.filter((q) => q.on)
    if (on.length > 1)
      strip(
        x,
        on.map((q, i) => ({ x: q.x, y: q.y, b: 1, m: i * sp })),
        12,
        { notchEnd: true, lift: 0.25 },
      )
    const g = x.createLinearGradient(0, 0, 0, 7)
    g.addColorStop(0, 'rgba(60,50,30,.16)')
    g.addColorStop(1, 'rgba(60,50,30,0)')
    x.fillStyle = g
    x.fillRect(0, 0, W, 7)
  }
  if (still) {
    pts.forEach((q, i) => {
      q.on = true
      q.x = px0
      q.y = TOP + i * sp
    })
    rel = n
    draw()
    say()
    return
  }
  const tick = (now: number) => {
    if (!card.alive || !dm.isConnected) return
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    if (auto && now > auto) {
      auto = 0
      tug()
    }
    const sub = Math.max(2, Math.ceil(dt * 480))
    for (let i = 0; i < sub; i++) step(dt / sub)
    slip(dt)
    draw()
    // Hanging still, all of it out and nothing pulling: it's drawn again when it's next touched or tugged, not at every
    // frame for as long as the card is out (the audit of 15 December).
    if (hand || auto || rel < n || short || now < pullTill || Math.abs(pin) > 0.05 || Math.abs(pv) > 0.5 || pts.some((q) => Math.abs(q.x - px0) > STILL)) calm = now
    if (now - calm < 1000) return run.raf(tick)
    going = false
  }
  wake()
}

/** How do you write: the kinds are dealt in; picking one fills it with ink from where it was touched, and its ideas slide in. */
function demoKinds(ctx: Ctx, dm: HTMLElement, card: Card): void {
  const { run, still } = ctx
  markup(dm, '<div class="kq">How do you write?</div><div class="kg"></div><div class="ki" aria-live="polite"></div>')
  const KINDS: [string, string[], string][] = [
    ['Note-taker', ['Journal', 'Lists', 'Memoir'], 'Leave tomorrow a note: what should it remember?'],
    ['Author', ['Stories', 'Openings', 'First lines'], 'Begin with: “I wasn’t supposed to keep it…”'],
    ['Screenwriter', ['Scenes', 'Dialogue', 'Stories'], 'EXT. BUS STOP – DAWN. Someone waits for a bus that no longer runs.'],
    ['All-rounder', ['A little of everything'], 'Give a teaspoon a voice and let it speak in a short poem.'],
  ]
  const kg = dm.querySelector<HTMLElement>('.kg')!,
    ki = dm.querySelector<HTMLElement>('.ki')!
  let picked = -1
  const pick = (i: number, e?: MouseEvent) => {
    if (i === picked) return
    picked = i
    bs.forEach((b, j) => {
      const fl = b.querySelector<HTMLElement>('.fl')!,
        ck = b.querySelector<SVGElement>('.ck')!
      if (j === i) {
        const r = b.getBoundingClientRect(),
          sx = r.width / (b.offsetWidth || r.width || 1)
        const cx = e && e.clientX ? (e.clientX - r.left) / sx : b.offsetWidth * 0.3,
          cy = e && e.clientY ? (e.clientY - r.top) / sx : b.offsetHeight / 2
        fl.style.left = cx + 'px'
        fl.style.top = cy + 'px'
        b.classList.add('on')
        b.classList.remove('off')
        b.setAttribute('aria-pressed', 'true')
        if (still) {
          fl.style.transform = 'scale(1)'
          ck.style.strokeDashoffset = '0'
          return
        }
        fl.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' })
        ck.animate([{ strokeDashoffset: 14 }, { strokeDashoffset: 0 }], { duration: 320, delay: 220, easing: 'ease-out', fill: 'forwards' })
        b.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 440, easing: 'ease-out' })
      } else {
        b.classList.remove('on')
        b.classList.add('off')
        b.setAttribute('aria-pressed', 'false')
        fl.getAnimations().forEach((a) => a.cancel())
        ck.getAnimations().forEach((a) => a.cancel())
        fl.style.transform = ''
        ck.style.strokeDashoffset = ''
      }
    })
    markup(ki, '<div class="tg"></div><div class="id"></div>')
    const tg = ki.firstElementChild as HTMLElement
    KINDS[i][1].forEach((t, j) => {
      const d = document.createElement('span')
      d.textContent = t
      tg.appendChild(d)
      if (!still)
        d.animate(
          [
            { opacity: 0, transform: 'translateY(6px) scale(.8)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 380, delay: 180 + j * 70, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' },
        )
    })
    run.later(
      () => {
        if (card.alive && picked === i) ink(ki.lastElementChild as HTMLElement, KINDS[i][2], still)
      },
      still ? 0 : 360,
    )
  }
  const bs = KINDS.map(([name], i) => {
    const b = document.createElement('button')
    b.className = 'kc'
    b.setAttribute('aria-pressed', 'false')
    markup(b, '<span class="fl"></span><span class="lb"></span><svg class="ck" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.3l2.3 2.3 4.7-5"/></svg>')
    b.querySelector('.lb')!.textContent = name
    kg.appendChild(b)
    if (!still)
      b.animate(
        [
          { opacity: 0, transform: 'translateY(26px) rotate(' + (i % 2 ? 7 : -7) + 'deg) scale(.9)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 560, delay: 120 + i * 75, easing: 'cubic-bezier(.2,1.35,.4,1)', fill: 'backwards' },
      )
    run.on<MouseEvent>(b, 'click', (e) => pick(i, e))
    return b
  })
  run.later(
    () => {
      if (card.alive && picked < 0) pick(1)
    },
    still ? 0 : 1400,
  )
}

/** Undo: a passage is selected and deleted; Undo brings it back, and the caret goes back to where you were. */
function demoUndo(ctx: Ctx, dm: HTMLElement, card: Card): void {
  const { run, still } = ctx
  markup(
    dm,
    '<div class="ut"></div><button class="ub"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.3 1.8 1.8 4.3l2.5 2.5M2 4.3h5.3a3 3 0 0 1 0 6H5.6"/></svg>Undo</button><div class="up">Right where you were</div>',
  )
  const ut = dm.querySelector<HTMLElement>('.ut')!,
    ub = dm.querySelector<HTMLElement>('.ub')!,
    up = dm.querySelector<HTMLElement>('.up')!,
    words = 'The train was late, so I walked the long way home and found the bakery still open.'.split(' ')
  const ws = words.map((w) => {
      const s = document.createElement('span')
      s.className = 'w'
      s.textContent = w
      return s
    }),
    cr = document.createElement('span')
  cr.className = 'cr'
  ws.forEach((s) => {
    ut.appendChild(s)
    ut.appendChild(document.createTextNode(' '))
  })
  ut.appendChild(cr)
  const cut = ws.slice(11)
  let busy = false,
    gone = false
  const wait = (ms: number) => run.wait(still ? 0 : ms)
  const space = (w: HTMLElement) => w.nextSibling as Text
  const del = async () => {
    for (let i = cut.length - 1; i >= 0; i--) {
      if (!still)
        cut[i].animate([{ backgroundSize: '0 100%' }, { backgroundSize: '100% 100%' }], { duration: 90, fill: 'forwards' })
      cut[i].style.backgroundSize = '100% 100%'
      await wait(70)
    }
    await wait(300)
    if (!card.alive) return
    if (!still)
      cut.forEach((w, i) =>
        w.animate(
          [
            { opacity: 1, transform: 'none', filter: 'blur(0)' },
            { opacity: 0, transform: 'translateY(-5px)', filter: 'blur(2px)' },
          ],
          { duration: 240, delay: i * 25, fill: 'forwards' },
        ),
      )
    await wait(240 + cut.length * 25)
    cut.forEach((w) => {
      w.style.display = 'none'
      space(w).textContent = ''
      w.getAnimations().forEach((a) => a.cancel())
      w.style.backgroundSize = ''
    })
    ws[10].after(cr)
    gone = true
  }
  const undo = async () => {
    if (!still) ub.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' })
    cut.forEach((w, i) => {
      w.style.display = ''
      space(w).textContent = ' '
      if (!still)
        w.animate(
          [
            { opacity: 0, filter: 'blur(3px)', transform: 'translateY(3px)' },
            { opacity: 1, filter: 'blur(0)', transform: 'none' },
          ],
          { duration: 380, delay: 60 + i * 55, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
        )
    })
    await wait(60 + cut.length * 55)
    ut.appendChild(cr)
    gone = false
    if (!still) {
      const ping = document.createElement('i')
      cr.appendChild(ping)
      ping.animate(
        [
          { opacity: 0.9, transform: 'scale(.15)' },
          { opacity: 0, transform: 'scale(1)' },
        ],
        { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' },
      ).onfinish = () => ping.remove()
      up.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, fill: 'forwards' },
      )
    } else up.style.opacity = '1'
  }
  const play = async () => {
    if (busy) return
    busy = true
    up.getAnimations().forEach((a) => a.cancel())
    up.style.opacity = '0'
    if (!gone) {
      await wait(450)
      if (!card.alive) return
      await del()
      await wait(650)
    }
    if (!card.alive) return
    await undo()
    busy = false
  }
  run.on(ub, 'click', () => void play())
  void play()
}

/** The paper plane, as in the library's bar (components/SubmissionsButton). */
const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 2.5 10.6 13.4"/><path d="M21.5 2.5 14.6 21.5l-4-8.1-8.1-4z"/></svg>'

/** Where `el`'s middle is in `dm`, as laid out: the card's scale and turn left out. */
function spot(el: HTMLElement, dm: HTMLElement): { x: number; y: number } {
  let x = el.offsetWidth / 2,
    y = el.offsetHeight / 2
  for (let at: HTMLElement | null = el; at && at !== dm; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft
    y += at.offsetTop
  }
  return { x, y }
}

/** A point along the cubic from a to d, by b and c. */
const cubic = (a: number, b: number, c: number, d: number, t: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d

/**
 * Keeping track (1.21.0, copy draft §49): the top of a page with Sent it?; tapped, a small paper plane takes off, loops
 * once and a half, and lands by the plane in the library's bar below, its count one more. Turned on, it flies again;
 * tapped or turned on while one's flying, another flies once it has landed (the review of 19 December).
 */
function demoTracker(ctx: Ctx, dm: HTMLElement, card: Card): void {
  const { run, still } = ctx
  markup(
    dm,
    '<div class="tp"><span class="tb" aria-hidden="true">‹</span><button class="ts">' +
      PLANE +
      'Sent it?</button></div><div class="tn">Salt and weed</div><div class="tl"><i></i><i></i><i></i></div><div class="tr"><span class="tq">' +
      PLANE +
      '<b class="tc" aria-live="polite"></b></span></div><span class="tf">' +
      PLANE +
      '</span>',
  )
  const ts = dm.querySelector<HTMLElement>('.ts')!,
    tq = dm.querySelector<HTMLElement>('.tq')!,
    icon = tq.querySelector('svg')!,
    count = dm.querySelector<HTMLElement>('.tc')!,
    plane = dm.querySelector<HTMLElement>('.tf')!
  let busy = false,
    sent = 0,
    more = 0
  const fly = async () => {
    if (!still) ts.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' })
    if (busy) {
      more++
      return
    }
    busy = true
    if (!still) {
      const S = spot(ts, dm),
        T = spot(tq, dm)
      // The bar's plane, not its count: the middle of the 16 points it's drawn in, at the left of them both.
      T.x += 8 - tq.offsetWidth / 2
      const R = 22,
        C = { x: dm.clientWidth / 2 - 12, y: 74 },
        top = { x: C.x, y: C.y - R },
        foot = { x: C.x, y: C.y + R }
      // Off to the left and round to the loop's top; round it once and a half, heading left over its top; out of its
      // foot heading right, and down to the bar.
      const at = (q: number): [number, number] => {
        if (q < 0.25) {
          const t = q / 0.25
          return [cubic(S.x, S.x - 34, top.x + 44, top.x, t), cubic(S.y, S.y - 6, top.y, top.y, t)]
        }
        if (q < 0.78) {
          const a = ((q - 0.25) / 0.53) * 3 * Math.PI
          return [C.x - R * Math.sin(a), C.y - R * Math.cos(a)]
        }
        const t = (q - 0.78) / 0.22
        return [cubic(foot.x, foot.x + 36, T.x - 30, T.x, t), cubic(foot.y, foot.y, T.y - 16, T.y, t)]
      }
      let was = at(0)
      await run.tween(
        1800,
        (t) => {
          const now = at(t)
          const heading = (Math.atan2(now[1] - was[1], now[0] - was[0]) * 180) / Math.PI
          if (now[0] !== was[0] || now[1] !== was[1]) plane.style.rotate = heading + 45 + 'deg'
          was = now
          plane.style.translate = now[0] - 7 + 'px ' + (now[1] - 7) + 'px'
          plane.style.scale = String(t < 0.78 ? 1 : 1 - 0.35 * ((t - 0.78) / 0.22))
          plane.style.opacity = String(Math.min(1, t * 14, (1 - t) * 10))
        },
        E.sine,
      )
      if (!card.alive) return
    }
    count.textContent = String(++sent)
    if (!still) {
      count.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' })
      icon.animate([{ transform: 'none' }, { transform: 'translateY(2px)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' })
    }
    busy = false
    if (more > 0) {
      more--
      void fly()
    }
  }
  run.on(ts, 'click', () => void fly())
  card.react = (on) => {
    if (on) void fly()
  }
  run.later(() => {
    if (card.alive) void fly()
  }, still ? 0 : 650)
}

/**
 * To-dos (1.21.0, copy draft §49): three for today under the day's bar. Ticked, a to-do's circle inks and its tick
 * draws, a line's drawn through its words, and a moment later it folds away, the bar moving on; the last brings All
 * done for today. The first ticks by itself.
 */
function demoTodos(ctx: Ctx, dm: HTMLElement, card: Card): void {
  const { run, still } = ctx
  const todos = ['Buy printer ink', 'Send the story to Granta', 'Read chapter two aloud']
  markup(dm, '<div class="dh"><b>Today</b><span class="dn" aria-live="polite"></span></div><div class="db"><i></i></div><div class="dl"></div><div class="dd" aria-live="polite"></div>')
  const count = dm.querySelector<HTMLElement>('.dn')!,
    bar = dm.querySelector<HTMLElement>('.db i')!,
    list = dm.querySelector<HTMLElement>('.dl')!,
    all = dm.querySelector<HTMLElement>('.dd')!
  let done = 0,
    // The bar's move under way: one at a time, the latest from where the bar is (the review of 19 December).
    move = 0
  const say = () => (count.textContent = done + ' of ' + todos.length + ' done')
  say()
  const rows = todos.map((text) => {
    const row = document.createElement('button')
    row.className = 'dr'
    row.setAttribute('role', 'checkbox')
    row.setAttribute('aria-checked', 'false')
    markup(row, '<span class="dc"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 8.3 2.4 2.4 4.6-5"/></svg></span><span class="dw"></span>')
    row.querySelector('.dw')!.textContent = text
    list.appendChild(row)
    return row
  })
  const tick = async (row: HTMLElement) => {
    if (row.classList.contains('on')) return
    row.classList.add('on')
    row.setAttribute('aria-checked', 'true')
    const words = row.querySelector<HTMLElement>('.dw')!
    if (!still) {
      row.querySelector('.dc')!.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.3,.7,.3,1)' })
      row.querySelector('path')!.animate([{ strokeDashoffset: 11 }, { strokeDashoffset: 0 }], { duration: 260, delay: 80, easing: 'ease-out', fill: 'backwards' })
      words.animate([{ backgroundSize: '0 1.5px' }, { backgroundSize: '100% 1.5px' }], { duration: 340, delay: 160, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' })
      // Time to undo, in Nib: here, to see it.
      await run.wait(950)
      if (!card.alive) return
      const h = row.offsetHeight
      row.style.overflow = 'hidden'
      await run.tween(
        380,
        (t) => {
          row.style.height = h * (1 - t) + 'px'
          row.style.opacity = String(1 - t)
        },
        E.io,
      )
    }
    // The keyboard on to the next still to do, or Back once there's none.
    const next = rows.find((one) => one !== row && !one.classList.contains('on') && one.isConnected)
    if (row === document.activeElement) (next ?? dm.parentElement?.querySelector<HTMLElement>('.bk'))?.focus({ preventScroll: true })
    row.remove()
    done++
    say()
    const from = parseFloat(bar.style.width) || 0,
      to = (done / todos.length) * 100,
      mine = ++move
    if (still) bar.style.width = to + '%'
    else
      void run.tween(
        520,
        (t) => {
          if (mine === move) bar.style.width = from + (to - from) * t + '%'
        },
        E.out,
      )
    if (done < todos.length) return
    all.textContent = 'All done for today'
    all.style.opacity = '1'
    if (!still)
      all.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 460, delay: 120, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      )
  }
  rows.forEach((row) => run.on(row, 'click', () => void tick(row)))
  run.later(() => {
    if (card.alive) void tick(rows[0])
  }, still ? 0 : 700)
}

/** What's in the card's ••• menu: its name, what it does (lib/noteMenu's words), and its picture (components/NoteMenu's), if it stands at the top. */
const MENU: [string, string, string?][] = [
  ['Pin', 'Keep it at the top of your notes.', '<path d="M8.5 3.5h7M9.5 3.5V9c0 2.6-1.4 4-3.2 4.7h11.4C15.9 13 14.5 11.6 14.5 9V3.5M12 13.7V21"/>'],
  ['Folder', 'File it in a folder, or give it a category.', '<path d="M3.5 7.5V6A1.5 1.5 0 0 1 5 4.5h4.2l2 2.5H19a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V7.5"/>'],
  ['Remind me', 'Get a notification about it, when you choose.', '<path d="M6 16.5c1.2-1.4 1.5-3 1.5-6a4.5 4.5 0 0 1 9 0c0 3 .3 4.6 1.5 6zM10 19.5a2.2 2.2 0 0 0 4 0"/>'],
  ['Find', 'Look for a word, or swap it for another.', '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'],
  ['Add to it…', 'A note to self, a picture, a file or a table.'],
  ['Writing tools…', 'Focus mode, goals, sprints, sounds and more.'],
  ['Share…', 'Make a link for someone to read it.'],
]

/**
 * The ••• menu (1.21.0, copy draft §59): the top of a note with •••; tapped, its menu drops from there, the most wanted
 * side by side over the names of the rest. A tap on one says what it does along the foot. It opens by itself, at Pin.
 */
function demoMenu(ctx: Ctx, dm: HTMLElement, card: Card): void {
  const { run, still } = ctx
  const button = ([name, , icon]: (typeof MENU)[number]) => '<button class="' + (icon ? 'mt' : 'mr') + '">' + (icon ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg>' : '') + name + '</button>'
  markup(
    dm,
    '<div class="tp"><span class="tb" aria-hidden="true">‹</span><button class="mb" aria-label="Note menu" aria-expanded="false">•••</button></div><div class="tn">Salt and weed</div><div class="tl"><i></i><i></i><i></i></div>' +
      '<div class="mm" hidden><div class="mts">' + MENU.slice(0, 4).map(button).join('') + '</div>' + MENU.slice(4).map(button).join('') + '</div><div class="ms" aria-live="polite"></div>',
  )
  const dots = dm.querySelector<HTMLElement>('.mb')!,
    menu = dm.querySelector<HTMLElement>('.mm')!,
    said = dm.querySelector<HTMLElement>('.ms')!,
    rows = [...menu.querySelectorAll<HTMLElement>('button')]
  let used = false
  const pick = (row: HTMLElement | null) => {
    for (const one of rows) one.classList.toggle('on', one === row)
    said.textContent = row ? MENU[rows.indexOf(row)][1] : ''
  }
  const show = (open: boolean) => {
    menu.hidden = !open
    dots.setAttribute('aria-expanded', String(open))
    pick(null)
    if (open && !still)
      menu.animate(
        [
          { opacity: 0, transform: 'scale(.6)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.1)' },
      )
  }
  run.on(dots, 'click', () => {
    used = true
    show(menu.hidden === true)
  })
  for (const row of rows) run.on(row, 'click', () => pick(row))
  run.later(() => {
    // Not if it's been opened, or opened and shut, already.
    if (!card.alive || used) return
    show(true)
    run.later(() => {
      if (card.alive && !menu.hidden && !said.textContent) pick(rows[0])
    }, still ? 0 : 700)
  }, still ? 0 : 650)
}

const KEPT = 'Kept on. Every letter waits in the mailbox for you.'
const TURNED_OFF = 'Turned off. You can turn letters back on any time in Settings → Features.'

/**
 * Keep them on / Turn off, under the letter: a switch whose thumb springs across; keeping presses a wax seal onto
 * the letter, turning off peels it away. Starts as it was answered, if it was.
 */
export function keepSwitch(ctx: Ctx, layer: HTMLElement, L: Letter, keep: NonNullable<PlayOptions['keep']>): HTMLElement {
  const { run, still } = ctx
  const id = 'post-kq' + ++ids
  const K = ab('', 'post-keep')
  markup(
    K,
    '<div class="q" id="' +
    id +
    '">Keep letters like this after each update?</div><div class="sw" role="radiogroup" aria-labelledby="' +
    id +
    '"><span class="th"></span><button class="y" role="radio" aria-checked="false">Keep them on</button><button class="n" role="radio" aria-checked="false">Turn off</button></div><div class="t" aria-live="polite"></div>',
  )
  layer.appendChild(K)
  const th = K.querySelector<HTMLElement>('.th')!,
    y = K.querySelector<HTMLElement>('.y')!,
    n = K.querySelector<HTMLElement>('.n')!,
    t = K.querySelector<HTMLElement>('.t')!
  let cur: 'y' | 'n' | null = null,
    x = 0,
    w = 0,
    vx = 0,
    vw = 0,
    tx = 0,
    tw = 0,
    running = false,
    last = 0
  const spring = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    const sub = 4
    for (let i = 0; i < sub; i++) {
      const h = dt / sub
      vx += ((tx - x) * 420 - vx * 24) * h
      x += vx * h
      vw += ((tw - w) * 420 - vw * 24) * h
      w += vw * h
    }
    const st = Math.min(0.16, Math.abs(vx) / 2600)
    th.style.width = w + 'px'
    th.style.transform = 'translateX(' + x + 'px) scale(' + (1 + st) + ',' + (1 - st * 0.6) + ')'
    if (Math.abs(tx - x) + Math.abs(vx) / 60 + Math.abs(tw - w) > 0.05 && K.isConnected) run.raf(spring)
    else {
      running = false
      th.style.transform = 'translateX(' + tx + 'px)'
      th.style.width = tw + 'px'
    }
  }
  const move = (b: HTMLElement, quiet = false) => {
    tx = b.offsetLeft
    tw = b.offsetWidth
    y.classList.toggle('on', b === y)
    n.classList.toggle('on', b === n)
    y.setAttribute('aria-checked', String(b === y))
    n.setAttribute('aria-checked', String(b === n))
    if (cur === null || still) {
      x = tx
      w = tw
      th.style.opacity = '1'
      th.style.width = w + 'px'
      th.style.transform = 'translateX(' + x + 'px)'
      if (!still && !quiet)
        th.animate(
          [
            { opacity: 0, transform: 'translateX(' + x + 'px) scale(.6)' },
            { opacity: 1, transform: 'translateX(' + x + 'px) scale(1)' },
          ],
          { duration: 380, easing: 'cubic-bezier(.2,1.5,.4,1)' },
        )
      return
    }
    if (!running) {
      running = true
      last = performance.now()
      run.raf(spring)
    }
  }
  const keepOn = () => {
    if (cur === 'y') {
      if (!still) y.animate([{ transform: 'none' }, { transform: 'scale(.95)' }, { transform: 'none' }], { duration: 220 })
      return
    }
    move(y)
    cur = 'y'
    ink(t, KEPT, still)
    // Kept before the seal and the confetti: a picture WebKit had no room for threw from them, and the letter said
    // "Kept on" over an answer never saved (the break test of the audit's fixes, 15 December).
    keep.set(true)
    stampSeal(ctx, L)
    cheer(ctx, y)
  }
  const turnOff = () => {
    if (cur === 'n') return
    move(n)
    cur = 'n'
    ink(t, TURNED_OFF, still)
    keep.set(false)
    peelSeal(ctx, L)
  }
  run.on(y, 'click', keepOn)
  run.on(n, 'click', turnOff)
  // A radio group: the arrows choose too.
  run.on<KeyboardEvent>(K.querySelector('.sw')!, 'keydown', (e) => {
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp',
      on = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    if (!back && !on) return
    e.preventDefault()
    const b = back ? y : n
    b.focus()
    if (back) keepOn()
    else turnOff()
  })
  if (keep.on !== null) {
    move(keep.on ? y : n, true)
    cur = keep.on ? 'y' : 'n'
    t.textContent = keep.on ? KEPT : TURNED_OFF
    if (keep.on) stampSeal(ctx, L, true)
  }
  return K
}

/**
 * The seal pressed onto the letter by the signature: it drops, squashes, a ring spreads, a glint crosses it. It is level
 * with the signature wherever the letter's words put that: at one fixed place, a line more in the letter left it on
 * the words above (the 1.20.0 letter on the iPhone, 16 December).
 */
function stampSeal(ctx: Ctx, L: Letter, quiet = false): void {
  if (L.seal) return
  const sign = L.flat.querySelector<HTMLElement>('.sg')
  const top = sign ? sign.offsetTop + sign.offsetHeight / 2 - 23 : 266
  const s = ab('left:112px;top:' + top + 'px;width:46px;height:46px;z-index:8;pointer-events:none', 'post-seal')
  s.appendChild(cv(46, 46, (x) => x.drawImage(SEAL(), 0, 0, 46, 46)))
  L.w.appendChild(s)
  L.seal = s
  const R = 'rotate(-14deg) '
  if (ctx.still || quiet) {
    s.style.transform = R
    return
  }
  s.animate(
    [
      { transform: 'translateY(-54px) ' + R + 'scale(1.75)', opacity: 0, offset: 0 },
      { opacity: 1, offset: 0.35 },
      { transform: 'translateY(0) ' + R + 'scale(.92)', offset: 0.5, easing: 'ease-out' },
      { transform: R + 'scale(1.13,.84)', offset: 0.62 },
      { transform: R + 'scale(.96,1.05)', offset: 0.8 },
      { transform: R + 'scale(1)', offset: 1 },
    ],
    { duration: 640, easing: 'cubic-bezier(.5,0,.9,.5)' },
  )
  s.style.transform = R
  ctx.run.later(() => {
    if (!s.isConnected) return
    L.w.animate([{ translate: '0 0' }, { translate: '0 2.5px' }, { translate: '0 0' }], { duration: 220, easing: 'ease-out', composite: 'add' })
    const ring = ab('left:112px;top:' + top + 'px;width:46px;height:46px;border-radius:50%;border:2px solid rgba(166,42,39,.55);z-index:7;pointer-events:none')
    L.w.appendChild(ring)
    ring.animate(
      [
        { transform: 'scale(.6)', opacity: 1 },
        { transform: 'scale(1.5)', opacity: 0 },
      ],
      { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)' },
    ).onfinish = () => ring.remove()
    const gl = document.createElement('div')
    gl.style.cssText = 'position:absolute;left:19%;top:19%;width:62%;height:62%;border-radius:50%;overflow:hidden'
    const band = document.createElement('div')
    band.style.cssText = 'position:absolute;inset:-40%;background:linear-gradient(115deg,transparent 40%,rgba(255,235,225,.55) 50%,transparent 60%)'
    gl.appendChild(band)
    s.appendChild(gl)
    band.animate([{ transform: 'translateX(-60%)' }, { transform: 'translateX(60%)' }], { duration: 700, delay: 120, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => gl.remove()
  }, 320)
}

/** The seal lifts at an edge, then peels away and falls. */
function peelSeal(ctx: Ctx, L: Letter): void {
  const s = L.seal
  if (!s) return
  L.seal = null
  if (ctx.still) {
    s.remove()
    return
  }
  const par = L.w.parentElement ?? ctx.frame,
    pr = par.getBoundingClientRect(),
    r = s.getBoundingClientRect(),
    sc = ctx.scale()
  s.getAnimations().forEach((a) => a.cancel())
  s.querySelectorAll('div').forEach((d) => d.remove())
  par.appendChild(s)
  s.style.left = (r.left - pr.left) / sc + 'px'
  s.style.top = (r.top - pr.top) / sc + 'px'
  s.style.width = r.width / sc + 'px'
  s.style.height = r.height / sc + 'px'
  s.style.zIndex = '40'
  let px = 0,
    py = 0,
    vx = 70,
    vy = -150,
    rot = -14
  const vr = -210,
    t0 = performance.now(),
    lift = 110
  let last = t0
  const f = (now: number) => {
    if (!s.isConnected) return
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    const age = now - t0
    if (age < lift) {
      const q = age / lift
      s.style.transform = 'translate(0,' + -5 * q + 'px) rotate(' + (-14 - 6 * q) + 'deg) scale(' + (1 + 0.1 * q) + ')'
      ctx.run.raf(f)
      return
    }
    vy += 1900 * dt
    px += vx * dt
    py += vy * dt
    rot += vr * dt
    s.style.transform = 'translate(' + px + 'px,' + (py - 5) + 'px) rotate(' + rot + 'deg) scale(1.1)'
    s.style.opacity = String(Math.max(0, 1 - (age - lift) / 900))
    if (age > 1100) s.remove()
    else ctx.run.raf(f)
  }
  ctx.run.raf(f)
}

const cheering = new WeakSet<HTMLElement>()

/** Confetti from the button: paper bits, a few tiny envelopes, thrown up and drifting down, over the whole window. */
function cheer(ctx: Ctx, btn: HTMLElement): void {
  if (cheering.has(btn)) return
  cheering.add(btn)
  btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)', offset: 0.25 }, { transform: 'scale(1.07)', offset: 0.6 }, { transform: 'scale(1)' }], {
    duration: ctx.still ? 0 : 420,
    easing: 'ease-out',
  })
  if (ctx.still) {
    cheering.delete(btn)
    return
  }
  const S = ctx.stage,
    sr = S.getBoundingClientRect(),
    br = btn.getBoundingClientRect(),
    W = sr.width,
    H = sr.height,
    ox = br.left - sr.left + br.width / 2,
    oy = br.top - sr.top + br.height / 2
  // Its dots per point: the screen's, less on a very large window, as the parcel's ribbon has them. At the screen's
  // own on a large Mac window it was past what WebKit gives one picture, and no confetti was drawn (the audit of 15 December).
  const dots = Math.min(DPR, Math.sqrt(8e6 / Math.max(1, W * H)))
  const c = document.createElement('canvas')
  c.className = 'post-confetti'
  c.width = Math.round(W * dots)
  c.height = Math.round(H * dots)
  c.style.cssText = 'position:absolute;left:0;top:0;width:' + W + 'px;height:' + H + 'px;z-index:30;pointer-events:none'
  let x: CanvasRenderingContext2D
  try {
    x = ctx2d(c)
  } catch (e) {
    // No room for the picture: none this time, no empty one left over the letter, and the button free to cheer the next.
    cheering.delete(btn)
    throw e
  }
  S.appendChild(c)
  const COL = ['#f3ead8', '#f3ead8', '#23466b', '#4a7a8c', '#b23a30', '#b6884f', '#e6c27a']
  const bits = Array.from({ length: 84 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.1,
      v = 420 + Math.random() * 420,
      env = i % 9 === 0
    return {
      x: ox + (Math.random() - 0.5) * br.width * 0.6,
      y: oy,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: Math.random() * 6.3,
      vr: (Math.random() - 0.5) * 9,
      f: Math.random() * 6.3,
      vf: 5 + Math.random() * 9,
      w: env ? 11 : 4 + Math.random() * 4,
      h: env ? 7.5 : 6 + Math.random() * 5,
      env,
      col: env ? '#f6efe0' : COL[i % COL.length],
      sway: Math.random() * 6.3,
    }
  })
  let last = performance.now(),
    t = 0
  const tick = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    t += dt
    x.setTransform(dots, 0, 0, dots, 0, 0)
    x.clearRect(0, 0, W, H)
    let live = 0
    for (const b of bits) {
      b.vy += 760 * dt
      const k = Math.exp(-(b.vy > 0 ? 3.1 : 1.2) * dt)
      b.vx *= k
      b.vy *= b.vy > 0 ? k : Math.exp(-1.2 * dt)
      b.sway += dt * 3
      b.x += (b.vx + Math.sin(b.sway) * 28 * (b.vy > 0 ? 1 : 0)) * dt
      b.y += b.vy * dt
      b.r += b.vr * dt
      b.f += b.vf * dt
      if (b.y > H + 20) continue
      live++
      const cf = Math.cos(b.f),
        fade = Math.min(1, Math.max(0, (3.2 - t) / 0.6))
      x.save()
      x.globalAlpha = fade
      x.translate(b.x, b.y)
      x.rotate(b.r)
      x.scale(1, Math.max(0.08, Math.abs(cf)))
      x.fillStyle = b.col
      x.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
      if (cf < 0) {
        x.fillStyle = 'rgba(0,0,0,.22)'
        x.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
      }
      if (b.env) {
        x.strokeStyle = '#b23a30'
        x.lineWidth = 0.8
        x.beginPath()
        x.moveTo(-b.w / 2, -b.h / 2)
        x.lineTo(0, 0.6)
        x.lineTo(b.w / 2, -b.h / 2)
        x.stroke()
      }
      x.restore()
    }
    if (live && t < 3.4) ctx.run.raf(tick)
    else {
      c.remove()
      cheering.delete(btn)
    }
  }
  ctx.run.raf(tick)
}
