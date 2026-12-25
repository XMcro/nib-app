import { useEffect, useId, useRef, useState } from 'react'
import { asksToKeep, latestLetter, lettersAnswer, markRead, setLetters, useLetters } from '../lib/letters'
import { holdUnder } from '../lib/holdUnder'
import { motion } from '../lib/motion'
import { readFeatures, setFeature } from '../lib/features'
import { deviceKind } from '../lib/platform'
import { sheetUp } from '../lib/quiet'
import { ribbonOn, setRibbonOn } from '../lib/ribbon'

/**
 * The mailbox beside the gear (lib/letters), drawn after the owner's reference icon in Nib's line style: the arched
 * front, the box behind it, the post, and the door hinged at the front's foot. While a letter waits, the door lies
 * open and the letter, or the parcel, sticks part of the way out of the box, as in the reference: at rest it looked the
 * same whether or not anything waited (asked 15 December). Under a Mac's pointer it slides the rest of the way out, and
 * back when the pointer leaves; with nothing waiting, the door falls open under the pointer (gravity, a bounce on its
 * stop) and is pulled shut on a spring when it leaves. A tap or click
 * opens it, and the mail comes out small and flies to the middle (lib/post). With nothing waiting, it opens this
 * version's letter again, already unfolded. Only while letters are on.
 */

/** The door's outline when shut: the front's arch, closed at its foot. */
const DOOR: [number, number][] = (() => {
  const points: [number, number][] = [
    [4.5, 12.3],
    [4.5, 5.6],
  ]
  for (let i = 1; i <= 20; i++) {
    const a = Math.PI + (Math.PI * i) / 20
    points.push([8.8 + 4.3 * Math.cos(a), 5.6 + 4.3 * Math.sin(a)])
  }
  points.push([13.1, 12.3])
  return points
})()

/** The mail in the box: where its middle is, and its width, in the icon's 24 units. */
const MAIL = {
  letter: { cx: 6.1, cy: 8.95, w: 9.8, h: 6.5 },
  parcel: { cx: 6.1, cy: 8.55, w: 8.4, h: 7.3 },
}

function Mail({ kind }: { kind: 'letter' | 'parcel' }) {
  return kind === 'letter' ? (
    <>
      <rect x="1.2" y="5.7" width="9.8" height="6.5" rx=".6" />
      <path d="M1.6 6.1l3.9 3.4q.6.5 1.2 0l3.9-3.4M1.6 11.8l3.1-2.9M10.6 11.8l-3.1-2.9" />
    </>
  ) : (
    <>
      <rect x="1.9" y="4.9" width="8.4" height="7.3" rx=".6" />
      <path d="M6.1 4.9v7.3M1.9 8.4h8.4M6.1 4.9c-.9-1.5-2.6-1.3-2 .1M6.1 4.9c.9-1.5 2.6-1.3 2 .1" />
    </>
  )
}

/** The mail's face in a mask: black, so the box's back lines don't show through it. */
function MailShape({ kind }: { kind: 'letter' | 'parcel' }) {
  return kind === 'letter' ? <rect x="1.2" y="5.7" width="9.8" height="6.5" rx=".6" fill="black" stroke="black" /> : <rect x="1.9" y="4.9" width="8.4" height="7.3" rx=".6" fill="black" stroke="black" />
}

type Door = { open: (kick?: number) => void; close: () => void; out: () => number; wait: (on: boolean) => void; stop: () => void }

/** The door and the mail as springs, drawn straight onto the icon's paths (no render a frame). */
function swing(doors: SVGPathElement[], mails: SVGGElement[], kind: 'letter' | 'parcel', waiting: boolean): Door {
  const K = MAIL[kind]
  const MAX = Math.PI / 2
  /** How far out the mail rests while it waits, of the way it comes under the pointer. */
  const PEEK = 0.7
  let wait = waiting
  // Waiting from the start, it is at rest from the first frame: nothing falls open each time the library is drawn.
  let th = wait ? MAX : 0
  let w = 0
  let e = wait ? PEEK : 0
  let ev = 0
  let open = false
  let frame = 0
  let last = 0
  const target = () => (!wait || th <= 1.1 ? 0 : open ? 1 : PEEK)
  const held = () => open || wait || e > 0.06
  function render() {
    const sn = Math.sin(th)
    const c = Math.cos(th)
    const at = ([x, y]: [number, number]) => {
      const v = 12.3 - y
      return `${(x - 0.16 * v * sn).toFixed(2)} ${(12.3 - v * c + 0.3 * v * sn).toFixed(2)}`
    }
    const d = `M${DOOR.map(at).join('L')}Z`
    for (const door of doors) door.setAttribute('d', d)
    const k = 1 - e
    const scale = 0.92 + 0.08 * e
    const place = `translate(${(K.cx + 4.4 * k).toFixed(3)} ${(K.cy + 0.15 * k).toFixed(3)}) scale(${scale.toFixed(4)}) translate(${-K.cx} ${-K.cy})`
    for (const mail of mails) {
      mail.style.display = wait ? '' : 'none'
      mail.setAttribute('transform', place)
    }
  }
  function step(dt: number) {
    if (held()) {
      const a = 46 * Math.sin(Math.max(th, 0.14)) - 1.1 * w
      if (th >= MAX - 1e-4 && w <= 0.7 && a > 0) {
        th = MAX
        w = 0
      } else {
        w += a * dt
        th += w * dt
        if (th > MAX) {
          th = MAX
          w = -w * 0.34
        }
      }
    } else {
      const a = -240 * th - 25 * w
      w += a * dt
      th += w * dt
      if (th < 0) {
        th = 0
        w = w < -1 ? -w * 0.22 : 0
      }
    }
    const t = target()
    const ea = -170 * (e - t) - (t ? 16 : 26) * ev
    ev += ea * dt
    e += ev * dt
    if (e < 0) {
      e = 0
      ev = 0
    }
  }
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    for (let i = 0; i < 4; i++) step(dt / 4)
    const t = target()
    const still = Math.abs(w) < 1e-3 && Math.abs(ev) < 1e-3 && Math.abs(e - t) < 1e-3 && (held() ? th === MAX : th === 0)
    if (still) {
      e = t
      ev = 0
      render()
      frame = 0
      return
    }
    render()
    frame = requestAnimationFrame(tick)
  }
  function go() {
    if (!motion()) {
      th = held() ? MAX : 0
      e = target()
      render()
      return
    }
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  render()
  return {
    open(kick = 2.2) {
      if (!open) {
        open = true
        w = Math.max(w, kick)
      }
      go()
    },
    close() {
      open = false
      go()
    },
    out: () => (motion() ? e : 1),
    wait(on) {
      wait = on
      if (!on) {
        e = 0
        ev = 0
      }
      render()
      go()
    },
    stop() {
      cancelAnimationFrame(frame)
      frame = 0
    },
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function Mailbox() {
  const { on, waiting } = useLetters()
  const letter = latestLetter()
  const kind = letter.tier === 'parcel' ? 'parcel' : 'letter'
  const button = useRef<HTMLButtonElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const id = useId().replace(/[^\w-]/g, '')
  const door = useRef<Door | null>(null)
  // The letter out of the box, from the tap till it's closed: the box shows it no more meanwhile.
  const [reading, setReading] = useState(false)
  const busy = useRef(false)
  const shown = waiting && !reading

  useEffect(() => {
    if (!svg.current) return
    const made = swing([...svg.current.querySelectorAll<SVGPathElement>('[data-door]')], [...svg.current.querySelectorAll<SVGGElement>('[data-mail]')], kind, shown)
    door.current = made
    return () => {
      made.stop()
      door.current = null
    }
    // Made once a kind: whether mail shows is told it below, so a spring in flight isn't started over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, on])

  useEffect(() => {
    door.current?.wait(shown)
  }, [shown])

  // The letter's scene, closed with the mailbox if it goes (letters turned off in it, then the scene closed).
  const scene = useRef<{ destroy: () => void; stage: HTMLElement; letGo: () => void } | null>(null)
  useEffect(
    () => () => {
      scene.current?.destroy()
      scene.current?.stage.remove()
      scene.current?.letGo()
      scene.current = null
      busy.current = false
    },
    [],
  )

  function end() {
    const open = scene.current
    scene.current = null
    if (open) {
      open.destroy()
      open.stage.remove()
      open.letGo()
    }
    busy.current = false
    setReading(false)
    // Back to the mailbox, or, letters turned off in the letter, to the gear beside where it was.
    ;(button.current ?? document.querySelector<HTMLElement>('header [aria-label="Settings"]'))?.focus()
  }

  async function read() {
    if (busy.current) return
    busy.current = true
    const reread = !waiting
    const loading = import('../lib/post/scene')
    let from: DOMRect | null = null
    if (!reread && door.current) {
      door.current.open(3.2)
      for (let i = 0; i < 60 && door.current && door.current.out() < 0.96; i++) await wait(25)
      if (motion()) await wait(160)
      const icon = button.current?.querySelector('svg')?.getBoundingClientRect()
      if (icon) {
        const unit = icon.width / 24
        const K = MAIL[kind]
        from = new DOMRect(icon.left + (K.cx - K.w / 2) * unit, icon.top + (K.cy - K.h / 2) * unit, K.w * unit, K.h * unit)
      }
    }
    let playLetter: Awaited<typeof loading>['playLetter']
    try {
      ;({ playLetter } = await loading)
    } catch (error) {
      // Not loaded (a web copy offline, just updated): the mailbox shuts, and opens again at the next tap.
      console.error(error)
      busy.current = false
      door.current?.close()
      return
    }
    if (!busy.current) return // unmounted meanwhile
    // The door took most of a second to open: what has come up meanwhile (today's coins, Settings, a note opened over
    // the library on a phone) keeps the screen, and the letter its box. It was laid over them (the audit of 15 December).
    if (sheetUp() || button.current?.closest('[inert]')) {
      busy.current = false
      door.current?.close()
      return
    }
    setReading(true)
    setTimeout(() => door.current?.close(), 420)
    const stage = document.createElement('div')
    stage.style.cssText = 'position:fixed;inset:0;z-index:200'
    document.body.appendChild(stage)
    // The library and the writing out of VoiceOver's reach under it, as under a sheet: aria-modal alone let WebKit go
    // behind it once a Show me card, a dialog of its own, was open.
    // A field of the page that still has the keyboard (a tap on an iPhone leaves the focus where it was) lets go of it
    // first: the letter takes the focus as it comes, and a page holding the keyboard is left within reach under it.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    const letGo = holdUnder(stage)
    scene.current = { destroy: () => {}, stage, letGo }
    // Whatever goes wrong drawing it, the page isn't left under an empty stage, and the mailbox still opens.
    try {
      const player = playLetter(stage, {
        letter,
        from,
        reread,
        motion: motion(),
        // An iPad's screen has the room for more than a phone's letter in its middle (asked 15 December).
        grow: deviceKind() === 'ipad' ? 1.5 : 1,
        // The ribbon's own switch, and from 1.21.0 the tracker's, which then starts off.
        feature: { on: (key) => (key === 'ribbon' ? ribbonOn() : readFeatures().submissions), set: (key, value) => (key === 'ribbon' ? setRibbonOn(value) : setFeature('submissions', value)) },
        keep: asksToKeep(letter) ? { on: lettersAnswer(), set: setLetters } : null,
        opened: () => markRead(letter.version),
        close: () => end(),
      })
      scene.current = { destroy: () => player.destroy(), stage, letGo }
    } catch (error) {
      console.error(error)
      end()
    }
  }

  if (!on) return null
  return (
    <button
      ref={button}
      aria-label={shown ? `Mailbox: ${kind === 'parcel' ? 'a parcel' : 'a letter'} is waiting` : 'Mailbox'}
      title="Mailbox"
      onPointerEnter={(event) => event.pointerType === 'mouse' && door.current?.open()}
      onPointerLeave={(event) => event.pointerType === 'mouse' && !busy.current && door.current?.close()}
      onClick={() => void read()}
      className="nib-tap flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-ink phone:h-11 phone:w-[44px]"
    >
      {/* Drawn in lines only, as the gear is, over the library's colour or its wallpaper: what's behind the door, and the
          box's back behind the mail, is masked out rather than painted over. */}
      <svg ref={svg} aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" overflow="visible">
        <defs>
          <clipPath id={`${id}c`}>
            <rect x="-9" y="-9" width="21.3" height="42" />
          </clipPath>
          <mask id={`${id}b`} maskUnits="userSpaceOnUse" x="-12" y="-12" width="48" height="48">
            <rect x="-12" y="-12" width="48" height="48" fill="white" stroke="none" />
            <g clipPath={`url(#${id}c)`}>
              <g data-mail="">
                <MailShape kind={kind} />
              </g>
            </g>
            <path data-door="" fill="black" />
          </mask>
          <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="-12" y="-12" width="48" height="48">
            <rect x="-12" y="-12" width="48" height="48" fill="white" stroke="none" />
            <path data-door="" fill="black" />
          </mask>
        </defs>
        <g mask={`url(#${id}b)`}>
          <path d="M12.2 12.3v9.7a.7.7 0 0 0 .7.7h1.8a.7.7 0 0 0 .7-.7v-9.7" />
          <path d="M8.8 1.3h9.8a4.3 4.3 0 0 1 4.3 4.3v6.7H4.5" />
          <path d="M4.5 12.3V5.6a4.3 4.3 0 0 1 8.6 0v6.7" />
        </g>
        <g clipPath={`url(#${id}c)`} mask={`url(#${id}m)`}>
          <g data-mail="">
            <Mail kind={kind} />
          </g>
        </g>
        <path data-door="" />
      </svg>
    </button>
  )
}

/** The mailbox as a still picture, its door down and a letter out (the welcome's row, Settings → Help & about). */
export function MailboxIcon({ size = 18, className }: { size?: number; className?: string }) {
  const door = `M${DOOR.map(([x, y]) => `${(x - 0.16 * (12.3 - y)).toFixed(2)} ${(12.3 + 0.3 * (12.3 - y)).toFixed(2)}`).join('L')}Z`
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" overflow="visible" className={className}>
      <path d="M12.2 12.3v9.7a.7.7 0 0 0 .7.7h1.8a.7.7 0 0 0 .7-.7v-9.7" />
      <path d="M8.8 1.3h9.8a4.3 4.3 0 0 1 4.3 4.3v6.7H4.5" />
      <path d="M4.5 12.3V5.6a4.3 4.3 0 0 1 8.6 0v6.7" />
      <rect x="1.2" y="5.7" width="9.8" height="6.5" rx=".6" fill="var(--nib-mailbox-face, transparent)" />
      <path d="M1.6 6.1l3.9 3.4q.6.5 1.2 0l3.9-3.4M1.6 11.8l3.1-2.9M10.6 11.8l-3.1-2.9" />
      <path d={door} fill="var(--nib-mailbox-face, transparent)" />
    </svg>
  )
}
