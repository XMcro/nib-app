import { useId, type CSSProperties, type ReactNode } from 'react'
import { useLook } from '../lib/look'

/** Settings' nine places (components/Settings), each a tile on its home and a page of its own. */
export type Place = 'look' | 'writing' | 'features' | 'goals' | 'plus' | 'backup' | 'data' | 'privacy' | 'help'

const PATHS: Record<Place, ReactNode> = {
  look: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none" />
    </>
  ),
  writing: (
    <>
      <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  features: (
    <>
      <rect x="3.5" y="7" width="17" height="10" rx="5" />
      <circle cx="15.5" cy="12" r="2.5" fill="currentColor" stroke="none" />
    </>
  ),
  goals: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r=".8" fill="currentColor" />
    </>
  ),
  plus: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  backup: (
    <>
      <path d="M19.5 10A7.7 7.7 0 0 0 6 7.2L4.5 8.7" />
      <path d="M4.5 4.7v4h4" />
      <path d="M4.5 14A7.7 7.7 0 0 0 18 16.8l1.5-1.5" />
      <path d="M19.5 19.3v-4h-4" />
    </>
  ),
  data: (
    <>
      <path d="M4 14v3.5A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V14" />
      <path d="M12 4v11M8 11l4 4 4-4" />
    </>
  ),
  privacy: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M9.6 9.6a2.4 2.4 0 1 1 3.4 2.2c-.6.3-1 .8-1 1.5v.4" />
      <circle cx="12" cy="16.6" r=".7" fill="currentColor" />
    </>
  ),
}

export function PlaceIcon({ place, className = 'size-5' }: { place: Place; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      {PATHS[place]}
    </svg>
  )
}

const Lock = () => (
  <svg role="img" aria-label="Nib Plus" width="10" height="12" viewBox="0 0 10 12" fill="none" className="ml-1.5 inline-block align-[-1px] text-muted">
    <path d="M2.3 5.3V3.6a2.7 2.7 0 0 1 5.4 0v1.7" stroke="currentColor" strokeWidth="1.2" />
    <rect x=".6" y="5.3" width="8.8" height="6.1" rx="1.6" stroke="currentColor" strokeWidth="1.2" />
  </svg>
)

/** A place's own heading: what it's called, and in a line what it's for. */
export function PlaceIntro({ children }: { children: ReactNode }) {
  return <p className="mt-0.5 max-w-[56ch] text-[13.5px] leading-[1.5] text-muted">{children}</p>
}

/** Rows that belong together, in a card, with a title over it and a word under it. */
export function Group({ title, foot, children }: { title?: string; foot?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6 first:mt-4">
      {title && <h3 className="mb-2 ml-1 text-[13px] font-semibold text-muted">{title}</h3>}
      <div className="overflow-hidden rounded-xl border border-line bg-paper [&>*+*]:border-t [&>*+*]:border-line">{children}</div>
      {foot && <p className="mx-1 mt-2 max-w-[62ch] text-[12.5px] leading-[1.55] text-muted">{foot}</p>}
    </section>
  )
}

const ROW = 'flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-[14.5px]'

export function Words({ label, sub, locked, subId }: { label: ReactNode; sub?: ReactNode; locked?: boolean; subId?: string }) {
  // The lock goes with the name's last word, and to the next line with it: beside the whole name in a row of their own,
  // it stood apart from a name of two lines; and after it with only a word joiner between, the app's web view still gave
  // it a line to itself (the check of 2026-12-11, at iOS's largest text).
  const last = typeof label === 'string' ? label.lastIndexOf(' ') + 1 : 0
  return (
    <span className="min-w-0 flex-1 leading-[1.35] wrap-anywhere">
      <span className="block">
        {locked && typeof label === 'string' ? (
          <>
            {label.slice(0, last)}
            <span className="whitespace-nowrap">
              {label.slice(last)}
              <Lock />
            </span>
          </>
        ) : (
          <>
            {label}
            {locked && <Lock />}
          </>
        )}
      </span>
      {sub && (
        <span id={subId} className="mt-0.5 block text-[12.5px] leading-[1.45] text-muted">
          {sub}
        </span>
      )}
    </span>
  )
}

/** A row that leads to a page of its own, or to Nib Plus where it's locked. */
export function LinkRow({ label, sub, value, locked, onClick }: { label: string; sub?: ReactNode; value?: ReactNode; locked?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`nib-tap cursor-pointer hover:bg-item-hover ${ROW}`}>
      <Words label={label} sub={sub} locked={locked} />
      {value !== undefined && <span className="max-w-[45%] truncate text-[13.5px] text-muted">{locked ? 'Plus' : value}</span>}
      <span aria-hidden className="text-[18px] leading-none text-faint">
        ›
      </span>
    </button>
  )
}

/**
 * What came of a row's work, under it, as it's said: there from the first, so a screen reader hears it change. Given
 * a `status`, a row has it (the audit of 2026-12-12, U7).
 */
export function Status({ text }: { text: string }) {
  return (
    <p role="status" className={text ? 'px-4 pb-2.5 text-[13px] leading-[1.45] text-ink' : ''}>
      {text}
    </p>
  )
}

/** A row that does something at once. */
export function ActionRow({ label, sub, disabled, status, onClick }: { label: string; sub?: ReactNode; disabled?: boolean; status?: string; onClick: () => void }) {
  const row = (
    <button onClick={onClick} disabled={disabled} className={`nib-tap cursor-pointer hover:bg-item-hover disabled:cursor-default disabled:hover:bg-transparent ${ROW}`}>
      <Words label={<span className={disabled ? 'text-faint' : 'font-medium text-accent'}>{label}</span>} sub={sub} />
    </button>
  )
  return status === undefined ? (
    row
  ) : (
    <div>
      {row}
      <Status text={status} />
    </div>
  )
}

/** A row that picks a file, its input hidden in it: tapping anywhere on the row opens the picker. */
export function FileRow({ label, sub, accept, multiple, disabled, status, onFiles }: { label: string; sub?: ReactNode; accept: string; multiple?: boolean; disabled?: boolean; status?: string; onFiles: (files: File[]) => void }) {
  const row = (
    <label className={`${disabled ? 'cursor-default' : 'cursor-pointer hover:bg-item-hover focus-within:bg-item-hover'} ${ROW}`}>
      <Words label={<span className={disabled ? 'text-faint' : 'font-medium text-accent'}>{label}</span>} sub={sub} />
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
  return status === undefined ? (
    row
  ) : (
    <div>
      {row}
      <Status text={status} />
    </div>
  )
}

/** An on and off. Off, its edge is ringed in the muted colour: the track's own fill is under 3:1 on the paper (the audit of 2026-11-29). */
export function Switch({ on, label, disabled, describedBy, onClick }: { on: boolean; label: string; disabled?: boolean; describedBy?: string; onClick: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={onClick}
      className={`nib-tap relative h-[26px] w-[44px] shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-default disabled:opacity-40 ${on ? 'bg-accent' : 'bg-faint inset-ring inset-ring-muted'}`}
    >
      <span aria-hidden className={`absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform ${on ? 'translate-x-[18px]' : ''}`} />
    </button>
  )
}

export function SwitchRow({ label, sub, on, disabled, onChange, children }: { label: string; sub?: ReactNode; on: boolean; disabled?: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  // Its line read with it: VoiceOver said "Lock Nib, switch, dimmed", and not why (the audit of 2026-12-12).
  const said = useId()
  return (
    <div className="px-4 py-2.5">
      <div className="flex min-h-7 items-center gap-3 text-[14.5px]">
        <Words label={label} sub={sub} subId={said} />
        <Switch on={on} label={label} disabled={disabled} describedBy={sub ? said : undefined} onClick={() => onChange(!on)} />
      </div>
      {children}
    </div>
  )
}

const FONT = { mono: 'var(--font-mono)', sans: 'var(--font-sans)', serif: 'var(--nib-serif)' } as const
const TEXT_PX = { small: 13, standard: 14.5, large: 16, larger: 17.5 } as const
const LINE = { tight: 1.45, standard: 1.65, airy: 1.9 } as const
const MEASURE = { narrow: '78%', standard: '90%', wide: '100%' } as const
const WORDS = ['The kettle had boiled twice before she sat down. Outside, the street went on without her.', 'She wrote the first line, crossed it out, and wrote it again, a little smaller']

/**
 * A page as the look (lib/look) would set it: in the theme and style in use,
 * and in the pages' font, size, line spacing, width, paragraphs and edges, so
 * a choice in Look or Writing shows at once. Only to look at.
 */
export function PagePreview({ compact = false }: { compact?: boolean }) {
  const look = useLook()
  const lh = LINE[look.spacing]
  const after: CSSProperties = look.paragraphs === 'indented' ? { textIndent: '1.4em' } : { marginTop: look.paragraphs === 'spaced' ? '0.6em' : `${lh}em` }
  return (
    <div
      aria-hidden
      className="w-full rounded-xl border border-line bg-paper px-5 py-4 text-ink"
      style={{ fontFamily: FONT[look.pagesFont], fontSize: TEXT_PX[look.size] - (compact ? 1.5 : 0), lineHeight: lh, textAlign: look.align === 'justified' ? 'justify' : 'left' }}
    >
      <div className="mx-auto transition-[max-width]" style={{ maxWidth: MEASURE[look.width] }}>
        <p className="mb-2 text-[1.3em] leading-tight font-[600] tracking-[-0.01em]">Chapter one</p>
        {WORDS.map((text, n) => (
          // Compact, on Settings' home, the second is for a grid wide enough to give Look's tile two rows.
          <p key={n} className={compact && n ? 'hidden @2xl:block' : undefined} style={n ? after : undefined}>
            {text}
            {(n === WORDS.length - 1 || compact) && <span className={`ml-px inline-block h-[1em] w-[1.5px] translate-y-[0.15em] bg-accent ${compact && !n ? '@2xl:hidden' : ''}`} />}
          </p>
        ))}
      </div>
      {look.wordCount && <span className={`mt-2 text-right font-sans text-[12px] text-muted ${compact ? 'hidden @2xl:block' : 'block'}`}>1,204 words</span>}
    </div>
  )
}

/** How far today's words are toward the day's goal, as a ring. */
export function Ring({ part }: { part: number }) {
  const done = Math.max(0, Math.min(1, part))
  return (
    <span aria-hidden className="relative grid size-14 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--color-accent) ${done}turn, var(--color-item-active) 0)` }}>
      <span className="absolute inset-[6px] rounded-full bg-paper" />
      <b className="relative text-[12px] font-semibold tabular-nums">{Math.round(done * 100)}%</b>
    </span>
  )
}
