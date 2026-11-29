import type { SVGProps } from 'react'
import { THEMES } from '../lib/plusThemes'

/**
 * Nib Plus's six tiles in Settings (components/Billing), each a small picture
 * of what it gives: drawn in the theme's own ink, with the badge's violet for
 * what Plus adds. Pictures only, so hidden from screen readers.
 */

const GLOW = '#8097fc'
type Picture = SVGProps<SVGSVGElement>

const Frame = ({ children, ...props }: Picture) => (
  <svg viewBox="0 0 140 74" fill="none" aria-hidden="true" {...props}>
    {children}
  </svg>
)

/** Lines of writing: `at`, each one's x, y and width. */
const Lines = ({ at, className = 'fill-ink/30' }: { at: [number, number, number][]; className?: string }) =>
  at.map(([x, y, width]) => <rect key={`${x} ${y}`} x={x} y={y} width={width} height={3} rx={1.5} className={className} />)

/** On every device: a Mac, an iPad and an iPhone, the same page on each, ticked. */
export const Devices = (props: Picture) => (
  <Frame {...props}>
    <g className="fill-ink/8 stroke-ink/30" strokeWidth={1.6}>
      <rect x="6" y="10" width="62" height="40" rx="4" />
      <rect x="76" y="16" width="32" height="44" rx="4" />
      <rect x="114" y="28" width="20" height="36" rx="4" />
    </g>
    <path d="M0 56h74" className="stroke-ink/30" strokeWidth={1.6} />
    <Lines at={[[14, 20, 36], [14, 27, 44], [14, 34, 30], [82, 24, 20], [82, 30, 16], [118, 36, 12], [118, 41, 9]]} />
    <circle cx="104" cy="14" r="10" fill={GLOW} />
    <path d="M100 14.5l3 3 5-6" stroke="#18181c" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Frame>
)

/** Your book: its chapters as cards, fanned, each with its status. */
export const Book = (props: Picture) => (
  <Frame {...props}>
    {[
      { x: 10, y: 9, turn: -9, status: '#e0a526', lines: 2 },
      { x: 82, y: 9, turn: 9, status: '#3f9b62', lines: 2 },
      { x: 44, y: 4, turn: 0, status: GLOW, lines: 3 },
    ].map(({ x, y, turn, status, lines }) => (
      <g key={x} transform={`rotate(${turn} ${x + 25} ${y + 60})`}>
        <rect x={x} y={y} width="50" height="58" rx="7" className="fill-paper stroke-ink/25" strokeWidth={1.2} />
        <Lines at={Array.from({ length: lines }, (_, i) => [x + 7, y + 9 + i * 7, i === 1 ? 26 : 36] as [number, number, number])} />
        <rect x={x + 7} y={y + 46} width="20" height="6" rx="3" fill={status} />
      </g>
    ))}
  </Frame>
)

/** Sharing and publishing: a draft for your blog, and the formats a page goes out in. */
export const Share = (props: Picture) => (
  <Frame {...props}>
    <rect x="8" y="6" width="84" height="62" rx="7" className="fill-ink/8 stroke-ink/30" strokeWidth={1.6} />
    <rect x="16" y="14" width="44" height="5" rx="2.5" className="fill-ink/70" />
    <Lines at={[[16, 25, 66], [16, 31, 58], [16, 37, 62]]} />
    <rect x="16" y="52" width="30" height="10" rx="5" fill={GLOW} />
    <text x="31" y="59.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="#18181c">
      Draft
    </text>
    {['Word', 'PDF', 'HTML'].map((format, i) => (
      <g key={format}>
        <rect x="100" y={8 + i * 21} width="34" height="16" rx="5" className="fill-ink/8 stroke-ink/30" strokeWidth={1.6} />
        <text x="117" y={19 + i * 21} textAnchor="middle" fontSize="8" fontWeight="650" className="fill-ink">
          {format}
        </text>
      </g>
    ))}
  </Frame>
)

/** Writing and revising: two documents side by side, and the versions behind them. */
export const Revise = (props: Picture) => (
  <Frame {...props}>
    <rect x="6" y="4" width="128" height="48" rx="6" className="fill-ink/8 stroke-ink/30" strokeWidth={1.6} />
    <path d="M70 4v48M14 64h112" className="stroke-ink/30" strokeWidth={1.6} />
    <Lines at={[[14, 12, 44], [14, 18, 50], [14, 24, 38], [14, 30, 46], [78, 12, 40], [78, 18, 48], [78, 24, 30]]} />
    <rect x="78" y="30" width="44" height="6" rx="2" fill={GLOW} opacity={0.4} />
    {[14, 40, 66, 92].map((x) => (
      <circle key={x} cx={x} cy="64" r="3.5" className="fill-paper stroke-ink/30" strokeWidth={1.6} />
    ))}
    <circle cx="122" cy="64" r="5" fill={GLOW} />
  </Frame>
)

/** Your writing days: a week of words, today's the most, and a sound to write to. */
export const Days = (props: Picture) => (
  <Frame {...props}>
    {[30, 44, 22, 52, 38, 58, 46].map((height, i) => (
      <rect key={i} x={8 + i * 13} y={62 - height} width="8" height={height} rx="3" {...(i === 5 ? { fill: GLOW } : { className: 'fill-ink/25' })} />
    ))}
    <path d="M4 66h96" className="stroke-ink/30" strokeWidth={1.6} />
    {[6, 12, 20, 10, 16, 24, 12, 7].map((height, i) => (
      <rect key={i} x={106 + i * 4} y={38 - height / 2} width="2.2" height={height} rx="1.1" fill={GLOW} />
    ))}
  </Frame>
)

// Six of the Plus themes, light and dark, as the offer draws them (UpgradeDialog).
const SWATCHES = ['Gruvbox Dark', 'Pastel Pink', 'Alien Pink', 'Vellum', 'Ember', 'Tide'].map((label) => THEMES.find((theme) => theme.label === label)!)

/** Your look: the same letters in six of its themes. */
export const Look = (props: Picture) => (
  <Frame {...props}>
    {SWATCHES.map(({ label, paper, ink, accent }, i) => {
      const x = 8 + (i % 3) * 43
      const y = 6 + Math.floor(i / 3) * 33
      return (
        <g key={label}>
          <rect x={x} y={y} width="38" height="28" rx="7" fill={paper} className="stroke-ink/15" strokeWidth={1} />
          <text x={x + 12} y={y + 18.5} textAnchor="middle" fontSize="11.5" fontWeight="650" fill={ink}>
            Aa
          </text>
          <rect x={x + 23} y={y + 13} width="8" height="3" rx="1.5" fill={accent} />
        </g>
      )
    })}
  </Frame>
)
