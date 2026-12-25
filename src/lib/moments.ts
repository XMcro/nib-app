import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react'
import { onUp, up } from './holdUnder'
import { motion } from './motion'

/**
 * The library bar's buttons in motion (Docs/scope-1.21.0.md, approved 18 December): one way for every button to play
 * its moment, through Customize's Motion and Reduce Motion (lib/motion), none with either off.
 */

/** Where a part of an icon turns or grows from: a point of its 24-unit drawing. */
export const turnAt = (origin: string): CSSProperties => ({ transformBox: 'view-box', transformOrigin: origin })

/**
 * Plays keyframes on an element, its timing as the sketches' CSS had it: the easing between each two keyframes, and
 * the times scaled by Motion. Nothing with Motion off.
 */
export function play(element: Element | null | undefined, frames: Keyframe[], { duration, delay = 0, easing = 'linear', fill = 'none' }: { duration: number; delay?: number; easing?: string; fill?: FillMode }) {
  const m = motion()
  if (!element || !m) return null
  return element.animate(
    frames.map((frame) => ({ easing, ...frame })),
    { duration: duration * m, delay: delay * m, fill },
  )
}

/** What of its own is playing in it (a colour easing on hover isn't, nor a row of the features list rising in). */
const playing = (element: Element) =>
  element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running' && !(animation instanceof CSSTransition) && !(animation instanceof CSSAnimation))

/** How much quicker a phone's moment goes to rest as the finger lifts. */
const SETTLE = 3

/**
 * What sets a button's moment off: a Mac's or an iPad's pointer coming over it, or on a phone a finger pressing it,
 * the moment settling as the finger lifts and what it opens comes up. Not again while it plays, and not as a finger
 * only passes over.
 */
export function pressOrHover(moment: () => void) {
  const go = (event: PointerEvent<Element>, by: boolean) => {
    if (by && !playing(event.currentTarget).length) moment()
  }
  const settle = (event: PointerEvent<Element>) => {
    if (event.pointerType !== 'mouse') playing(event.currentTarget).forEach((animation) => animation.updatePlaybackRate(SETTLE))
  }
  return {
    onPointerEnter: (event: PointerEvent<Element>) => go(event, event.pointerType === 'mouse'),
    onPointerDown: (event: PointerEvent<Element>) => go(event, event.pointerType !== 'mouse'),
    onPointerUp: settle,
    onPointerCancel: settle,
  }
}

const free = () => up.length === 0

const goneUp = (from: unknown, now: unknown) => (now as number) > (from as number)

/**
 * A count gone up (coins, stamps found, to-dos due), played as it's seen: the library open and nothing over it, as
 * after the pack or the day's coins go. Played with what it was; nothing for a count gone down, or with Motion off,
 * and not later either. Covered before it's through (the day's pack follows its coins), or by a sheet that came up
 * with it, it stops, to play again as it's seen (the review of 18 December). Something other than a count, said
 * the same from render to render while it's the same, plays where `rose` says it has (To-dos' day, the review of
 * 19 December).
 */
export function useRise<T = number>(count: T, open: boolean, moment: (from: T) => (Animation | null)[], rose: (from: T, now: T) => boolean = goneUp) {
  const seen = useRef(count)
  const ready = useSyncExternalStore(onUp, free) && open
  const latest = useRef({ moment, rose })
  latest.current = { moment, rose }
  const playingNow = useRef<{ from: T; animations: (Animation | null)[] } | null>(null)
  useEffect(() => {
    if (!ready) {
      const now = playingNow.current
      if (now?.animations.some((animation) => animation?.playState === 'running')) {
        now.animations.forEach((animation) => animation?.cancel())
        seen.current = now.from
      }
      playingNow.current = null
      return
    }
    if (latest.current.rose(seen.current, count) && motion()) playingNow.current = { from: seen.current, animations: latest.current.moment(seen.current) }
    seen.current = count
  }, [ready, count])
}

/**
 * A screen growing from a button, from its middle (`.nib-grow`), set as the screen's laid out. Measured as its moment
 * starts, scaled down about its middle: the middle is where it's laid out, and the size its own (the review of 19
 * December).
 */
export function growFrom(box: HTMLElement, from: { x: number; y: number }) {
  const at = box.getBoundingClientRect()
  const left = at.left + at.width / 2 - box.offsetWidth / 2
  const top = at.top + at.height / 2 - box.offsetHeight / 2
  box.style.transformOrigin = `${from.x - left}px ${from.y - top}px`
}

/**
 * A button's icon gone as what it opens comes up, staying gone while that's up (lib/holdUnder), and back as it goes,
 * `back` played then: what's returned is given the going. Gone over nothing (what it opens didn't come), it's straight
 * back.
 */
export function useAway(back: () => void) {
  const away = useRef<Animation | null>(null)
  const covered = useRef(false)
  const free = useSyncExternalStore(onUp, () => up.length === 0)
  const latest = useRef(back)
  latest.current = back
  useEffect(() => {
    if (!free) {
      covered.current = true
      return
    }
    if (covered.current && away.current) {
      away.current.cancel()
      away.current = null
      latest.current()
    }
    covered.current = false
  }, [free])
  return (going: Animation | null) => {
    away.current?.cancel()
    away.current = going
    going?.finished.then(
      () => {
        if (!covered.current && away.current === going) {
          going.cancel()
          away.current = null
        }
      },
      () => {},
    )
  }
}

/** What a number was going up and out, and what it is coming up in. */
const OUT = [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-9px)', opacity: 0 }]
const IN = [{ transform: 'translateY(9px)', opacity: 0 }, { transform: 'translateY(-1px)', opacity: 1, offset: 0.57 }, { transform: 'none', opacity: 1 }]

/**
 * A count's number turning over (the Market's coins, To-dos due): `was`, an element React leaves empty, shows `from`
 * going up and out; `now` comes up in, if there's a number now.
 */
export function turnOver(was: HTMLElement | null | undefined, now: Element | null | undefined, from: string, delay: number) {
  const animations: (Animation | null)[] = []
  if (was && from) {
    was.textContent = from
    const out = play(was, OUT, { duration: 190, delay, easing: 'ease', fill: 'forwards' })
    // Gone with it, unless it came again and another is turning over.
    const done = () => {
      out?.cancel()
      if (!was.getAnimations().length) was.textContent = ''
    }
    if (out) out.finished.then(done, done)
    else done()
    animations.push(out)
  }
  animations.push(play(now, IN, { duration: 450, delay, easing: 'ease', fill: 'backwards' }))
  return animations
}

/** `count` points along a way of cubic segments, as far apart as each other, and which way it's going at each, in degrees. */
function along(route: number[][], count: number): { x: number; y: number; angle: number }[] {
  const fine: [number, number][] = []
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of route)
    for (let i = 0; i < 30; i++) {
      const t = i / 30
      const u = 1 - t
      fine.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3])
    }
  const end = route.at(-1)!
  fine.push([end[6], end[7]])
  const lengths = [0]
  for (let i = 1; i < fine.length; i++) lengths.push(lengths[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]))
  const total = lengths.at(-1)!
  const points: { x: number; y: number; angle: number }[] = []
  let at = 0
  for (let n = 0; n < count; n++) {
    const want = (total * n) / (count - 1)
    while (at < fine.length - 2 && lengths[at + 1] < want) at++
    const [[ax, ay], [bx, by]] = [fine[at], fine[at + 1]]
    const k = lengths[at + 1] > lengths[at] ? Math.min(1, (want - lengths[at]) / (lengths[at + 1] - lengths[at])) : 0
    points.push({ x: ax + (bx - ax) * k, y: ay + (by - ay) * k, angle: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI })
  }
  return points
}

/** The small one in flight coming into sight, as it was till it's near, then smaller as it lands, and gone. */
const ARRIVING = [
  { opacity: 0, transform: 'scale(0.8)' },
  { opacity: 1, transform: 'none', offset: 0.1 },
  { opacity: 1, transform: 'none', offset: 0.49 },
  { opacity: 1, transform: 'scale(0.45)', offset: 0.74 },
  { opacity: 1, transform: 'scale(0.4)', offset: 0.91 },
  { opacity: 0, transform: 'scale(0.2)' },
]

/**
 * A small one flying into a button (a submission recorded, a to-do for today): from the middle of `button`, where it
 * waits unseen, along `route`, cubic segments in points from where it lands, into the middle of `into`. Its way at an
 * even pace, eased as a whole; its size and its fading apart; turned along its way by `turn` degrees, if that's said.
 */
export function flyIn(flyer: HTMLElement | null | undefined, route: number[][], button: Element | null, into: Element | null | undefined, turn?: number): (Animation | null)[] {
  const m = motion()
  if (!flyer || !button || !into || !m) return []
  const to = into.getBoundingClientRect()
  const from = button.getBoundingClientRect()
  const dx = to.left + to.width / 2 - (from.left + from.width / 2)
  const dy = to.top + to.height / 2 - (from.top + from.height / 2)
  const way = flyer.animate(
    along(route, 24).map(({ x, y, angle }) => ({ transform: `translate(${(x + dx).toFixed(1)}px, ${(y + dy).toFixed(1)}px)${turn === undefined ? '' : ` rotate(${(angle + turn).toFixed(1)}deg)`}` })),
    { duration: 1660 * m, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' },
  )
  const size = play(flyer.firstElementChild, ARRIVING, { duration: 1820 })
  const done = () => way.cancel()
  size?.finished.then(done, done)
  return [way, size]
}

/** Drops of ink flying out from the middle, each its own way, as far as `reach` points: a day's to-dos all done. */
export function splash(drops: Iterable<Element>, reach: number, delay = 0) {
  return [...drops].map((drop, i) => {
    const way = `rotate(${i * 60}deg) translateX`
    return play(drop, [{ opacity: 0, transform: `${way}(${(reach * 0.37).toFixed(1)}px) scale(0.5)` }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: `${way}(${reach}px) scale(0.8)` }], {
      duration: 1080,
      delay,
      easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
    })
  })
}
