import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { starCoins, type forgeOf } from '../lib/market'
import { motion } from '../lib/motion'
import { touchApp } from '../lib/platform'
import { bookStamp } from '../lib/rewards'
import { BOOK } from '../lib/stampbook'
import { Coin } from './Coin'
import { confetti } from './confetti'
import { AnvilArt, CrucibleArt, ForgeBackdrop, HammerArt } from './ForgeScene'
import { countUp } from './countUp'
import { burst, flash, particle, rand, ring, shake } from './forgeFx'
import { Sheet } from './Sheet'
import { StampArt } from './StampArt'

type Row = ReturnType<typeof forgeOf>[number]

/** The room, and where things stand in it: the stamp's middle, the crucible's, where the hammer lands. */
const [W, H, CX, CY] = [340, 560, 170, 250]
const CRUCIBLE = [74, 108]
const LANDS = [174, 228]
const LEVEL = ['', 'One star', 'Two stars', 'Three stars', 'Four stars']
const LOOK = ['', 'A dotted frame', 'A silver plaque and an engraved band', 'A gold ribbon, a halo and fans', 'A laurel, a turning rainbow and sparkles going round']
const RAINBOW = ['#ff5f6d', '#ffc371', '#f9f871', '#5ef2a0', '#5ec8ff', '#a78bfa']
const SPARKS = ['#fff6d0', '#ffcf5a', '#ff8a2a']
const repeats = (n: number) => (n === 1 ? '1 repeat' : `${n} repeats`)
const tap = touchApp ? 'Tap' : 'Click'

type Phase = 'ready' | 'feeding' | 'striking' | 'forged' | 'failed'
/** Where the stamp picked next was in the room, its middle, and how wide: for it to come from there onto the anvil. */
type Arrival = { x: number; y: number; width: number }
type Props = { row: Row; points: number; today: string; others: Row[]; onForge: () => { stars: number; coins: number } | null; onPick: (row: Row) => void; onClose: () => void }
/** A forge left part way, the room closed or the star put on at once: what was under way stops. */
const STOPPED = new Error('stopped')

/**
 * The forge (the market's Forge, components/ForgeArea): a stamp's next star
 * made at an anvil. The repeats go into the crucible, a tap each, and it
 * glows hotter; it pours over the stamp, which glows orange; three strikes
 * of the hammer, four for the fourth star, each shaking the room and throwing
 * sparks; and the steam clears from the stamp in its new look, its coins
 * flying up into the count. The fourth cracks the anvil and rainbow light
 * pours out. Nothing is taken till the last strike (`onForge`), so closing
 * part way costs nothing. With Motion off, or for VoiceOver, one button puts
 * the star on and the new look simply appears. Then the other stamps ready
 * for a star, to go straight on: the stamp made goes off the anvil, and the
 * one picked comes onto it from where it was.
 *
 * The room stays from stamp to stamp, and the smithy in it is made afresh
 * for each star, whatever a forge left under way. Made afresh whole, the
 * room's backdrop faded in again from nothing between them, a flash.
 */
export function ForgeRoom({ row, points, today, others, onForge, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null)
  // The smithy's next move, for the keys on the room.
  const acting = useRef<() => void>(() => {})
  const [from, setFrom] = useState<Arrival | null>(null)
  return (
    <Sheet
      ref={dialog}
      label={`Forging a star on ${BOOK[row.no - 1].name}`}
      onClose={onClose}
      pressOutside={false}
      overlay="z-[56] flex items-center justify-center overflow-y-auto bg-black/75 p-3"
      focusOnTouch
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && event.target === event.currentTarget) {
          event.preventDefault()
          acting.current()
        }
      }}
      className="relative"
    >
      {/* A stamp picked next, or the same one again, starts afresh. */}
      <Smithy
        key={`${row.no}-${row.stars}`}
        {...{ row, points, today, others, onForge, onClose, acting, from }}
        onPick={(next, at) => {
          setFrom(at)
          onPick(next)
        }}
      />
    </Sheet>
  )
}

function Smithy({ row, points, today, others, onForge, onPick, onClose, acting, from }: Omit<Props, 'onPick'> & { onPick: (row: Row, from: Arrival | null) => void; acting: RefObject<() => void>; from: Arrival | null }) {
  const [scale] = useState(motion)
  const [before] = useState(points)
  const [phase, setPhase] = useState<Phase>('ready')
  const [fed, setFed] = useState(0)
  const [hits, setHits] = useState(0)
  const [shown, setShown] = useState(row.stars)
  const [hot, setHot] = useState(false)
  const [count, setCount] = useState(points)
  const [made, setMade] = useState<{ stars: number; coins: number } | null>(null)
  const [pieces, setPieces] = useState<CSSProperties[] | null>(null)
  const entry = BOOK[row.no - 1]
  const coins = starCoins(row.no, row.need)
  const next = row.stars + 1
  const strikes = next === 4 ? 4 : 3
  const room = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const fx = useRef<HTMLDivElement>(null)
  const over = useRef<HTMLDivElement>(null)
  const crucible = useRef<HTMLDivElement>(null)
  const stream = useRef<HTMLDivElement>(null)
  const hammer = useRef<SVGSVGElement>(null)
  const stamp = useRef<HTMLDivElement>(null)
  const sheen = useRef<HTMLSpanElement>(null)
  const heat = useRef<HTMLDivElement>(null)
  const beams = useRef<HTMLDivElement>(null)
  const crack = useRef<SVGPathElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const pile = useRef<(HTMLSpanElement | null)[]>([])
  const pileRow = useRef<HTMLDivElement>(null)
  const cue = useRef<HTMLParagraphElement>(null)
  const busy = useRef(false)
  const stopped = useRef(false)
  // On the page: what a forge stopped at once (`stopped`) still lets go on, the next stamp picked.
  const here = useRef(false)
  const leaving = useRef(false)
  // The star asked for once, whichever way: the anvil's last strike, or at once.
  const taken = useRef(false)
  // Set again on mounting: React's StrictMode mounts, unmounts and mounts again in development.
  useEffect(() => {
    stopped.current = false
    here.current = true
    return () => {
      stopped.current = true
      here.current = false
    }
  }, [])
  useEffect(() => {
    acting.current = act
  })

  // The stamp picked, from where it was onto the anvil, a little high and down onto it, and the tools back in
  // their places. Before the first frame's drawn, or it shows a moment on the anvil first.
  useLayoutEffect(() => {
    const s = stamp.current
    if (!from || !scale || !s || typeof s.animate !== 'function') return
    const [dx, dy] = [from.x - CX, from.y - CY]
    const at = (x: number, y: number, size: number, turn: number) => `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${size}) rotate(${turn}deg)`
    const come = s.animate(
      [
        { transform: at(dx, dy, from.width / 150, 0) },
        { transform: at(dx * 0.4, dy * 0.4 - 70, 0.8, -5), offset: 0.55 },
        { transform: at(0, 0, 1.05, 0), offset: 0.85 },
        { transform: at(0, 0, 1, 0) },
      ],
      { duration: 640 * scale, easing: 'cubic-bezier(.35,0,.25,1)', fill: 'backwards' },
    )
    const back = [crucible.current, hammer.current, tools.current, pileRow.current, cue.current].map((one) =>
      one?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 * scale, delay: 420 * scale, fill: 'backwards' }),
    )
    come.onfinish = () => {
      if (stopped.current) return
      shake(world.current!, 4, 220 * scale)
      burst(layer(), CX, 338, { n: 16, colors: SPARKS, dist: [20, 80], spread: [190, 350], size: [2, 4], dur: [300, 600] })
    }
    return () => {
      come.cancel()
      for (const one of back) one?.cancel()
    }
    // Once, as this stamp comes: `from` is where the pick was, which stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!made || phase !== 'forged' || !scale) return
    return countUp(before, before + made.coins, 900 * scale, 250 * scale, setCount)
  }, [made, phase, before, scale])

  /** The star made and kept (`onForge`), once; null if its repeats have gone meanwhile. */
  function take() {
    if (taken.current) return null
    taken.current = true
    return onForge()
  }

  const wait = (ms: number) => new Promise<void>((resolve, reject) => window.setTimeout(() => (stopped.current ? reject(STOPPED) : resolve()), ms * scale))
  const layer = () => fx.current!

  /** Whatever comes next of the forge: feed it, or strike. With Motion off, the star at once. */
  function act() {
    if (phase === 'ready') {
      if (scale) void run(feed)
      else now()
    } else if (phase === 'striking') void run(strike)
  }
  async function run(step: () => Promise<void>) {
    try {
      await step()
    } catch (error) {
      // Closed (or done at once) mid-step: what the step still reached for may be gone, which is no matter.
      if (stopped.current) return
      if (error !== STOPPED && (error as Error)?.name !== 'AbortError') throw error
    }
  }

  /** The star put on at once: with Motion off, and for VoiceOver, which the anvil would keep waiting. */
  function now() {
    if (phase === 'forged' || phase === 'failed' || taken.current) return
    stopped.current = true
    const star = take()
    if (!star) return setPhase('failed')
    setHot(false)
    setShown(star.stars)
    setMade(star)
    setCount(before + star.coins)
    setPhase('forged')
  }

  /** The repeats into the crucible, a tap each, and it pours. */
  async function feed() {
    setPhase('feeding')
    for (let i = 0; i < row.need; i++) {
      fly(i)
      await wait(row.need > 7 ? 85 : 150)
    }
    await wait(700)
    const c = crucible.current!
    await c.animate([{ transform: 'translate(0, 0) rotate(0)' }, { transform: 'translate(44px, -6px) rotate(38deg)' }], { duration: 650 * scale, easing: 'ease-in-out', fill: 'forwards' }).finished
    stream.current!.animate([{ height: '0px', opacity: 1 }, { height: '64px', opacity: 1 }], { duration: 300 * scale, fill: 'forwards' })
    setHot(true)
    heat.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700 * scale, fill: 'forwards' })
    for (let i = 0; i < 8; i++) {
      burst(layer(), CX, 162, { n: 5, colors: ['#fff3b0', '#ffae3c'], dist: [10, 50], spread: [200, 340], size: [2, 4], dur: [300, 600] })
      await wait(100)
    }
    stream.current!.animate([{ height: '64px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 250 * scale, fill: 'forwards' })
    c.animate([{ transform: 'translate(44px, -6px) rotate(38deg)' }, { transform: 'translate(0, 0) rotate(0)' }], { duration: 500 * scale, easing: 'ease-in-out', fill: 'forwards' })
    setPhase('striking')
  }

  /** Repeat `i` off the pile and into the crucible, which glows the hotter for it. */
  function fly(i: number) {
    const copy = pile.current[i]
    if (!copy || typeof copy.animate !== 'function') return setFed(i + 1)
    const [x, y] = [copy.offsetLeft + 13, copy.offsetTop + 16]
    const [dx, dy] = [CRUCIBLE[0] - x, CRUCIBLE[1] - y]
    copy.animate(
      [
        { transform: 'translate(0, 0) rotate(0) scale(1)', opacity: 1 },
        { transform: `translate(${dx / 2 + rand(-30, 30)}px, ${dy / 2 - rand(60, 110)}px) rotate(${rand(-200, 200)}deg) scale(1.1)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${rand(-360, 360)}deg) scale(.3)`, opacity: 0 },
      ],
      { duration: 520 * scale, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' },
    ).onfinish = () => {
      if (stopped.current) return
      setFed(i + 1)
      crucible.current?.style.setProperty('--heat', String((i + 1) / row.need))
      burst(layer(), CRUCIBLE[0], CRUCIBLE[1] - 2, { n: 6, colors: ['#ffd27a', '#ff8a2a'], dist: [10, 36], size: [2, 4], dur: [300, 600] })
    }
  }

  /** A blow of the hammer; the last makes the star. */
  async function strike() {
    if (busy.current) return
    busy.current = true
    try {
      const last = hits + 1 >= strikes
      const h = hammer.current!
      await h.animate([{ transform: 'rotate(22deg)' }, { transform: 'rotate(34deg)', offset: 0.35 }, { transform: 'rotate(-44deg)' }], { duration: 200 * scale, easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'forwards' }).finished
      shake(world.current!, last ? 14 : 8, (last ? 520 : 360) * scale)
      flash(over.current!, last && next === 4 ? '#fff' : '#ffd9a0', last ? 0.8 : 0.35, 300 * scale)
      ring(layer(), LANDS[0], LANDS[1], '#ffd27a', 60, last ? 6 : 3.5, 600 * scale)
      burst(layer(), LANDS[0], LANDS[1], { n: last ? 46 : 26, colors: SPARKS, dist: [40, last ? 190 : 130], size: [2, 5], dur: [500 * scale, 1000 * scale], fall: 120, spread: [180, 360] })
      setHits((was) => was + 1)
      h.animate([{ transform: 'rotate(-44deg)' }, { transform: 'rotate(22deg)' }], { duration: 420 * scale, easing: 'ease-out', fill: 'forwards' })
      if (last) await finish()
    } finally {
      busy.current = false
    }
  }

  /** The star made: kept (`onForge`), then shown. Its repeats gone meanwhile, said so. */
  async function finish() {
    const star = take()
    if (!star) return setPhase('failed')
    setMade(star)
    for (const tool of [tools.current, crucible.current, hammer.current]) tool?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 * scale, fill: 'forwards' })
    if (star.stars === 4) await fourth()
    else await quench(star.stars)
    setPhase('forged')
    payout(star.stars === 4 ? 26 : 14)
  }

  /** Steam, and the stamp cools into its new look. */
  async function quench(stars: number) {
    for (let i = 0; i < 14; i++) particle(layer(), { x: CX + rand(-70, 70), y: CY + rand(-20, 60), dx: rand(-40, 40), dy: -rand(120, 220), size: rand(40, 80), color: 'radial-gradient(rgba(255,255,255,.55), transparent 65%)', dur: rand(1200, 1800) * scale, delay: i * 40 * scale })
    await wait(250)
    setHot(false)
    heat.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900 * scale, fill: 'forwards' })
    await wait(400)
    reveal(stars)
  }

  /** The fourth: the anvil cracks, rainbow light pours out, and the stamp rises turning. */
  async function fourth() {
    crack.current!.animate([{ strokeDashoffset: 140 }, { strokeDashoffset: 0 }], { duration: 500 * scale, fill: 'forwards' })
    await wait(450)
    const b = beams.current!
    b.animate([{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 900 * scale, fill: 'forwards', easing: 'ease-out' })
    b.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 6000, iterations: Infinity })
    for (let i = 0; i < 3; i++) {
      shake(world.current!, 6, 300 * scale)
      burst(layer(), CX, 345, { n: 18, colors: RAINBOW, dist: [40, 160], spread: [190, 350], size: [3, 6] })
      await wait(260)
    }
    flash(over.current!, '#fff', 1, 700 * scale)
    setHot(false)
    heat.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400 * scale, fill: 'forwards' })
    reveal(4)
    ring(layer(), CX, CY, '#fff', 80, 7, 900 * scale, 4)
    burst(layer(), CX, CY, { n: 70, colors: RAINBOW, dist: [80, 260], size: [3, 7], dur: [800, 1500], shape: 'star' })
    setPieces(confetti(60, RAINBOW, 3, 1))
    await stamp.current!.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1) rotateY(0)' },
        { transform: 'translate(-50%, -62%) scale(1.22) rotateY(540deg)', offset: 0.6 },
        { transform: 'translate(-50%, -50%) scale(1) rotateY(720deg)' },
      ],
      { duration: 1500 * scale, easing: 'cubic-bezier(.3,.1,.2,1)' },
    ).finished
  }

  /** The new look, popping, a sheen across it. */
  function reveal(stars: number) {
    setShown(stars)
    stamp.current?.animate([{ transform: 'translate(-50%, -50%) scale(1)' }, { transform: 'translate(-50%, -50%) scale(1.14)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: 650 * scale, easing: 'cubic-bezier(.3,1.6,.5,1)' })
    sheen.current?.animate([{ left: '-100%' }, { left: '130%' }], { duration: 1000 * scale, easing: 'ease-in-out' })
  }

  /** The stamp `next` picked, from `button`: the one made goes off the anvil and what was said of it with it, then the next comes on (`onPick`). */
  function pick(next: Row, button: HTMLElement) {
    if (leaving.current) return
    leaving.current = true
    const [box, at] = [room.current!.getBoundingClientRect(), button.getBoundingClientRect()]
    const arrival = { x: at.left - box.left + at.width / 2, y: at.top - box.top + at.height / 2, width: at.width }
    const s = stamp.current
    if (!scale || !s || typeof s.animate !== 'function') return onPick(next, null)
    for (const one of room.current!.querySelectorAll<HTMLElement>('.nib-forge-banner, .nib-gain, [data-after]')) one.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 * scale, fill: 'forwards' })
    const go = s.animate(
      [
        { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translate(-250px, -30px) scale(.9) rotate(-14deg)', opacity: 0 },
      ],
      { duration: 380 * scale, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' },
    )
    go.onfinish = () => here.current && onPick(next, arrival)
  }

  /** The star's coins, flying up from the stamp into the count. */
  function payout(n: number) {
    const coin = pill.current?.querySelector('svg')
    const stage = world.current?.getBoundingClientRect()
    const to = pill.current?.getBoundingClientRect()
    if (!coin || !stage || !to) return
    const [tx, ty] = [to.left - stage.left, to.top - stage.top]
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i')
      c.className = 'nib-forge-p'
      c.style.borderRadius = '0'
      c.append(coin.cloneNode(true))
      layer().append(c)
      const [sx, sy, mx, my] = [CX + rand(-40, 40), CY + rand(-30, 40), rand(40, 300), rand(110, 230)]
      c.animate(
        [
          { transform: `translate(${sx}px, ${sy}px) scale(.4)`, opacity: 0 },
          { transform: `translate(${mx}px, ${my}px) scale(1)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${tx}px, ${ty}px) scale(.8)`, opacity: 1 },
        ],
        { duration: 900 * scale, delay: i * 45 * scale, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' },
      ).onfinish = () => c.remove()
    }
  }

  const said =
    phase === 'forged' && made
      ? `${entry.name} has ${LEVEL[made.stars].toLowerCase()} now: ${LOOK[made.stars].toLowerCase()}. ${made.coins.toLocaleString()} ${made.coins === 1 ? 'coin' : 'coins'}.`
      : phase === 'failed'
        ? 'That star couldn’t be forged: its repeats have gone meanwhile, in another window or on another device.'
        : ''
  const prompt =
    phase === 'ready'
      ? `${tap} the crucible to feed ${repeats(row.need)}`
      : phase === 'feeding'
        ? `${fed} of ${row.need} in`
        : phase === 'striking' && hits < strikes
          ? hits + 1 >= strikes
            ? 'Last strike!'
            : `${tap} to strike`
          : ''
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <div ref={room} className={`nib-forge relative overflow-hidden rounded-[28px] ${hot ? 'nib-forge-hot' : ''}`} style={{ width: W, height: H }} onClick={act}>
        <div ref={world} className="absolute inset-0">
          <ForgeBackdrop />
          <div ref={beams} aria-hidden className="nib-forge-beams absolute size-[720px] rounded-full opacity-0" style={{ left: CX - 360, top: 280 - 360 }} />
          <div ref={heat} aria-hidden className="nib-forge-heat absolute size-[300px] rounded-full opacity-0" style={{ left: CX - 150, top: CY - 150 }} />
          <svg aria-hidden viewBox="0 0 240 120" className="absolute z-[9]" style={{ left: 60, top: 338, width: 220 }}>
            <AnvilArt />
            <path ref={crack} className="nib-forge-crack" d="M120 9 L112 26 L126 40 L114 60 L124 80 L116 112" />
          </svg>
          <div ref={crucible} aria-hidden className={`nib-forge-crucible absolute z-[12] ${phase === 'forged' ? 'opacity-0' : ''}`} style={{ left: 28, top: 68, width: 92, height: 80 }}>
            <svg viewBox="0 0 92 80" width={92} height={80} className="relative block overflow-visible">
              <CrucibleArt />
            </svg>
            {/* The melt, within the mouth's rim. */}
            <div className="nib-forge-melt absolute top-[15.5px] right-[15px] left-[15px] h-[9px] rounded-[50%]" />
          </div>
          <div ref={stream} aria-hidden className="nib-forge-stream absolute z-[11] h-0 w-[14px] rounded-[7px] opacity-0" style={{ left: 163, top: 100 }} />
          <svg ref={hammer} aria-hidden viewBox="0 0 140 140" className={`nib-forge-hammer absolute overflow-visible z-[15] ${phase === 'forged' ? 'opacity-0' : ''}`} style={{ left: 186, top: 96, width: 140, height: 140 }}>
            <HammerArt />
          </svg>
          <div ref={stamp} className="nib-forge-stamp absolute z-10" style={{ left: CX, top: CY, transform: 'translate(-50%, -50%)' }}>
            <StampArt stamp={{ ...bookStamp(row.no, today), stars: shown }} width={150} />
            {/* Inside the perforations, which bite 2.2 of the stamp's 60 by 72 units into each edge, so the light never crosses the holes; and waiting far enough off that its slant doesn't reach in. */}
            <span aria-hidden className="pointer-events-none absolute inset-x-[3.7%] inset-y-[3.1%] overflow-hidden mix-blend-screen">
              <span ref={sheen} className="nib-forge-sheen absolute -top-[20%] -bottom-[20%] -left-[100%] w-[60%]" />
            </span>
          </div>
          <div ref={fx} className="pointer-events-none absolute inset-0 z-20 overflow-hidden" />
          <div ref={over} className="pointer-events-none absolute inset-0 z-[25] opacity-0" />
        </div>

        <div className="absolute top-0 right-0 left-0 z-30 flex h-14 items-center justify-between px-5 pt-1">
          <span className="flex items-center gap-1.5">
            {/* A way out till the star is made at the last strike, then Done once it's shown: on a touch screen there's no Escape. Nothing's spent before. Hidden, not gone, so the title stays put. */}
            <button
              onClick={(event) => {
                event.stopPropagation()
                onClose()
              }}
              aria-label="Close the forge"
              className={`nib-tap -ml-2 flex size-8 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white pointer-coarse:size-11 ${made || phase === 'failed' ? 'invisible' : ''}`}
            >
              <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                <path d="M2 2l8 8M10 2l-8 8" />
              </svg>
            </button>
            <span className="nib-forge-title text-[14px]">The Forge</span>
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 py-0.5 pr-2.5 pl-1 text-[13px] font-semibold tabular-nums">
            <span ref={pill} className="block">
              <Coin size={20} />
            </span>
            <span aria-label={`${count.toLocaleString()} coins`}>{count.toLocaleString()}</span>
          </span>
        </div>
        {made && phase === 'forged' && (
          <span aria-hidden className="nib-gain absolute top-14 right-6 z-30 text-[15px] font-bold text-[#ffd35a]">
            +{made.coins.toLocaleString()}
          </span>
        )}
        {made && phase === 'forged' && (
          <div aria-hidden className="nib-forge-banner absolute top-[58px] right-0 left-0 z-30 text-center">
            <b className={`block text-[22px] font-extrabold tracking-[0.06em] uppercase ${made.stars === 4 ? 'nib-forge-rainbow' : ''}`}>
              {'★'.repeat(made.stars)} {LEVEL[made.stars]}
            </b>
            <span className="mt-0.5 block text-[12px] text-white/80">{LOOK[made.stars]}</span>
          </div>
        )}

        <div ref={tools} aria-hidden className={`absolute right-0 left-0 z-30 flex justify-center gap-2.5 ${scale ? '' : 'hidden'}`} style={{ top: 456 }}>
          {Array.from({ length: strikes }, (_, i) => (
            <span key={i} className={`size-3 rounded-full border-2 ${i < hits ? 'border-[#ffcf5a] bg-[#ffcf5a] shadow-[0_0_10px_#ff9a2e]' : 'border-[#ffb45a]/70'}`} />
          ))}
        </div>
        {(phase === 'ready' || phase === 'feeding') && (
          <div ref={pileRow} aria-hidden className="absolute right-0 left-0 z-30" style={{ top: 498, height: 36 }}>
            {Array.from({ length: row.need }, (_, i) => {
              const step = Math.min(20, 280 / row.need)
              return (
                <span key={i} ref={(copy) => void (pile.current[i] = copy)} className="absolute block" style={{ left: CX - 13 + (i - (row.need - 1) / 2) * step, top: 0, visibility: i < fed ? 'hidden' : undefined }}>
                  <StampArt stamp={{ ...bookStamp(row.no, today), stars: 0 }} width={26} />
                </span>
              )
            })}
          </div>
        )}

        {scale > 0 && prompt && (
          <p ref={cue} aria-hidden className="nib-forge-prompt absolute right-0 left-0 z-30 text-center text-[14px] font-medium" style={{ top: 474 }}>
            {prompt}
          </p>
        )}
        {scale === 0 && phase === 'ready' && (
          <button onClick={now} className="nib-tap absolute left-1/2 z-30 -translate-x-1/2 cursor-pointer rounded-lg bg-[#ffcf5a] px-4 py-2 text-[13px] font-semibold whitespace-nowrap text-[#2a120a]" style={{ top: 470 }}>
            Forge {'★'.repeat(next)} · {repeats(row.need)} · +{coins.toLocaleString()}
          </button>
        )}
        {/* For VoiceOver, and anyone who'd rather: the star at once, the anvil left be. Unseen till the keyboard comes to
            it, then where Forge is with motion off (the audit of 12 December). */}
        {scale > 0 && phase !== 'forged' && phase !== 'failed' && (
          <button
            onClick={(event) => {
              event.stopPropagation()
              now()
            }}
            className="sr-only inset-x-5 z-30 cursor-pointer rounded-lg bg-[#ffcf5a] text-center text-[13px] font-semibold text-[#2a120a] focus-visible:m-0 focus-visible:h-auto focus-visible:w-auto focus-visible:overflow-visible focus-visible:px-4 focus-visible:py-2 focus-visible:whitespace-normal focus-visible:[clip-path:none]"
            style={{ top: 470 }}
          >
            Forge the star on {entry.name} now, {repeats(row.need)} for {coins.toLocaleString()} coins
          </button>
        )}

        {(phase === 'forged' || phase === 'failed') && (
          <div data-after className="absolute right-0 bottom-0 left-0 z-30 flex items-end gap-3 px-5 pb-5" onClick={(event) => event.stopPropagation()}>
            {phase === 'failed' && <p className="mb-1 flex-1 text-[12px] leading-[1.45] text-white/80">{said}</p>}
            {phase === 'forged' && (
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {others.length > 0 && <span className="text-[11px] text-white/70">Ready for a star next</span>}
                <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Ready for a star next">
                  {others.slice(0, 6).map((other) => (
                    <button key={other.no} onClick={(event) => pick(other, event.currentTarget)} aria-label={`Forge ${BOOK[other.no - 1].name} next`} className="nib-tap shrink-0 cursor-pointer rounded-md p-0.5 hover:bg-white/10">
                      <StampArt stamp={bookStamp(other.no, today)} width={36} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button onClick={onClose} className="nib-tap shrink-0 cursor-pointer rounded-md bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#2a120a]">
              Done
            </button>
          </div>
        )}
      </div>
      {pieces && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
          {pieces.map((piece, i) => (
            <span key={i} className="nib-confetti" style={piece} />
          ))}
        </div>
      )}
    </>
  )
}
