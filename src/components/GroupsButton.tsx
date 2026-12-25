import { useRef, type Ref } from 'react'
import { play, pressOrHover, turnAt, useRise } from '../lib/moments'

/**
 * Writing groups' button in the library's bar (components/BarFeatures), there while they're on in Settings → Features
 * (asked for on 24 December: they were deep in Settings), and built as Submissions' is: two writers, still. Under a
 * Mac's pointer, or a finger pressing, one passes a page over to the other, who takes it with a nod. As a group's made
 * or joined, someone walks in to sit beside the one who's there, and is passed one.
 *
 * The groups open in the library, under the bar, so nothing goes from it as they do.
 */

export type BarGroups = {
  /** How many this writer is in: null till they've been read from where they're kept (groups/store), as Nib opens. */
  count: number | null
  onOpen: () => void
}

/** Two writers, one seen past the other's shoulder; over the first, the page they pass, unseen till they do. */
export function GroupIcon({ ref, size = 19 }: { ref?: Ref<SVGSVGElement>; size?: number }) {
  return (
    <svg ref={ref} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="overflow-visible">
      <g data-friend style={turnAt('18px 20px')}>
        <path d="M15.6 4.4a3.4 3.4 0 0 1 0 6.5" />
        <path d="M18 14.5c2.1.8 3.6 2.8 3.6 5.5" />
      </g>
      <g data-writer style={turnAt('9px 20px')}>
        <circle cx="9" cy="7.6" r="3.4" />
        <path d="M2.4 20c0-3.5 2.9-5.9 6.6-5.9s6.6 2.4 6.6 5.9" />
      </g>
      <g data-page opacity={0} strokeWidth="1.5" className="fill-paper stroke-accent" style={turnAt('9px -1px')}>
        <rect x="6.4" y="-4.4" width="5.2" height="6.8" rx="0.9" />
        <path d="M8.2 -2.1h1.6M8.2 0h1.6" strokeWidth="1.1" />
      </g>
    </svg>
  )
}

/** Leaning over to hand it on, and sitting back up. */
const HAND = [{ transform: 'none' }, { transform: 'rotate(-2deg)', offset: 0.2 }, { transform: 'rotate(5deg)', offset: 0.5 }, { transform: 'rotate(5deg)', offset: 0.62 }, { transform: 'rotate(-1.2deg)', offset: 0.82 }, { transform: 'none' }]
/** Up to meet it, and a nod as it's taken. */
const TAKE = [{ transform: 'none', offset: 0.34 }, { transform: 'translateY(-1.3px)', offset: 0.6 }, { transform: 'translateY(-1.3px)', offset: 0.7 }, { transform: 'translateY(0.9px)', offset: 0.84 }, { transform: 'translateY(-0.2px)', offset: 0.93 }, { transform: 'none' }]
/** The page, up from the one, over in an arc, and down to the other: its way over at an even pace. */
const over = (offset: number, x: number, y: number, turn: number) => ({ transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`, opacity: 1, offset, easing: 'linear' })
const PAGE = [
  { transform: 'translateY(6px) scale(0.2)', opacity: 0 },
  { transform: 'translateY(-0.6px) scale(1.12)', opacity: 1, offset: 0.17 },
  { transform: 'none', opacity: 1, offset: 0.26 },
  over(0.34, 0, 0, 0),
  over(0.41, 1.9, -1.7, 7),
  over(0.49, 4.4, -2.5, 11),
  over(0.57, 6.9, -1.7, 9),
  over(0.64, 8.8, 0, 3),
  { transform: 'translate(8.8px, 0.2px)', opacity: 1, offset: 0.72 },
  { transform: 'translate(8.4px, 6px) scale(0.2)', opacity: 0, offset: 0.86 },
  { transform: 'translate(8.4px, 6px) scale(0.2)', opacity: 0 },
]
/** Their moment, on the two in `icon`: in the bar, and in the features list (components/BarFeatures). */
export const passPage = (icon: Element | null, delay = 0) =>
  Object.entries({ writer: HAND, friend: TAKE, page: PAGE }).map(([part, frames]) => play(icon?.querySelector(`[data-${part}]`), frames, { duration: 1700, delay, easing: 'cubic-bezier(0.35, 0, 0.25, 1)' }))
/** Someone walking in from the right, a step at a time, to sit down beside them. */
const ARRIVE = [
  { transform: 'translate(20px, 0)', opacity: 0 },
  { transform: 'translate(15px, -1.8px) rotate(4deg)', opacity: 1, offset: 0.2 },
  { transform: 'translate(10px, 0)', opacity: 1, offset: 0.4 },
  { transform: 'translate(5px, -1.8px) rotate(4deg)', opacity: 1, offset: 0.6 },
  { transform: 'translate(-0.6px, 0) rotate(-2deg)', opacity: 1, offset: 0.84 },
  { transform: 'none', opacity: 1 },
]

export function GroupsButton({ count, onOpen, open: libraryOpen }: BarGroups & { open: boolean }) {
  const icon = useRef<SVGSVGElement>(null)
  // Not as they're first read: those were there already.
  useRise(
    count,
    libraryOpen,
    () => [play(icon.current?.querySelector('[data-friend]'), ARRIVE, { duration: 1370, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' }), ...passPage(icon.current, 1250)],
    (from, now) => from !== null && now !== null && now > from,
  )
  // Played through on a phone too, not hurried as the finger lifts: what it opens leaves the bar in view.
  const { onPointerEnter, onPointerDown } = pressOrHover(() => passPage(icon.current))
  return (
    <button
      aria-label="Writing groups"
      title="Writing groups"
      onClick={onOpen}
      onPointerEnter={onPointerEnter}
      onPointerDown={onPointerDown}
      className="nib-tap flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-ink phone:h-11 phone:w-[44px]"
    >
      <GroupIcon ref={icon} />
    </button>
  )
}
