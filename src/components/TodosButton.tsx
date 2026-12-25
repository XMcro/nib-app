import { useMemo, useRef } from 'react'
import { flyIn, play, pressOrHover, splash, turnAt, turnOver, useAway, useRise } from '../lib/moments'
import { onPhone } from '../lib/phone'

/**
 * To-dos' button in the library's bar (components/BarFeatures), built as the tracker's is (components/SubmissionsButton),
 * its moments played on the icon's parts (Docs/scope-1.21.0.md, the sketches of 18 December, approved): the ticked
 * circle, its ring round as far as the day has come, and beside it the number still to do. Under a Mac's pointer, or a
 * finger pressing, the tick draws itself again and the circle nods. Tapped, To-dos grows from it and shrinks back into it
 * as it closes; on a phone, where To-dos covers the bar, the circle opens out and is gone meanwhile. One come for today,
 * a small circle hops up, passes under it and lands in the number, which turns over; one ticked, the ring moves on a step
 * and the number counts down; the last of the day, the ring closes, the circle fills with ink, drops fly out and the
 * number goes, the circle filled till tomorrow.
 *
 * What comes as To-dos is up, or a note has the window, plays as the bar is seen again (lib/moments useRise), and
 * nothing moves with Motion off (lib/motion).
 */

export type BarTodos = {
  /** How many are still to do today, overdue ones too: the number beside it. */
  count: number
  /** How many of today's were ticked today: with `count`, how far round its ring is (lib/todoViews dayOf). */
  done: number
  /** To-dos, at a to-do if it's said, grown from `from` if that's said (components/Todos). */
  onOpen: (at?: string, from?: { x: number; y: number }) => void
}

/** Round the circle, in its 24-unit drawing. */
const ROUND = 2 * Math.PI * 8.5
/** How much of the ring is still to go: all of it with none ticked; none with nothing for today, the circle whole. */
const toGo = (count: number, done: number) => (count + done ? count / (count + done) : 0)

/** The ticked circle, its ring round as far as the day has come, and filled with ink once the day's are all done. */
export function TodosRing({ count, done }: { count: number; done: number }) {
  const all = count === 0 && done > 0
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="overflow-visible">
      <g data-circle style={turnAt('12px 12px')}>
        {count + done > 0 && <circle cx="12" cy="12" r="8.5" opacity={0.3} />}
        {all && <circle data-ink cx="12" cy="12" r="8.6" fill="currentColor" stroke="none" style={turnAt('12px 12px')} />}
        {/* Square at its ends: a round end draws a dot where there's no ring yet. */}
        <circle data-ring cx="12" cy="12" r="8.5" transform="rotate(-90 12 12)" strokeLinecap="butt" strokeDasharray={ROUND} strokeDashoffset={ROUND * toGo(count, done)} />
        <path data-tick d="m8.5 12.2 2.4 2.4 4.6-5" strokeDasharray="11" className={all ? 'stroke-paper' : undefined} />
      </g>
    </svg>
  )
}

/** Drops of ink, unseen till they fly (lib/moments splash), from the middle of what they're in. */
export function Drops({ size }: { size: number }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span key={i} data-drop className="absolute rounded-full bg-current opacity-0" style={{ width: size, height: size, margin: -size / 2 }} />
      ))}
    </span>
  )
}

/** The circle nodding under a pointer, and the tick drawing itself again. */
const NOD = [{ transform: 'none' }, { transform: 'scale(0.92)', offset: 0.31 }, { transform: 'scale(1.06)', offset: 0.69 }, { transform: 'none' }]
const DRAW = [{ strokeDashoffset: 0 }, { strokeDashoffset: 11, offset: 0.17 }, { strokeDashoffset: 0 }]
/** Its moment, on the ring in `icon`: in the bar, and in the features list (components/BarFeatures). */
export function nodRing(icon: Element | null, delay = 0) {
  play(icon?.querySelector('[data-circle]'), NOD, { duration: 730, delay, easing: 'ease' })
  play(icon?.querySelector('[data-tick]'), DRAW, { duration: 670, delay, easing: 'ease' })
}
/** On a phone: opening out into To-dos, gone while it's up; and back as it goes. */
const AWAY = [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }]
const BACK = [{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }]
/** The last of the day: the ink filling the circle, and the circle popping. */
const FILL = [{ transform: 'scale(0)' }, { transform: 'scale(1.08)', offset: 0.6 }, { transform: 'none' }]
const POP = [{ transform: 'none' }, { transform: 'scale(1.14)', offset: 0.4 }, { transform: 'scale(0.97)', offset: 0.72 }, { transform: 'none' }]
/**
 * The small circle's way in, in points from where it lands, as the sketch drew it: a hop up from below and to the
 * left, along under the bar's circle without touching it, and up into the number.
 */
const HOP = [
  [-193, 62, -161, 10, -101, 46, -51, 34],
  [-51, 34, -27, 28, -11, 32, -5, 20],
  [-5, 20, -1, 12, 1, 8, 0, 0],
]
const SETTLE = 'cubic-bezier(0.3, 0.9, 0.3, 1)'

export function TodosButton({ count, done, onOpen, open: libraryOpen }: BarTodos & { open: boolean }) {
  const button = useRef<HTMLButtonElement>(null)
  const part = (name: string) => button.current?.querySelector<HTMLElement>(`[data-${name}]`)
  const away = useAway(() => play(part('circle'), BACK, { duration: 300, easing: SETTLE }))

  // One moment for the day as it was last seen and as it is: what's changed while To-dos was up comes together, a tick
  // and one added both (the review of 19 December).
  const day = useMemo(() => ({ count, done }), [count, done])
  useRise(day, libraryOpen, risen, (seen, now) => now.done > seen.done || now.count + now.done > seen.count + seen.done)
  function risen(seen: { count: number; done: number }) {
    const number = (n: number) => (n ? String(n) : '')
    // One or more come for today, none ticked: the hop.
    if (done <= seen.done) return [...flyIn(part('flyer'), HOP, button.current, part('total')), ...turnOver(part('was'), part('total'), number(seen.count), 1660)]
    // Ticked: the ring on from where it was, and the number turned over if it's changed.
    const was = { strokeDashoffset: ROUND * toGo(seen.count, seen.done) }
    if (count > 0)
      return [
        play(part('ring'), [was, { strokeDashoffset: ROUND * toGo(count, done) }], { duration: 700, easing: SETTLE }),
        play(part('tick'), DRAW, { duration: 580, easing: 'ease' }),
        ...(seen.count === count ? [] : turnOver(part('was'), part('total'), number(seen.count), 450)),
      ]
    // The last: the tick kept in ink till the ink's filled the circle under it.
    const ink = getComputedStyle(button.current!).color
    return [
      play(part('ring'), [was, { strokeDashoffset: 0 }], { duration: 600, easing: SETTLE }),
      play(part('ink'), FILL, { duration: 500, delay: 560, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)', fill: 'backwards' }),
      play(part('tick'), [{ stroke: ink }, { stroke: ink }], { duration: 700 }),
      play(part('circle'), POP, { duration: 480, delay: 560, easing: 'ease' }),
      ...splash(button.current!.querySelectorAll('[data-drop]'), 17, 620),
      ...turnOver(part('was'), null, number(seen.count), 560),
    ]
  }

  function open() {
    const circle = button.current!.querySelector('svg')!.getBoundingClientRect()
    // Not beside a window, where the bar is still seen: a gap in it looked broken (the owner's word on build 83).
    if (onPhone()) away(play(part('circle'), AWAY, { duration: 240, easing: 'ease', fill: 'forwards' }))
    onOpen(undefined, { x: circle.left + circle.width / 2, y: circle.top + circle.height / 2 })
  }

  const all = count === 0 && done > 0
  return (
    <button
      ref={button}
      aria-label={all ? 'To-dos, all done for today' : count ? `To-dos, ${count} due${done ? `, ${done} of ${count + done} done` : ''}` : 'To-dos'}
      title="To-dos"
      onClick={open}
      {...pressOrHover(() => nodRing(button.current))}
      // The room round its number in points, as the tracker's: at iOS's largest text, beside the tracker's, they left
      // the title no room at 320 points (the review of 19 December).
      className="nib-tap relative flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg px-[6px] text-muted hover:text-ink phone:h-11 phone:min-w-[44px]"
    >
      <span className="relative flex">
        <Drops size={3} />
        <TodosRing count={count} done={done} />
      </span>
      <span className="relative flex text-[12px] font-medium tabular-nums">
        {count > 0 && (
          <span data-total className="ml-[4px]">
            {count}
          </span>
        )}
        {/* Over the number as it turns over; with none after it, in its place, keeping its room till it's gone. */}
        <span data-was aria-hidden="true" className={count > 0 ? 'pointer-events-none absolute top-1/2 left-[4px] -translate-y-1/2' : 'pointer-events-none ml-[4px] empty:hidden'} />
      </span>
      {/* The small circle, unseen till one comes for today: over what's below the bar as it comes up from there. */}
      <span data-flyer aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-20 -mt-[5px] -ml-[5px]">
        <span className="block size-[10px] rounded-full border-[1.8px] border-ink opacity-0" />
      </span>
    </button>
  )
}
