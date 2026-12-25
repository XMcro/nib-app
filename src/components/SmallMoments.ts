import { play } from '../lib/moments'
import { motion } from '../lib/motion'
import { up } from '../lib/holdUnder'
import { BODY } from './NibMark'

/**
 * A small sheet's moment for each yes, and a quiet one for Not now (components/SmallSheet; the smaller screens'
 * moments, approved 19 December, Docs/sketches-1.21.0/smaller-screens.html): played on a still copy of the sheet over
 * everything, so the answer is kept at once and the sheet goes as it always has, the copy flying its picture to where it
 * lives now. Through Customize's Motion and Reduce Motion (lib/motion), as sketched: turned down it's quicker, and with
 * either off nothing travels or turns, what flies appearing where it lands and the rest fading, ticks drawn whole.
 */
export type Moment = 'inkwell' | 'counts' | 'feedback' | 'reminder' | 'nudge' | 'steps' | 'done' | 'no'

/** The moment playing now, or the last, played. */
let playing: Promise<void> = Promise.resolve()

/** `then` once the moment playing now has played: Inkwell's panel once it has landed, the feedback form once the sheet grows into it. */
export function afterMoment(then: () => void) {
  void playing.then(then)
}

type Box = { x: number; y: number; w: number; h: number }
const boxOf = (element: Element): Box => {
  const at = element.getBoundingClientRect()
  return { x: at.left, y: at.top, w: at.width, h: at.height }
}
/** Motion's pace, and with it off the sketch's own: a fade or a pause isn't travel. */
const pace = (ms: number) => ms * (motion() || 1)
const hold = (ms: number) => new Promise((resolve) => setTimeout(resolve, pace(ms)))
const played = (animation: Animation | null | undefined) =>
  animation?.finished.then(
    () => {},
    () => {},
  ) ?? Promise.resolve()
/** A fade or a colour, played whatever Motion says (lib/moments' play is for travel, and none with it off). */
const soft = (element: Element | null, frames: Keyframe[], duration: number, fill: FillMode = 'forwards') => played(element?.animate(frames, { duration: pace(duration), fill }))
const fade = (element: Element | null, duration = 200) => soft(element, [{ opacity: 1 }, { opacity: 0 }], duration)

/** Made as elements, never from HTML (lib/trustedTypes): a `tag` with `style`, holding `children`. */
function made(tag: string, style: string, ...children: Node[]) {
  const element = document.createElement(tag)
  element.style.cssText = style
  element.append(...children)
  return element
}
function drawn(tag: string, attributes: Record<string, string>, ...children: Node[]) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  element.append(...children)
  return element
}

/** Where a moment lands, the real one there unseen till it has (index.css). */
const landingIn = (name: string) => (document.documentElement.dataset.landing = name)
const landed = (name: string) => document.documentElement.dataset.landing === name && delete document.documentElement.dataset.landing

/**
 * Over everything, and nothing VoiceOver reaches; nor taps, unless it `holds` them, as the sheet's copy does while it
 * shows: as the sheet did, so a second tap on its yes doesn't land on what's under it, the New pen on a phone (the review
 * of 19 December).
 */
function layer(holds = false) {
  const over = document.createElement('div')
  over.className = 'nib-ghost'
  over.setAttribute('aria-hidden', 'true')
  over.style.cssText = `position:fixed;inset:0;z-index:70;pointer-events:${holds ? 'auto' : 'none'}`
  document.body.append(over)
  return over
}

/** Drawn, and not hidden as a picture is on a screen too short for it (components/SmallSheet). */
const shown = <T extends Element>(element: T | null | undefined) => (element?.getClientRects().length ? element : null)

/**
 * A copy's words' ids its own no longer; a picture's, which it paints with (Plus's Inkwell, a stamp), made its own: WebKit
 * paints from the first of two same ids, the sheet's, and from nothing once the sheet has gone (the device check of 19
 * December). And what flies, a copy of the copy's picture, which is hidden as it goes (the review of 19 December).
 */
let copies = 0
function ownIds(copy: Element) {
  const named = new Map<string, string>()
  copies++
  copy.querySelectorAll('[id]').forEach((one) => {
    if (one instanceof HTMLElement) return one.removeAttribute('id')
    named.set(one.id, `${one.id.replace(/-copy\d+$/, '')}-copy${copies}`)
    one.id = named.get(one.id)!
  })
  if (named.size)
    copy.querySelectorAll('*').forEach((one) => {
      for (const { name, value } of [...one.attributes]) {
        const own = value.replace(/url\((["']?)#([^"')]+)\1\)/g, (all, quote, id) => (named.has(id) ? `url(${quote}#${named.get(id)}${quote})` : all))
        if (own !== value) one.setAttribute(name, own)
      }
    })
}

/** A still copy of the sheet and its shade, in a layer of its own, to play the moment on while the sheet itself goes. */
function copyOf(sheet: HTMLElement) {
  const over = layer(true)
  const shade = sheet.parentElement!.cloneNode(true) as HTMLElement
  shade.inert = true
  // What's chosen in it, which a copy doesn't take: the reminder's time.
  const fields = sheet.parentElement!.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')
  shade.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((field, i) => (field.value = fields[i].value))
  ownIds(shade)
  // Under what flies from it, in the layer they share, not over it as the sheet was (the device check of 19 December).
  shade.style.zIndex = '0'
  // Nor a refusal's words, gone from the sheet as it asked again (the review of 19 December).
  shade.querySelectorAll('[role="alert"]').forEach((one) => one.remove())
  const card = shade.querySelector<HTMLElement>('[role="dialog"]')!
  for (const name of ['role', 'aria-modal', 'aria-label', 'aria-labelledby', 'tabindex']) card.removeAttribute(name)
  over.append(shade)
  shade.scrollTop = sheet.parentElement!.scrollTop
  const part = (selector: string) => card.querySelector<HTMLElement>(selector)
  return { over, shade, card, part, picture: shown(part('[data-picture] > *')), yes: part('[data-yes]'), at: performance.now() }
}
type Copy = ReturnType<typeof copyOf>

/**
 * The first of `names` on the page, to be seen: where a moment lands. Nothing, and it goes where it was. `open`, the
 * sheet it flies from, still open.
 */
function landing(names: string[], open?: HTMLElement | null) {
  // Under a sheet still open, held inert by it (lib/holdUnder), it's seen: the tracker's (the device check of 19 December).
  // Not with another over the page as well, nor one come up as a moment plays (the review of 19 December).
  const held = open?.isConnected && up.length === 1 ? '[inert]:not([data-under-sheets])' : '[inert]'
  for (const name of names) {
    const found = [...document.querySelectorAll<HTMLElement>(`[data-lands="${name}"]`)].find((one) => {
      const at = one.getBoundingClientRect()
      // Laid out isn't seen: the library hidden behind the writing, the writing under the library (the review of 19 December).
      return at.width > 0 && at.bottom > 0 && at.top < innerHeight && getComputedStyle(one).visibility === 'visible' && !one.closest(`${held}, .nib-ghost`)
    })
    if (found) return found.querySelector<SVGElement>('svg') ?? found
  }
  return null
}

/** A copy of `what` flown from where it is to the middle of `to` on an arc, `scale` its size there; with Motion off, it appears there. */
async function fly(over: HTMLElement, what: Element, to: Box, { lift = 70, duration = 760, scale = 1, spin = -10 } = {}) {
  const from = boxOf(what)
  const flyer = document.createElement('div')
  flyer.dataset.flyer = ''
  flyer.style.cssText = `position:absolute;left:0;top:0;width:${from.w}px;height:${from.h}px;display:flex;align-items:center;justify-content:center;color:${getComputedStyle(what).color}`
  const copy = what.cloneNode(true) as Element
  ownIds(copy)
  flyer.append(copy)
  over.append(flyer)
  ;(what as HTMLElement).style.visibility = 'hidden'
  const [x1, y1] = [to.x + to.w / 2 - from.w / 2, to.y + to.h / 2 - from.h / 2]
  if (!motion()) {
    flyer.style.transform = `translate(${x1}px, ${y1}px) scale(${scale})`
    await soft(flyer, [{ opacity: 0 }, { opacity: 1 }], 200)
    return flyer
  }
  const [cx, cy] = [(from.x + x1) / 2, Math.min(from.y, y1) - lift]
  const frames: Keyframe[] = []
  for (let i = 0; i <= 12; i++) {
    const u = i / 12
    const x = (1 - u) ** 2 * from.x + 2 * (1 - u) * u * cx + u * u * x1
    const y = (1 - u) ** 2 * from.y + 2 * (1 - u) * u * cy + u * u * y1
    frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 + (scale - 1) * u).toFixed(3)}) rotate(${(Math.sin(u * Math.PI) * spin).toFixed(1)}deg)` })
  }
  await played(play(flyer, frames, { duration, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }))
  return flyer
}

const press = (button: Element | null) => play(button, [{ transform: 'none' }, { transform: 'scale(0.95)' }, { transform: 'none' }], { duration: 180 })
/** Squashed as it lands, and up again. */
const land = (element: Element | null) =>
  play(element, [{ transform: 'none' }, { transform: 'scale(1.12, 0.84)', offset: 0.35 }, { transform: 'scale(0.95, 1.06)', offset: 0.7 }, { transform: 'none' }], { duration: 420 })
/** What it lands in turning the accent, and back. */
const lit = (element: Element | null) => {
  const button = element?.closest('button') ?? element ?? null
  return play(button, [{ color: 'var(--color-accent)' }, { color: button ? getComputedStyle(button).color : 'currentColor' }], { duration: 900 })
}
/** A part of a picture moving about a point of it. */
const about = (element: Element | null, origin: string) => {
  if (element) Object.assign((element as HTMLElement).style, { transformBox: 'fill-box', transformOrigin: origin })
  return element
}

/**
 * Taps let through to the app again: not within a moment of the answer's own, however soon its sheet goes, so the second
 * tap of a double tap doesn't land on what was under its button (the audit of 19 December).
 */
const HELD = 350
const held = (copy: Copy) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, copy.at + HELD - performance.now())))
const through = (copy: Copy) => void held(copy).then(() => (copy.over.style.pointerEvents = 'none'))

/** The sheet going: after a yes, a small settle down; after Not now, a quiet sink. Only fading with Motion off. */
function sinks(copy: Copy, to: string, still: number) {
  play(copy.card, [{ transform: 'none' }, { transform: to }], { duration: 260, easing: 'ease-in', fill: 'forwards' })
  return fade(copy.shade, motion() ? 260 : still)
}
/** And taps let through. */
function goes(copy: Copy, to: string, still: number) {
  through(copy)
  return sinks(copy, to, still)
}
const go = (copy: Copy) => goes(copy, 'scale(0.97) translateY(6px)', 200)

/** A tick drawn after what's in `into`: in the reminder's time, and in place of the count's button's word. */
function tick(into: Element | null, instead = false) {
  if (!into) return Promise.resolve()
  const line = drawn('path', { pathLength: '1', 'stroke-dasharray': '1', d: 'M5 12.5l4.5 4.5L19 7.5' })
  const mark = drawn(
    'svg',
    { 'data-tick': '', width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', style: `flex-shrink:0;color:${instead ? 'inherit' : 'var(--color-accent)'}` },
    line,
  )
  if (instead) into.replaceChildren(mark)
  else into.append(mark)
  return played(play(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 320, easing: 'ease-out', fill: 'backwards' }))
}

const MOMENTS: Record<Moment, (copy: Copy) => Promise<void>> = {
  // Inkwell hops, gives a little wiggle, and flies down to its corner, where it lands with a bounce.
  async inkwell(copy) {
    press(copy.yes)
    const face = copy.picture
    landingIn('inkwell')
    await played(
      play(
        face,
        [
          { transform: 'none' },
          { transform: 'translateY(-14px) scale(1.04, 0.96)', offset: 0.3 },
          { transform: 'scale(1.07, 0.9)', offset: 0.48 },
          { transform: 'rotate(-10deg)', offset: 0.64 },
          { transform: 'rotate(8deg)', offset: 0.8 },
          { transform: 'none' },
        ],
        { duration: 900, easing: 'ease-out' },
      ),
    )
    const corner = landing(['inkwell'])
    // Taps held till it has landed, as the feedback's are: its panel opens then, not over what was tapped as it flew (the audit of 19 December).
    const going = sinks(copy, 'scale(0.97) translateY(6px)', 200)
    if (face && corner) {
      const to = boxOf(corner)
      const flyer = await fly(copy.over, face, to, { scale: to.h / boxOf(face).h, lift: 40, spin: 14 })
      landed('inkwell')
      flyer.remove()
      land(corner)
    }
    await going
    await hold(250)
  },
  // The bars rise one after another, and the button's word becomes a tick.
  async counts(copy) {
    press(copy.yes)
    const bars = [...copy.card.querySelectorAll('[data-part="bar"]')]
    await Promise.all(
      bars.map((bar, i) => played(play(about(bar, '50% 100%'), [{ transform: 'scaleY(0.12)' }, { transform: 'scaleY(1.18)', offset: 0.7 }, { transform: 'none' }], { duration: 480, delay: i * 120, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)' }))),
    )
    await played(play(copy.yes, [{ color: 'var(--color-paper)' }, { color: 'transparent' }], { duration: 120, fill: 'forwards' }))
    copy.yes?.getAnimations().forEach((one) => one.cancel())
    await tick(copy.yes, true)
    await hold(650)
    await go(copy)
  },
  // The bubble pops and its dots type, then the sheet grows into the form.
  async feedback(copy) {
    press(copy.yes)
    await played(play(copy.picture, [{ transform: 'none' }, { transform: 'scale(1.2)', offset: 0.4 }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' }))
    copy.card.querySelectorAll('[data-part="dot"]').forEach((dot, i) =>
      play(about(dot, 'center'), [{ transform: 'none' }, { transform: 'translateY(-1.8px)', offset: 0.25 }, { transform: 'none', offset: 0.5 }, { transform: 'translateY(-1.8px)', offset: 0.75 }, { transform: 'none' }], { duration: 700, delay: i * 130 }),
    )
    await hold(700)
    const height = copy.card.offsetHeight
    const form = made(
      'div',
      'position:absolute;inset:28px 24px auto;display:flex;flex-direction:column;gap:12px;opacity:0',
      made('i', 'display:block;height:18px;width:46%;border-radius:6px;background:var(--color-line)'),
      made('i', 'display:block;height:150px;border-radius:10px;border:1px solid var(--color-line)'),
      made('i', 'display:block;height:34px;width:40%;align-self:flex-end;border-radius:10px;background:var(--color-ink);opacity:.85'),
    )
    Object.assign(copy.card.style, { position: 'relative', height: `${height}px` })
    copy.card.append(form)
    await fade(copy.card.firstElementChild, 160)
    const grown = `${height + 60}px`
    if (motion()) await played(play(copy.card, [{ height: `${height}px` }, { height: grown }], { duration: 340, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'forwards' }))
    else copy.card.style.height = grown
    await soft(form, [{ opacity: 0 }, { opacity: 1 }], 200)
  },
  // The bell rings, the time gets its tick, and a small bell drops into the gear, which turns as it lands.
  async reminder(copy) {
    press(copy.yes)
    play(about(copy.part('[data-part="swing"]'), '50% 8%'), [0, 26, -22, 15, -9, 4, 0].map((turn) => ({ transform: `rotate(${turn}deg)` })), { duration: 950, easing: 'ease-out' })
    copy.card.querySelectorAll('[data-part="ring"]').forEach((ring) =>
      play(about(ring, 'center'), [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none', offset: 0.3 }, { opacity: 0, transform: 'scale(1.3)' }], { duration: 700, delay: 90 }),
    )
    await tick(copy.part('[data-row]'))
    await hold(600)
    const gear = landing(['settings'])
    const going = go(copy)
    if (copy.picture && gear) {
      const flyer = await fly(copy.over, copy.picture, boxOf(gear), { scale: 0.55, lift: 30, spin: 18 })
      void fade(flyer, 160)
      play(gear, [{ transform: 'none' }, { transform: 'rotate(80deg)', offset: 0.6 }, { transform: 'rotate(60deg)' }], { duration: 620, easing: 'ease-out' })
      lit(gear)
    }
    await going
  },
  // A note slips out of the sheet and up to the top of the screen, the way a nudge will come, holds, and goes.
  async nudge(copy) {
    press(copy.yes)
    await played(play(copy.picture, [{ transform: 'none' }, { transform: 'translateY(-6px) rotate(-8deg)', offset: 0.5 }, { transform: 'none' }], { duration: 420 }))
    // Nib's mark on it, as a notification shows its app's (components/NibMark).
    const icon = made(
      'span',
      'display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:9px;background:var(--color-ink);color:var(--color-paper);flex-shrink:0',
      drawn('svg', { viewBox: '0 0 64 103.4', fill: 'currentColor', height: '22' }, drawn('path', { d: BODY }), drawn('rect', { x: '10.5', y: '90.1', width: '42.9', height: '13.3', rx: '3.9' })),
    )
    const line = (style: string) => made('i', `display:block;height:7px;border-radius:4px;${style}`)
    const note = made(
      'div',
      'position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 8px);transform:translateX(-50%);display:flex;align-items:center;gap:10px;width:min(360px,calc(100vw - 24px));padding:12px;border-radius:18px;background:var(--color-paper);border:1px solid var(--color-line);box-shadow:0 12px 32px rgba(10,20,40,0.18)',
      icon,
      made('span', 'display:flex;flex-direction:column;gap:6px;flex:1', line('width:45%;background:var(--color-ink);opacity:.75'), line('width:85%;background:var(--color-line)')),
    )
    copy.over.append(note)
    const from = boxOf(copy.picture ?? copy.card)
    const at = boxOf(note)
    const going = go(copy)
    if (motion())
      await played(
        play(
          note,
          [
            { opacity: 0, transform: `translate(-50%, ${(from.y + from.h / 2 - (at.y + at.h / 2)).toFixed(1)}px) scale(0.15)` },
            { opacity: 1, transform: 'translate(-50%, -4px) scale(1.02)', offset: 0.75 },
            { opacity: 1, transform: 'translate(-50%, 0)' },
          ],
          { duration: 680, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'backwards' },
        ),
      )
    else await soft(note, [{ opacity: 0 }, { opacity: 1 }], 200, 'backwards')
    await going
    await hold(1100)
    if (motion()) await played(play(note, [{ transform: 'translate(-50%, 0)' }, { transform: 'translate(-50%, -140px)' }], { duration: 320, easing: 'ease-in', fill: 'forwards' }))
    else await fade(note)
  },
  // The stamp flies to the Stampbook, and the book gives a nod.
  async steps(copy) {
    press(copy.yes)
    const book = landing(['stampbook', 'features'])
    const going = go(copy)
    if (copy.picture && book) {
      const flyer = await fly(copy.over, copy.picture, boxOf(book), { scale: 0.22, lift: 40, duration: 780, spin: 10 })
      void fade(flyer, 140)
      play(book, [{ transform: 'none' }, { transform: 'translateY(-4px) rotate(-10deg)', offset: 0.4 }, { transform: 'none' }], { duration: 440 })
      lit(book)
    }
    await going
  },
  async done(copy) {
    press(copy.yes)
    await go(copy)
  },
  async no(copy) {
    await goes(copy, 'translateY(14px)', 180)
  },
}

/**
 * The sheet answered: `then` keeps the answer, at once, and its moment plays on a copy of the sheet as the sheet goes.
 * A yes that has to ask first, as the reminder asks iOS, plays only once `then` says it's done; not done (notifications
 * off), or the sheet answered otherwise meanwhile (`left`: a Mac's question doesn't hold the app), nothing plays.
 */
export async function answered(sheet: HTMLElement, moment: Moment, then: () => void | Promise<boolean>, left?: () => boolean) {
  // Nothing to play it with (a test's page, as components/forgeFx has it): the answer alone.
  if (typeof sheet.animate !== 'function') return void then()
  const copy = copyOf(sheet)
  // In place before the answer's kept, for what comes after it to wait for (afterMoment).
  let begin!: (plays: boolean) => void
  playing = new Promise<boolean>((resolve) => (begin = resolve)).then(async (plays) => {
    if (!plays) return
    try {
      await MOMENTS[moment](copy)
    } catch (error) {
      // Only a moment: what comes after it comes all the same.
      console.warn('Nib: could not play a moment', error)
    } finally {
      landed('inkwell')
    }
  })
  // Gone as what comes next comes up.
  // Not before taps may go through: with less Motion all of it's over sooner than that (the review of 19 December).
  void playing.then(() => {
    through(copy)
    return fade(copy.over, 160)
  }).then(() => held(copy)).then(() => copy.over.remove())
  let plays = false
  try {
    const kept = then()
    if (kept instanceof Promise) {
      copy.over.style.visibility = 'hidden'
      plays = (await kept) && !left?.()
      copy.over.style.visibility = ''
    } else plays = true
  } finally {
    if (!plays) copy.over.remove()
    begin(plays)
  }
}

/** The switch's last turn: a flight is its own only while it's the last. */
let turns = 0

/**
 * Submissions turned on from its sheet: the plane flies from it into the bar, where its button now is, and stays there.
 * Turned off again, it's back in the sheet.
 */
export async function submissionsTurned(sheet: HTMLElement | null, on: boolean) {
  const turn = ++turns
  const plane = sheet?.querySelector<HTMLElement>('[data-picture] > *')
  if (!plane) return
  if (!on) {
    plane.style.visibility = ''
    landed('submissions')
    return
  }
  if (typeof plane.animate !== 'function' || !shown(plane)) return
  landingIn('submissions')
  // The switch over, and the bar's new button there to land in. Turned again meanwhile, it's that turn's.
  await hold(360)
  if (turn !== turns) return
  try {
    // Nor with the sheet gone, Done pressed.
    const slot = plane.isConnected && landing(['submissions', 'features'], sheet)
    if (!slot) return
    const over = layer()
    const to = boxOf(slot)
    await fly(over, plane, to, { scale: to.w / boxOf(plane).w, lift: 50, duration: 820, spin: -6 })
    landed('submissions')
    play(slot, [{ transform: 'translate(-5px, 4px) rotate(-14deg)' }, { transform: 'translate(1px, -1px) rotate(5deg)', offset: 0.6 }, { transform: 'none' }], { duration: 440 })
    over.remove()
  } finally {
    landed('submissions')
  }
}
