import { useEffect, useRef, useState, type CSSProperties } from 'react'
import badge from '../assets/plus-badge.png'
import { motion } from '../lib/motion'
import { nativeApp } from '../lib/platform'
import { PLUS_WHY, PRIVACY_URL, store, TERMS_URL, type Entitlement, type PlusProduct } from '../lib/plus'
import { usePurchase } from '../lib/usePurchase'
import { GROUPS } from './plusGroups'
import { useOpenOut } from './useOpenOut'

// Each a plain string: nibprivacy.com's Plus list is read from these (website/build_site.py).
// Held back till it's in the browsers' stores (lib/clipperOut), and then after the inbox's line:
// 'Nib Web Clipper for Chrome, Edge and Firefox: web pages saved from your computer, encrypted before they leave your browser',
const FEATURES = [
  'Your library on your iPhone, iPad and Mac',
  'Encrypted backup, off this device',
  'A backup once a day to a folder you choose, on iCloud Drive, Dropbox or a drive: Markdown, and a full backup beside it',
  'Shared drafts with readers’ notes, a password, and more than one at a time',
  'A shared draft that deletes itself after one reading, and a count of how many times a link is opened',
  'Files attached to your notes and pages, and your pictures kept at full quality',
  'From the share sheet on iPhone and iPad: a web page from Safari saved whole, as its article or as the part on screen, and files kept as attachments',
  'An inbox: an address other apps and services can send notes to',
  'Export to Word, PDF and HTML',
  'A note or page sent to your own WordPress, Ghost or Micro.blog blog as a draft, its pictures with it, and changed there when you send it again',
  'A folder’s pages compiled into one book: Word, PDF or EPUB',
  'For each book, a title page, standard manuscript format for agents and editors, and a word goal with a deadline',
  'Where each piece has been sent, what came back, and a reminder to follow up',
  'Find and replace across a whole book, chapter by chapter, with an Undo',
  'A book’s chapters as index cards, each with a one-line summary and a status, and the book’s progress by status',
  'A book’s characters and places, each with its other names and a line, and every chapter that names it',
  'A book’s inside ready to print and sell through Amazon KDP or IngramSpark: three trim sizes, running heads, page numbers and chapters opening on the right',
  'Screenplays, set out as you type, exported as an industry-format PDF, Final Draft, Word or HTML, and Final Draft and Fountain files brought in as screenplays',
  'A second document open beside the one you’re writing, on iPad and Mac',
  'Several documents open in tabs, on iPad and Mac',
  'Each version in History compared with now, and a paragraph brought back on its own',
  'Your writing read aloud, a sentence at a time',
  'A note, a page or a whole book saved as audio in the same voice, to proofread by ear away from the screen',
  'Sounds to write to: rain, a café and a fire, together at their own volumes, and a typewriter’s keys as you type',
  'Reminders that come again: daily, weekly, monthly or yearly',
  'Every note to self and TK in a document, in one list',
  'A picture added from a link',
  'Deadlines, sprints, a calendar of your writing, and your year’s stats: your best day, your longest run, your busiest hour, and the books and folders the words went into',
  'On iPhone and iPad, widgets for your daily goal, your streak, a book and a pinned note, and Shortcuts to append to a note, start a sprint or hear today’s words',
  'Expiry dates: a note or page moves itself to the trash on the day you choose',
  'Nib opening where you choose, and a folder for what you write next',
  'The style check’s suggestions, underlined in your text',
  'A vault for chosen notes, with its own passcode',
  'Fourteen more themes: Gruvbox Dark, Gruvbox Light, Green Olive, Pastel Pink, Purple Green, Alien Pink, drcl, Nib Plus in its badge’s colours, and six of Nib’s own, Vellum, Sage, Lilac, Ember, Tide and Merlot',
  'Twelve styles that change Nib’s shape rather than its colours, its corners, lines, lettering and texture: Notebook, Typewriter, Letterpress, Bold, Sketch, Soft, Glass, Blueprint, Deco, Scrapbook, Index card and Pixel',
  'Saved looks on all your devices: your fonts, colours and theme under a name, ready on each',
  'As many folders and categories as you like, past the three of each that are free',
  'A colour and an icon for each folder',
  'On iPhone and iPad, twelve more app icons: Paper, Blue, Green, Rose, one for each of Nib’s six themes, Nib Plus and Inkwell',
  'As many templates as you like, past the one that’s free',
  'Writing groups of your own, for up to eight writers: share your pieces with them, and start sprints to write together',
  'Voice notes as long as you like, the recording kept with the note',
  'Seven more wallpapers behind your library',
]

export { FEATURES }

const PERIOD = { month: 'Monthly', year: 'Yearly' } as const
/** Nib's page in the App Store, as sharing Nib and the shared-draft reader link it (components/TellUs, reader/page). */
const APP_STORE = 'https://apps.apple.com/app/nib-private-notes/id6815422995'

/**
 * Settings → Nib Plus: the plan in a tile of Plus's own (index.css
 * .nib-plus-night), and what Plus gives in six tiles beside it, each a picture
 * and a group (GROUPS). Narrow, they come under the plan, two to a row, the
 * first and last across it. A tile opens out into its group, over the page,
 * as the Market's do (useOpenOut).
 */
export function Billing({
  entitlement,
  pointsUntil = null,
  reason,
  onEntitlement,
  onOpenSync,
}: {
  entitlement: Entitlement
  /** What sent the writer here, when something of Plus's in Settings did: said above the plans, as the Plus sheet says it (copy draft §40). */
  reason?: string
  /** When days of Plus's features end, from coins, feedback or sharing Nib (lib/plus `Entitled`), while they run without the subscription. */
  pointsUntil?: number | null
  onEntitlement: (entitlement: Entitlement) => void
  /** Not used: Settings' bar is the way back. */
  onBack?: () => void
  onOpenSync: () => void
}) {
  const { products, load, list, monthly, yearly, selected, saving, setChosen, busy, message, setMessage, run, subscribe, restore } = usePurchase(onEntitlement, nativeApp)
  const trialDays = selected?.trialDays

  const manage = () =>
    run(async () => {
      try {
        await store.manage()
        // Turning off renewal there creates no transaction, so nothing else
        // would tell this screen. Ask again now the sheet has closed.
        onEntitlement(await store.entitlement())
      } catch {
        setMessage('Couldn’t open your subscription settings.')
      }
    })

  // A tile opened out over the page: as big as the window onto Settings' page, wherever it's scrolled to, which stays put under it.
  const root = useRef<HTMLDivElement>(null)
  // Found as the tile opens: held still, it no longer scrolls to be found by.
  const scroller = useRef<HTMLElement | null>(null)
  const [scale] = useState(motion)
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const view = () => {
    const at = scroller.current
    if (!at) return root.current?.getBoundingClientRect()
    const { left, top } = at.getBoundingClientRect()
    return new DOMRect(left, top, at.clientWidth, at.clientHeight)
  }
  const { panel, open, shut, panelRef, back } = useOpenOut<number>(scale, view)
  const fit = () => {
    const to = view()
    const from = root.current?.getBoundingClientRect()
    if (to && from) setPlace({ top: to.top - from.top, left: to.left - from.left, width: to.width, height: to.height })
  }
  function openGroup(i: number, tile: HTMLElement) {
    scroller.current = scrollerOf(root.current)
    fit()
    open(i, tile)
  }
  useEffect(() => {
    const at = scroller.current
    if (panel === null || !at) return
    const was = at.style.overflow
    at.style.overflow = 'hidden'
    // Fitted again as the window changes: an iPad turned, a Mac's window made bigger.
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
    watch?.observe(at)
    return () => {
      watch?.disconnect()
      at.style.overflow = was
    }
    // `fit` reads only refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel])
  const group = panel === null ? null : GROUPS[panel]

  const link = 'nib-tap cursor-pointer text-muted underline-offset-2 hover:text-ink hover:underline disabled:cursor-default'
  const pair = 'nib-tap h-10 min-w-0 flex-auto cursor-pointer rounded-[11px] px-3 text-[13.5px] font-semibold whitespace-nowrap disabled:cursor-default disabled:opacity-60 phone:h-auto phone:min-h-10 phone:whitespace-normal'
  const plans = !nativeApp || entitlement.active || !Array.isArray(products) || list.length === 0 ? null : [yearly, monthly].filter((product) => product !== undefined)

  // What the tile says under its name: where things stand with the App Store.
  const said = !nativeApp
    ? 'Nib Plus is sold in the Nib app for iPhone, iPad and Mac.'
    : entitlement.active
      ? describePlan(entitlement, list)
      : products === 'loading'
        ? 'Checking the App Store…'
        : products === 'unreachable'
          ? 'Couldn’t reach the App Store.'
          : list.length === 0
            ? 'Nib Plus isn’t available yet.'
            : trialDays
              ? // The plan's picked here, yearly unless changed, and it starts by itself: not picked once the days are up (the audit of 2026-11-29).
                `Free for ${trialDays} days, then the plan you pick.`
              : 'Every tool Nib has, on every device.'

  return (
    <div ref={root} className="relative @container">
      {reason && <p className="mb-3.5 rounded-lg bg-plus-wash px-3 py-2 text-[13px] leading-[1.45] text-plus-ink">{reason}</p>}
      <div inert={panel !== null ? true : undefined} className="grid gap-3.5 @min-[600px]:grid-cols-[300px_1fr] @min-[600px]:items-start @min-[600px]:gap-4">
        <div>
          <div className="nib-plus-night grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 rounded-[20px] p-4">
            <img src={badge} alt="" className="size-14 rounded-[13px] shadow-[0_10px_28px_rgba(128,151,252,0.4)]" />
            <div>
              {/* Settings' heading already says it, for a screen reader. */}
              <div aria-hidden="true" className="text-[21px] leading-tight font-semibold tracking-[-0.02em]">
                {entitlement.active && nativeApp ? 'Nib Plus is on' : 'Nib Plus'}
              </div>
              {/* As its tile says, with what the days don't open: sync and shared drafts' extras go by the subscription (the audit of 2026-12-12, U14). */}
              {pointsUntil !== null && !entitlement.active && (
                <p className="mt-0.5 text-[12.5px] leading-[1.45] text-white">
                  Nib Plus is open until {new Date(pointsUntil).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}: everything but sync, and readers’ notes, passwords and longer links on shared drafts. Those come with a plan.
                </p>
              )}
              <p className="mt-0.5 text-[12.5px] leading-[1.45] text-[#a9abbb]">
                {said}
                {/* In a browser, the way there: it was a dead end (the audit of 2026-12-12). */}
                {!nativeApp && (
                  <>
                    {' '}
                    <a href={APP_STORE} target="_blank" rel="noreferrer" className="nib-tap text-white underline underline-offset-2">
                      Nib on the App Store
                    </a>
                  </>
                )}
                {products === 'unreachable' && nativeApp && !entitlement.active && (
                  <>
                    {' '}
                    <button onClick={load} className="nib-tap cursor-pointer text-white underline underline-offset-2">
                      Try again
                    </button>
                  </>
                )}
              </p>
            </div>

            {plans && (
              <>
                <div role="radiogroup" aria-label="Plan" className="col-span-2 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-white/8 p-[3px]">
                  {plans.map((product) => {
                    const year = product.period === 'year'
                    const note = year ? (saving > 0 ? `Save ${saving}%` : 'Billed once a year') : 'Cancel any time'
                    const active = product.id === selected?.id
                    return (
                      <button
                        key={product.id}
                        role="radio"
                        aria-checked={active}
                        aria-label={`${PERIOD[product.period]}, ${product.displayPrice} a ${product.period}, ${note}`}
                        onClick={() => setChosen(product.id)}
                        className={`nib-tap cursor-pointer rounded-[9px] px-1.5 py-[7px] text-[12.5px] leading-[1.25] transition-[background-color,box-shadow] duration-150 ${
                          active ? 'bg-white/14 text-white shadow-[0_0_0_1px_rgba(128,151,252,0.6)]' : 'text-[#c9cbe0] hover:bg-white/6'
                        }`}
                      >
                        <b className="block text-[14px] font-semibold text-white">
                          {product.displayPrice} a {product.period}
                        </b>
                        {note}
                      </button>
                    )
                  })}
                </div>
                <button
                  onClick={subscribe}
                  disabled={busy || !selected}
                  className="nib-tap col-span-2 h-[50px] cursor-pointer rounded-[14px] bg-white text-[16px] font-semibold text-[#18181c] shadow-[0_8px_24px_rgba(128,151,252,0.35)] disabled:cursor-default disabled:opacity-60"
                >
                  {trialDays ? `Try it free for ${trialDays} days` : 'Get Nib Plus'}
                </button>
                {selected && (
                  <p className="col-span-2 text-center text-[11.5px] leading-[1.45] text-[#9a9cab]">
                    {trialDays ? `Free for ${trialDays} days, then ${selected.displayPrice} a ${selected.period}. ` : `${selected.displayPrice} a ${selected.period}. `}
                    Renews automatically until you cancel, at least a day before it renews, in your App Store account settings.
                  </p>
                )}
              </>
            )}

            {nativeApp && entitlement.active && (
              <div className="col-span-2 flex gap-2 phone:flex-wrap">
                <button onClick={onOpenSync} className={`${pair} bg-white text-[#18181c]`}>
                  Sync settings
                </button>
                <button onClick={manage} disabled={busy} className={`${pair} bg-white/12 text-white`}>
                  Manage subscription
                </button>
              </div>
            )}

            {message && (
              <p role="status" className="col-span-2 text-center text-[12.5px] leading-[1.5] text-white">
                {message}
              </p>
            )}
          </div>

          {nativeApp && (
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12px]">
              <button onClick={restore} disabled={busy} className={link}>
                Restore purchases
              </button>
              <a href={TERMS_URL} target="_blank" rel="noreferrer" className={link}>
                Terms of Use
              </a>
              <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={link}>
                Privacy Policy
              </a>
            </div>
          )}
          {/* Why it's there, and the promise, as the Plus sheet says them (copy draft §40). */}
          <p className="mt-2.5 px-2 text-center text-[12px] leading-[1.5] text-muted">{PLUS_WHY}</p>
        </div>

        <ul aria-label="What Nib Plus gives" className="grid grid-cols-2 gap-2.5 @min-[600px]:gap-3">
          {GROUPS.map(({ name, line, Picture }, i) => {
            // Narrow, the first and last go across the row, the picture beside the words.
            const across = i === 0 || i === GROUPS.length - 1
            return (
              <li key={name} className={across ? '@max-[599px]:col-span-2' : ''}>
                <button
                  aria-label={`${name}, ${line}`}
                  onClick={(event) => openGroup(i, event.currentTarget)}
                  className={`nib-tap flex h-full min-h-[156px] w-full cursor-pointer flex-col gap-0.5 rounded-[18px] border border-line bg-ink/[0.035] px-3 pt-3 pb-[11px] text-left wrap-break-word transition-colors duration-150 hover:bg-ink/[0.06] ${
                    across ? '@max-[599px]:grid @max-[599px]:min-h-0 @max-[599px]:grid-cols-[150px_minmax(0,1fr)] @max-[599px]:items-center @max-[599px]:gap-x-3 @max-[599px]:py-3' : ''
                  }`}
                >
                  <Picture className={`mx-auto mb-2 h-[74px] w-[140px] max-w-full shrink-0 ${across ? '@max-[599px]:mb-0' : ''}`} />
                  <span>
                    <span className="block text-[14px] font-semibold">{name}</span>
                    <span className="block text-[12px] leading-[1.35] text-muted">{line}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {group && (
        <div
          ref={panelRef}
          role="region"
          aria-label={group.name}
          tabIndex={-1}
          // Back to the tiles, not out of Settings (the audit of 2026-12-12).
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            shut()
          }}
          className="absolute z-10 flex origin-top-left flex-col bg-paper outline-none"
          style={place ?? { inset: 0 }}
        >
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <button ref={back} aria-label="Back" onClick={shut} className="nib-tap grid size-8 cursor-pointer place-items-center rounded-full bg-item-hover text-[18px] leading-none">
              ‹
            </button>
            <span className="flex-1 text-[15px] font-semibold">{group.name}</span>
          </div>
          <div className="nib-panel-in min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-8">
            <div className="mx-auto max-w-[560px]">
              <div className="grid h-[132px] place-items-center rounded-2xl border border-line bg-ink/[0.035]">
                <group.Picture className="h-[100px] w-[190px] max-w-full" />
              </div>
              <ul className="mt-2">
                {group.items.map(({ name, line }) => (
                  <li key={name} className="border-t border-line py-3 first:border-t-0">
                    <div className="text-[14.5px] font-semibold">{name}</div>
                    <div className="mt-0.5 text-[13px] leading-[1.45] text-muted">{line}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** The nearest box round `element` that scrolls: Settings' page. */
function scrollerOf(element: HTMLElement | null): HTMLElement | null {
  for (let at = element?.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at)
    if (overflowY === 'auto' || overflowY === 'scroll') return at
  }
  return null
}

function describePlan(entitlement: Entitlement, products: PlusProduct[]): string {
  const product = products.find((candidate) => candidate.id === entitlement.productId)
  const plan = product ? `${PERIOD[product.period]} plan` : 'Your plan'
  if (entitlement.expiresAt === undefined) return `${plan}.`
  const date = new Date(entitlement.expiresAt).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return entitlement.willRenew === false ? `${plan}, ends ${date}.` : `${plan}, renews ${date}.`
}
