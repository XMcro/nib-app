import { useId, type ReactNode, type SVGProps } from 'react'
import { THEMES } from '../lib/plusThemes'
import { NibMark } from './NibMark'

/**
 * Nib Plus's six tiles in Settings (components/Billing), each a small picture
 * of what it gives. One set: things that stand on the tile, in the theme's
 * own paper and ink, solid so they overlap as things do, with the badge's
 * glow (assets/plus-badge.png) on what Plus adds. Pictures only, so hidden
 * from screen readers.
 */

type Picture = SVGProps<SVGSVGElement>

/** On the glow, in any theme: the badge's graphite. */
const NIGHT = '#18181c'
/** A thing on the tile: the theme's paper, in a dark theme a shade up from it, as what's nearer is lighter there. */
const RIM = 'stroke-[color-mix(in_oklab,var(--color-paper)_72%,var(--color-ink))] dark:stroke-[color-mix(in_oklab,var(--color-paper)_60%,var(--color-ink))]'
const THING = `fill-paper dark:fill-[color-mix(in_oklab,var(--color-paper)_85%,var(--color-ink))] ${RIM}`
const EDGE = 1.3

/** `children`, given the glow to fill or stroke with. */
function Frame({ children, ...props }: Omit<Picture, 'children'> & { children: (glow: string) => ReactNode }) {
  // useId's characters aren't all safe in url(#…); letters and digits are.
  const id = `nib-plus-glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="0 0 140 74" fill="none" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={id} x1={0} y1={0} x2={1} y2={1}>
          <stop offset={0} stopColor="#65aefe" />
          <stop offset={0.5} stopColor="#8097fc" />
          <stop offset={1} stopColor="#987df8" />
        </linearGradient>
      </defs>
      {children(`url(#${id})`)}
    </svg>
  )
}

/** Lines of writing: `at`, each one's x, y and width. */
const Lines = ({ at, className = 'fill-ink/30' }: { at: [number, number, number][]; className?: string }) =>
  at.map(([x, y, width]) => <rect key={`${x} ${y}`} x={x} y={y} width={width} height={3} rx={1.5} className={className} />)

/** On every device: a Mac, an iPad and an iPhone, standing on one line (67 down), the same page on each, in step. */
export const Devices = (props: Picture) => (
  <Frame {...props}>
    {(glow) => (
      <>
        <g className={THING} strokeWidth={EDGE}>
          <rect x="20" y="10" width="78" height="51" rx="5" />
          <path d="M10 61h98l-2.6 4.5a3 3 0 0 1-2.6 1.5H15.2a3 3 0 0 1-2.6-1.5z" strokeLinejoin="round" />
        </g>
        <rect x="29" y="19" width="30" height="5" rx="2.5" fill={glow} />
        <Lines at={[[29, 30, 50], [29, 37, 44], [29, 44, 48]]} />
        <rect x="82" y="24" width="32" height="43" rx="5" className={THING} strokeWidth={EDGE} />
        <rect x="88" y="31" width="14" height="4" rx="2" fill={glow} />
        <Lines at={[[88, 40, 18], [88, 46, 15], [88, 52, 17]]} />
        <rect x="107" y="33" width="21" height="34" rx="5" className={THING} strokeWidth={EDGE} />
        <rect x="112" y="40" width="8" height="3.5" rx="1.75" fill={glow} />
        <Lines at={[[112, 47, 11], [112, 52.5, 9], [112, 58, 11]]} />
        <circle cx="119" cy="16" r="11" fill={glow} />
        <path d="M113.6 14.4a5.7 5.7 0 0 1 10.2-1.7M124.4 17.6a5.7 5.7 0 0 1-10.2 1.7M124.2 9.2v3.7h-3.7M113.8 22.8v-3.7h3.7" stroke={NIGHT} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      </>
    )}
  </Frame>
)

/** Your book: bound, its ribbon in, with its chapters' cards behind it, each with its status. */
export const Book = (props: Picture) => (
  <Frame {...props}>
    {(glow) => (
      <>
        {[
          { x: 18, turn: -10, status: '#e0a526' },
          { x: 82, turn: 10, status: '#3f9b62' },
        ].map(({ x, turn, status }) => (
          <g key={x} transform={`rotate(${turn} ${x + 20} 70)`}>
            <rect x={x} y="13" width="40" height="52" rx="5" className={THING} strokeWidth={EDGE} />
            <rect x={x + (turn < 0 ? 6 : 14)} y="21" width="20" height="6" rx="3" fill={status} />
            <Lines at={turn < 0 ? [[x + 6, 33, 20], [x + 6, 40, 16], [x + 6, 47, 19]] : [[x + 18, 33, 16], [x + 18, 40, 13], [x + 18, 47, 16]]} />
          </g>
        ))}
        {/* Its boards, the pages between them, and the front. */}
        <rect x="46" y="4" width="48" height="66" rx="5" fill={glow} />
        <path d="M50 59h44v7H50a3.5 3.5 0 0 1 0-7z" fill="#f2f2f7" />
        <path d="M80 58h7v14.5l-3.5-3-3.5 3z" fill="#e0a526" />
        <path d="M51 4h38a5 5 0 0 1 5 5v50H50a4 4 0 0 0-4 3.5V9a5 5 0 0 1 5-5z" fill={glow} />
        <path d="M54 4v55" stroke={NIGHT} strokeOpacity={0.25} strokeWidth={1.4} />
        <NibMark x="66.5" y="13" width="15" height="24.2" color={NIGHT} />
        <rect x="63" y="44" width="22" height="3.5" rx="1.75" fill={NIGHT} fillOpacity={0.75} />
      </>
    )}
  </Frame>
)

/** Sharing and publishing: a page on its way out, and what it goes out as. */
export const Share = (props: Picture) => (
  <Frame {...props}>
    {(glow) => (
      <>
        <path d="M19 5h34l15 15v44a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z" className={THING} strokeWidth={EDGE} />
        <path d="M53 5v10a5 5 0 0 0 5 5h10" className={RIM} strokeWidth={EDGE} />
        <rect x="22" y="15" width="24" height="5" rx="2.5" className="fill-ink/70" />
        <Lines at={[[22, 27, 36], [22, 34, 32], [22, 41, 35], [22, 48, 20]]} />
        {[
          ['Word', '#2f6db3'],
          ['PDF', '#bb4238'],
          ['HTML', '#2f7a52'],
        ].map(([format, color], i) => (
          <g key={format}>
            <rect x="82" y={7 + i * 21.5} width="44" height="17" rx="8.5" fill={color} />
            <text x="104" y={18.8 + i * 21.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">
              {format}
            </text>
          </g>
        ))}
        <circle cx="66" cy="57" r="12" fill={glow} />
        <path d="M66 63V51.5M61 56l5-5 5 5" stroke={NIGHT} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      </>
    )}
  </Frame>
)

/** Writing and revising: a page beside the one it was, what went and what came in marked. */
export const Revise = (props: Picture) => (
  <Frame {...props}>
    {(glow) => (
      <>
        <g className={THING} strokeWidth={EDGE}>
          <rect x="12" y="5" width="54" height="64" rx="5" />
          <rect x="74" y="5" width="54" height="64" rx="5" />
        </g>
        <Lines at={[[20, 14, 34], [20, 21, 38], [20, 28, 30], [20, 49, 32], [20, 56, 26], [86, 14, 32], [86, 21, 34], [86, 28, 26], [86, 49, 34], [86, 56, 22]]} />
        <rect x="18" y="35.5" width="34" height="9" rx="3" fill="#d2564b" fillOpacity={0.28} />
        <path d="M21.5 40h27" stroke="#d2564b" strokeWidth={2.4} strokeLinecap="round" />
        <rect x="88" y="35.5" width="34" height="9" rx="3" fill="#3fa56c" fillOpacity={0.28} />
        <path d="M91.5 40h27" stroke="#3fa56c" strokeWidth={2.4} strokeLinecap="round" />
        <circle cx="70" cy="40" r="12" fill={glow} />
        <path d="M64.5 37.2h10.2M72 34.3l2.9 2.9-2.9 2.9M75.5 43.2H65.3M68 40.3l-2.9 2.9 2.9 2.9" stroke={NIGHT} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </>
    )}
  </Frame>
)

/** Your writing days: as widgets, the day's goal most of the way there, the week, and a sound to write to. */
export const Days = (props: Picture) => (
  <Frame {...props}>
    {(glow) => (
      <>
        <g className={THING} strokeWidth={EDGE}>
          <rect x="12" y="5" width="64" height="64" rx="14" />
          <rect x="84" y="5" width="44" height="29.5" rx="9" />
          <rect x="84" y="39.5" width="44" height="29.5" rx="9" />
        </g>
        <circle cx="44" cy="37" r="21" className="stroke-ink/12" strokeWidth={7} />
        <circle cx="44" cy="37" r="21" pathLength={100} strokeDasharray="74 100" transform="rotate(-90 44 37)" stroke={glow} strokeWidth={7} strokeLinecap="round" />
        <NibMark x="37.5" y="26.5" width="13" height="21" className="text-ink" />
        {[8, 12, 6, 14, 10, 17, 11].map((height, i) => (
          <rect key={i} x={91 + i * 4.5} y={28.5 - height} width="3" height={height} rx="1.5" {...(i === 5 ? { fill: '#8097fc' } : { className: 'fill-ink/30' })} />
        ))}
        {[5, 9, 15, 8, 12, 17, 10, 6].map((height, i) => (
          <rect key={i} x={91 + i * 3.9} y={54.25 - height / 2} width="2.4" height={height} rx="1.2" fill="#8097fc" />
        ))}
      </>
    )}
  </Frame>
)

// Four of the Plus themes, light and dark, as the offer draws them (UpgradeDialog).
const LOOKS = ['Gruvbox Dark', 'Pastel Pink', 'Tide', 'Vellum'].map((label) => THEMES.find((theme) => theme.label === label)!)

/** Your look: the same page in four of its themes. */
export const Look = (props: Picture) => (
  <Frame {...props}>
    {() =>
      LOOKS.map(({ label, paper, ink, accent }, i) => (
        <g key={label} transform={`translate(${5.5 + i * 31} ${i % 2 ? 12 : 4})`}>
          <rect width="36" height="58" rx="7" fill={paper} className="stroke-ink/25" strokeWidth={1} />
          <text x="6" y="21" fontSize="14.5" fontWeight="700" fill={ink}>
            Aa
          </text>
          <rect x="6" y="29" width="14" height="4" rx="2" fill={accent} />
          <g fill={ink} fillOpacity={0.45}>
            <rect x="6" y="38" width="18" height="3" rx="1.5" />
            <rect x="6" y="45" width="13" height="3" rx="1.5" />
          </g>
        </g>
      ))
    }
  </Frame>
)
