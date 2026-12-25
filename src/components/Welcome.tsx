import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { FEATURES_HERE } from '../lib/featureList'
import { FEATURES, setFeatures, startAs, useFeatures, type Features } from '../lib/features'
import { IMPORT_ACCEPT } from '../lib/importApps'
import { readJson, writeJson } from '../lib/jsonStorage'
import { LETTERS_OFF_LINE, LETTERS_SWITCH, LETTERS_WELCOME_LINE, setLetters, useLetters } from '../lib/letters'
import { lock, type LockStatus } from '../lib/lock'
import { motion } from '../lib/motion'
import { keptHere, yoursHere } from '../lib/onlyHere'
import { nativeApp } from '../lib/platform'
import { markWriterTypeAsked, writerTypeAsked } from '../lib/writerTypeAsked'
import { MailboxIcon } from './Mailbox'
import { Switch } from './SettingsParts'
import { Sheet } from './Sheet'
import { WriterType } from './WriterType'

/**
 * The first thing a new device sees (App: an empty library with sync off):
 * two pages to swipe through, each drawn as it comes into view: what kind of
 * writer this is (components/WriterType: each kind's start, and every switch
 * of lib/features to change there), with Skip to a note at once; then what
 * Nib is, yours on this device (copy draft §40).
 * The three ways in stay below them both: a new note, the writing from another
 * device, or another app's notes. Full screen on a phone; on a wider screen,
 * each page's picture on one side and its words on the other. Once only
 * (lib/newDevice).
 */

/** The switches as the device had them, and as the welcome started them (a note-taker's): `toSync`'s. */
type Start = { before: Features; after: Features }
const START = 'nib-welcome-start'

/** Each part rises in turn (index.css .nib-hello), this long after its page is shown. */
const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** The Private point's last words: the lock as the device has it. Nothing till the device has said. */
function lockLine(status: LockStatus | null): string {
  if (!status) return ''
  const secret = status.device === 'Mac' ? 'your password' : 'your passcode'
  const biometry = { faceID: 'Face ID', touchID: 'Touch ID', opticID: 'Optic ID', none: secret }[status.biometry]
  return ` Lock it with ${biometry}.`
}

type Point = {
  title: string
  line: string
  icon: ReactNode
  /** A switch at the row's end, and what's said under the row while it's off. */
  toggle?: { on: boolean; set: (on: boolean) => void; off: string }
}

const card =
  'rounded-xl bg-paper px-[15px] py-4 shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_14px_30px_rgba(24,68,118,0.14)] dark:bg-item-active dark:shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_14px_30px_rgba(0,0,0,0.45)]'
const label = 'text-[9px] font-semibold tracking-[0.08em] text-muted uppercase'

export function Welcome({
  onStart,
  onSync,
  onImport,
  onClose,
}: {
  /** A new note, ready to type into. */
  onStart: () => void
  onSync: () => void
  onImport: (files: File[]) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [unlock, setUnlock] = useState<LockStatus | null>(null)
  const [current, setCurrent] = useState(0)
  // Pages drawn so far: each one's picture plays the first time it's shown.
  const [shown, setShown] = useState<number[]>([0])

  const features = useFeatures()
  const letters = useLetters()
  // A new device starts as a note-taker: ticked on the first page on every device, and what Skip leaves on (the owner's
  // word, 14 December). Nib as it was, nearly everything on, was no kind's start: Custom. Inkwell is left unasked, off
  // as a note-taker has it, to be offered later as ever. Once: should the welcome come back before it was left, what
  // was picked stays. And seen, the kinds aren't asked again in a sheet of their own (lib/writerTypeAsked).
  // Kept on the device, not in memory: iOS may end Nib mid-welcome, and the welcome opened again still knows them.
  const startPlain = useEffectEvent(() => {
    if (!writerTypeAsked()) {
      const start: Start = { before: features, after: startAs('notes', features, FEATURES_HERE) }
      writeJson(START, start)
      setFeatures(start.after)
    }
    markWriterTypeAsked()
  })
  // Syncing from another device, a writer isn't starting out: the switches go back to how this device had them, unless
  // they've picked since, and what their library was made with is turned on as it comes (components/SyncPanel,
  // lib/madeWith). Not a note-taker's start (the owner's word, 14 December).
  function toSync() {
    const start = readJson<Start | null>(START, null)
    if (start && FEATURES.every((feature) => features[feature] === start.after[feature])) setFeatures(start.before)
    onSync()
  }

  useEffect(() => {
    if (nativeApp) void lock.status().then(setUnlock, () => {})
    startPlain()
  }, [])

  // Next goes on the last page; if it had focus, the welcome keeps it, or the arrow keys and Escape would stop.
  useEffect(() => {
    if (!dialog.current?.contains(document.activeElement)) dialog.current?.focus()
  }, [current])

  function show(page: number) {
    setCurrent(page)
    setShown((pages) => (pages.includes(page) ? pages : [...pages, page]))
  }

  // Where Next, a dot or an arrow key is taking the track, until it's there:
  // a smooth scroll passes the pages between, which aren't where it's going.
  const heading = useRef<{ page: number; until: number } | null>(null)

  // Swiped, or scrolled there: whichever page fills most of the view.
  function onScroll() {
    const element = track.current
    if (!element || !element.clientWidth) return
    const page = Math.round(element.scrollLeft / element.clientWidth)
    const going = heading.current
    if (going && Date.now() < going.until) {
      if (Math.abs(element.scrollLeft - going.page * element.clientWidth) < 2) heading.current = null
      return
    }
    heading.current = null
    if (page !== current) show(page)
  }

  function go(page: number) {
    const next = Math.max(0, Math.min(PAGES - 1, page))
    const element = track.current
    if (element) {
      // Given up on after a second, should a swipe take over on the way.
      heading.current = { page: next, until: Date.now() + 1000 }
      element.scrollTo({ left: next * element.clientWidth, behavior: motion() ? 'smooth' : 'auto' })
    }
    show(next)
  }

  const pages: {
    title: string
    line: string
    points: Point[]
    /** In place of points: the kinds of writer (components/WriterType). */
    body?: ReactNode
    art: ReactNode
    /** On a phone, a smaller picture: all its points in view on a standard iPhone, without scrolling (the owner's word, 14 December), the letters' row too (1.20.0). */
    smallArt?: boolean
  }[] = [
    {
      title: 'Welcome to Nib',
      line: 'How do you write? Pick where to start. Everything under it is yours to turn on or off, here and later in Settings → Features.',
      points: [],
      body: <WriterType />,
      art: <Kinds />,
    },
    {
      title: yoursHere(),
      line: 'A quiet place to write, with nothing to set up.',
      points: [
        {
          title: 'No account',
          line: 'Nothing to sign up for. Open Nib and write.',
          icon: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
        },
        {
          title: 'Works offline',
          line: 'Writing, saving and searching need no connection.',
          icon: <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.25 4.25 0 0 0 7 18zM4 4l16 16" />,
        },
        {
          title: 'Private',
          // Every way it can leave, as Settings says them (the audit of 2026-11-29).
          line: `Your writing leaves only if you share a draft, turn on sync, post it to a writing group, send it to your blog or back it up to a folder elsewhere.${lockLine(unlock)}`,
          icon: (
            <>
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </>
          ),
        },
        {
          ...keptHere(),
          icon: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
        },
        // Letters after an update, on unless turned off here (lib/letters).
        {
          title: LETTERS_SWITCH,
          line: LETTERS_WELCOME_LINE,
          icon: <MailboxIcon size={18} />,
          toggle: { on: letters.on, set: setLetters, off: LETTERS_OFF_LINE },
        },
      ],
      art: <Locked />,
      smallArt: true,
    },
  ]

  const quiet = 'nib-tap flex min-h-9 cursor-pointer items-center px-2.5 text-center text-[13px] text-muted hover:text-ink max-lg:min-h-11 phone:text-[13.5px]'

  return (
    <Sheet
      ref={dialog}
      aria-labelledby="nib-welcome-title"
      onClose={onClose}
      overlay="z-50 flex items-center justify-center bg-black/30 backdrop-blur-[3px] phone:bg-shell phone:backdrop-blur-none"
      focusOnTouch
      pressOutside={false}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') go(current + 1)
        else if (event.key === 'ArrowLeft') go(current - 1)
      }}
      className="nib-pop nib-wide-sheet flex max-h-[calc(100dvh-2rem)] w-[min(820px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[18px] bg-paper text-ink shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_30px_80px_rgba(10,20,40,0.28)] phone:h-full phone:max-h-none phone:w-full phone:rounded-none phone:bg-shell phone:pt-[env(safe-area-inset-top)] phone:pr-[env(safe-area-inset-right)] phone:pb-[env(safe-area-inset-bottom)] phone:pl-[env(safe-area-inset-left)] phone:shadow-none"
    >
      <div
        ref={track}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pages.map((page, i) => (
          <section
            key={page.title}
            aria-label={`${i + 1} of ${PAGES}`}
            aria-hidden={i !== current}
            // Out of Tab's way too: page 2's boxes held it, or were a stop from any page (the audit of 2026-12-12).
            inert={i !== current}
            data-page={i}
            className="flex w-full shrink-0 snap-start snap-always phone:overflow-y-auto [@media(max-width:639px)_and_(min-height:501px)]:flex-col"
          >
            {/* Drawn afresh the first time the page is shown, so its picture plays then. */}
            <div key={shown.includes(i) ? 'shown' : 'waiting'} className={`contents ${shown.includes(i) ? '' : '[&>*]:invisible'}`}>
              {/* On a phone the picture stands over the words; on its side, beside them, as on a wider screen. On a screen
                  as short as a phone's on its side, or the first iPhone SE's, a smaller picture: over them, it left
                  room only for the title, and on its side for none of it, with nothing to say the page scrolled (the
                  audit of 2026-11-29). */}
              <div className={`flex min-h-[290px] w-[330px] shrink-0 items-center justify-center bg-plus-wash [-webkit-text-size-adjust:100%] phone:mt-4 phone:min-h-[260px] phone:bg-transparent ${page.smallArt ? 'phone:[zoom:0.3]' : 'phone:[@media(max-height:600px)]:[zoom:0.75]'} [@media(max-width:639px)_and_(min-height:501px)]:w-full`}>
                {page.art}
              </div>
              {/* Upright on a screen as short as the first iPhone SE's, less room over the words and between them and the
                  points: page 3's line, every way the writing leaves, took the room the smaller picture gave, and only a
                  sliver of its first point showed, saying nothing of more below (the close of the audit of 2026-11-29). */}
              {/* The kinds of writer and their switches are longer than the sheet is tall: that page's words scroll, where a phone's whole page does. */}
              <div className={`flex min-w-0 flex-1 flex-col px-11 pt-11 pb-2 phone:px-7 phone:pt-3 [@media(max-width:639px)_and_(min-height:501px)_and_(max-height:600px)]:pt-1 ${page.body ? 'overflow-y-auto overscroll-contain phone:overflow-visible' : ''}`}>
                {i === 0 ? (
                  <h1 id="nib-welcome-title" className="nib-hello text-[30px] leading-[1.1] font-bold tracking-[-0.025em]" style={after(350)}>
                    {page.title}
                  </h1>
                ) : (
                  <h2 className="nib-hello text-[26px] leading-[1.15] font-bold tracking-[-0.025em]" style={after(150)}>
                    {page.title}
                  </h2>
                )}
                <p className="nib-hello mt-2.5 text-[15px] leading-[1.5] text-muted phone:text-[15.5px] phone:leading-[1.45]" style={after(i === 0 ? 420 : 220)}>
                  {page.line}
                </p>
                {page.body ? (
                  <div className="nib-hello mt-6 pb-3 phone:mt-5" style={after(i === 0 ? 500 : 300)}>
                    {page.body}
                  </div>
                ) : (
                  <ul className="mt-7 flex flex-col gap-[18px] phone:mt-4 phone:gap-3 [@media(max-width:639px)_and_(min-height:501px)_and_(max-height:600px)]:mt-2">
                    {page.points.map((point, j) => (
                      <li key={point.title} className="nib-hello flex flex-wrap items-center gap-x-[13px]" style={after((i === 0 ? 500 : 300) + j * 60)}>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-plus-wash text-plus-ink [--nib-mailbox-face:var(--color-plus-wash)]">
                          {point.toggle ? (
                            point.icon
                          ) : (
                            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                              {point.icon}
                            </svg>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14.5px] font-semibold phone:text-[15px]">{point.title}</div>
                          <div className="mt-px text-[13px] text-muted phone:text-[13.5px]">{point.line}</div>
                        </div>
                        {point.toggle && (
                          <>
                            <Switch
                              on={point.toggle.on}
                              label={point.title}
                              onClick={() => {
                                const turnedOff = point.toggle?.on
                                point.toggle?.set(!turnedOff)
                                // Turned off, what it says under it is brought into sight: the row is the page's last, and on a phone,
                                // where the page scrolls, the line was half cut at its foot (the hand test of 16 December).
                                const scroller = track.current?.children[i]
                                if (turnedOff) requestAnimationFrame(() => scroller?.scrollTo({ top: scroller.scrollHeight, behavior: motion() ? 'smooth' : 'auto' }))
                              }}
                            />
                            {/* Kept in the page, empty while on, so that turning it off is read out. */}
                            <p role="status" className={point.toggle.on ? 'sr-only' : 'mt-1 w-full pl-[49px] text-[12.5px] leading-[1.45] text-muted phone:text-[13px]'}>
                              {point.toggle.on ? '' : point.toggle.off}
                            </p>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* The same below every page: where you are, and the three ways in. */}
      <div className="nib-hello flex items-center gap-4 px-11 pt-4 pb-[26px] max-lg:flex-col max-lg:items-stretch max-lg:gap-2 phone:px-7 phone:pt-3 phone:pb-3" style={after(720)}>
        {/* 44 points apart on touch, each a finger's whole width (the audit of 2026-11-29). */}
        <div className="flex items-center gap-1 max-lg:justify-center pointer-coarse:gap-5">
          {pages.map((page, i) => (
            <button
              key={page.title}
              aria-label={`Page ${i + 1} of ${PAGES}`}
              aria-current={i === current ? 'step' : undefined}
              onClick={() => go(i)}
              className="nib-tap flex size-6 cursor-pointer items-center justify-center"
            >
              <span className={`block h-1.5 rounded-full transition-all ${i === current ? 'w-4 bg-ink' : 'w-1.5 bg-line'}`} />
            </button>
          ))}
        </div>
        <span className="flex-1 max-lg:hidden" />
        <div className="flex flex-wrap items-center justify-center max-lg:order-last phone:-mx-7">
          <button onClick={toSync} className={quiet}>
            Sync from another device
          </button>
          <span aria-hidden="true" className="text-[13px] text-muted">
            ·
          </span>
          <label className={`${quiet} focus-within:text-ink`}>
            Import notes
            <input
              type="file"
              accept={IMPORT_ACCEPT}
              multiple
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                event.target.value = ''
                if (files.length) onImport(files)
              }}
            />
          </label>
        </div>
        {/* Next to the page about Nib, or Skip it to a note at once; from there, Start writing (copy draft §40). */}
        <div className="flex items-center gap-2">
          {current < PAGES - 1 && (
            <button onClick={onStart} className={quiet}>
              Skip
            </button>
          )}
          <button
            onClick={current < PAGES - 1 ? () => go(current + 1) : onStart}
            className="nib-tap h-10 cursor-pointer rounded-[10px] bg-ink px-5 text-[14px] font-semibold whitespace-nowrap text-paper max-lg:h-11 max-lg:flex-1 phone:h-[52px] phone:rounded-[14px] phone:text-[16px]"
          >
            {current < PAGES - 1 ? 'Next' : 'Start writing'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

const PAGES = 2

/** What else there is to write: a book's chapters, a scene of a script, a list half ticked. */
function Kinds() {
  return (
    <div role="img" aria-label="A book’s chapters, a scene of a screenplay and a list of to-dos" className="relative h-[250px] w-[316px]">
      <div className="nib-hello absolute top-[30px] left-[2px]" style={after(50)}>
        <div className={`h-[150px] w-[132px] -rotate-[8deg] ${card}`}>
          <div className={label}>Book</div>
          <div className="mt-1.5 mb-[7px] text-[13px] font-semibold">The Keeper</div>
          {['One', 'Two', 'Three', 'Four'].map((chapter) => (
            <div key={chapter} className="text-[9.5px] leading-[1.7] text-ink/75">
              Chapter {chapter.toLowerCase()}
            </div>
          ))}
        </div>
      </div>
      <div className="nib-hello absolute top-[8px] left-[102px]" style={after(180)}>
        <div className={`h-[176px] w-[150px] rotate-[2deg] ${card}`}>
          <div className={label}>Screenplay</div>
          <div className="mt-2 font-mono text-[8.5px] leading-[1.55] text-ink/80">
            <div className="font-semibold">INT. LIGHTHOUSE – NIGHT</div>
            <div className="mt-1.5">Mara climbs the last step.</div>
            <div className="mt-1.5 pl-[44px]">MARA</div>
            <div className="pl-[22px]">Still burning.</div>
          </div>
        </div>
      </div>
      <div className="nib-hello absolute top-[128px] left-[172px]" style={after(310)}>
        <div className={`w-[140px] rotate-[7deg] ${card}`}>
          <div className={label}>Note</div>
          <div className="mt-1.5 mb-1.5 text-[13px] font-semibold">Before Friday</div>
          {[
            ['Oil for the lamp', true],
            ['Post the chapter', false],
            ['Call Ann', false],
          ].map(([item, done]) => (
            <div key={String(item)} className="flex items-center gap-1.5 text-[9.5px] leading-[1.8] text-ink/75">
              <span className={`flex size-[9px] items-center justify-center rounded-[2.5px] border border-ink/40 ${done ? 'bg-ink/70' : ''}`} />
              <span className={done ? 'line-through opacity-60' : ''}>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** A note with its words hidden, and a lock closing over it. */
function Locked() {
  return (
    <div role="img" aria-label="A note, its words hidden, locked" className="relative h-[250px] w-[316px]">
      <div className="nib-hello absolute top-[34px] left-[58px]" style={after(50)}>
        <div className={`h-[190px] w-[200px] -rotate-3 ${card}`}>
          <div className={label}>Note</div>
          <div className="mt-1.5 mb-[9px] text-[13px] font-semibold">Diary</div>
          {[92, 100, 80, 96, 64].map((width, i) => (
            <div key={i} className="mb-[9px] h-[7px] rounded-full bg-ink/12" style={{ width: `${width}%` }} />
          ))}
        </div>
      </div>
      <div className="nib-hello absolute top-[118px] left-[196px]" style={after(300)}>
        <div className="flex size-[64px] items-center justify-center rounded-2xl bg-ink text-paper shadow-[0_10px_24px_rgba(10,20,40,0.25)]">
          <svg aria-hidden="true" width="30" height="34" viewBox="0 0 30 34" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <path className="nib-welcome-shackle" d="M8 15V10a7 7 0 0 1 14 0v5" />
            <rect x="4" y="15" width="22" height="16" rx="4" fill="currentColor" stroke="none" />
          </svg>
        </div>
      </div>
    </div>
  )
}
