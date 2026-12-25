import { useEffect, useLayoutEffect, useRef, type ComponentProps, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { macApp, touchApp } from '../lib/platform'
import { holdUnder, up } from '../lib/holdUnder'

type Focusable = RefObject<HTMLElement | null>

/**
 * Focus comes here once whatever opened this has let go of it: Commands hands
 * it back to the writing as it closes (effects clean up before they run, and
 * this is why nothing under a sheet is `autoFocus`), and typing would go
 * there, behind this. It goes back on closing, or everything typed afterwards
 * goes to document.body and is silently dropped. Refocusing a detached node
 * is a no-op, so commands that do remount the editor still let it claim focus
 * itself. Not back if it has gone somewhere of its own since, as a stamp's
 * page hands it back to the stamp.
 *
 * Not on iPhone and iPad: handing focus back there raises the keyboard the
 * writer did not ask for. They tap in to type. `onTouch`: a sheet the writer
 * has just opened still takes it there, on itself or a button, which raises
 * nothing and lets a keyboard that's up go down, or on the field it opened to
 * have typed into. And one that comes up unasked, as the coins do, takes it on
 * itself: no field has it then (lib/quiet), and it's how VoiceOver learns the
 * card is there.
 *
 * Up, it holds what's under it out of reach (holdUnder), once it has the focus
 * and let go only as that goes back, which an inert page wouldn't take.
 */
function useFocusBack(sheet: Focusable, target: Focusable | null, onTouch: boolean) {
  useEffect(() => {
    if (touchApp) {
      if (onTouch) target?.current?.focus()
      return holdUnder(sheet)
    }
    const before = document.activeElement
    target?.current?.focus()
    const letGo = holdUnder(sheet)
    return () => {
      letGo()
      const lost = !document.activeElement || document.activeElement === document.body
      if (!lost || !(before instanceof HTMLElement)) return
      // Gone meanwhile, as the bar's features button once Settings leaves it two to show (the audit of 19 December): the gear that's seen.
      const seen = (one: HTMLElement) => one.getClientRects().length > 0 && getComputedStyle(one).visibility !== 'hidden'
      const to = before.isConnected ? before : [...document.querySelectorAll<HTMLElement>('[data-lands="settings"]')].find(seen)
      to?.focus()
    }
  }, [sheet, target, onTouch])
}

/**
 * Tab goes round inside a sheet, from control to control. Left to itself it
 * walks out to the browser or the body, and WebKit's skips buttons, which on a
 * sheet of them is at once. The writing is a stop too, for the page below,
 * but not a link in it.
 */
function keepTabIn(event: Pick<KeyboardEvent, 'shiftKey' | 'preventDefault'>, sheet: HTMLElement) {
  const stops = [...sheet.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex="0"], [contenteditable="true"]')].filter((stop) => (stop.tabIndex >= 0 || stop.matches('[contenteditable="true"]:not([tabindex])')) && !stop.matches(':disabled') && !stop.closest('[inert]') && !stop.parentElement?.closest('[contenteditable="true"]') && stop.getClientRects().length > 0)
  event.preventDefault()
  let at = stops.indexOf(document.activeElement as HTMLElement)
  // From a control inside one, as a code block's language is inside the writing: on from the writing, or back to it.
  // It went to the first on the page (the close of the audit of 2026-11-29).
  const holder = at < 0 ? stops.findIndex((stop) => stop.contains(document.activeElement)) : -1
  if (holder >= 0) at = event.shiftKey ? holder + 1 : holder
  stops[event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length]?.focus()
}

/**
 * In the Mac app, Tab goes round the page the same way while no sheet is up
 * (the audit of 2026-11-29): WebKit's own reaches only fields, so the library,
 * Stampbook, Market and Settings, all buttons, were out of Tab's reach.
 * WKWebView's tabFocusesLinks would do it, but Mac Catalyst hasn't it. Not a
 * Tab the writing took for itself (a list's indent), nor ⌃Tab (the tabs).
 *
 * A Tab typed in the writing stays there (the owner's decision of 1
 * December): it went on to the word count, and the next Space opened its
 * form. What the writing does with Tab itself it still does: a list indents,
 * a table goes to the next cell, a screenplay's line changes. The way out is
 * Escape, then Tab or Shift+Tab, as in a code editor; and the writing reached
 * by Tab on the way round is passed by the next, till something is typed or
 * clicked there. ⌘K and ⌘F leave it too.
 */
if (macApp) {
  // An Escape Nib has used isn't macOS's to use as well: it takes the keyboard from the page. The next menu opened hadn't it,
  // for Escape to close or the arrows to go round, nor had Settings' search, emptied (the Mac check of 23 December). Not one
  // that ends a word being composed.
  const keep = (event: globalThis.KeyboardEvent) => {
    if (!event.isComposing) event.preventDefault()
  }
  const inWriting = () => document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable
  let goesOn = false
  window.addEventListener('focusin', () => (goesOn = false), true)
  window.addEventListener('pointerdown', () => (goesOn = false), true)
  // Caught first, on the way down: once it goes on, a list's Tab doesn't keep it.
  window.addEventListener(
    'keydown',
    (event) => {
      // Stopped on its way up by what used it, it never comes to the listener below.
      if (event.key === 'Escape') {
        const stop = event.stopPropagation
        event.stopPropagation = () => {
          keep(event)
          stop.call(event)
        }
      }
      if (!inWriting() || up.length > 0) return
      if (event.key === 'Tab' && goesOn && !event.ctrlKey && !event.metaKey) {
        event.stopPropagation()
        keepTabIn(event, document.body)
        goesOn = inWriting()
      } else if (!['Tab', 'Shift', 'Alt', 'Control', 'Meta'].includes(event.key)) goesOn = false
    },
    true,
  )
  window.addEventListener('keydown', (event) => {
    // The way out, once nothing in the writing has used the Escape for itself: one that closed its link picker, or
    // a note being read, isn't it, and the Tab after that one is still the writing's (the check of the picks).
    if (event.key === 'Escape' && !event.defaultPrevented) goesOn = true
    if (event.key === 'Escape') keep(event)
    if (event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.metaKey || up.length > 0) return
    if (inWriting()) return event.preventDefault()
    keepTabIn(event, document.body)
    goesOn = inWriting()
  })
}

/**
 * How long a press outside a sheet come up unasked reaches nothing: a tap on its
 * way to what was under it as it came up isn't taken as closing it (the owner's
 * word, 14 December, after the first tap after launch answered a question unseen).
 * Timed by performance.now, which the device's clock set back doesn't stop.
 */
const UNASKED_MS = 1000

/**
 * The keys held in the first second of a sheet held 'whole', as taps are: those that close it, pick or press (the owner's
 * word, 14 December). Space too, as it goes down: let through, it makes a button ready to press, and WebKit keeps it so
 * after the focus has gone, for a Space let go on it later to press it (the break test of 14 December, after the round).
 */
const HELD_KEYS = new Set(['Escape', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/**
 * What every sheet over the page is: an overlay, pressed to close, holding a
 * modal dialog that closes with Escape and takes the keyboard (useFocusBack).
 * `top` and `z` place the usual card, under a light tint; `overlay` is for a
 * sheet of another kind, centred or on a darker one, in place of all that.
 */
export function Sheet({
  label,
  onClose,
  top = 'pt-[18vh]',
  z = 'z-50',
  // It scrolls: a phone on its side is shorter than most cards.
  overlay = `flex justify-center overflow-y-auto overscroll-contain bg-ink/10 pb-[max(1rem,env(safe-area-inset-bottom))] ${z} ${top}`,
  focus,
  focusOnTouch = false,
  pressOutside = true,
  unasked = false,
  onEscape,
  ref,
  className = '',
  onKeyDown,
  children,
  ...dialog
}: {
  label?: string
  onClose: () => void
  top?: string
  z?: string
  overlay?: string
  /** What takes the focus: the sheet itself unless said, and null for nothing. */
  focus?: Focusable | null
  focusOnTouch?: boolean
  /** Whether pressing outside it closes it. */
  pressOutside?: boolean
  /**
   * Come up of its own accord (lib/useUnprompted): a press outside it in its first second (UNASKED_MS) reaches nothing;
   * 'whole', nor does a tap on it, for one so large a tap meant for what was under it lands on it, nor Escape, an arrow
   * key or Return (HELD_KEYS).
   */
  unasked?: boolean | 'whole'
  /** What Escape does, where it isn't closing it: a page back, in Settings. */
  onEscape?: () => void
  ref?: RefObject<HTMLDivElement | null>
} & Omit<ComponentProps<'div'>, 'ref'>) {
  const own = useRef<HTMLDivElement>(null)
  const sheet = ref ?? own
  // When it came up: as it's put on the screen, before anything can be pressed there.
  const came = useRef(Infinity)
  useLayoutEffect(() => void (came.current = performance.now()), [])
  // The press's own default would clear the focus just handed back.
  const early = () => Boolean(unasked) && performance.now() - came.current < UNASKED_MS
  // A press on it begun in its first second, let go after it, is as early: it's where it was begun that it was meant for.
  const begunEarly = useRef(false)
  // So is a key pressed in its first second and held past it: its repeats, and what's done as it's let go (a Space's press).
  const keysEarly = useRef(new Set<string>())
  const holds = (event: { key: string; repeat: boolean }) => {
    if (unasked !== 'whole') return false
    if (!event.repeat) keysEarly.current[early() ? 'add' : 'delete'](event.key)
    return HELD_KEYS.has(event.key) && (early() || keysEarly.current.has(event.key))
  }
  // Escape and Tab with the focus nowhere, as when the button pressed has gone with what Settings was showing: they reach no sheet by themselves.
  const escape = useRef(onEscape ?? onClose)
  escape.current = onEscape ?? onClose
  const holding = useRef(holds)
  holding.current = holds
  useEffect(() => {
    const lostKey = (event: globalThis.KeyboardEvent) => {
      if (document.activeElement !== document.body || up.at(-1) !== sheet || !sheet.current || holding.current(event)) return
      if (event.key === 'Escape') escape.current()
      else if (event.key === 'Tab') keepTabIn(event, sheet.current)
    }
    window.addEventListener('keydown', lostKey)
    return () => window.removeEventListener('keydown', lostKey)
  }, [sheet])
  useFocusBack(sheet, focus === undefined ? sheet : focus, focusOnTouch)
  const pressed = (event: MouseEvent) => {
    event.preventDefault()
    if (early()) return
    onClose()
  }
  return (
    <div className={`nib-overlay fixed inset-0 ${overlay}`} onMouseDown={pressOutside ? pressed : undefined}>
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        onPointerDownCapture={unasked === 'whole' ? () => void (begunEarly.current = early()) : undefined}
        onClickCapture={
          unasked === 'whole'
            ? (event) => {
                const wasEarly = early() || begunEarly.current
                begunEarly.current = false
                if (!wasEarly) return
                event.preventDefault()
                event.stopPropagation()
              }
            : undefined
        }
        onKeyDownCapture={
          unasked === 'whole'
            ? (event) => {
                if (!holds(event)) return
                event.preventDefault()
                event.stopPropagation()
              }
            : undefined
        }
        onKeyUpCapture={
          unasked === 'whole'
            ? (event) => {
                if (!keysEarly.current.delete(event.key)) return
                event.preventDefault()
                event.stopPropagation()
              }
            : undefined
        }
        onKeyDown={(event) => {
          if (event.key === 'Escape') (onEscape ?? onClose)()
          if (event.key === 'Tab') keepTabIn(event, event.currentTarget)
          onKeyDown?.(event)
        }}
        className={`outline-none ${className}`}
        {...dialog}
      >
        {children}
      </div>
    </div>
  )
}
