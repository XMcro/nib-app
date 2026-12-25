import { useRef, type Ref } from 'react'
import { flyIn, play, pressOrHover, turnAt, useAway, useRise } from '../lib/moments'
import { onPhone } from '../lib/phone'

/**
 * The submission tracker's button in the library's bar (components/BarFeatures), beside the mailbox and built as it
 * is, its moments played straight onto the icon's parts (Docs/scope-1.21.0.md, the sketches of 18 December, approved):
 * the paper plane, still. Under a Mac's pointer, or a finger pressing, it lifts and leans forward, and settles back.
 * On a follow-up's day it flies back in and rests turned toward you, its path behind it and the count beside it, till
 * it's followed up. Tapped, the screen grows from it; on a phone, where the screen covers the bar, it takes off, and as
 * the screen goes, glides back in from the other side. One recorded, a small plane loops up, passes under it and lands, and the button bumps; one
 * accepted, the plane loops the loop. Nothing loops while it's read, and nothing moves with Motion off (lib/motion).
 *
 * What comes as the screen is up, or a note has the window, plays as the bar is seen again (lib/moments useRise).
 */

export type BarSubmissions = {
  /** How many are due a follow-up today. */
  due: number
  /** How many there are, and how many were accepted: each a moment as it goes up. */
  kept: number
  accepted: number
  /** Without Nib Plus, and nothing kept: marked Plus, where opening it offers Plus. */
  plus: boolean
  /** The tracker's screen, grown from `from` if it's said (components/Submissions). */
  onOpen: (from?: { x: number; y: number }) => void
}

const PLANE = (
  <>
    <path d="M21.5 2.5 10.6 13.4" />
    <path d="M21.5 2.5 14.6 21.5l-4-8.1-8.1-4z" />
  </>
)

/** The paper plane; with a follow-up due, flown back in and turned toward you, its path behind it. */
export function PlaneIcon({ ref, due, size = 19 }: { ref?: Ref<SVGSVGElement>; due: boolean; size?: number }) {
  return (
    <svg ref={ref} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="overflow-visible">
      <g data-icon style={turnAt('12px 12px')}>
        <g data-loop style={turnAt('12px 1px')}>
          {due ? (
            <>
              <path data-trail d="M23 -1C29 5 26 13 17.2 16.4" strokeWidth="1.3" strokeDasharray="1.6 2.2" opacity={0.75} />
              <g data-plane style={turnAt('12px 12px')}>
                {/* Its lines as thick as the rest, drawn at two thirds. */}
                <g transform="translate(-2.5 3.5) translate(12 12) rotate(180) scale(0.68) translate(-12 -12)" strokeWidth="2.5">
                  {PLANE}
                </g>
              </g>
            </>
          ) : (
            <g data-plane style={turnAt('6px 17px')}>
              {PLANE}
            </g>
          )}
        </g>
      </g>
    </svg>
  )
}

/** Lifting and leaning forward, then settling back on a spring. */
const LIFT = [
  { transform: 'none' },
  { transform: 'translate(1px, -3px) rotate(-12deg)', offset: 0.22 },
  { transform: 'translate(1px, -3px) rotate(-12deg)', offset: 0.59 },
  { transform: 'translate(0, 0.6px) rotate(3deg)', offset: 0.75 },
  { transform: 'translate(0, -0.3px) rotate(-1.2deg)', offset: 0.875 },
  { transform: 'none' },
]
/** Its moment, on the plane in `icon`: in the bar, and in the features list (components/BarFeatures). */
export const liftPlane = (icon: Element | null, delay = 0) => play(icon?.querySelector('[data-plane]'), LIFT, { duration: 1790, delay, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' })
/** Flying back in from the top right, a follow-up due; its path drawn behind it, and the count coming in. */
const ARRIVE = [{ transform: 'translate(13px, -15px) rotate(-10deg)', opacity: 0 }, { opacity: 1, offset: 0.21 }, { transform: 'translate(-0.7px, 0.5px) rotate(1deg)', opacity: 1, offset: 0.79 }, { transform: 'none', opacity: 1 }]
const TRAIL = [{ opacity: 0 }, { opacity: 0.75 }]
const COUNT = [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'scale(1.18)' }, { opacity: 1, transform: 'none' }]
/** On a phone: taking off, up and away to the right; it stays gone while what it opened is up. */
const AWAY = [{ transform: 'none', opacity: 1 }, { transform: 'translate(-1.5px, 1.5px) rotate(4deg)', opacity: 1, offset: 0.21 }, { transform: 'translate(30px, -26px) rotate(-4deg) scale(0.55)', opacity: 0 }]
/** Gliding back in from the other side. */
const BACK = [
  { transform: 'translate(-30px, 10px) rotate(-12deg) scale(0.8)', opacity: 0 },
  { transform: 'translate(1px, -0.6px) rotate(2deg)', opacity: 1, offset: 0.5625 },
  { transform: 'translate(-0.4px, 0.2px) rotate(-0.8deg)', opacity: 1, offset: 0.8125 },
  { transform: 'none', opacity: 1 },
]
/** Accepted: the loop the loop. */
const LOOP = [{ transform: 'none' }, { transform: 'rotate(-360deg)' }]
/** The button taking the one that's landed. */
const BUMP = [{ transform: 'none' }, { transform: 'scale(1.14)', offset: 0.28 }, { transform: 'scale(0.97)', offset: 0.67 }, { transform: 'none' }]

/**
 * The small plane's way in, in points from where it lands, as the sketch drew it: up from below and to the left, a
 * loop, along under the bar's plane without touching it, and up into its place.
 */
const ROUTE = [
  [-179, 66, -141, 74, -115, 62, -101, 46],
  [-101, 46, -85, 28, -99, 10, -113, 20],
  [-113, 20, -127, 30, -111, 50, -81, 46],
  [-81, 46, -51, 46, -27, 44, -5, 40],
  [-5, 40, 11, 36, 6, 14, 0, 0],
]
export function SubmissionsButton({ due, kept, accepted, plus, onOpen, open: libraryOpen }: BarSubmissions & { open: boolean }) {
  const button = useRef<HTMLButtonElement>(null)
  const part = (name: string) => button.current?.querySelector<HTMLElement>(`[data-${name}]`)

  // Taken off as it's tapped on a phone, it stays away while what it opened is up, and glides back in as that goes. On a
  // wider screen that's a window with the bar still seen round it, and a gap in the bar looked broken: there it stays
  // where it is (the owner's word on build 83).
  const away = useAway(() => play(part('icon'), BACK, { duration: 960, easing: 'cubic-bezier(0.45, 0, 0.3, 1)' }))

  useRise(due, libraryOpen, () => [
    play(part('plane'), ARRIVE, { duration: 1370, easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)' }),
    play(part('trail'), TRAIL, { duration: 650, delay: 940, fill: 'backwards' }),
    play(part('count'), COUNT, { duration: 580, delay: 1080, easing: 'ease', fill: 'backwards' }),
  ])
  useRise(accepted, libraryOpen, () => [play(part('loop'), LOOP, { duration: 1500, easing: 'cubic-bezier(0.55, 0, 0.3, 1)' })])
  // Into the count, if there's one, or onto the plane: where its drawing is, which doesn't move, as the plane may be
  // gliding back in from the screen it opened (the review of 19 December).
  useRise(kept, libraryOpen, () => [
    ...flyIn(part('flyer'), ROUTE, button.current, part('count') ?? button.current?.querySelector('svg'), 45),
    play(button.current, BUMP, { duration: 580, delay: 1660, easing: 'ease' }),
  ])

  function open() {
    const rect = button.current!.getBoundingClientRect()
    if (onPhone()) away(play(part('icon'), AWAY, { duration: 720, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'forwards' }))
    onOpen({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
  }

  return (
    <button
      ref={button}
      data-lands="submissions"
      aria-label={due ? `Submissions, ${due} to follow up` : plus ? 'Submissions, Plus' : 'Submissions'}
      title="Submissions"
      onClick={open}
      {...pressOrHover(() => liftPlane(button.current))}
      // The room round its number or its Plus in points: grown with iOS's largest text, with To-dos' beside it, they left
      // the library's title no room at 320 points (the review of 19 December).
      className="nib-tap relative flex h-8 shrink-0 cursor-pointer items-center justify-center gap-[6px] rounded-lg px-[6px] text-muted hover:text-ink phone:h-11 phone:min-w-[44px]"
    >
      <PlaneIcon due={due > 0} />
      {due > 0 ? (
        <span data-count className="text-[12px] font-medium text-accent tabular-nums">
          {due}
        </span>
      ) : (
        plus && <span className="text-[10.5px] text-muted">Plus</span>
      )}
      {/* The small plane, unseen till one's recorded: over what's below the bar as it comes up from there. */}
      <span data-flyer aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-20 -mt-[6.5px] -ml-[6.5px] text-ink">
        <span className="block opacity-0">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {PLANE}
          </svg>
        </span>
      </span>
    </button>
  )
}
