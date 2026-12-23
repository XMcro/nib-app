import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { type Editor, useEditorState } from '@tiptap/react'
import { watchMotion } from '../lib/deviceMotion'
import { motion } from '../lib/motion'
import { touchApp } from '../lib/platform'
import { ANOTHER_IDEA, RIBBON_LABEL, nextIdea, sawIdea } from '../lib/ribbon'
import { STILL, TICK, aim, cloth, drawn, nudge, settled, step, type Pull } from '../lib/ribbonCloth'

/**
 * The ribbon on a new note, as the owner approved it on 14 December: a bookmark in the look's accent hung under the top
 * of the page at the right of the text, lying on the page as cloth and sliding a little as the iPhone or iPad tilts and
 * moves (lib/ribbonCloth, lib/deviceMotion). A tap, or a pull down, takes it up out of sight with a tug, and an idea to
 * begin from slides in at the bottom right, pushed across the paper as fabric is, over the count; a tap on that, another.
 * The first letter typed takes away whichever is out, as a tap does. The idea is never put in the note. With less motion
 * asked for, each only fades.
 */

/** Its length lying on the page, and half its width. */
const REST = 58
const HALF = 6
/** The box it's drawn in, with its pin at the top's middle: room to swing either side, and to be pulled down. */
const WIDE = 240
const TALL = 210
const PIN = WIDE / 2
/** Pulled this far, it's let go up and brings an idea out; and it's pulled no further than this. */
const PULLED = REST + 28
const LONGEST = 175
/** How far in from the text's right edge it hangs. */
const INSET = 14
/** Its middle, kept this far in from the screen's edges and the top, so all of it shows however the device is turned. */
const EDGE = HALF + 1
/** A finger that moves this far or less on it is tapping, as a finger's tap does move a little: further, it's pulling. */
const SLOP = 10
/** The click a pull let go brings comes within this, in milliseconds: it's the pull's, not a tap. */
const PULL_CLICK = 500

/** The idea's strip: where its notched end stops, its margin above and below, and its ripple's length. */
const SL = 4
const MARGIN = 6
const WAVE = 84
const STOPS = 24
/** A reading that moves it: anything less, friction holds, and the cloth needn't be stepped for it. */
const MOVES = { down: 0.015, push: 80 }

type Slide = { in: boolean; from: number; to: number; T: number; t: number }

const f = (v: number) => v.toFixed(1)

/** `away`: focus mode, begun after its note opened; it goes then, as at the first letter. */
export function Ribbon({ editor, away = false }: { editor: Editor; away?: boolean }) {
  // Only on a note with nothing in it yet, as it's opened.
  const [hung] = useState(() => editor.state.doc.textContent === '')
  /** Out and waiting; an idea showing; going, after the first letter; and gone. */
  const [stage, setStage] = useState<'hung' | 'idea' | 'going' | 'gone'>('hung')
  const [idea, setIdea] = useState('')
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null)
  const [stripWide, setStripWide] = useState(0)
  const [textTall, setTextTall] = useState(0)
  /** Its note on screen: not under App's library or a sheet, which hold what's under them out of reach (inert). */
  const [shown, setShown] = useState(false)
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const focused = useEditorState({ editor, selector: ({ editor }) => editor.isFocused })
  /** The stage as the animation reads it, between renders. */
  const staged = useRef(stage)
  const actions = useRef<{
    open: () => void
    another: () => void
    drop: () => void
    leave: () => void
    grab: (x: number, y: number) => void
    move: (x: number, y: number) => void
    release: (cancelled?: boolean) => void
  } | null>(null)
  const pinAt = useRef(pin)
  useEffect(() => {
    pinAt.current = pin
    // Its button put where it lies, for where it hangs now.
    live.current.wake()
  }, [pin])

  const ribbonGroup = useRef<SVGGElement>(null)
  const rBase = useRef<SVGPathElement>(null)
  const rClip = useRef<SVGPathElement>(null)
  const rShade = useRef<SVGPathElement>(null)
  const rEdgeL = useRef<SVGPathElement>(null)
  const rEdgeR = useRef<SVGPathElement>(null)
  const rShadow = useRef<SVGFEDropShadowElement>(null)
  const rGradient = useRef<SVGLinearGradientElement>(null)
  const stripGroup = useRef<SVGGElement>(null)
  const sBase = useRef<SVGPathElement>(null)
  const sShade = useRef<SVGPathElement>(null)
  const sEdgeT = useRef<SVGPathElement>(null)
  const sEdgeB = useRef<SVGPathElement>(null)
  const sSheen = useRef<SVGPathElement>(null)
  const sGradient = useRef<SVGLinearGradientElement>(null)
  const sheen = useRef<SVGLinearGradientElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const ribbonButton = useRef<HTMLButtonElement>(null)
  const anotherButton = useRef<HTMLButtonElement>(null)
  /** The idea in the strip, as the animation reads it, between renders. */
  const ideaNow = useRef('')

  // What moves, kept outside React: stepped 120 times a second and drawn each frame, and asleep when nothing moves.
  const live = useRef({
    c: cloth(PIN, 0),
    pull: STILL as Pull,
    slept: STILL as Pull,
    out: false,
    busy: false,
    held: null as null | { from: { x: number; y: number }; on: boolean },
    /** When a pull was last let go (performance.now()). */
    pulled: -Infinity,
    /** Opened from the keyboard: its place goes to Another idea as the idea comes. */
    refocus: false,
    stripOn: false,
    swapping: false,
    textOn: false,
    lead: 0,
    A: 0,
    phase: 0,
    slide: null as Slide | null,
    settleT: -1,
    sheenT: -1,
    nudgeT: -1,
    wide: 0,
    tall: 0,
    wake: () => {},
    timers: new Set<ReturnType<typeof setTimeout>>(),
  })

  // Where it hangs: under the top of the writing's scroller, in from the right edge of the text.
  useLayoutEffect(() => {
    if (!hung) return
    const scroller = editor.view.dom.closest<HTMLElement>('[data-scroll]')
    const place = () => {
      const text = editor.view.dom.getBoundingClientRect()
      const top = scroller?.getBoundingClientRect().top ?? 0
      const at = { x: Math.round(text.right - INSET), y: Math.round(top) }
      setPin(at)
      // On the screen and in the box it's drawn in, however the device is turned: on a phone on its side, its end went
      // past the screen's edge, and further, up over the top out of sight (the break test of 14 December, L6).
      const across = document.documentElement.clientWidth
      live.current.c.bounds = { left: Math.max(EDGE, PIN - at.x + EDGE), right: Math.min(WIDE - EDGE, across - at.x + PIN - EDGE), top: EDGE }
    }
    place()
    const watching = new ResizeObserver(place)
    if (scroller) watching.observe(scroller)
    watching.observe(editor.view.dom)
    addEventListener('resize', place)
    return () => {
      watching.disconnect()
      removeEventListener('resize', place)
    }
  }, [editor, hung])

  // The strip's size: as wide as its box, as tall as the idea in it.
  useLayoutEffect(() => {
    const box = strip.current
    const words = text.current
    if (!box || !words) return
    const measure = () => {
      setStripWide(box.clientWidth)
      setTextTall(words.offsetHeight)
    }
    measure()
    const watching = new ResizeObserver(measure)
    watching.observe(box)
    watching.observe(words)
    return () => watching.disconnect()
  }, [hung])
  useEffect(() => {
    const s = live.current
    s.wide = stripWide
    s.tall = textTall
    s.wake()
  }, [stripWide, textTall])

  useEffect(() => {
    if (!hung) return
    const s = live.current
    const still = () => motion() === 0
    const later = (ms: number, then: () => void) => {
      const timer = setTimeout(() => {
        s.timers.delete(timer)
        then()
        s.wake()
      }, ms)
      s.timers.add(timer)
    }
    const SR = () => s.wide + 14
    const SOFF = () => s.wide + 32
    s.lead = SOFF()

    function slide(into: boolean, to: number, T: number) {
      s.slide = { in: into, from: s.lead, to, T, t: 0 }
      s.settleT = -1
    }
    const put = (next: string) => setIdea((ideaNow.current = next))
    function show() {
      if (staged.current === 'going' || staged.current === 'gone') return
      // Its button goes as the idea comes: the keyboard's place, if it's on it, goes to Another idea, not to the page
      // (the break test, L2).
      s.refocus = ribbonButton.current !== null && ribbonButton.current === document.activeElement
      put(nextIdea())
      setStage((staged.current = 'idea'))
      s.stripOn = true
      s.swapping = false
      s.textOn = false
      text.current?.classList.remove('on')
      s.lead = SOFF()
      if (!still()) slide(true, SL, 0.58)
      s.wake()
    }
    function hideIdea() {
      s.wake()
      s.stripOn = false
      s.textOn = false
      text.current?.classList.remove('on')
      if (!still()) slide(false, SOFF(), 0.38)
      else s.lead = SOFF()
    }
    // Lifted off the page, a tug down, then up out of sight: the same for a tap and for the first letter typed.
    function retract(then?: () => void) {
      if (s.busy || !s.out) return
      s.wake()
      s.busy = true
      s.out = false
      s.held = null
      s.c.held = null
      if (still()) {
        s.busy = false
        // Faded out at its length, then taken up, so motion let back in later doesn't bring it back (the break test, L1).
        later(300, () => {
          aim(s.c, 0)
          then?.()
        })
        return
      }
      s.c.liftTo = 1
      aim(s.c, s.c.len + 9, 0.03, 0.85)
      later(130, () => aim(s.c, 0, 0.022, 0.84))
      later(400, () => {
        s.busy = false
        s.c.liftTo = 0
        then?.()
      })
    }
    // Out from under the top, a swing in the air, and down onto the page, where friction takes it.
    function drop() {
      if (s.out || staged.current !== 'hung') return
      s.out = true
      aim(s.c, REST, 0.014, 0.82)
      if (still()) return
      s.c.liftTo = 1
      nudge(s.c, -0.25)
      later(560, () => (s.c.liftTo = 0))
    }
    function open() {
      if (s.stripOn || s.busy || !s.out || (!still() && s.c.len < 14)) return
      retract(show)
    }
    function another() {
      if (!s.stripOn || s.slide || s.swapping) return
      s.wake()
      s.swapping = true
      s.textOn = false
      text.current?.classList.remove('on')
      if (!still()) {
        s.nudgeT = 0
        s.settleT = 0
      }
      later(240, () => {
        put(nextIdea())
        s.swapping = false
        if (!still()) s.sheenT = 0
      })
    }
    function leave() {
      if (staged.current === 'going' || staged.current === 'gone') return
      const showing = s.stripOn
      setStage((staged.current = 'going'))
      if (showing) hideIdea()
      else retract()
      later(700, () => setStage((staged.current = 'gone')))
    }
    actions.current = { open, another, drop, leave, release, grab, move }

    // A finger on it: past SLOP it's held by its end, and let go, it falls back, or past PULLED, goes up and brings out an idea.
    function grab(x: number, y: number) {
      // A new press: a click the last pull didn't bring isn't waited for.
      s.pulled = -Infinity
      if (s.stripOn || s.busy || !s.out) return
      s.held = { from: { x, y }, on: false }
    }
    function move(x: number, y: number) {
      const held = s.held
      if (!held || !pinAt.current) return
      if (!held.on) {
        // A tap that moved a little was taken for a pull, and its click dropped; with less motion asked for, where it
        // can't be pulled, so was every tap that moved at all (the break test, M3).
        if (still() || Math.hypot(x - held.from.x, y - held.from.y) <= SLOP) return
        held.on = true
        s.c.liftTo = 1
      }
      const dx = x - pinAt.current.x
      const dy = y - pinAt.current.y
      const d = Math.hypot(dx, dy) || 1
      const length = Math.min(LONGEST, Math.max(24, d))
      s.c.held = { x: PIN + (dx / d) * length, y: (dy / d) * length }
      s.c.len = s.c.lenTo = length
      s.c.lenV = 0
      s.wake()
    }
    function release(cancelled = false) {
      const held = s.held
      s.held = null
      if (!held?.on) return
      // Let go, it brings a click, which is the pull's; called off, none, so the next click, from Enter, Space or
      // VoiceOver with no press, is a tap (the break test, L8).
      if (!cancelled) s.pulled = performance.now()
      s.c.held = null
      if (s.c.len > PULLED) {
        s.busy = true
        s.out = false
        aim(s.c, 0, 0.03, 0.8)
        later(260, () => {
          s.busy = false
          s.c.liftTo = 0
          show()
        })
      } else {
        aim(s.c, REST, 0.02, 0.86)
        later(320, () => (s.c.liftTo = 0))
      }
      s.wake()
    }

    // The idea: pushed in across the paper, friction slowing it to a stop; the fabric ripples and settles.
    function tickStrip() {
      if (still()) {
        s.lead = SL
        s.A = 0
        s.slide = null
        s.settleT = -1
      } else if (s.slide) {
        const a = s.slide
        a.t += TICK
        const u = Math.min(1, a.t / a.T)
        if (a.in) {
          s.lead = a.to + (a.from - a.to) * (1 - u) * (1 - u)
          s.A = 3.6 * Math.sin(Math.PI * u)
        } else {
          s.lead = a.from + (a.to - a.from) * u * u
          s.A = u < 1 ? 1.6 * u : 0
        }
        s.phase += 0.1
        if (u >= 1) {
          if (a.in) {
            s.settleT = 0
            s.sheenT = 0
          }
          s.slide = null
        }
      }
      if (s.settleT >= 0) {
        s.settleT += TICK
        s.A = 2.2 * Math.exp(-s.settleT / 0.22) * Math.cos(s.settleT * 16)
        s.phase += 0.04
        if (s.settleT > 1.2) {
          s.settleT = -1
          s.A = 0
        }
      }
      if (s.sheenT >= 0 && (s.sheenT += TICK) > 0.95) s.sheenT = -1
      if (s.nudgeT >= 0 && (s.nudgeT += TICK) > 0.34) s.nudgeT = -1
      const wanted = s.stripOn && !s.swapping && !s.slide && (s.settleT < 0 || s.settleT > 0.06)
      if (wanted !== s.textOn) {
        s.textOn = wanted
        text.current?.classList.toggle('on', wanted)
        // Seen once it's shown, not as it's chosen: one swapped in as the first letter came was kept as seen, unread
        // (the break test, L7).
        if (wanted) sawIdea(ideaNow.current)
      }
    }

    function draw() {
      const R = still()
      const c = s.c
      const out = drawn(c, HALF)
      rBase.current?.setAttribute('d', out.outline)
      rClip.current?.setAttribute('d', out.outline)
      const shadow = rShadow.current
      if (shadow) {
        shadow.setAttribute('dx', (0.4 + 1.6 * c.lift).toFixed(2))
        shadow.setAttribute('dy', (0.8 + 3.4 * c.lift).toFixed(2))
        shadow.setAttribute('stdDeviation', (0.6 + 2 * c.lift).toFixed(2))
        shadow.setAttribute('flood-opacity', (0.22 + 0.05 * c.lift).toFixed(3))
      }
      rEdgeL.current?.setAttribute('d', out.edges[0])
      rEdgeR.current?.setAttribute('d', out.edges[1])
      rShade.current?.setAttribute('d', out.shade.length ? out.outline : '')
      const g = rGradient.current
      if (g && out.shade.length) {
        g.setAttribute('x1', String(out.along.x1))
        g.setAttribute('y1', String(out.along.y1))
        g.setAttribute('x2', String(out.along.x2))
        g.setAttribute('y2', String(out.along.y2))
        out.shade.forEach((one, i) => {
          const stop = g.children[i]
          stop?.setAttribute('offset', String(one.offset))
          stop?.setAttribute('stop-color', one.dark ? '#000' : '#fff')
          stop?.setAttribute('stop-opacity', one.opacity.toFixed(3))
        })
      }
      if (ribbonGroup.current) ribbonGroup.current.style.opacity = R ? (s.out ? '1' : '0') : '1'
      // Its button over where it lies, a finger's width at least: from the pin it stayed, while the ribbon lay over to
      // the side (the break test, L6).
      const button = ribbonButton.current
      const at = pinAt.current
      if (button && at) {
        const left = Math.min(...c.x)
        const right = Math.max(...c.x)
        const wide = Math.max(44, right - left + 32)
        button.style.left = `${at.x - PIN + (left + right - wide) / 2}px`
        button.style.width = `${wide}px`
        button.style.height = `${Math.max(44, Math.max(...c.y) + 14)}px`
      }

      const SRx = SR()
      const L0 = s.lead + (s.nudgeT >= 0 ? 7 * Math.sin((Math.PI * s.nudgeT) / 0.34) : 0)
      const paths = [sBase, sShade, sEdgeT, sEdgeB, sSheen]
      // Away: in, it's only ever faded out with less motion asked for.
      const away = R ? false : (!s.stripOn && !s.slide) || L0 >= SRx - 1
      if (away || !s.wide || !s.tall) paths.forEach((one) => one.current?.setAttribute('d', ''))
      else {
        const span = SRx - L0
        const D = (x: number) => s.A * Math.pow(Math.max(0, 1 - (x - L0) / span), 1.6) * Math.sin(((x - L0) / WAVE) * 2 * Math.PI + s.phase)
        const top = MARGIN
        const bottom = MARGIN + s.tall + 18
        const middle = (top + bottom) / 2
        const xs: number[] = []
        for (let x = L0; x < SRx; x += 6) xs.push(x)
        xs.push(SRx)
        let p = `M${f(L0)},${f(top + D(L0))}`
        for (const x of xs) p += `L${f(x)},${f(top + D(x))}`
        for (let j = xs.length - 1; j >= 0; j--) p += `L${f(xs[j])},${f(bottom + D(xs[j]))}`
        p += `L${f(L0 + 11)},${f(middle + D(L0 + 11))}Z`
        let et = `M${f(L0 + 1)},${f(top + 1.2 + D(L0 + 1))}`
        let eb = `M${f(L0 + 1)},${f(bottom - 1.2 + D(L0 + 1))}`
        for (const x of xs) {
          et += `L${f(x)},${f(top + 1.2 + D(x))}`
          eb += `L${f(x)},${f(bottom - 1.2 + D(x))}`
        }
        sEdgeT.current?.setAttribute('d', et)
        sEdgeB.current?.setAttribute('d', eb)
        sBase.current?.setAttribute('d', p)
        sShade.current?.setAttribute('d', p)
        const sg = sGradient.current
        if (sg) {
          sg.setAttribute('x1', String(L0))
          sg.setAttribute('x2', String(SRx))
          for (let j = 0; j <= STOPS; j++) {
            const x = L0 + (span * j) / STOPS
            const slope = (D(x + 1) - D(x - 1)) / 2
            const stop = sg.children[j]
            stop?.setAttribute('offset', String(j / STOPS))
            stop?.setAttribute('stop-color', slope < 0 ? '#fff' : '#000')
            stop?.setAttribute('stop-opacity', Math.min(0.28, Math.abs(slope) * 0.5).toFixed(3))
          }
        }
        if (s.sheenT >= 0 && !R && sheen.current) {
          const u = s.sheenT / 0.95
          const e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)
          const at = L0 - 60 + (span + 120) * e
          sheen.current.setAttribute('x1', String(at - 45))
          sheen.current.setAttribute('x2', String(at + 45))
          sSheen.current?.setAttribute('d', p)
        } else sSheen.current?.setAttribute('d', '')
        if (text.current) text.current.style.transform = `translateX(${(L0 - SL).toFixed(2)}px)`
      }
      if (stripGroup.current) stripGroup.current.style.opacity = R ? (s.stripOn ? '1' : '0') : '1'
    }

    const asleep = () =>
      settled(s.c) && !s.slide && s.settleT < 0 && s.sheenT < 0 && s.nudgeT < 0 && s.textOn === (s.stripOn && !s.swapping)
    let frame = 0
    let last = 0
    let owed = 0
    let quiet = 0
    function run(now: number) {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : TICK
      last = now
      owed += dt
      const R = still()
      if (R && s.out) aim(s.c, REST)
      while (owed >= TICK) {
        step(s.c, s.pull, R)
        tickStrip()
        owed -= TICK
      }
      draw()
      if (asleep()) quiet += dt
      else quiet = 0
      if (quiet > 0.3) {
        frame = 0
        last = 0
        owed = 0
        s.slept = s.pull
        return
      }
      frame = requestAnimationFrame(run)
    }
    s.wake = () => {
      if (!frame) frame = requestAnimationFrame(run)
    }
    s.wake()

    // The first letter takes away whichever is out, and is the last looked for: left listening, every key after it read
    // the whole note's words to no end (the audit of 15 December).
    const typed = () => {
      if (editor.state.doc.textContent === '') return
      leave()
      editor.off('update', typed)
    }
    editor.on('update', typed)
    const timers = s.timers
    return () => {
      editor.off('update', typed)
      cancelAnimationFrame(frame)
      frame = 0
      s.wake = () => {}
      timers.forEach(clearTimeout)
      timers.clear()
    }
  }, [editor, hung])

  // Whether its note is on screen. Under App's library it watched the device's movement all the same, and came down
  // unseen: at launch, over the empty draft, and left for the library (the break test, M4).
  useEffect(() => {
    if (!hung) return
    const look = () => setShown(!editor.view.dom.closest('[inert]'))
    look()
    const watching = new MutationObserver(look)
    watching.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['inert'] })
    return () => watching.disconnect()
  }, [editor, hung])

  // Down onto the page once its note is on screen.
  useEffect(() => {
    if (!hung || !shown) return
    const timer = setTimeout(() => {
      actions.current?.drop()
      live.current.wake()
    }, 450)
    return () => clearTimeout(timer)
  }, [hung, shown])

  // Focus mode begun: it goes, with the idea if it's out, as at the first letter. App asks for it only as a note opens,
  // out of focus mode, and it stayed through focus mode begun after (the break test, L3).
  useEffect(() => {
    if (away) actions.current?.leave()
  }, [away])

  // The keyboard's place, from its button to Another idea (show).
  useLayoutEffect(() => {
    if (stage !== 'idea' || !live.current.refocus) return
    live.current.refocus = false
    anotherButton.current?.focus({ preventScroll: true })
  }, [stage])

  // The device's hold and movement, while it's out on the page and the page is on screen.
  useEffect(() => {
    if (!hung || !shown || stage !== 'hung' || motion() === 0) return
    const s = live.current
    return watchMotion((now) => {
      s.pull = now
      const was = s.slept
      if (Math.abs(now.gx - was.gx) + Math.abs(now.gy - was.gy) > MOVES.down || Math.abs(now.jx) + Math.abs(now.jy) > MOVES.push) s.wake()
    })
  }, [hung, shown, stage])

  if (!hung || stage === 'gone') return null

  const keyboardUp = touchApp && focused
  const stripStyle: CSSProperties = {
    right: 'var(--nib-beside, 0px)',
    bottom: keyboardUp ? 'calc(var(--nib-above-bar, 0px) + 0.5rem)' : 'calc(2.6rem + env(safe-area-inset-bottom))',
    width: 'min(21rem, calc(100vw - 2.5rem - var(--nib-beside, 0px)))',
    height: textTall ? textTall + 18 + 2 * MARGIN : undefined,
  }
  const keep = (event: { preventDefault: () => void }) => event.preventDefault()

  // All of it under what's z-10 over the writing: App's notices at the top right, and the count's panel (editor/
  // EditorStatus). Over them, it took their taps and hid them (the break test, M1 and M2).
  return (
    <>
      {pin && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed z-[9]"
          style={{ left: pin.x - PIN, top: pin.y, width: WIDE, height: TALL }}
          viewBox={`0 0 ${WIDE} ${TALL}`}
        >
          <defs>
            <filter id={`${id}rf`} filterUnits="userSpaceOnUse" x="0" y="0" width={WIDE} height={TALL}>
              <feDropShadow ref={rShadow} dx="0.4" dy="0.8" stdDeviation="0.6" floodColor="#000" floodOpacity="0.22" />
            </filter>
            <linearGradient ref={rGradient} id={`${id}rs`} gradientUnits="userSpaceOnUse">
              {Array.from({ length: 17 }, (_, i) => (
                <stop key={i} />
              ))}
            </linearGradient>
            <linearGradient id={`${id}bs`} x1="0" y1="0" x2="0" y2="7" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#000" stopOpacity="0.22" />
              <stop offset="1" stopColor="#000" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${id}rc`}>
              <path ref={rClip} />
            </clipPath>
          </defs>
          <g ref={ribbonGroup} className="nib-ribbon-fade">
            <g filter={`url(#${id}rf)`}>
              <path ref={rBase} fill="var(--color-accent)" />
            </g>
            <path ref={rShade} fill={`url(#${id}rs)`} />
            <path ref={rEdgeL} fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="0.8" />
            <path ref={rEdgeR} fill="none" stroke="#000" strokeOpacity="0.14" strokeWidth="0.8" />
            <rect x={PIN - 32} y="0" width="64" height="7" fill={`url(#${id}bs)`} clipPath={`url(#${id}rc)`} />
          </g>
        </svg>
      )}
      {pin && stage === 'hung' && (
        <button
          ref={ribbonButton}
          type="button"
          aria-label={RIBBON_LABEL}
          className="nib-tap fixed z-[9] cursor-pointer touch-none rounded-md focus-visible:outline-2 focus-visible:outline-accent"
          // As it hangs straight: put over where it lies as it's drawn (draw).
          style={{ left: pin.x - 22, top: pin.y, width: 44, height: REST + 14 }}
          onMouseDown={keep}
          onPointerDown={(event) => {
            // A pen or finger that's already let go can't be held: then it's only a tap.
            try {
              event.currentTarget.setPointerCapture(event.pointerId)
            } catch {
              // As said.
            }
            actions.current?.grab(event.clientX, event.clientY)
          }}
          onPointerMove={(event) => actions.current?.move(event.clientX, event.clientY)}
          onPointerUp={() => actions.current?.release()}
          onPointerCancel={() => actions.current?.release(true)}
          onClick={() => {
            // The click a pull let go brings, at once, is the pull's; any other is a tap.
            const s = live.current
            if (performance.now() - s.pulled < PULL_CLICK) s.pulled = -Infinity
            else actions.current?.open()
          }}
        />
      )}
      <div ref={strip} className="pointer-events-none fixed z-[9] overflow-hidden" style={stripStyle}>
        <svg aria-hidden="true" className="absolute inset-0 size-full">
          <defs>
            <filter id={`${id}sf`} filterUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <feDropShadow dx="0.5" dy="1" stdDeviation="0.8" floodColor="#000" floodOpacity="0.2" />
            </filter>
            <linearGradient ref={sGradient} id={`${id}ss`} x1="0" y1="0" x2="1" y2="0" gradientUnits="userSpaceOnUse">
              {Array.from({ length: STOPS + 1 }, (_, i) => (
                <stop key={i} />
              ))}
            </linearGradient>
            <linearGradient ref={sheen} id={`${id}sh`} x1="0" y1="0" x2="1" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.32" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g ref={stripGroup} className="nib-ribbon-fade">
            <g filter={`url(#${id}sf)`}>
              <path ref={sBase} className="nib-ribbon-strip" />
            </g>
            <path ref={sShade} fill={`url(#${id}ss)`} />
            <path ref={sEdgeT} fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="0.8" />
            <path ref={sEdgeB} fill="none" stroke="#000" strokeOpacity="0.14" strokeWidth="0.8" />
            <path ref={sSheen} fill={`url(#${id}sh)`} />
          </g>
        </svg>
        <div
          ref={text}
          aria-live="polite"
          className="nib-ribbon-idea absolute font-[family-name:var(--nib-serif)] text-[13px] leading-[1.45] text-paper"
          style={{ left: SL + 22, right: 'calc(1rem + env(safe-area-inset-right))', top: MARGIN + 9 }}
        >
          {idea}
        </div>
        {stage === 'idea' && (
          <button
            ref={anotherButton}
            type="button"
            aria-label={ANOTHER_IDEA}
            className="nib-tap pointer-events-auto absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
            onMouseDown={keep}
            onClick={() => actions.current?.another()}
          />
        )}
      </div>
    </>
  )
}
