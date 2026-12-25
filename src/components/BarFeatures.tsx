import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { play, pressOrHover, turnAt, turnOver, useRise } from '../lib/moments'
import { onPhone } from '../lib/phone'
import { Coin } from './Coin'
import { DropList, under, type DropAt } from './DropList'
import { GroupIcon, GroupsButton, passPage, type BarGroups } from './GroupsButton'
import { liftPlane, PlaneIcon, SubmissionsButton, type BarSubmissions } from './SubmissionsButton'
import { nodRing, TodosButton, TodosRing, type BarTodos } from './TodosButton'

/**
 * What's turned on that has a button in the library's bar, before the mailbox and the gear (Library): To-dos
 * (components/TodosButton), Submissions (components/SubmissionsButton), Writing groups (components/GroupsButton), and
 * the Stampbook and the Market, which come together with stamps. Two or fewer keep a button each; more fold into one, the
 * features button, whose list has each with its count (the owner's rule of 18 December, Docs/scope-1.21.0.md). The
 * mailbox never folds. Each is the same distance from the next, as Library lays them out in one group.
 *
 * Each has its moment (lib/moments), as the sketches of 18 December have them, their timings with them: under a
 * pointer, or a finger pressing; and as a count goes up, the coins and stamps flying in and the dot dropping. Folded,
 * each keeps the first in the list (asked for on 24 December).
 */

/** How many may keep a button of their own. */
const OWN = 2

export type BarStamps = { points: number; found: number; of: number; onStampbook: () => void; onMarket: () => void }

/** `moment`: what its icon does, as in the bar, played on what holds it. */
type Row = { name: string; detail: string; icon: ReactNode; moment: (icon: Element | null, delay?: number) => void; open: () => void }

const coins = (points: number) => `${points.toLocaleString()} ${points === 1 ? 'coin' : 'coins'}`
const BUTTON = 'nib-tap flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-ink phone:h-11'

export function BarFeatures({ open, todos, submissions, groups, stamps, onOpenFeatures }: { open: boolean; todos?: BarTodos | null; submissions?: BarSubmissions | null; groups?: BarGroups | null; stamps?: BarStamps; onOpenFeatures: () => void }) {
  const rows: Row[] = [
    ...(todos ? [{ name: 'To-dos', detail: todos.count ? `${todos.count} due` : '', icon: <TodosRing count={todos.count} done={todos.done} />, moment: nodRing, open: () => todos.onOpen() }] : []),
    ...(submissions
      ? [{ name: 'Submissions', detail: submissions.due ? `${submissions.due} to follow up` : submissions.plus ? 'Plus' : '', icon: <PlaneIcon due={submissions.due > 0} size={18} />, moment: liftPlane, open: () => submissions.onOpen() }]
      : []),
    ...(groups ? [{ name: 'Writing groups', detail: groups.count ? `${groups.count} ${groups.count === 1 ? 'group' : 'groups'}` : '', icon: <GroupIcon size={18} />, moment: passPage, open: groups.onOpen }] : []),
    ...(stamps
      ? [
          { name: 'Stampbook', detail: `${stamps.found.toLocaleString()} of ${stamps.of.toLocaleString()} found`, icon: <StampbookIcon />, moment: peelStamp, open: stamps.onStampbook },
          { name: 'Market', detail: coins(stamps.points), icon: <MarketIcon />, moment: spinCoin, open: stamps.onMarket },
        ]
      : []),
  ]
  if (rows.length > OWN) return <FeaturesButton open={open} rows={rows} due={todos?.count ?? 0} followUps={submissions?.due ?? 0} onOpenFeatures={onOpenFeatures} />
  return (
    <>
      {todos && <TodosButton {...todos} open={open} />}
      {submissions && <SubmissionsButton {...submissions} open={open} />}
      {groups && <GroupsButton {...groups} open={open} />}
      {stamps && (
        <>
          <StampbookButton found={stamps.found} open={open} onOpen={stamps.onStampbook} />
          <MarketButton points={stamps.points} open={open} onOpen={stamps.onMarket} />
        </>
      )}
    </>
  )
}

/** The stamp on its cover lifting at a corner and pressing back down. */
const PEEL = [{ transform: 'none' }, { transform: 'translate(0.3px, -0.8px) rotate(-12deg)', offset: 0.25 }, { transform: 'translate(0.3px, -0.8px) rotate(-12deg)', offset: 0.68 }, { transform: 'rotate(2deg)', offset: 0.86 }, { transform: 'none' }]
const peelStamp = (icon: Element | null, delay = 0) => play(icon?.querySelector('[data-stamp]'), PEEL, { duration: 1570, delay, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' })
/** A new stamp dropping in and slipping into the album. */
const FALL = [
  { transform: 'translate(2px, -20px) rotate(14deg) scale(1.3)', opacity: 0 },
  { opacity: 1, offset: 0.21 },
  { transform: 'none', opacity: 1, offset: 0.79 },
  { transform: 'translateX(-3px) scaleX(0.3)', opacity: 0 },
]
/** The album taking it. */
const BUMP = [{ transform: 'none' }, { transform: 'scale(1.1)', offset: 0.27 }, { transform: 'scale(0.97)', offset: 0.64 }, { transform: 'none' }]
/** How many new stamps drop in, of a pack's up to ten: a moment, not a wait. */
const DROPS = 3

function StampbookButton({ found, open, onOpen }: { found: number; open: boolean; onOpen: () => void }) {
  const icon = useRef<SVGSVGElement>(null)
  const part = (name: string) => icon.current?.querySelector(`[data-${name}]`)
  useRise(found, open, (from) =>
    [...(icon.current?.querySelectorAll('[data-fall]') ?? [])]
      .slice(0, found - from)
      .flatMap((fall, i) => [
        play(fall, FALL, { duration: 1410, delay: i * 450, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }),
        play(part('album'), BUMP, { duration: 660, delay: i * 450 + 1110, easing: 'ease' }),
      ]),
  )
  return (
    <button aria-label="Stampbook" title="Stampbook" data-lands="stampbook" onClick={onOpen} {...pressOrHover(() => peelStamp(icon.current))} className={`${BUTTON} w-8 phone:w-[44px]`}>
      <StampbookIcon ref={icon} falls />
    </button>
  )
}

/** Coins earned flying in from under the bar, under the coin's ring. */
const FLY = [
  { transform: 'translate(-70px, 44px) scale(0.8)', opacity: 0 },
  { opacity: 1, offset: 0.18 },
  { transform: 'none', opacity: 1, offset: 0.88 },
  { transform: 'scale(0.3)', opacity: 0 },
]
/** The coin flipping as they land. */
const FLIP = [{ transform: 'rotateY(0) scale(1)' }, { transform: 'rotateY(180deg) scale(1.15)' }, { transform: 'rotateY(360deg) scale(1)' }]
/** The coin turning once on its edge, as the market's coins do. */
const SPIN = [{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }]
const spinCoin = (icon: Element | null, delay = 0) => play(icon?.querySelector('[data-coin]'), SPIN, { duration: 950, delay, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })

const MarketIcon = () => (
  <span data-coin className="relative flex">
    <Coin size={19} plain />
  </span>
)

function MarketButton({ points, open, onOpen }: { points: number; open: boolean; onOpen: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const part = (name: string) => button.current?.querySelector<HTMLElement>(`[data-${name}]`)
  useRise(points, open, (from) => {
    const animations = [...(button.current?.querySelectorAll('[data-flying-coin]') ?? [])].map((coin, i) => play(coin, FLY, { duration: 1090, delay: i * 120, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)' }))
    animations.push(play(part('coin'), FLIP, { duration: 640, delay: 1020, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }))
    // The total turning over.
    animations.push(...turnOver(part('was'), part('total'), from > 0 ? from.toLocaleString() : '', 1540))
    return animations
  })
  return (
    <button ref={button} aria-label={`Market, ${coins(points)}`} title="Market" onClick={onOpen} {...pressOrHover(() => spinCoin(button.current))} className={`${BUTTON} gap-1 px-1.5`}>
      {/* Round the coin, in points as it is, so they land on it at any text size (the review of 18 December). */}
      <span className="relative flex">
        {[0, 1, 2].map((i) => (
          <span key={i} data-flying-coin aria-hidden="true" className="pointer-events-none absolute top-[3.5px] left-[3.5px] size-[12px] rounded-full border-2 border-ink opacity-0" />
        ))}
        <MarketIcon />
      </span>
      {points > 0 && (
        <span className="relative flex overflow-hidden text-[12px] font-medium tabular-nums">
          <span data-was aria-hidden="true" className="absolute inset-0" />
          <span data-total>{points.toLocaleString()}</span>
        </span>
      )}
    </button>
  )
}

/** The four squares parting a little and springing back, each its own way. */
const PART = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
].map(([x, y]) => {
  const out = `translate(${1.3 * x}px, ${1.3 * y}px)`
  return [{ transform: 'none' }, { transform: out, offset: 0.26 }, { transform: out, offset: 0.61 }, { transform: `translate(${-0.3 * x}px, ${-0.3 * y}px)`, offset: 0.77 }, { transform: 'none' }]
})
/** Something inside wanting the writer: a square popping, and the dot dropping in. */
const POP = [{ transform: 'none' }, { transform: 'scale(1.35)' }, { transform: 'none' }]
const DROP = [{ transform: 'translateY(-10px) scale(0)', opacity: 0 }, { transform: 'scale(1.2)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }]

/**
 * The features button: four squares, a dot while a to-do is due or a submission's follow-up. Its list drops from it on
 * a wider screen and rises from the foot of a phone's, each row opening its own, and the last Settings → Features,
 * where what's here is chosen.
 */
function FeaturesButton({ open: libraryOpen, rows, due: todosDue, followUps, onOpenFeatures }: { open: boolean; rows: Row[]; due: number; followUps: number; onOpenFeatures: () => void }) {
  const due = todosDue + followUps
  const wants = [todosDue > 0 && `${todosDue} ${todosDue === 1 ? 'to-do' : 'to-dos'} due`, followUps > 0 && `${followUps} to follow up`].filter(Boolean)
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<DropAt | null>(null)
  const close = () => setAt(null)
  // Drawn over everything, it goes with the library (a note opened from a link or a widget; the review of 18 December).
  if (at && !libraryOpen) setAt(null)
  const part = (name: string) => button.current?.querySelector(`[data-${name}]`)
  useRise(due, libraryOpen, () => [
    play(part('square="2"'), POP, { duration: 720, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' }),
    play(part('dot'), DROP, { duration: 600, delay: 240, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)', fill: 'backwards' }),
  ])
  const parting = () => button.current?.querySelectorAll('[data-square]').forEach((square, i) => play(square, PART[i], { duration: 1860, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' }))
  const go = (then: () => void) => {
    close()
    then()
  }
  return (
    <>
      <button
        ref={button}
        data-lands="features"
        aria-label={['Features', ...wants].join(', ')}
        title="Features"
        aria-haspopup="dialog"
        aria-expanded={at !== null}
        onClick={() => setAt(under(button.current!))}
        {...pressOrHover(parting)}
        className={`${BUTTON} relative w-8 phone:w-[44px]`}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <rect data-square="1" x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect data-square="2" x="13.5" y="3.5" width="7" height="7" rx="2" style={turnAt('17px 7px')} />
          <rect data-square="3" x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect data-square="4" x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
        {due > 0 && <span data-dot aria-hidden="true" className="absolute top-1 right-1 size-[7px] rounded-full bg-accent phone:top-2 phone:right-2" />}
      </button>
      {at && (
        <DropList at={at} heading="Your features" width={296} onClose={close}>
          {rows.map((row, i) => (
            <FeatureRow key={row.name} row={row} i={i} onOpen={() => go(row.open)} />
          ))}
          <button onClick={() => go(onOpenFeatures)} style={{ '--i': rows.length } as CSSProperties} className="nib-tap mt-1 w-full cursor-pointer border-t border-line px-2.5 pt-2.5 pb-1.5 text-left text-[12px] text-muted hover:text-ink pointer-coarse:min-h-11 phone:text-[13px]">
            Choose what’s here in Settings → Features
          </button>
        </DropList>
      )}
    </>
  )
}

/**
 * A row of its list, its icon having its moment with the pointer over any of the row. A phone has no pointer, and a
 * finger's tap is gone with the list, so there each has it once as the list comes up, one after another.
 */
function FeatureRow({ row: { name, detail, icon, moment }, i, onOpen }: { row: Row; i: number; onOpen: () => void }) {
  const drawn = useRef<HTMLSpanElement>(null)
  // Its row up by then (index.css .nib-features).
  const comesUp = useRef(() => onPhone() && moment(drawn.current, 300 + i * 130))
  useEffect(() => void comesUp.current(), [])
  return (
    <button
      style={{ '--i': i } as CSSProperties}
      aria-label={detail ? `${name}, ${detail}` : name}
      onClick={onOpen}
      {...pressOrHover(() => moment(drawn.current))}
      className="nib-tap flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-item-hover pointer-coarse:min-h-11 phone:text-[15px]"
    >
      <span ref={drawn} className="flex w-5 justify-center text-muted">
        {icon}
      </span>
      <span className="flex-1 font-medium">{name}</span>
      {detail && <span className="text-[12px] text-muted tabular-nums phone:text-[13px]">{detail}</span>}
    </button>
  )
}

/** The Stampbook: an album, a perforated stamp on its cover; in the bar, new stamps to drop in, unseen till they do. */
function StampbookIcon({ ref, falls }: { ref?: Ref<SVGSVGElement>; falls?: boolean }) {
  return (
    <svg ref={ref} aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="overflow-visible">
      <g data-album style={turnAt('12px 12px')}>
        <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v16H6.5A1.5 1.5 0 0 0 5 20.5z" />
        <path d="M5 20.5A1.5 1.5 0 0 0 6.5 22H19v-3" />
        <rect data-stamp x="9.5" y="7" width="6" height="7" rx="0.6" strokeDasharray="1.4 1.2" style={turnAt('9.5px 14px')} />
      </g>
      {falls && [...Array(DROPS)].map((_, i) => <rect key={i} data-fall x="9.5" y="7" width="6" height="7" rx="0.6" opacity={0} className="fill-paper stroke-accent" style={turnAt('12.5px 10.5px')} />)}
    </svg>
  )
}
