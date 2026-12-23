import { DPR, E, FH, FW, SHADOW, ab, ctx2d, cv, exitDist, pat, type Ctx } from './kit'
import type { Item } from './envelope'
import { letterHtml, liftL, makeLetter, openFlat, unfold } from './letter'
import { BH, BW, RIM, WALL, drawRope, hyp, rStep, ribbonInit, type Pt } from './rope'

/**
 * A big new feature: the letter comes in a kraft box tied with a ribbon. Pull the ribbon's end, or tap the bow, and
 * the ribbon runs through the knot and slides off round the box; the lid lifts away and the letter is drawn up and
 * unfolds.
 */

export function parcel(ctx: Ctx): Item {
  const { run, frame: S, still, letter } = ctx
  const SW = FW,
    x0 = SW / 2 - BW / 2,
    y0 = 150
  const R = ribbonInit(x0, y0, SW / 2, y0 + BH / 2)
  const K = R.K
  /** -1 on its way, 0 waiting, 1 the end held, 2 pulled away, 4/5 opening. */
  let phase = -1,
    /** Pressed by keyboard (or a screen reader) while on its way. */
    pressed = false,
    kk = 1,
    hand: Pt | null = null,
    auto: { dx: number; dy: number; sp: number } | null = null,
    off: Pt = { x: 0, y: 0 },
    tgt: Pt = { x: 0, y: 0 },
    hv: Pt = { x: 0, y: 0 },
    looping = false,
    tPrev = 0,
    tStart = 0,
    tLeft = 0,
    leaving = false,
    tapAt: Pt | null = null

  const grp = ab('inset:0;z-index:10;visibility:hidden')
  S.appendChild(grp)
  const mk = (css: string, z: number) => {
    const n = ab(css)
    n.style.zIndex = String(z)
    grp.appendChild(n)
    return n
  }
  const left = 'left:50%;margin-left:' + -BW / 2 + 'px;'
  const dsh = mk(left + 'top:' + (y0 + 4) + 'px;width:' + BW + 'px;height:' + (BH + RIM + WALL - 4) + 'px;border-radius:3px;box-shadow:0 2px 3px rgba(0,0,0,.5),0 22px 44px rgba(0,0,0,.55)', 0)
  const inn = mk(left + 'top:' + y0 + 'px;width:' + BW + 'px;height:' + BH + 'px', 1)
  inn.appendChild(
    cv(BW, BH, (x, w, h) => {
      x.fillStyle = pat(x, 'kraft')
      x.fillRect(0, 0, w, h)
      let g = x.createLinearGradient(0, 0, 0, 30)
      g.addColorStop(0, 'rgba(0,0,0,.08)')
      g.addColorStop(1, 'rgba(0,0,0,.28)')
      x.fillStyle = g
      x.fillRect(0, 0, w, 30)
      x.fillStyle = 'rgba(0,0,0,.42)'
      x.fillRect(0, 30, w, h - 30)
      g = x.createLinearGradient(0, h - 36, 0, h)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,.38)')
      x.fillStyle = g
      x.fillRect(0, h - 36, w, 36)
      x.fillStyle = 'rgba(0,0,0,.2)'
      x.beginPath()
      x.moveTo(0, 0)
      x.lineTo(9, 30)
      x.lineTo(9, h)
      x.lineTo(0, h)
      x.fill()
      x.fillStyle = 'rgba(0,0,0,.32)'
      x.beginPath()
      x.moveTo(w, 0)
      x.lineTo(w - 9, 30)
      x.lineTo(w - 9, h)
      x.lineTo(w, h)
      x.fill()
      g = x.createLinearGradient(0, 28, 0, 40)
      g.addColorStop(0, 'rgba(0,0,0,.25)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      x.fillStyle = g
      x.fillRect(9, 30, w - 18, 10)
      x.strokeStyle = 'rgba(235,200,150,.5)'
      x.lineWidth = 2
      x.strokeRect(1, 1, w - 2, h - 2)
    }),
  )
  const L = makeLetter(grp, letterHtml(letter))
  L.w.style.top = y0 + 56 - 110 + 'px'
  L.w.style.zIndex = '2'
  L.w.style.transform = 'rotate(-2deg)'
  liftL(L, -1)
  const wall = mk('left:50%;margin-left:' + (-BW / 2 + 3) + 'px;top:' + (y0 + BH + RIM - 1) + 'px;width:' + (BW - 6) + 'px;height:' + (WALL + 1) + 'px', 3)
  wall.appendChild(
    cv(BW - 6, WALL + 1, (x, w, h) => {
      x.fillStyle = pat(x, 'kraft')
      x.fillRect(0, 0, w, h)
      const g = x.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, 'rgba(0,0,0,.62)')
      g.addColorStop(0.25, 'rgba(0,0,0,.42)')
      g.addColorStop(1, 'rgba(0,0,0,.34)')
      x.fillStyle = g
      x.fillRect(0, 0, w, h)
    }),
  )
  const lid = mk(left + 'top:' + y0 + 'px;width:' + BW + 'px;height:' + (BH + RIM) + 'px;border-radius:2px', 4)
  lid.appendChild(
    cv(BW, BH + RIM, (x, w, h) => {
      x.fillStyle = pat(x, 'kraft')
      x.fillRect(0, 0, w, h)
      let g = x.createRadialGradient(w / 2, 40, 10, w / 2, BH / 2, 230)
      g.addColorStop(0, 'rgba(255,238,210,.17)')
      g.addColorStop(1, 'rgba(0,0,0,.12)')
      x.fillStyle = g
      x.fillRect(0, 0, w, BH)
      x.fillStyle = 'rgba(255,236,205,.25)'
      x.fillRect(0, 0, w, 1.5)
      x.fillRect(0, 0, 1.5, BH)
      x.fillStyle = 'rgba(0,0,0,.2)'
      x.fillRect(w - 1.5, 0, 1.5, BH)
      g = x.createLinearGradient(0, BH, 0, h)
      g.addColorStop(0, 'rgba(0,0,0,.3)')
      g.addColorStop(1, 'rgba(0,0,0,.44)')
      x.fillStyle = g
      x.fillRect(0, BH, w, RIM)
      x.fillStyle = 'rgba(255,230,200,.2)'
      x.fillRect(0, BH, w, 1)
    }),
  )
  // The ribbon's canvas lies over the whole window, so the ribbon can be thrown off it anywhere.
  const c = document.createElement('canvas')
  c.className = 'post-rope'
  c.style.zIndex = '6'
  grp.appendChild(c)
  const x = ctx2d(c)
  /** The canvas's pixels per unit: the screen's, less on a very large window. */
  let k = DPR
  ctx.cover(c, () => {
    const v = ctx.view(),
      w = v.r - v.l,
      h = v.b - v.t
    k = Math.min(DPR, Math.sqrt(8e6 / Math.max(1, w * h)))
    c.width = Math.max(1, Math.round(w * k))
    c.height = Math.max(1, Math.round(h * k))
    draw()
  })
  const hit = mk(left + 'top:' + y0 + 'px;width:' + BW + 'px;height:' + (BH + RIM + WALL) + 'px', 7)
  hit.classList.add('post-hit')
  hit.setAttribute('role', 'button')
  hit.setAttribute('aria-label', 'Untie the ribbon')
  hit.tabIndex = 0

  function draw() {
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.clearRect(0, 0, c.width, c.height)
    if (!R.N.length) return
    const v = ctx.view()
    x.setTransform(k, 0, 0, k, -v.l * k, -v.t * k)
    drawRope(R, x, !!hand, kk, k)
  }

  const lastN = () => R.N[R.N.length - 1]
  /** A finger's reach for the ribbon's end and the bow, kept about the same on screen when the scene is small. */
  const reach = (r: number) => r / Math.max(0.75, Math.min(1, ctx.scale()))
  const pull = (dx: number, dy: number, sp: number) => {
    const l = Math.hypot(dx, dy) || 1
    auto = { dx: dx / l, dy: dy / l, sp }
    phase = 2
  }
  /** The bow tapped (or Enter on the parcel): the end is drawn away on its own. */
  const tapBow = () => {
    // Pressed while it's still flying in (it has focus from the start): done as it lands.
    if (phase === -1) {
      pressed = true
      return
    }
    if (phase !== 0 || !R.tied) return
    if (still) return done()
    const end = lastN()
    hand = { x: end.x, y: end.y }
    pull(end.x - K.x, end.y - K.y, 220)
    ctx.hint(null)
    loop()
  }

  // The finger that has the ribbon's end: another put down and lifted meanwhile let go of it, the first still pulling
  // (the audit of 15 December).
  let finger = -1
  run.on<PointerEvent>(c, 'pointerdown', (e) => {
    if (phase !== 0) return
    const q = ctx.local(e.clientX, e.clientY),
      end = lastN()
    if (hyp(q, end) < reach(30)) {
      if (still) return done()
      phase = 1
      hand = { x: end.x, y: end.y }
      off = { x: end.x - q.x, y: end.y - q.y }
      tgt = { x: end.x, y: end.y }
      finger = e.pointerId
      try {
        c.setPointerCapture(e.pointerId)
      } catch {
        // A pointer that's already gone.
      }
      c.style.cursor = 'grabbing'
      ctx.hint(null)
      loop()
    } else if (R.tied && hyp(q, K) < reach(50)) tapAt = q
  })
  run.on<PointerEvent>(c, 'pointermove', (e) => {
    if (phase === 1 && e.pointerId !== finger) return
    const q = ctx.local(e.clientX, e.clientY)
    if (phase === 1) tgt = { x: q.x + off.x, y: q.y + off.y }
    else if (phase === 0) c.style.cursor = hyp(q, lastN()) < reach(30) || (R.tied && hyp(q, K) < reach(50)) ? 'grab' : ''
  })
  const up = (e: PointerEvent, cancelled: boolean) => {
    if (phase === 1 && e.pointerId !== finger) return
    if (phase === 1 && hand) {
      c.style.cursor = 'grab'
      if (!R.tied || R.drained > 0.3 * R.loopM) {
        const s = Math.hypot(hv.x, hv.y)
        if (s > 60) pull(hv.x, hv.y, Math.max(500, s))
        else pull(hand.x - K.x, hand.y - K.y, 500)
      } else {
        hand = null
        lastN().pin = false
        phase = 0
        ctx.hint("Pull the ribbon's end, or tap the bow")
      }
      return
    }
    if (tapAt) {
      const q = ctx.local(e.clientX, e.clientY)
      const at = tapAt
      tapAt = null
      if (!cancelled && hyp(q, at) < 8) tapBow()
    }
  }
  run.on<PointerEvent>(c, 'pointerup', (e) => up(e, false))
  run.on<PointerEvent>(c, 'pointercancel', (e) => up(e, true))
  run.on<KeyboardEvent>(hit, 'keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    tapBow()
  })
  // A screen reader's activation comes as a click on it.
  run.on(hit, 'click', tapBow)

  function loop() {
    if (looping) return
    looping = true
    tPrev = performance.now()
    tStart = tPrev
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - tPrev) / 1000) || 0.016
      tPrev = now
      const end = lastN()
      let h0: Pt | null = null,
        h1: Pt | null = null
      if (hand) {
        h0 = { x: hand.x, y: hand.y }
        if (phase === 1) {
          hand.x = tgt.x
          hand.y = tgt.y
        } else if (auto) {
          const A = auto
          A.sp = Math.min(2600, A.sp + 3200 * dt)
          let a = Math.atan2(A.dy, A.dx)
          a += (Math.atan2(-0.3, 1) - a) * Math.min(1, dt * 2.6)
          A.dx = Math.cos(a)
          A.dy = Math.sin(a)
          hand.x += A.dx * A.sp * dt
          hand.y += A.dy * A.sp * dt
        }
        hv = { x: (hand.x - h0.x) / dt, y: (hand.y - h0.y) / dt }
        h1 = { x: hand.x, y: hand.y }
      }
      const SUB = Math.max(2, Math.ceil(dt * 480))
      for (let i = 1; i <= SUB; i++) {
        if (h0 && h1) {
          end.pin = true
          end.px = end.x
          end.py = end.y
          end.x = h0.x + ((h1.x - h0.x) * i) / SUB
          end.y = h0.y + ((h1.y - h0.y) * i) / SUB
        }
        rStep(R, dt / SUB)
      }
      if (!R.tied) kk = Math.max(0, kk - dt / 0.14)
      draw()
      const N = R.N,
        free = !R.tied && !R.head,
        out = (v: { l: number; t: number; r: number; b: number }) => N.every((q) => !q.via && (q.x < v.l - 30 || q.x > v.r + 30 || q.y < v.t - 30 || q.y > v.b + 30))
      // Off the sketch's stage, the box opens, as it did there; the ribbon flies on until it's off the window too.
      if (free && !leaving && out({ l: 0, t: 0, r: SW, b: FH })) {
        leaving = true
        tLeft = now
        c.style.pointerEvents = 'none'
        phase = 4
        void open()
      }
      if (leaving) {
        if ((free && out(ctx.view())) || now - tLeft > 2500) return clear()
      } else if (phase >= 2 && now - tStart > 9000) return done()
      if (!hand && N.every((q) => Math.abs(q.x - q.px) + Math.abs(q.y - q.py) < 0.01)) {
        looping = false
        return
      }
      run.raf(tick)
    }
    run.raf(tick)
  }

  /** The ribbon's gone. */
  function clear() {
    looping = false
    R.N = []
    draw()
    c.style.pointerEvents = 'none'
  }
  /** The ribbon's off at once (no motion, or it never left): open the box. */
  function done() {
    clear()
    phase = 4
    void open()
  }

  async function open() {
    phase = 5
    if (still) {
      for (const n of [lid, dsh, inn, wall]) n.style.display = 'none'
      L.w.style.top = '28px'
      L.w.style.zIndex = '10'
      L.w.style.transform = 'none'
      openFlat(L)
      liftL(L, 0.35)
      ctx.done(L, grp)
      return
    }
    await run.tween(
      300,
      (t) => {
        lid.style.transform = 'translateY(' + -16 * t + 'px) scale(' + (1 + 0.06 * t) + ')'
        lid.style.boxShadow = SHADOW(t)
      },
      E.out,
    )
    // Up and away: 460 as in the sketch, or as far as it takes to leave a taller window.
    const away = Math.max(1, exitDist(ctx.view(), SW / 2, y0 + (BH + RIM) / 2 - 16, -70, -460, 190) / Math.hypot(70, 460))
    await run.tween(
      520,
      (t) => {
        lid.style.transform = 'translate(' + -70 * away * t + 'px,' + (-16 - 460 * away * t) + 'px) rotate(' + -11 * t + 'deg) scale(' + (1.06 + 0.05 * t) + ')'
      },
      E.in2,
    )
    lid.style.display = 'none'
    L.w.style.zIndex = '10'
    const top0 = parseFloat(L.w.style.top)
    await run.tween(
      1150,
      (t) => {
        L.w.style.transform = 'translateY(' + -26 * t + 'px) rotate(' + -2 * (1 - t) + 'deg) scale(' + (1 + 0.05 * t) + ')'
        liftL(L, -1 + 1.6 * t)
      },
      E.sine,
    )
    // The box drops away: 440 as in the sketch, or past the foot of a taller window.
    const drop = Math.max(440, exitDist(ctx.view(), SW / 2, y0, 0, 1, 0))
    for (const n of [dsh, inn, wall])
      void run
        .tween(
          700,
          (t) => {
            n.style.translate = '0 ' + drop * t + 'px'
            n.style.opacity = String(1 - t * 0.4)
          },
          E.in2,
        )
        .then(() => {
          n.style.display = 'none'
        })
    const fromY = top0 - 26,
      toY = 28
    await run.tween(
      900,
      (t) => {
        L.w.style.top = fromY + (toY - fromY) * t + 'px'
        L.w.style.transform = 'scale(' + (1.05 - 0.05 * t) + ')'
        liftL(L, 0.6 - 0.25 * t)
      },
      E.back,
    )
    await unfold(L, run)
    ctx.done(L, grp)
  }

  draw()
  return {
    node: grp,
    ox: SW / 2,
    oy: y0 + (BH + RIM + WALL) / 2,
    origin: SW / 2 + 'px ' + (y0 + (BH + RIM + WALL) / 2) + 'px',
    w: BW,
    hit,
    show: () => {
      grp.style.visibility = 'visible'
    },
    land: () => {
      phase = 0
      ctx.hint("Pull the ribbon's end, or tap the bow")
      if (pressed) tapBow()
    },
  }
}
