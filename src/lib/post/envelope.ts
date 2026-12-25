import { DPR, E, FW, SHADOW, ab, ctx2d, cv, esc, exitDist, fillNib, markup, pat, rr, type Ctx } from './kit'
import { letterHtml, liftL, makeLetter, openFlat, THIRD, unfold } from './letter'
import { CRACK, SEAL, SEAL_WAX, sealHalf } from './seal'

/**
 * A regular update: the letter comes in an envelope, front first, stamped, postmarked and addressed. Tapped, it turns
 * over to its red wax seal; the seal is broken (a tap) or slid off (a drag), the flap opens, and the letter is drawn
 * out slowly and unfolds.
 */

export const EW = 300,
  EH = 190
const FH = 114,
  Y = 196
const INK = 'rgba(35,70,107,'

/** What the scene does with the envelope or the parcel: flies it in, then waits for the tap. */
export interface Item {
  /** What flies out of the mailbox. */
  node: HTMLElement
  /** Where it comes to rest (its middle), how wide it is, and what it turns about on the way. */
  ox: number
  oy: number
  w: number
  origin?: string
  lift?: (v: number) => void
  /** Focused at the start: a role=button over it, whose Enter or Space is the tap. */
  hit: HTMLElement
  /** Shown where it rests, with no flight. */
  show(): void
  /** In place: it waits for the tap. */
  land(): void
}

function stampCanvas(version: string): HTMLCanvasElement {
  return cv(62, 74, (x, w, h) => {
    x.save()
    x.shadowColor = 'rgba(0,0,0,.3)'
    x.shadowBlur = 2.5 * DPR
    x.shadowOffsetY = 1 * DPR
    x.fillStyle = '#fbf8f1'
    x.fillRect(2.5, 2.5, w - 5, h - 5)
    x.restore()
    x.globalCompositeOperation = 'destination-out'
    const hole = (a: number, b: number) => {
      x.beginPath()
      x.arc(a, b, 2.2, 0, 7)
      x.fill()
    }
    for (let i = 5.5; i < w - 2; i += 5.35) {
      hole(i, 2.5)
      hole(i, h - 2.5)
    }
    for (let j = 5.5; j < h - 2; j += 5.35) {
      hole(2.5, j)
      hole(w - 2.5, j)
    }
    x.globalCompositeOperation = 'source-over'
    const X = 7,
      Y0 = 7,
      W = w - 14,
      H = h - 14
    x.save()
    x.beginPath()
    x.rect(X, Y0, W, H)
    x.clip()
    const g = x.createLinearGradient(0, Y0, 0, Y0 + H)
    g.addColorStop(0, '#1c3f53')
    g.addColorStop(0.6, '#3d7286')
    g.addColorStop(1, '#88adb9')
    x.fillStyle = g
    x.fillRect(X, Y0, W, H)
    x.fillStyle = 'rgba(250,236,205,.95)'
    x.beginPath()
    x.arc(X + W - 9.5, Y0 + 10.5, 4.3, 0, 7)
    x.fill()
    x.fillStyle = '#24495b'
    x.beginPath()
    x.moveTo(X, Y0 + H - 15)
    x.bezierCurveTo(X + 13, Y0 + H - 24, X + 29, Y0 + H - 9, X + W, Y0 + H - 19)
    x.lineTo(X + W, Y0 + H)
    x.lineTo(X, Y0 + H)
    x.fill()
    x.save()
    x.translate(X + W / 2 - 7.4, Y0 + 11)
    x.scale(0.23, 0.23)
    x.fillStyle = '#f3ead8'
    fillNib(x)
    x.restore()
    x.strokeStyle = 'rgba(8,26,36,.2)'
    x.lineWidth = 0.45
    for (let yy = Y0 + 0.8; yy < Y0 + H; yy += 1.5) {
      x.beginPath()
      x.moveTo(X, yy)
      x.lineTo(X + W, yy)
      x.stroke()
    }
    x.restore()
    x.strokeStyle = 'rgba(255,255,255,.5)'
    x.lineWidth = 0.6
    x.strokeRect(X + 2.5, Y0 + 2.5, W - 5, H - 5)
    x.fillStyle = '#fbf3e2'
    x.font = '700 5.8px "Helvetica Neue",Arial,sans-serif'
    x.fillText('NIB', X + 4.6, Y0 + 10.2)
    x.font = 'italic 600 9px Georgia,serif'
    x.textAlign = 'right'
    x.fillText(version.split('.').slice(0, 2).join('.'), X + W - 4.5, Y0 + H - 5)
  })
}

/** Nib's mark in its middle, where a date would be: letters carry none. */
function postmarkCanvas(): HTMLCanvasElement {
  return cv(132, 72, (x) => {
    const cx = 98,
      cy = 36,
      ink = 'rgba(26,31,44,.74)'
    x.strokeStyle = x.fillStyle = ink
    x.lineWidth = 1.25
    x.beginPath()
    x.arc(cx, cy, 24, 0, 7)
    x.stroke()
    x.lineWidth = 0.7
    x.beginPath()
    x.arc(cx, cy, 13.2, 0, 7)
    x.stroke()
    x.font = '700 5.3px "Helvetica Neue",Arial,sans-serif'
    x.textBaseline = 'middle'
    x.textAlign = 'center'
    const ring = (t: string, r: number, top: boolean) => {
      const ws = [...t].map((ch) => x.measureText(ch).width + 0.85),
        tot = ws.reduce((a, b) => a + b, 0),
        d = top ? 1 : -1
      let a = (top ? -Math.PI / 2 : Math.PI / 2) - (d * tot) / 2 / r
      ;[...t].forEach((ch, i) => {
        a += (d * ws[i]) / 2 / r
        x.save()
        x.translate(cx + r * Math.cos(a), cy + r * Math.sin(a))
        x.rotate(a + ((top ? 1 : -1) * Math.PI) / 2)
        x.fillText(ch, 0, 0)
        x.restore()
        a += (d * ws[i]) / 2 / r
      })
    }
    ring('NIB POST', 18.6, true)
    ring('LETTERS', 18.6, false)
    x.save()
    x.translate(cx - 32 * 0.15, cy - 52 * 0.15)
    x.scale(0.15, 0.15)
    fillNib(x)
    x.restore()
    x.lineWidth = 1.15
    for (let k = 0; k < 4; k++) {
      x.beginPath()
      for (let i = 0; i <= 50; i++) {
        const px = 18 + i,
          py = cy - 9.3 + k * 6.2 + Math.sin(((i + k * 3) / 15) * Math.PI * 2) * 1.9
        if (i) x.lineTo(px, py)
        else x.moveTo(px, py)
      }
      x.stroke()
    }
    x.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 420; i++) {
      x.globalAlpha = 0.25 + Math.random() * 0.75
      x.beginPath()
      x.arc(Math.random() * 132, Math.random() * 72, 0.25 + Math.random() * 1.05, 0, 7)
      x.fill()
    }
    x.globalAlpha = 1
  })
}

function drawEnvFront(x: CanvasRenderingContext2D, w: number, h: number, version: string): void {
  x.fillStyle = pat(x, 'env')
  rr(x, 0, 0, w, h, 3)
  x.fill()
  let g: CanvasGradient = x.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, 'rgba(255,255,255,.16)')
  g.addColorStop(1, 'rgba(0,0,0,.07)')
  x.fillStyle = g
  x.fill()
  g = x.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(90,70,40,.07)')
  x.fillStyle = g
  x.fill()
  x.strokeStyle = 'rgba(0,0,0,.10)'
  x.lineWidth = 1
  x.stroke()
  x.save()
  x.translate(16, 15.5)
  x.scale(0.13, 0.13)
  x.fillStyle = INK + '.9)'
  fillNib(x)
  x.restore()
  x.save()
  x.translate(w - 45, 49)
  x.rotate(-0.035)
  x.drawImage(stampCanvas(version), -31, -37, 62, 74)
  x.restore()
  x.save()
  x.translate(w - 218, 16)
  x.rotate(-0.05)
  x.drawImage(postmarkCanvas(), 0, 0, 132, 72)
  x.restore()
  x.fillStyle = 'rgba(214,128,104,.42)'
  let bx = w - 122
  for (let i = 0; i < 46; i++) {
    const tall = Math.random() < 0.5
    x.fillRect(bx, tall ? h - 15 : h - 11.5, 1, tall ? 7 : 3.5)
    bx += 2.3
  }
}

function sideFlaps(x: CanvasRenderingContext2D, w: number, h: number): void {
  const ap = h * 0.55
  const side = (s: number) => {
    x.beginPath()
    if (!s) {
      x.moveTo(0, 0)
      x.lineTo(w * 0.55, ap)
      x.lineTo(0, h)
    } else {
      x.moveTo(w, 0)
      x.lineTo(w * 0.45, ap)
      x.lineTo(w, h)
    }
    x.closePath()
  }
  x.save()
  x.shadowColor = 'rgba(0,0,0,.26)'
  x.shadowBlur = 6 * DPR
  x.shadowOffsetY = -2 * DPR
  for (const s of [0, 1]) {
    side(s)
    x.fillStyle = pat(x, 'env')
    x.fill()
  }
  x.restore()
  for (const s of [0, 1]) {
    side(s)
    const g = x.createLinearGradient(s ? w : 0, 0, w / 2, ap)
    g.addColorStop(0, 'rgba(255,255,255,.14)')
    g.addColorStop(1, 'rgba(0,0,0,.04)')
    x.fillStyle = g
    x.fill()
  }
  const bottom = () => {
    x.beginPath()
    x.moveTo(0, h)
    x.lineTo(w / 2 - 24, h * 0.56)
    x.quadraticCurveTo(w / 2, h * 0.5, w / 2 + 24, h * 0.56)
    x.lineTo(w, h)
    x.closePath()
  }
  x.save()
  x.shadowColor = 'rgba(0,0,0,.22)'
  x.shadowBlur = 6 * DPR
  x.shadowOffsetY = -1.5 * DPR
  bottom()
  x.fillStyle = pat(x, 'env')
  x.fill()
  x.restore()
  bottom()
  const g = x.createLinearGradient(0, h * 0.55, 0, h)
  g.addColorStop(0, 'rgba(255,255,255,.13)')
  g.addColorStop(1, 'rgba(0,0,0,.05)')
  x.fillStyle = g
  x.fill()
  x.strokeStyle = 'rgba(255,255,255,.45)'
  x.lineWidth = 0.8
  x.beginPath()
  x.moveTo(0, 0)
  x.lineTo(w * 0.55, ap)
  x.moveTo(w, 0)
  x.lineTo(w * 0.45, ap)
  x.stroke()
}

const flapPath = (x: CanvasRenderingContext2D, w: number, fh: number) => {
  x.beginPath()
  x.moveTo(0, 0)
  x.lineTo(w, 0)
  x.lineTo(w / 2 + 20, fh - 9)
  x.quadraticCurveTo(w / 2, fh + 1, w / 2 - 20, fh - 9)
  x.closePath()
}

function drawFlapOut(x: CanvasRenderingContext2D, w: number): void {
  x.save()
  x.shadowColor = 'rgba(0,0,0,.30)'
  x.shadowBlur = 6 * DPR
  x.shadowOffsetY = 2.5 * DPR
  flapPath(x, w, FH)
  x.fillStyle = pat(x, 'env')
  x.fill()
  x.restore()
  flapPath(x, w, FH)
  const g = x.createLinearGradient(0, 0, 0, FH)
  g.addColorStop(0, 'rgba(0,0,0,.05)')
  g.addColorStop(0.08, 'rgba(255,255,255,.12)')
  g.addColorStop(1, 'rgba(255,255,255,.04)')
  x.fillStyle = g
  x.fill()
  x.strokeStyle = 'rgba(0,0,0,.07)'
  x.lineWidth = 0.8
  x.stroke()
}

function drawFlapIn(x: CanvasRenderingContext2D, w: number): void {
  flapPath(x, w, FH)
  x.fillStyle = pat(x, 'liner')
  x.fill()
  const g = x.createLinearGradient(0, 0, 0, FH)
  g.addColorStop(0, 'rgba(0,0,0,.35)')
  g.addColorStop(1, 'rgba(255,255,255,.05)')
  x.fillStyle = g
  x.fill()
}

function drawLiner(x: CanvasRenderingContext2D, w: number, h: number): void {
  x.fillStyle = pat(x, 'liner')
  x.fillRect(0, 0, w, h)
  const g = x.createLinearGradient(0, 0, 0, 60)
  g.addColorStop(0, 'rgba(0,0,0,.45)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
}

/** Builds the envelope in the scene's frame, out of sight till it's shown or flown in. */
export function envelope(ctx: Ctx): Item {
  const { run, frame: S, still, letter } = ctx
  const mk = (css: string, z: number, w = EW, h = EH, top = Y) => {
    const n = ab('left:50%;margin-left:' + -w / 2 + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px;' + css)
    n.style.zIndex = String(z)
    S.appendChild(n)
    return n
  }
  const sh = mk('border-radius:4px;visibility:hidden;box-shadow:' + SHADOW(0), 0)
  const inr = mk('visibility:hidden', 1)
  inr.appendChild(cv(EW, EH, drawLiner))
  const L = makeLetter(S, letterHtml(letter), letter.third)
  // Folded, inside the envelope's foot: nearer its top where the paper is deeper than the sketch's.
  L.w.style.top = Y + Math.min(44, EH - 6 - L.third) - L.third + 'px'
  L.w.style.zIndex = '3'
  L.w.style.visibility = 'hidden'
  liftL(L, -1)
  const pk = mk('visibility:hidden', 4)
  pk.appendChild(cv(EW, EH, sideFlaps))
  const fl = mk('visibility:hidden;transform-origin:50% 0', 5, EW, FH + 16)
  const fo = cv(EW, FH + 16, drawFlapOut),
    fi = cv(EW, FH + 16, drawFlapIn)
  fi.style.display = 'none'
  fl.append(fo, fi)
  const fsd = document.createElement('div')
  fsd.className = 'post-sd'
  fsd.style.clipPath = 'polygon(0 0,100% 0,50% 88%)'
  fl.appendChild(fsd)
  const sealTop = Y + FH - 14 - 48
  const s0 = mk('visibility:hidden', 7, 96, 96, sealTop),
    s1 = mk('visibility:hidden;display:none', 7, 96, 96, sealTop),
    s2 = mk('visibility:hidden;display:none', 7, 96, 96, sealTop)
  s0.appendChild(cv(96, 96, (x) => x.drawImage(SEAL(), 0, 0, 96, 96)))
  s1.appendChild(sealHalf(-1))
  s2.appendChild(sealHalf(1))
  const cr = mk('visibility:hidden;pointer-events:none', 8, 96, 96, sealTop)
  const crc = cv(96, 96, () => {})
  cr.appendChild(crc)
  const grab = mk('visibility:hidden;cursor:grab;border-radius:50%', 9, 72, 72, sealTop + 12)
  const card = mk('border-radius:4px;box-shadow:' + SHADOW(0) + ';cursor:pointer;visibility:hidden', 10)
  const front = document.createElement('div')
  front.className = 'post-pf'
  front.appendChild(cv(EW, EH, (x, w, h) => drawEnvFront(x, w, h, letter.version)))
  markup(
    front,
    '<div class="post-ra"><b>Nib</b>' + esc(letter.front ?? 'Update ' + letter.version) + '</div><div class="post-to"><span>To you,</span><span>wherever you write</span></div>',
    true,
  )
  const back = document.createElement('div')
  back.className = 'post-pf'
  back.style.transform = 'scaleX(-1)'
  back.style.display = 'none'
  back.appendChild(
    cv(EW, EH, (x, w, h) => {
      sideFlaps(x, w, h)
      drawFlapOut(x, w)
      x.drawImage(SEAL(), w / 2 - 48, FH - 14 - 48, 96, 96)
    }),
  )
  const csd = document.createElement('div')
  csd.className = 'post-sd'
  card.append(front, back, csd)
  const hit = mk('', 11)
  hit.classList.add('post-hit')
  hit.setAttribute('role', 'button')
  hit.setAttribute('aria-label', 'Open the envelope')
  hit.tabIndex = 0

  /** -1 on its way, 0 front up, 1 turning, 2 sealed side up, 3 seal going, 4 opening, 5 open. */
  let phase = -1
  let pressed = false

  async function flip() {
    if (phase !== 0) return
    phase = 1
    ctx.hint(null)
    if (!still)
      await run.tween(
        950,
        (t) => {
          const deg = 180 * t,
            r = (deg * Math.PI) / 180,
            s = Math.sin(r),
            b = Math.cos(r) < 0
          card.style.transform = 'translateY(' + (-18 * s).toFixed(2) + 'px) perspective(1100px) rotateY(' + deg.toFixed(2) + 'deg) scale(' + (1 + 0.06 * s).toFixed(4) + ')'
          card.style.boxShadow = SHADOW(s)
          front.style.display = b ? 'none' : ''
          back.style.display = b ? '' : 'none'
          csd.style.opacity = (0.3 * s).toFixed(3)
        },
        E.io,
      )
    for (const n of [sh, inr, pk, fl, s0, s1, s2, grab, L.w]) n.style.visibility = 'visible'
    card.style.display = 'none'
    phase = 2
    ctx.hint('Break the seal, or slide it off')
  }

  const seals = (t: string) => {
    s0.style.transform = s1.style.transform = s2.style.transform = t
  }
  // `id`: the finger that has the seal. Another's tap meanwhile was taken as its own, and broke a seal held a little
  // way off (the audit of 15 December).
  let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null
  // The seal springing back from a short slide, counted: a press or a key that comes meanwhile ends it, where it had
  // gone on moving the wax off its crack (the fifth break test of the audit's fixes, 15 December).
  let springs = 0
  run.on<PointerEvent>(grab, 'pointerdown', (e) => {
    // Not the other mouse button's press, nor a Control-click's, a Mac's other way to the same menu: the menu takes the
    // lifting, and the seal was left held. And a press from the finger that has it already begins afresh, the seal
    // back where it sits: its lifting never came (the break tests of the audit's fixes, 15 December).
    if (phase !== 2 || e.button > 0 || e.ctrlKey || (drag && drag.id !== e.pointerId)) return
    springs++
    seals('')
    const p = ctx.local(e.clientX, e.clientY)
    drag = { id: e.pointerId, x: p.x, y: p.y, dx: 0, dy: 0 }
    try {
      grab.setPointerCapture(e.pointerId)
    } catch {
      // A pointer that's already gone.
    }
    grab.style.cursor = 'grabbing'
  })
  run.on<PointerEvent>(grab, 'pointermove', (e) => {
    // Not once a key has broken it under the finger: the seal was carried off from its crack.
    if (phase !== 2 || drag?.id !== e.pointerId) return
    const p = ctx.local(e.clientX, e.clientY)
    drag.dx = p.x - drag.x
    drag.dy = p.y - drag.y
    seals('translate(' + drag.dx + 'px,' + drag.dy + 'px)')
  })
  const up = (e: PointerEvent, cancelled: boolean) => {
    if (drag?.id !== e.pointerId) return
    const { dx, dy } = drag
    drag = null
    grab.style.cursor = 'grab'
    // Broken by a key while it was held: the lifting broke it a second time.
    if (phase !== 2) return
    const d = Math.hypot(dx, dy)
    if (d < 6 && !cancelled) {
      seals('')
      void brk()
    } else if (d > 48 && !cancelled) void slide(dx, dy)
    else if (still) seals('')
    else {
      const mine = ++springs
      void run.tween(
        320,
        (t) => {
          const k = 1 - t
          if (mine === springs) seals('translate(' + dx * k + 'px,' + dy * k + 'px)')
        },
        E.back,
      )
    }
  }
  run.on<PointerEvent>(grab, 'pointerup', (e) => up(e, false))
  run.on<PointerEvent>(grab, 'pointercancel', (e) => up(e, true))
  // Taken from it with no lifting said (it comes after a lifting too, the seal let go of by then).
  run.on<PointerEvent>(grab, 'lostpointercapture', (e) => up(e, true))

  function crumbs(n: number) {
    const out: { c: HTMLElement; s: number; vx: number; vy: number; r: number }[] = []
    for (let i = 0; i < n; i++) {
      const c = ab('', 'post-crumb')
      c.style.left = 'calc(50% - 3px)'
      c.style.top = sealTop + 48 + (Math.random() - 0.5) * 30 + 'px'
      const s = 0.6 + Math.random() * 0.9
      c.style.transform = 'scale(' + s + ')'
      S.appendChild(c)
      out.push({ c, s, vx: (Math.random() - 0.5) * 150, vy: -20 + Math.random() * 120, r: (Math.random() - 0.5) * 600 })
    }
    return out
  }

  async function brk() {
    phase = 3
    ctx.hint(null)
    grab.style.display = 'none'
    if (still) {
      for (const n of [s0, s1, s2]) n.style.display = 'none'
      return open()
    }
    cr.style.visibility = 'visible'
    const x = ctx2d(crc)
    await run.tween(
      240,
      (t) => {
        x.setTransform(DPR, 0, 0, DPR, 0, 0)
        x.clearRect(0, 0, 96, 96)
        x.strokeStyle = '#3a0909'
        x.lineWidth = 1.4
        x.lineJoin = 'round'
        x.beginPath()
        const n = (CRACK.length - 1) * t
        for (let i = 0; i <= Math.floor(n); i++) {
          const [a, b] = CRACK[i]
          if (i) x.lineTo(48 + a, 48 + b)
          else x.moveTo(48 + a, 48 + b)
        }
        const i = Math.floor(n),
          f = n - i
        if (i < CRACK.length - 1) {
          const [a, b] = CRACK[i],
            [c, d] = CRACK[i + 1]
          x.lineTo(48 + a + (c - a) * f, 48 + b + (d - b) * f)
        }
        x.stroke()
        // Kept on the wax: where the crack runs past its edge, it isn't drawn.
        x.globalCompositeOperation = 'destination-in'
        x.drawImage(SEAL_WAX(), 0, 0, 96, 96)
        x.globalCompositeOperation = 'source-over'
      },
      E.out,
    )
    cr.style.visibility = 'hidden'
    s0.style.display = 'none'
    s1.style.display = s2.style.display = ''
    await run.tween(
      130,
      (t) => {
        s1.style.transform = 'translate(' + -4 * t + 'px,' + 1 * t + 'px) rotate(' + -7 * t + 'deg)'
        s2.style.transform = 'translate(' + 4 * t + 'px,' + 1 * t + 'px) rotate(' + 7 * t + 'deg)'
      },
      E.out,
    )
    await run.wait(140)
    const cs = crumbs(7)
    void run.tween(
      700,
      (t) => {
        for (const k of cs) {
          k.c.style.transform = 'translate(' + k.vx * t + 'px,' + (k.vy * t + 60 * t * t) + 'px) rotate(' + k.r * t + 'deg) scale(' + k.s + ')'
          k.c.style.opacity = String(1 - t)
        }
      },
      E.out,
    )
    // As far as in the sketch, or as far as it takes to leave a wider window.
    const v = ctx.view(),
      fa = Math.max(1, exitDist(v, FW / 2 - 4, sealTop + 49, -300, 190, 60) / Math.hypot(300, 190)),
      fb = Math.max(1, exitDist(v, FW / 2 + 4, sealTop + 49, 300, 150, 60) / Math.hypot(300, 150))
    await run.tween(
      820,
      (t) => {
        s1.style.transform = 'translate(' + (-4 - 300 * fa * t) + 'px,' + (1 + 190 * fa * t) + 'px) rotate(' + (-7 - 230 * t) + 'deg)'
        s2.style.transform = 'translate(' + (4 + 300 * fb * t) + 'px,' + (1 + 150 * fb * t) + 'px) rotate(' + (7 + 250 * t) + 'deg)'
      },
      E.in2,
    )
    s1.style.display = s2.style.display = 'none'
    await open()
  }

  async function slide(dx: number, dy: number) {
    phase = 3
    ctx.hint(null)
    grab.style.display = 'none'
    if (still) {
      s0.style.display = 'none'
      return open()
    }
    const n = Math.hypot(dx, dy) || 1,
      far = Math.max(430, exitDist(ctx.view(), FW / 2 + dx, sealTop + 48 + dy, dx, dy, 60)),
      tx = (dx / n) * far,
      ty = (dy / n) * far,
      r = (dx < 0 ? -1 : 1) * 140
    await run.tween(
      520,
      (t) => {
        s0.style.transform = 'translate(' + (dx + tx * t) + 'px,' + (dy + ty * t) + 'px) rotate(' + r * t + 'deg)'
      },
      E.in2,
    )
    s0.style.display = 'none'
    await open()
  }

  function setFlap(deg: number) {
    const r = (deg * Math.PI) / 180,
      b = Math.cos(r) < 0
    fl.style.transform = 'perspective(820px) rotateX(' + deg.toFixed(2) + 'deg)'
    fo.style.display = b ? 'none' : ''
    fi.style.display = b ? '' : 'none'
    fsd.style.opacity = (0.42 * Math.abs(Math.sin(r))).toFixed(3)
    fl.style.zIndex = b ? '2' : '5'
  }

  async function open() {
    phase = 4
    if (still) {
      for (const n of [sh, inr, pk, fl, s0, s1, s2, cr, card]) n.style.display = 'none'
      L.w.style.top = '28px'
      L.w.style.zIndex = '20'
      L.w.style.visibility = 'visible'
      openFlat(L)
      liftL(L, 0.35)
      phase = 5
      ctx.done(L, S)
      return
    }
    inr.style.visibility = 'visible'
    await run.tween(800, (t) => setFlap(180 * t), E.io)
    const top0 = parseFloat(L.w.style.top),
      // Up till it's clear of the envelope: further, where its paper is deeper than the sketch's.
      rise = 170 + L.third - THIRD
    await run.tween(
      1700,
      (t) => {
        L.w.style.transform = 'translateY(' + -rise * t + 'px)'
      },
      E.sine,
    )
    L.w.style.zIndex = '20'
    const parts = [sh, inr, pk, fl]
    void run.tween(
      760,
      (t) => {
        for (const p of parts) {
          p.style.translate = '0 ' + t * 640 + 'px'
          p.style.opacity = String(1 - t)
        }
      },
      E.in2,
    ).then(() => {
      for (const p of parts) p.style.display = 'none'
    })
    const fromY = top0 - rise,
      toY = 28
    L.w.style.transform = 'none'
    L.w.style.top = fromY + 'px'
    await run.tween(
      900,
      (t) => {
        const y = fromY + (toY - fromY) * t
        L.w.style.top = y + 'px'
        L.w.style.transform = 'scale(' + (1 + 0.05 * Math.sin(Math.PI * Math.min(1, t))) + ')'
        liftL(L, 0.25 + 0.6 * Math.sin(Math.PI * Math.min(1, t)))
      },
      E.back,
    )
    liftL(L, 0.35)
    await unfold(L, run)
    phase = 5
    ctx.done(L, S)
  }

  const tap = () => {
    // Pressed while it's still flying in (it has focus from the start): done as it lands.
    if (phase === -1) pressed = true
    else if (phase === 0) void flip()
    else if (phase === 2) {
      // Held a little way off by a finger, or springing back from there: where it sits, where the crack is drawn.
      springs++
      seals('')
      void brk()
    }
  }
  run.on(card, 'click', () => void flip())
  run.on<KeyboardEvent>(hit, 'keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    tap()
  })
  // A screen reader's activation comes as a click on it.
  run.on(hit, 'click', tap)

  return {
    node: card,
    ox: FW / 2,
    oy: Y + EH / 2,
    w: EW,
    lift: (v) => {
      card.style.boxShadow = SHADOW(0.15 + 0.85 * v)
    },
    hit,
    show: () => {
      card.style.visibility = 'visible'
    },
    land: () => {
      phase = 0
      ctx.hint('Tap the envelope to turn it over')
      if (pressed) tap()
    },
  }
}
