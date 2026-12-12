import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Placed } from '../db/db'
import { birthdayStamp, TWELFTH_OF_JUNE } from '../lib/birthday'
import { dayMonth, longDay, shortDay } from '../lib/time'
import { HOLIDAYS, holidaysFound, KEEPSAKE_DAYS, nextOf, onDay, type Holiday } from '../lib/holidays'
import { deliveredStamp, inkwellStamp, KEEPSAKES, keepsOf, keptOf, rarityStamp, yearStamp, type Keeps } from '../lib/keepsakes'
import { copiesOf, gotOf } from '../lib/market'
import type { StampMarket } from '../lib/marketActions'
import { MAX_PLACED, samePlaced } from '../lib/placed'
import { motion } from '../lib/motion'
import { openedLate } from '../lib/collection'
import { bookStamp, doorDay, doorUnopened, firstStepsStamp, stampFor, type Stamp } from '../lib/rewards'
import { DOORS } from '../lib/stampWords'
import { BOOK, foundIn, LUCKY, RARITIES, RARITY_INKS, RARITY_NAMES, SERIES, type Entry, type Rarity, type Series } from '../lib/stampbook'
import { matches, numberSearched } from '../lib/stampSearch'
import { pagesOpen, TALE_OPENS, TALES } from '../lib/tales'
import { DoorSheet } from './ChristmasCalendar'
import { Coin } from './Coin'
import { Market } from './Market'
import { StampArt } from './StampArt'
import { Blank, StampPage, type Chosen } from './StampPage'
import { Sheet } from './Sheet'
import { StampSheet } from './StampSheet'

/** How each rarity is found, as its pages say: a pack's odds (lib/stampbook LUCKY). */
const HOW: Record<Rarity, string> = {
  common: `${LUCKY.common}% of stamps drawn`,
  rare: `${LUCKY.rare}% of stamps drawn`,
  unique: `${LUCKY.unique}% of stamps drawn`,
  legendary: `${LUCKY.legendary}% of stamps drawn`,
  mythic: `${LUCKY.mythic}% of stamps drawn`,
}

/** On the keepsakes' page: first steps' stamp, Nib's birthday's, a year with Nib's, a rarity completed's, a keepsake day's, or a Christmas calendar door's. */
type Keepsake = { keepsake: 'first steps' | 'birthday' | 'inkwell' | 'delivered' | 'year' | 'rarity' } | { keepsakeDay: Holiday } | { door: number }

/** The writing the Stampbook was opened over, to put stamps on (lib/placed): what to call it, and its stamps. */
export type Onto = { label: string; stamps: Placed[]; set: (stamps: Placed[]) => void }

/** The binder's tabs, under its count: each rarity's stamps, each series', the holidays', the keepsakes', and the series' tales. */
const TABS = ['Rarity', 'Series', 'Holidays', 'Keepsakes', 'Tales'] as const
type Tab = (typeof TABS)[number]

/** A rarity's stamps, or a series', in sleeves. */
type Shelf = { rarity: Rarity } | { series: Series }
/** Which of a shelf's stamps show: all of them, the ones found, or the ones still to find. */
type Show = 'all' | 'found' | 'missing'
/** What the binder shows: its first page, a shelf turned to (at a page, showing some), or a series' tale, opened from its shelf or from the tales. */
type View = { kind: 'home' } | { kind: 'shelf'; shelf: Shelf; page: number; show: Show } | { kind: 'tale'; series: Series; from: View }

/** Sleeves to a binder page, of any rarity: five rows of four on a phone. */
const PER_PAGE = 20
/** A stamp's width in its sleeve. */
const ART = 50

const shelfName = (shelf: Shelf) => ('rarity' in shelf ? RARITY_NAMES[shelf.rarity] : shelf.series)
const onShelf = (shelf: Shelf) => BOOK.filter((entry) => ('rarity' in shelf ? entry.rarity === shelf.rarity : entry.series === shelf.series))

/** How many of a series' stamps are found. */
const foundOf = (series: Series, found: Map<number, string[]>) => BOOK.filter((entry) => entry.series === series && found.has(entry.no)).length

/** A shelf's stamps showing, as `show` has it. */
function showing(shelf: Shelf, show: Show, found: Map<number, string[]>) {
  const all = onShelf(shelf)
  return show === 'all' ? all : all.filter((entry) => found.has(entry.no) === (show === 'found'))
}

/** What a view is called, as its section is labelled: a shelf's name, with its page where it has more than one. */
function nameOf(view: View, tab: Tab, found: Map<number, string[]>) {
  if (view.kind === 'home') return tab
  if (view.kind === 'tale') return TALES[view.series].title
  const pages = Math.ceil(showing(view.shelf, view.show, found).length / PER_PAGE)
  return pages > 1 ? `${shelfName(view.shelf)}, page ${view.page + 1} of ${pages}` : shelfName(view.shelf)
}

/** How a view comes in: further in from the right, back out from the left, or a page turned either way. */
type Move = 'in' | 'back' | 'next' | 'prev'

/**
 * The stampbook (lib/stampbook) as a collector's binder: every stamp, found
 * or not, the 17 holidays' (lib/holidays), the keepsakes, and a tale for each
 * series (lib/tales). It opens on how many are found, a ring filling to it,
 * and under that a tab for each part: the rarities and the series as rows,
 * each with a fan of its rarest found and a bar filling to how many; the
 * holidays and keepsakes in sleeves; the tales. A row opens its shelf of clear
 * sleeves, a page at a time (a swipe, the arrow keys, or the arrows at its
 * foot), all of them, the ones found or the ones still to find. A stamp found
 * slips into its sleeve and, from rare up, catches the light now and then;
 * one still to find leaves it empty, with its number, or a holiday its next
 * date. Tapped, either opens to its own page, where one found can be put on
 * the writing it was opened over (`onto`), or taken off it. The coins open
 * the market. With Motion off it all simply appears.
 */
export function Stampbook({
  stamps,
  market,
  firstSteps,
  written,
  birthday,
  inkwell = null,
  delivered = null,
  onto,
  onClose,
}: {
  stamps: string[]
  /** The market's (lib/market), and what's done there: selling repeats, buying a pack, or today's stamp again. */
  market: StampMarket
  /** The day first steps were all done (lib/firsts). */
  firstSteps: string | null
  /** The day of the oldest document (components/useRewardSheets), for a year with Nib. */
  written: string | null
  /** The birthday Nib's birthday stamp was kept on (lib/birthday). */
  birthday: string | null
  /** The day Inkwell first told its story (lib/buddy). */
  inkwell?: string | null
  /** The day Nell's sentence was finished, at the end of Inkwell's story (lib/buddy). */
  delivered?: string | null
  onto: Onto | null
  onClose: () => void
}) {
  const { received, trades, today, points, sell: onSell } = market
  const [late] = useState(openedLate)
  // From packs and the market both. Each reads every trade there's been, so once a change of them, not at every key typed in the search.
  const found = useMemo(() => foundIn(gotOf(received, trades)), [received, trades])
  const copies = useMemo(() => copiesOf(received, trades), [received, trades])
  const holidays = holidaysFound(stamps)
  const [trading, setTrading] = useState(false)
  const marketButton = useRef<HTMLButtonElement>(null)
  const keeps = keepsOf({ stamps, found, firstSteps, birthday, inkwell, delivered, written, today })
  const [chosen, setChosen] = useState<Chosen | Keepsake | null>(null)
  const [scale] = useState(motion)
  const [tab, setTab] = useState<Tab>('Rarity')
  // What's searched for, still there coming back from a stamp's page or a shelf.
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>({ kind: 'home' })
  const [move, setMove] = useState<Move | null>(null)
  // Each view a section of its own, so it comes in as it's turned to; a page turned, its sleeves.
  const [turns, setTurns] = useState(0)

  // Going in, the focus to the way back; coming back, to what was opened, or the arrow keys and Escape would reach nothing.
  const body = useRef<HTMLDivElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<string | null>(null)
  useEffect(() => {
    if (turns === 0) return
    if (returnTo.current === null) backButton.current?.focus({ preventScroll: true })
    else {
      body.current?.querySelector<HTMLElement>(`[data-opens="${CSS.escape(returnTo.current)}"]`)?.focus()
      returnTo.current = null
    }
  }, [turns])
  function go(next: View) {
    setMove(scale ? 'in' : null)
    setTurns((n) => n + 1)
    setView(next)
  }
  function back() {
    if (view.kind === 'home') return
    returnTo.current = view.kind === 'tale' ? `tale:${view.series}` : shelfName(view.shelf)
    setMove(scale ? 'back' : null)
    setTurns((n) => n + 1)
    setView(view.kind === 'tale' ? view.from : { kind: 'home' })
  }
  function flip(next: number) {
    if (view.kind !== 'shelf') return
    const pages = Math.ceil(showing(view.shelf, view.show, found).length / PER_PAGE)
    if (next < 0 || next >= pages || next === view.page) return
    setMove(scale ? (next > view.page ? 'next' : 'prev') : null)
    setView({ ...view, page: next })
  }

  // A stamp's page hands focus back to the stamp (the rest is Sheet's).
  const opener = useRef<HTMLElement | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  function choose(next: Chosen | Keepsake, button: HTMLElement) {
    opener.current = button
    setChosen(next)
  }

  const backTo = view.kind === 'tale' && view.from.kind === 'shelf' ? shelfName(view.from.shelf) : 'Stampbook'
  return (
    <>
      <Sheet
        label="Stampbook"
        onClose={onClose}
        top="pt-[8vh]"
        focus={closeButton}
        focusOnTouch
        className="nib-pop flex h-fit w-[min(420px,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-paper"
      >
        {/* Escape goes back a step before it closes the book; the arrow keys turn a shelf's pages. */}
        <div
          className="flex min-h-0 flex-col"
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === 'Escape' && view.kind !== 'home') {
              event.stopPropagation()
              back()
            } else if (view.kind === 'shelf' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft') && !(event.target instanceof HTMLInputElement)) {
              flip(view.page + (event.key === 'ArrowRight' ? 1 : -1))
            }
          }}
        >
          <div className="flex flex-wrap items-center gap-3 border-b border-line py-3 pr-4 pl-4">
            {view.kind === 'home' ? (
              <h2 className="flex-1 text-[17px] font-semibold tracking-[-0.01em]">Stampbook</h2>
            ) : (
              <div className="min-w-0 flex-1">
                <button ref={backButton} aria-label={`Back to ${backTo}`} onClick={back} className="nib-tap -ml-1 flex max-w-full cursor-pointer items-center gap-1 rounded-md px-1 text-[14px] font-medium text-accent">
                  <span aria-hidden className="text-[18px] leading-none">‹</span>
                  <span className="truncate">{backTo}</span>
                </button>
              </div>
            )}
            <button
              ref={marketButton}
              aria-label={`Market, ${points.toLocaleString()} coins`}
              onClick={() => setTrading(true)}
              className="nib-tap flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12.5px] font-semibold tabular-nums hover:bg-item-hover"
            >
              <Coin size={15} />
              {points.toLocaleString()}
            </button>
            <button ref={closeButton} onClick={onClose} className="nib-tap cursor-pointer text-[12.5px] text-muted hover:text-ink">
              Close
            </button>
          </div>
          <div ref={body} className="relative h-[min(760px,74dvh)] overflow-hidden">
            <section
              key={turns}
              aria-label={view.kind === 'home' && query.trim() ? 'Search' : nameOf(view, tab, found)}
              className={`absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain px-4 pt-4 pb-5 ${move === 'in' ? 'nib-binder-in' : move === 'back' ? 'nib-binder-back' : ''}`}
            >
              {view.kind === 'home' ? (
                <Home
                  tab={tab}
                  onTab={setTab}
                  query={query}
                  onQuery={setQuery}
                  found={found}
                  copies={copies}
                  holidays={holidays}
                  keeps={keeps}
                  today={today}
                  onShelf={(shelf) => go({ kind: 'shelf', shelf, page: 0, show: 'all' })}
                  onTale={(series) => go({ kind: 'tale', series, from: view })}
                  onChoose={choose}
                />
              ) : view.kind === 'tale' ? (
                <Tale series={view.series} found={found} />
              ) : (
                <ShelfView
                  view={view}
                  move={move === 'next' || move === 'prev' ? move : null}
                  found={found}
                  copies={copies}
                  onShow={(show) => {
                    setMove(null)
                    setView({ ...view, show, page: 0 })
                  }}
                  onFlip={flip}
                  onTale={(series) => go({ kind: 'tale', series, from: view })}
                  onChoose={choose}
                />
              )}
            </section>
          </div>
        </div>
      </Sheet>
      {trading && (
        <Market
          market={market}
          onClose={() => {
            setTrading(false)
            marketButton.current?.focus()
          }}
        />
      )}
      {chosen && ('door' in chosen || 'keepsake' in chosen || 'keepsakeDay' in chosen) && (
        <KeepsakePage
          chosen={chosen}
          keeps={keeps}
          late={late}
          today={today}
          onBack={() => {
            setChosen(null)
            opener.current?.focus()
          }}
        />
      )}
      {chosen && ('entry' in chosen || 'holiday' in chosen) && (
        <StampPage
          chosen={chosen}
          days={'entry' in chosen ? found.get(chosen.entry.no) : holidays.get(chosen.holiday.name)}
          today={today}
          copies={'entry' in chosen ? (copies.get(chosen.entry.no) ?? 0) : undefined}
          onSell={'entry' in chosen ? () => onSell([chosen.entry.no]) : undefined}
          onBack={() => {
            setChosen(null)
            opener.current?.focus()
          }}
        >
          {(days) => onto && <PutOn placed={'entry' in chosen ? { day: days[0], no: chosen.entry.no } : { day: days[0] }} onto={onto} />}
        </StampPage>
      )}
    </>
  )
}

/**
 * The binder's first page: a search, then how many of the book's stamps are
 * found, a ring filling to it, and the holidays', keepsakes' and tales'
 * counts beside; then the tabs, and the tab's rows or sleeves. While
 * something's searched, what it finds, in place of all but the search.
 */
function Home({
  tab,
  onTab,
  query,
  onQuery,
  found,
  copies,
  holidays,
  keeps,
  today,
  onShelf,
  onTale,
  onChoose,
}: {
  tab: Tab
  onTab: (tab: Tab) => void
  query: string
  onQuery: (query: string) => void
  found: Map<number, string[]>
  copies: Map<number, number>
  holidays: Map<string, string[]>
  keeps: Keeps
  today: string
  onShelf: (shelf: Shelf) => void
  onTale: (series: Series) => void
  onChoose: (chosen: Chosen | Keepsake, button: HTMLElement) => void
}) {
  const pages = SERIES.reduce((open, series) => open + pagesOpen(foundOf(series, found)), 0)
  const tabs = useRef<HTMLDivElement>(null)
  const search = (
    <label className="relative block">
      <svg aria-hidden viewBox="0 0 16 16" width={15} height={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
        <circle cx={7} cy={7} r={4.75} fill="none" stroke="currentColor" strokeWidth={1.6} />
        <path d="M10.5 10.5 L14 14" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
      </svg>
      <input
        type="search"
        aria-label="Search the Stampbook"
        placeholder="Search by name or number"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        // Escape empties the search before it closes the book.
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !query) return
          event.stopPropagation()
          onQuery('')
        }}
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="h-9 w-full rounded-xl border border-line bg-item-active pr-3 pl-9 text-[14px] text-ink outline-none placeholder:text-muted focus:border-accent pointer-coarse:h-11 pointer-coarse:text-[16px]"
      />
    </label>
  )
  if (query.trim()) {
    return (
      <>
        {search}
        <Results query={query} found={found} copies={copies} holidays={holidays} keeps={keeps} today={today} onShelf={onShelf} onChoose={onChoose} />
      </>
    )
  }
  return (
    <>
      {search}
      <div className="mt-3 flex items-center gap-4 rounded-2xl border border-line px-4 py-3.5">
        <Ring have={found.size} of={BOOK.length} />
        <div className="min-w-0">
          <p className="text-[13px] text-muted">
            <span className="text-[28px] leading-none font-bold tracking-[-0.02em] text-ink tabular-nums">{found.size}</span> of {BOOK.length} found
          </p>
          <p className="mt-1.5 text-[12px] leading-[1.45] text-muted">
            {holidays.size} of {HOLIDAYS.length} holidays
            <br />
            {keptOf(keeps)} of {KEEPSAKES} keepsakes
            <br />
            {pages} of {SERIES.length * TALE_OPENS.length} pages of the tales
          </p>
        </div>
      </div>
      {/* Wider than a phone's 320 points, the tabs scroll. Room above and below them in it for a finger's 44 points, the row where it was (the audit of 2026-11-29). */}
      <div
        ref={tabs}
        role="tablist"
        aria-label="Parts of the book"
        className="nib-tabs -mx-4 mt-2.5 mb-1.5 flex gap-1.5 overflow-x-auto px-4 py-1.5"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
          event.stopPropagation()
          const next = TABS[(TABS.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
          onTab(next)
          tabs.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus()
        }}
      >
        {TABS.map((name) => (
          <button
            key={name}
            role="tab"
            data-tab={name}
            aria-selected={tab === name}
            tabIndex={tab === name ? 0 : -1}
            onClick={() => onTab(name)}
            className="nib-tap min-w-fit flex-1 cursor-pointer rounded-full px-2.5 py-1.5 text-[12px] font-medium text-muted hover:text-ink aria-selected:bg-ink aria-selected:text-paper"
          >
            {name}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab}>
        {tab === 'Rarity' ? (
          <ol className="space-y-2">
            {RARITIES.map((rarity) => {
              const all = BOOK.filter((entry) => entry.rarity === rarity)
              return (
                <li key={rarity}>
                  <Row name={RARITY_NAMES[rarity]} entries={all} found={found} rarity={rarity} how={HOW[rarity]} onClick={() => onShelf({ rarity })} />
                </li>
              )
            })}
          </ol>
        ) : tab === 'Series' ? (
          <ol className="space-y-2">
            {SERIES.map((series) => (
              <li key={series}>
                <Row
                  name={series}
                  entries={BOOK.filter((entry) => entry.series === series)}
                  found={found}
                  how={`${TALES[series].title}, ${pagesOpen(foundOf(series, found))} of ${TALE_OPENS.length} pages`}
                  onClick={() => onShelf({ series })}
                />
              </li>
            ))}
          </ol>
        ) : tab === 'Holidays' ? (
          <>
            <p className="mb-2.5 text-[12px] text-muted">
              {holidays.size} of {HOLIDAYS.length} found. Each is in the day’s pack, on its day.
            </p>
            <Sleeves>
              {HOLIDAYS.map((holiday, i) => {
                const days = holidays.get(holiday.name)
                return (
                  <Sleeve
                    key={holiday.name}
                    label={days ? holiday.name : `${holiday.name}, still to find`}
                    stamp={days && stampFor(days[0])}
                    empty={shortDay(nextOf(holiday, today))}
                    order={i}
                    onClick={(button) => onChoose({ holiday }, button)}
                  />
                )
              })}
            </Sleeves>
          </>
        ) : tab === 'Keepsakes' ? (
          <Keepsakes keeps={keeps} today={today} onChoose={onChoose} />
        ) : (
          <ol className="space-y-2">
            {SERIES.map((series) => {
              const open = pagesOpen(foundOf(series, found))
              return (
                <li key={series}>
                  <button
                    data-opens={`tale:${series}`}
                    aria-label={`${TALES[series].title}, ${open} of ${TALE_OPENS.length} pages open`}
                    onClick={() => onTale(series)}
                    className="nib-tap flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left hover:bg-item-hover"
                  >
                    <span aria-hidden className="flex h-[46px] w-[38px] shrink-0 flex-col items-center justify-center rounded-[3px] border border-line bg-item-active font-[family-name:var(--nib-serif)] text-[13px] leading-tight">
                      {open}
                      <span className="text-[9.5px] text-muted">of {TALE_OPENS.length}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-[family-name:var(--nib-serif)] text-[15px]">{TALES[series].title}</span>
                      <span className="block text-[11.5px] text-muted">{series}</span>
                    </span>
                    <span aria-hidden className="text-[20px] text-faint">
                      ›
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      <p className="mt-5 text-center text-[11px] text-muted">Kept on this device, and through iCloud on your others.</p>
    </>
  )
}

/** How many of the book's stamps are found, as a ring filling round to it. */
function Ring({ have, of }: { have: number; of: number }) {
  return (
    <svg aria-hidden viewBox="0 0 80 80" width={72} height={72} className="shrink-0">
      <circle cx={40} cy={40} r={33} fill="none" stroke="var(--color-item-active)" strokeWidth={9} />
      {have > 0 && (
        <circle
          className="nib-ring"
          cx={40}
          cy={40}
          r={33}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={9}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${Math.max(0.5, (have / of) * 100)} 100`}
          transform="rotate(-90 40 40)"
        />
      )}
    </svg>
  )
}

/**
 * A rarity's row, or a series': a fan of its rarest found (or empty places for
 * them), its name, how many are found and a bar filling to it, and how they're
 * found; it opens the shelf.
 */
function Row({ name, entries, found, rarity, how, onClick }: { name: string; entries: Entry[]; found: Map<number, string[]>; rarity?: Rarity; how: string; onClick: () => void }) {
  const have = entries.filter((entry) => found.has(entry.no))
  const fan = [...have]
    .sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || a.no - b.no)
    .slice(0, 3)
    .map((entry) => bookStamp(entry.no, found.get(entry.no)![0]))
  return (
    <button
      data-opens={name}
      aria-label={`${name}, ${have.length} of ${entries.length} found, ${how}`}
      onClick={onClick}
      className="nib-tap flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left hover:bg-item-hover"
    >
      <Fan stamps={fan} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="truncate text-[14.5px] font-semibold">{name}</span>
          <span className="shrink-0 text-[12px] text-muted tabular-nums">
            {have.length} of {entries.length}
          </span>
        </span>
        <span className="nib-progress mt-1.5 block h-[5px] rounded-full bg-item-active" data-rarity={rarity}>
          <span style={{ '--to': `${(have.length / entries.length) * 100}%`, '--rarity': rarity && rarity !== 'common' ? RARITY_INKS[rarity] : undefined } as CSSProperties} />
        </span>
        <span className="mt-1 block truncate text-[11px] text-muted">{how}</span>
      </span>
      <span aria-hidden className="text-[20px] text-faint">
        ›
      </span>
    </button>
  )
}

/** Three stamps fanned out, the first on the left; an empty place for each not found yet. */
function Fan({ stamps }: { stamps: Stamp[] }) {
  return (
    <span aria-hidden className="relative block h-[48px] w-[62px] shrink-0">
      {[0, 1, 2].map((i) => (
        <span key={i} className="absolute top-[3px] origin-bottom" style={{ left: i * 12, transform: `rotate(${(i - 1) * 8}deg)` }}>
          {stamps[i] ? <StampArt stamp={stamps[i]} width={34} /> : <span className="block h-[41px] w-[34px] rounded-[3px] border-[1.5px] border-dashed border-faint bg-paper" />}
        </span>
      ))}
    </span>
  )
}

/**
 * A shelf: its name and how many are found, its series' tale to read, which
 * to show, and a page of its sleeves, with the page's dots and arrows below.
 * A swipe across the page turns it, and isn't a tap on the stamp it began on;
 * on a Mac, two fingers across the trackpad. The page scrolls up and down only
 * (touch-pan-y), or iOS takes a sideways drag as a scroll and cancels it.
 */
function ShelfView({
  view,
  move,
  found,
  copies,
  onShow,
  onFlip,
  onTale,
  onChoose,
}: {
  view: Extract<View, { kind: 'shelf' }>
  move: 'next' | 'prev' | null
  found: Map<number, string[]>
  /** How many of each there are, less any traded in (lib/market). */
  copies: Map<number, number>
  onShow: (show: Show) => void
  onFlip: (page: number) => void
  onTale: (series: Series) => void
  onChoose: (chosen: Chosen, button: HTMLElement) => void
}) {
  const { shelf, page, show } = view
  const all = onShelf(shelf)
  const have = all.filter((entry) => found.has(entry.no)).length
  const listed = showing(shelf, show, found)
  const pages = Math.ceil(listed.length / PER_PAGE)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const wheel = useRef({ dx: 0, until: 0 })
  const series = 'series' in shelf ? shelf.series : null
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="flex-1 text-[23px] font-semibold tracking-[-0.02em]">{shelfName(shelf)}</h3>
        <span className="shrink-0 text-[12.5px] font-medium text-muted tabular-nums">
          {have} of {all.length} found
        </span>
      </div>
      {'rarity' in shelf && <p className="mt-0.5 text-[12px] text-muted">{HOW[shelf.rarity]}</p>}
      {series && (
        // On the accent's shade for words where the theme has one (index.css --nib-accent-text): the paper on the accent
        // itself read under 4.5:1 in five themes, its pages open at 85% in nine, and Read on a white tint in the light
        // ones. Read's tint is the ink's, away from the paper its word is in (the close of the audit of 2026-11-29).
        <button
          data-opens={`tale:${series}`}
          aria-label={`Read ${TALES[series].title}, ${pagesOpen(have)} of ${TALE_OPENS.length} pages open`}
          onClick={() => onTale(series)}
          className="nib-tap mt-3 flex w-full cursor-pointer items-center gap-3 rounded-xl bg-[var(--nib-accent-text,var(--color-accent))] px-3.5 py-2.5 text-left text-paper"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-[family-name:var(--nib-serif)] text-[14.5px]">{TALES[series].title}</span>
            <span className="block text-[11.5px]">
              {pagesOpen(have)} of {TALE_OPENS.length} pages open
            </span>
          </span>
          <span aria-hidden className="rounded-full bg-ink/20 px-2.5 py-0.5 text-[12px] font-semibold">
            Read
          </span>
        </button>
      )}
      <div role="group" aria-label="Show" className="mt-3 mb-2.5 flex gap-1.5">
        {(['all', 'found', 'missing'] as const).map((which) => (
          <button
            key={which}
            aria-pressed={show === which}
            onClick={() => onShow(which)}
            className="nib-tap cursor-pointer rounded-full px-3 py-1 text-[12.5px] font-medium text-muted hover:text-ink aria-pressed:bg-ink aria-pressed:text-paper"
          >
            {which === 'all' ? 'All' : which === 'found' ? 'Found' : 'Missing'}
          </button>
        ))}
      </div>
      {listed.length === 0 ? (
        <p className="rounded-2xl bg-item-active px-4 py-8 text-center text-[12.5px] text-muted">{show === 'found' ? 'None of these found yet.' : 'Every one of these found.'}</p>
      ) : (
        <div
          onPointerDown={(event) => {
            swipe.current = { x: event.clientX, y: event.clientY }
            swiped.current = false
          }}
          onPointerUp={(event) => {
            const from = swipe.current
            swipe.current = null
            if (!from) return
            const dx = event.clientX - from.x
            if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(event.clientY - from.y) * 1.5) return
            swiped.current = true
            onFlip(page + (dx < 0 ? 1 : -1))
          }}
          onClickCapture={(event) => {
            if (!swiped.current) return
            swiped.current = false
            event.stopPropagation()
          }}
          onWheel={(event) => {
            if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || event.timeStamp < wheel.current.until) return
            wheel.current.dx += event.deltaX
            if (Math.abs(wheel.current.dx) < 60) return
            onFlip(page + (wheel.current.dx > 0 ? 1 : -1))
            wheel.current = { dx: 0, until: event.timeStamp + 400 }
          }}
        >
          <Sleeves key={`${show}:${page}`} className={move === 'next' ? 'nib-binder-next' : move === 'prev' ? 'nib-binder-prev' : ''}>
            {listed.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((entry, i) => {
              const days = found.get(entry.no)
              const count = copies.get(entry.no) ?? 0
              return (
                <Sleeve
                  key={entry.no}
                  label={days ? `No. ${entry.no}, ${entry.name}${count > 1 ? `, ${count} copies` : ''}` : `No. ${entry.no}, still to find`}
                  stamp={days && bookStamp(entry.no, days[0])}
                  copies={count}
                  empty={String(entry.no)}
                  order={i}
                  onClick={(button) => onChoose({ entry }, button)}
                />
              )
            })}
          </Sleeves>
        </div>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          <button aria-label="Previous page" disabled={page === 0} onClick={() => onFlip(page - 1)} className="nib-tap cursor-pointer rounded-md px-2.5 py-0.5 text-[18px] text-muted hover:text-ink disabled:cursor-default disabled:opacity-30">
            ‹
          </button>
          <span aria-hidden className="flex items-center gap-[5px]">
            {Array.from({ length: pages }, (_, i) => (
              <span key={i} className={`block h-[6px] rounded-full transition-[width] ${i === page ? 'w-4 bg-accent' : 'w-[6px] bg-faint'}`} />
            ))}
          </span>
          <button
            aria-label="Next page"
            disabled={page === pages - 1}
            onClick={() => onFlip(page + 1)}
            className="nib-tap cursor-pointer rounded-md px-2.5 py-0.5 text-[18px] text-muted hover:text-ink disabled:cursor-default disabled:opacity-30"
          >
            ›
          </button>
          <span className="sr-only" aria-live="polite">
            Page {page + 1} of {pages}
          </span>
        </div>
      )}
    </>
  )
}

/** A binder page: clear sleeves in rows, as many to a row as fit, four on a phone and three at 320 points. */
function Sleeves({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`nib-binder-page grid grid-cols-[repeat(auto-fill,minmax(66px,1fr))] gap-2 ${className}`}>{children}</div>
}

/**
 * A stamp's sleeve: with it found, the stamp, slipping in (`order` staggers
 * them) and, from rare up, catching the light, with how many `copies` there
 * are past one; still to find, empty, with its number or date.
 */
function Sleeve({ label, stamp, copies = 1, empty, order, onClick }: { label: string; stamp: Stamp | undefined; copies?: number; empty: string; order: number; onClick: (button: HTMLElement) => void }) {
  const shines = stamp?.rarity !== undefined && stamp.rarity !== 'common'
  return (
    <button
      aria-label={label}
      onClick={(event) => onClick(event.currentTarget)}
      data-found={stamp ? true : undefined}
      data-rarity={stamp?.rarity}
      className="nib-sleeve nib-tap relative flex cursor-pointer items-center justify-center"
      style={{ '--i': order } as CSSProperties}
    >
      {stamp ? (
        <span className="nib-stamp">
          <StampArt stamp={stamp} width={ART} />
        </span>
      ) : (
        <span aria-hidden className="nib-sleeve-empty">
          {empty}
        </span>
      )}
      {shines && <span aria-hidden className="nib-glint" />}
      {stamp && copies > 1 && (
        <span aria-hidden className="absolute top-1 right-1 z-10 rounded-full border border-line bg-paper px-1 text-[9.5px] leading-[15px] font-semibold text-muted">
          ×{copies}
        </span>
      )}
    </button>
  )
}

/** A keepsake as the book lists it: its name, its stamp once kept or what its empty sleeve says, and which of the three groups it's in. */
type KeepsakeItem = { name: string; stamp: Stamp | undefined; empty: string; chosen: Keepsake; group: 0 | 1 | 2 }

/** The keepsakes in order: first steps', Nib's birthday's and Inkwell's two; the milestones and special days; and the Christmas calendar's doors. */
function keepsakesOf(keeps: Keeps, today: string): KeepsakeItem[] {
  return [
    { name: 'First steps', stamp: keeps.firstSteps ? firstStepsStamp(keeps.firstSteps) : undefined, empty: 'Steps', chosen: { keepsake: 'first steps' }, group: 0 },
    { name: 'Nib’s birthday', stamp: keeps.birthday ? birthdayStamp(keeps.birthday) : undefined, empty: shortDay(TWELFTH_OF_JUNE), chosen: { keepsake: 'birthday' }, group: 0 },
    { name: 'Inkwell', stamp: keeps.inkwell ? inkwellStamp(keeps.inkwell) : undefined, empty: 'Ink', chosen: { keepsake: 'inkwell' }, group: 0 },
    { name: 'Delivered', stamp: keeps.delivered ? deliveredStamp(keeps.delivered) : undefined, empty: 'Post', chosen: { keepsake: 'delivered' }, group: 0 },
    { name: 'A year with Nib', stamp: keeps.year ? yearStamp(keeps.year) : undefined, empty: '1 year', chosen: { keepsake: 'year' }, group: 1 },
    { name: 'A rarity completed', stamp: keeps.rarity ? rarityStamp(keeps.rarity.day) : undefined, empty: 'All', chosen: { keepsake: 'rarity' }, group: 1 },
    ...KEEPSAKE_DAYS.map((keepsake): KeepsakeItem => {
      const days = keeps.days.get(keepsake.name)
      return { name: keepsake.name, stamp: days && stampFor(days[0]), empty: shortDay(`2028-${keepsake.date(2028)}`), chosen: { keepsakeDay: keepsake }, group: 1 }
    }),
    ...Array.from({ length: DOORS }, (_, i): KeepsakeItem => {
      const days = keeps.doors.get(i + 1)
      return { name: `Door ${i + 1}`, stamp: days && stampFor(days[0]), empty: shortDay(doorDay(i + 1, today)), chosen: { door: i + 1 }, group: 2 }
    }),
  ]
}

const KEEPSAKE_GROUPS = ['First steps, Nib’s birthday and Inkwell’s story', 'Milestones and special days', 'The Christmas calendar']

/** The keepsakes' tab: how many are kept, and each group's sleeves. */
function Keepsakes({ keeps, today, onChoose }: { keeps: Keeps; today: string; onChoose: (chosen: Keepsake, button: HTMLElement) => void }) {
  const all = keepsakesOf(keeps, today)
  return (
    <>
      <p className="mb-2.5 text-[12px] text-muted">
        {keptOf(keeps)} of {KEEPSAKES} found
      </p>
      {KEEPSAKE_GROUPS.map((title, group) => (
        <div key={title}>
          <h4 className={`mb-2 text-[12px] font-semibold ${group > 0 ? 'mt-4' : ''}`}>{title}</h4>
          <Sleeves>
            {all.map(
              (item, order) =>
                item.group === group && (
                  <Sleeve
                    key={item.name}
                    label={item.stamp ? item.name : `${item.name}, still to find`}
                    stamp={item.stamp}
                    empty={item.empty}
                    order={order}
                    onClick={(button) => onChoose(item.chosen, button)}
                  />
                ),
            )}
          </Sleeves>
        </div>
      ))}
    </>
  )
}

/** Stamps found by name, at most this many listed at once. */
const HITS = 60

/**
 * What a search finds: a rarity or a series by its name (a series by its
 * tale's, too), each opening its shelf; then the stamps, found ones by their
 * name or what they show, and any stamp by its number; the holidays and the
 * keepsakes by name. A stamp still to find keeps its name hidden, as on its
 * own page, so a name finds only stamps found; its number finds its place.
 */
function Results({
  query,
  found,
  copies,
  holidays,
  keeps,
  today,
  onShelf,
  onChoose,
}: {
  query: string
  found: Map<number, string[]>
  copies: Map<number, number>
  holidays: Map<string, string[]>
  keeps: Keeps
  today: string
  onShelf: (shelf: Shelf) => void
  onChoose: (chosen: Chosen | Keepsake, button: HTMLElement) => void
}) {
  const no = numberSearched(query)
  const byName = no === null
  const rarities = byName ? RARITIES.filter((rarity) => matches(query, RARITY_NAMES[rarity])) : []
  const series = byName ? SERIES.filter((one) => matches(query, one, TALES[one].title)) : []
  const stamps = byName ? BOOK.filter((entry) => found.has(entry.no) && matches(query, entry.name, entry.motif)) : BOOK.filter((entry) => entry.no === no)
  const days = byName ? HOLIDAYS.filter((holiday) => matches(query, holiday.name)) : []
  const kept = byName ? keepsakesOf(keeps, today).filter((item) => matches(query, item.name)) : []
  const none = rarities.length + series.length + stamps.length + days.length + kept.length === 0
  return (
    <div className="mt-3">
      {(rarities.length > 0 || series.length > 0) && (
        <ol className="mb-3 space-y-2">
          {rarities.map((rarity) => (
            <li key={rarity}>
              <Row name={RARITY_NAMES[rarity]} entries={BOOK.filter((entry) => entry.rarity === rarity)} found={found} rarity={rarity} how={HOW[rarity]} onClick={() => onShelf({ rarity })} />
            </li>
          ))}
          {series.map((one) => (
            <li key={one}>
              <Row
                name={one}
                entries={BOOK.filter((entry) => entry.series === one)}
                found={found}
                how={`${TALES[one].title}, ${pagesOpen(foundOf(one, found))} of ${TALE_OPENS.length} pages`}
                onClick={() => onShelf({ series: one })}
              />
            </li>
          ))}
        </ol>
      )}
      <ol>
        {stamps.slice(0, HITS).map((entry) => {
          const had = found.get(entry.no)
          const count = copies.get(entry.no) ?? 0
          const where = `No. ${entry.no} · ${RARITY_NAMES[entry.rarity]}${entry.series ? ` · ${entry.series}` : ''}${count > 1 ? ` · ×${count}` : ''}`
          return (
            <li key={entry.no}>
              <Hit
                label={had ? `No. ${entry.no}, ${entry.name}${count > 1 ? `, ${count} copies` : ''}` : `No. ${entry.no}, still to find`}
                stamp={had && bookStamp(entry.no, had[0])}
                empty={String(entry.no)}
                title={had ? entry.name : 'Still to find'}
                detail={where}
                onClick={(button) => onChoose({ entry }, button)}
              />
            </li>
          )
        })}
        {days.map((holiday) => {
          const had = holidays.get(holiday.name)
          return (
            <li key={holiday.name}>
              <Hit
                label={had ? holiday.name : `${holiday.name}, still to find`}
                stamp={had && stampFor(had[0])}
                empty={shortDay(nextOf(holiday, today))}
                title={holiday.name}
                detail={had ? 'Holiday' : `Holiday, next on ${shortDay(nextOf(holiday, today))}`}
                onClick={(button) => onChoose({ holiday }, button)}
              />
            </li>
          )
        })}
        {kept.map((item) => (
          <li key={item.name}>
            <Hit
              label={item.stamp ? item.name : `${item.name}, still to find`}
              stamp={item.stamp}
              empty={item.empty}
              title={item.name}
              detail={item.stamp ? 'Keepsake' : 'Keepsake, still to find'}
              onClick={(button) => onChoose(item.chosen, button)}
            />
          </li>
        ))}
      </ol>
      {stamps.length > HITS && (
        <p className="mt-2 px-2 text-[12px] text-muted">
          And {stamps.length - HITS} more. Another word finds fewer.
        </p>
      )}
      {none && (
        <p className="px-2 py-6 text-center text-[12.5px] text-muted">
          {byName ? 'None of the stamps you’ve found is called that.' : `The book’s stamps are numbered 1 to ${BOOK.length}.`}
        </p>
      )}
      {byName && <p className="mt-3 px-2 text-center text-[11.5px] text-muted">A stamp still to find keeps its name until it’s found. Search for its number to see where it goes.</p>}
    </div>
  )
}

/** One thing a search found: its stamp, or its empty place, its name, and where it is in the book. */
function Hit({ label, stamp, empty, title, detail, onClick }: { label: string; stamp: Stamp | undefined; empty: string; title: string; detail: string; onClick: (button: HTMLElement) => void }) {
  return (
    <button aria-label={label} onClick={(event) => onClick(event.currentTarget)} className="nib-tap flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-item-hover">
      <span aria-hidden className="flex h-[50px] w-[42px] shrink-0 items-center justify-center">
        {stamp ? <StampArt stamp={stamp} width={38} /> : <Blank label={empty} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium">{title}</span>
        <span className="block truncate text-[11.5px] text-muted">{detail}</span>
      </span>
    </button>
  )
}

/**
 * A series' tale (lib/tales): its pages open as its stamps are found, the
 * first with the first, and what opens the next.
 */
function Tale({ series, found }: { series: Series; found: Map<number, string[]> }) {
  const { title, pages } = TALES[series]
  const have = foundOf(series, found)
  const of = BOOK.filter((entry) => entry.series === series).length
  const open = pagesOpen(have)
  return (
    <>
      <div className="mb-4 text-center">
        <h3 className="font-[family-name:var(--nib-serif)] text-[22px] leading-tight">{title}</h3>
        <p className="mt-1 text-[12px] text-muted">
          {series}, {have} of its {of} stamps found
        </p>
      </div>
      <div className="mx-auto max-w-[32em] font-[family-name:var(--nib-serif)] text-[15px] leading-[1.65] text-ink">
        {pages.slice(0, open).map((page, i) => (
          <div key={i}>
            {i > 0 && <hr aria-hidden className="mx-auto my-4 w-10 border-line" />}
            {page.split('\n\n').map((paragraph) => (
              <p key={paragraph} className="mt-2.5 first:mt-0">
                {paragraph}
              </p>
            ))}
          </div>
        ))}
      </div>
      {open < pages.length && (
        <p className="mt-5 text-center text-[12px] text-muted">{open === 0 ? 'Its first page opens with the first of its stamps you find.' : `Page ${open + 1} of ${pages.length} opens at ${TALE_OPENS[open]} of its stamps found.`}</p>
      )}
    </>
  )
}

/**
 * A keepsake's own page: a door's, opened or to come, as the calendar has
 * it; or first steps' or the birthday's stamp, kept or how to find it.
 */
function KeepsakePage({ chosen, keeps, late, today, onBack }: { chosen: Keepsake; keeps: Keeps; late: Record<string, string>; today: string; onBack: () => void }) {
  if ('door' in chosen) {
    const days = keeps.doors.get(chosen.door)
    if (days) return <DoorSheet door={{ door: chosen.door, day: days[0], state: 'open' }} openedOn={late[days[0]]} onBack={onBack} />
    const day = doorDay(chosen.door, today)
    return <DoorSheet door={{ door: chosen.door, day, state: doorUnopened(day, today) }} onBack={onBack} />
  }
  if ('keepsakeDay' in chosen) {
    const { name, story } = chosen.keepsakeDay
    const days = keeps.days.get(name)
    return (
      <StampSheet
        label={name}
        art={days ? <StampArt stamp={stampFor(days[0])} width={110} /> : <Blank label={shortDay(`2028-${chosen.keepsakeDay.date(2028)}`)} large />}
        caption="Keepsake"
        name={days ? name : 'Still to find'}
        note={days ? `${story} Kept on ${longDay(days[0])}.` : `Open Nib on ${onDay(chosen.keepsakeDay, today)}, and the day’s pack holds it.`}
        onBack={onBack}
      />
    )
  }
  if (chosen.keepsake === 'year' || chosen.keepsake === 'rarity') {
    const year = chosen.keepsake === 'year'
    const day = year ? keeps.year : keeps.rarity?.day
    return (
      <StampSheet
        label={year ? 'A year with Nib' : 'A rarity completed'}
        art={day ? <StampArt stamp={year ? yearStamp(day) : rarityStamp(day)} width={110} /> : <Blank label={year ? '1 year' : 'All'} large />}
        caption="Keepsake"
        name={day ? (year ? 'A year with Nib' : 'A rarity completed') : 'Still to find'}
        note={
          year
            ? day
              ? `A year from your first stamp or your oldest writing, on ${longDay(day)}.`
              : keeps.yearDue
                ? `Yours on ${longDay(keeps.yearDue)}, a year from your first stamp or your oldest writing.`
                : 'Yours a year from your first stamp or your first writing.'
            : day
              ? `Every ${RARITY_NAMES[keeps.rarity!.rarity].toLowerCase()} stamp found, the last on ${longDay(day)}.`
              : 'Yours the first time you find every stamp of one rarity, from common to mythic.'
        }
        onBack={onBack}
      />
    )
  }
  if (chosen.keepsake === 'delivered') {
    const day = keeps.delivered
    return (
      <StampSheet
        label="Delivered"
        art={day ? <StampArt stamp={deliveredStamp(day)} width={110} /> : <Blank label="Post" large />}
        caption="Keepsake"
        name={day ? 'Delivered' : 'Still to find'}
        note={day ? `The last letter delivered, and the rest of the sentence yours, on ${longDay(day)}.` : 'Yours when you finish Nell’s sentence, at the end of Inkwell’s story: ask it what happened next.'}
        onBack={onBack}
      />
    )
  }
  if (chosen.keepsake === 'inkwell') {
    const day = keeps.inkwell
    return (
      <StampSheet
        label="Inkwell"
        art={day ? <StampArt stamp={inkwellStamp(day)} width={110} /> : <Blank label="Ink" large />}
        caption="Keepsake"
        name={day ? 'Inkwell' : 'Still to find'}
        note={day ? `Inkwell’s own stamp, the last drop of ink, for hearing its story on ${longDay(day)}.` : 'Yours when Inkwell tells you its story: ask it who it is.'}
        onBack={onBack}
      />
    )
  }
  const first = chosen.keepsake === 'first steps'
  const day = first ? keeps.firstSteps : keeps.birthday
  return (
    <StampSheet
      label={first ? 'First steps' : 'Nib’s birthday'}
      art={day ? <StampArt stamp={first ? firstStepsStamp(day) : birthdayStamp(day)} width={110} /> : <Blank label={first ? 'Steps' : shortDay(TWELFTH_OF_JUNE)} large />}
      caption="Keepsake"
      name={day ? (first ? 'First steps' : 'Nib’s birthday') : 'Still to find'}
      note={
        day
          ? first
            ? `Your first steps, done on ${longDay(day)}.`
            : `Kept on ${longDay(day)}.`
          : first
            ? 'Yours when the four first steps are done.'
            : `Open Nib on ${dayMonth(TWELFTH_OF_JUNE)}, the birthday of the one who made it, and it’s yours.`
      }
      onBack={onBack}
    />
  )
}

/** Put a stamp found on the writing, or take it off: a few to a document. */
function PutOn({ placed, onto }: { placed: Placed; onto: Onto }) {
  const on = onto.stamps.some((had) => samePlaced(had, placed))
  if (!on && onto.stamps.length >= MAX_PLACED) {
    return <p className="mt-3 text-[12px] leading-[1.5] text-muted">There are {MAX_PLACED} stamps on {onto.label} already. Take one off to put this on.</p>
  }
  return (
    <button
      onClick={() => onto.set(on ? onto.stamps.filter((had) => !samePlaced(had, placed)) : [...onto.stamps, placed])}
      className="nib-tap mt-4 mr-2 cursor-pointer rounded-md border border-line px-3 py-1.5 text-[12px] text-ink hover:bg-item-hover"
    >
      {on ? `Take off ${onto.label}` : `Put on ${onto.label}`}
    </button>
  )
}
