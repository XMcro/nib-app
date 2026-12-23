import { DPR, rr, shade, strip, type StripPoint } from './kit'

/**
 * The parcel's ribbon as a rope: points a few pixels apart (Verlet), held to their lengths of ribbon, running round
 * the box (under it, out of sight, as one jump) and through the knot. Pulling its end draws ribbon through the knot:
 * a point that reaches the way in is taken up, and new points come out on the other side. When both loops have run
 * through, the knot lets go. On the box the satin drags (friction); off it, it falls. As in the approved sketch.
 */

export const BW = 270,
  BH = 190,
  RIM = 14,
  WALL = 46,
  RW = 20,
  /** Spacing of the rope's points. */
  H = 4

export interface Pt {
  x: number
  y: number
}
/** Through the knot: locked, it holds the ribbon where it is; unlocked, ribbon runs through it. */
export interface ViaK {
  t: 'K'
  id: string
  lock: boolean
  mK?: number
}
/** Round the box, from E1 (going under, facing n1) to E2 (coming out, facing n2), G of ribbon out of sight between. */
export interface ViaR {
  t: 'R'
  E1: Pt
  E2: Pt
  n1: Pt
  n2: Pt
  G: number
}
export type Via = ViaK | ViaR
export interface RNode {
  x: number
  y: number
  px: number
  py: number
  /** How far along the ribbon's material it is. */
  m: number
  w: number
  /** Which part: 0 the tail under the bow, 1 round the box, 2 the loops, 3 the end you pull. */
  g: number
  via: Via | null
  pin?: boolean
}

export interface Rope {
  x0: number
  y0: number
  /** The foot of the box's front wall. */
  yW: number
  cx: number
  cy: number
  K: Pt
  N: RNode[]
  /** Ribbon still coming out from under the box at the start, as it's drawn through. */
  head: ViaR | null
  tied: boolean
  /** Ribbon drawn through the knot so far, and the loops' length. */
  drained: number
  loopM: number
}

export const hyp = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const offBox = (R: Rope, q: Pt) => !(q.x >= R.x0 - 1 && q.x <= R.x0 + BW + 1 && q.y >= R.y0 - 1 && q.y <= R.yW + 1)
/** The light on the ribbon where it lies: full on the lid, less on its rim, less on the wall below. */
const bF = (R: Rope, q: Pt) => (q.x < R.x0 || q.x > R.x0 + BW || q.y < R.y0 + BH ? 1 : q.y < R.y0 + BH + RIM ? 0.78 : q.y <= R.yW + 1 ? 0.62 : 1)
const mkN = (x: number, y: number, m: number, src: RNode): RNode => ({ x, y, px: x - (src.x - src.px), py: y - (src.y - src.py), m, w: src.w, g: src.g, via: null })

function dense(pts: [number, number][], r: number): [number, number][] {
  const d: [number, number][] = [[pts[0][0], pts[0][1]]]
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i]
    if (i < pts.length - 1 && r > 0) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i + 1]
      const l1 = Math.hypot(x - ax, y - ay),
        l2 = Math.hypot(bx - x, by - y),
        q = Math.min(r, l1 / 2, l2 / 2)
      const p1: [number, number] = [x + ((ax - x) * q) / l1, y + ((ay - y) * q) / l1],
        p2: [number, number] = [x + ((bx - x) * q) / l2, y + ((by - y) * q) / l2]
      d.push(p1)
      for (let t = 0.1; t < 0.99; t += 0.1) {
        const a = (1 - t) * (1 - t),
          b = 2 * (1 - t) * t,
          c = t * t
        d.push([a * p1[0] + b * x + c * p2[0], a * p1[1] + b * y + c * p2[1]])
      }
      d.push(p2)
    } else d.push([x, y])
  }
  return d
}

function resample(d: [number, number][]): Pt[] {
  const out: Pt[] = [{ x: d[0][0], y: d[0][1] }]
  let need = 1,
    i = 1,
    px = d[0][0],
    py = d[0][1]
  while (i < d.length) {
    const [x, y] = d[i]
    const l = Math.hypot(x - px, y - py)
    if (l >= need && l > 0) {
      const t = need / l
      px += (x - px) * t
      py += (y - py) * t
      out.push({ x: px, y: py })
      need = 1
    } else {
      need -= l
      px = x
      py = y
      i++
    }
  }
  return out
}

/** One of the bow's loops, to the left (-1) or right (1). */
function petal(R: Rope, side: number): [number, number][] {
  const ext = 54,
    wid = 46,
    al = side > 0 ? -0.5 : Math.PI + 0.5,
    ca = Math.cos(al),
    sa = Math.sin(al),
    pts: [number, number][] = []
  for (let i = 0; i <= 34; i++) {
    const t = i / 34,
      sn = Math.sin(Math.PI * t),
      lx = ext * Math.pow(Math.max(0, sn), 0.8),
      ly = wid * 0.5 * Math.sin(2 * Math.PI * t) * side
    pts.push([R.cx + side * 3 * sn + lx * ca - ly * sa, R.cy - 3 * sn + lx * sa + ly * ca])
  }
  return pts
}

interface Piece {
  poly: [number, number][]
  r?: number
  g: number
  w: number
  end0?: boolean
  end1?: boolean
}

/** The ribbon tied round the box whose lid's top left is (x0, y0), its bow at (cx, cy). */
export function ribbonInit(x0: number, y0: number, cx: number, cy: number): Rope {
  const yW = y0 + BH + RIM + WALL,
    K = { x: cx, y: cy }
  const R: Rope = { x0, y0, yW, cx, cy, K, N: [], head: null, tied: true, drained: 0, loopM: 0 }
  const tail: [number, number][] = []
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const u = 1 - t
    tail.push([u * u * cx + 2 * u * t * (cx + 30) + t * t * (cx + 44), u * u * cy + 2 * u * t * (cy + 20) + t * t * (cy + 62)])
  }
  const pieces: (Piece | { c: Via })[] = [
    { poly: [[cx - 46, cy + 62], [cx - 6, cy + 6], [cx, cy]], r: 12, g: 0, w: RW, end0: true },
    { c: { t: 'K', id: 'A', lock: true } },
    { poly: [[cx, cy], [cx, y0]], g: 1, w: RW },
    { c: { t: 'R', E1: { x: cx, y: y0 }, E2: { x: cx, y: yW }, n1: { x: 0, y: -1 }, n2: { x: 0, y: 1 }, G: 330 } },
    { poly: [[cx, yW], [cx, cy]], g: 1, w: RW },
    { c: { t: 'K', id: 'B', lock: true } },
    { poly: [[cx, cy], [x0 + BW, cy]], g: 1, w: RW },
    { c: { t: 'R', E1: { x: x0 + BW, y: cy }, E2: { x: x0, y: cy }, n1: { x: 1, y: 0 }, n2: { x: -1, y: 0 }, G: 400 } },
    { poly: [[x0, cy], [cx, cy]], g: 1, w: RW },
    { c: { t: 'K', id: 'C', lock: true } },
    { poly: petal(R, -1), g: 2, w: 17 },
    { c: { t: 'K', id: 'D', lock: true } },
    { poly: petal(R, 1), g: 2, w: 17 },
    { c: { t: 'K', id: 'E', lock: false } },
    { poly: tail, g: 3, w: RW, end1: true },
  ]
  const N: RNode[] = []
  let pend: Via | null = null
  for (const pc of pieces) {
    if ('c' in pc) {
      pend = pc.c
      continue
    }
    const sm = resample(dense(pc.poly, pc.r || 0)),
      L = sm.length - 1
    let first = true
    const put = (a: number) => {
      const k = Math.min(L, a),
        i0 = Math.min(L - 1, Math.floor(k)),
        f = k - i0,
        A = sm[i0],
        B = sm[i0 + 1]
      const x = A.x + (B.x - A.x) * f,
        y = A.y + (B.y - A.y) * f
      const q: RNode = { x, y, px: x, py: y, m: 0, w: pc.w, g: pc.g, via: null }
      if (first && pend && N.length) {
        N[N.length - 1].via = pend
        pend = null
      }
      first = false
      N.push(q)
    }
    for (let a = pc.end0 ? 0 : H / 2; a <= L - H / 2 + 1e-6; a += H) put(a)
    if (pc.end1) put(L)
  }
  // Material along the ribbon, measured from where it lies, so it rests exactly taut.
  let m = 0
  N[0].m = 0
  for (let i = 0; i < N.length - 1; i++) {
    const a = N[i],
      b = N[i + 1],
      v = a.via
    let l: number
    if (!v) l = hyp(a, b)
    else if (v.t === 'K') {
      l = hyp(a, K) + hyp(K, b)
      if (v.lock) v.mK = m + hyp(a, K)
    } else l = hyp(a, v.E1) + v.G + hyp(v.E2, b)
    m += l
    b.m = m
  }
  R.N = N
  R.loopM = N.filter((q) => q.g === 2).length * H
  return R
}

const isPinned = (q: RNode) => (q.pin ? 0 : 1)

function link(a: RNode, b: RNode, r: number): void {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = Math.hypot(dx, dy) || 1e-6,
    wa = isPinned(a),
    wb = isPinned(b)
  if (!(wa + wb)) return
  const k = (l - r) / l / (wa + wb)
  a.x += dx * k * wa
  a.y += dy * k * wa
  b.x -= dx * k * wb
  b.y -= dy * k * wb
}

function ropeTo(a: RNode, E: Pt, r: number): void {
  if (a.pin) return
  const d = hyp(a, E)
  if (d > r && d > 0) {
    const k = (d - r) / d
    a.x += (E.x - a.x) * k
    a.y += (E.y - a.y) * k
  }
}

function rope2(a: RNode, E1: Pt, G: number, E2: Pt, b: RNode, r: number): void {
  const d1 = hyp(a, E1),
    d2 = hyp(b, E2),
    e = d1 + G + d2 - r
  if (e <= 0) return
  const wa = isPinned(a),
    wb = isPinned(b)
  if (!(wa + wb)) return
  let ea = (e * wa) / (wa + wb),
    eb = (e * wb) / (wa + wb)
  if (ea > d1) {
    eb += ea - d1
    ea = d1
  }
  if (eb > d2) {
    ea = Math.min(d1, ea + eb - d2)
    eb = d2
  }
  if (d1 > 0 && ea > 0) {
    a.x += ((E1.x - a.x) / d1) * ea
    a.y += ((E1.y - a.y) / d1) * ea
  }
  if (d2 > 0 && eb > 0) {
    b.x += ((E2.x - b.x) / d2) * eb
    b.y += ((E2.y - b.y) / d2) * eb
  }
}

function bend(a: RNode, c: RNode, r: number): void {
  const d = hyp(a, c),
    lo = r * 0.9
  if (d >= lo || d <= 0) return
  const wa = isPinned(a),
    wc = isPinned(c)
  if (!(wa + wc)) return
  const k = (((lo - d) / d) * 0.3) / (wa + wc),
    dx = c.x - a.x,
    dy = c.y - a.y
  a.x -= dx * k * wa
  a.y -= dy * k * wa
  c.x += dx * k * wc
  c.y += dy * k * wc
}

/** One step of `dt` seconds. */
export function rStep(R: Rope, dt: number): void {
  const N = R.N,
    K = R.K,
    mu = 1500 * dt * dt,
    gy = 900 * dt * dt
  for (const q of N) {
    if (q.pin) continue
    let vx = q.x - q.px,
      vy = q.y - q.py
    if (offBox(R, q)) {
      vx *= 0.994
      vy = vy * 0.994 + gy
    } else {
      const s = Math.hypot(vx, vy)
      if (s <= mu) vx = vy = 0
      else {
        vx *= (s - mu) / s
        vy *= (s - mu) / s
      }
    }
    q.px = q.x
    q.py = q.y
    q.x += vx
    q.y += vy
  }
  const n = N.length,
    one = (i: number) => {
      const a = N[i],
        b = N[i + 1],
        v = a.via,
        r = b.m - a.m
      if (!v) link(a, b, r)
      else if (v.t === 'K' && v.lock) {
        ropeTo(a, K, (v.mK ?? 0) - a.m)
        ropeTo(b, K, b.m - (v.mK ?? 0))
      } else if (v.t === 'K') rope2(a, K, 0, K, b, r)
      else rope2(a, v.E1, v.G, v.E2, b, r)
    }
  for (let it = 0; it < 12; it++) {
    if (it & 1) for (let i = n - 2; i >= 0; i--) one(i)
    else for (let i = 0; i < n - 1; i++) one(i)
    if (it % 3 === 2) for (let i = 1; i < n - 1; i++) if (!N[i - 1].via && !N[i].via) bend(N[i - 1], N[i + 1], N[i + 1].m - N[i - 1].m)
  }
  for (let k = 0; k < 5 && flow(R); k++);
}

/**
 * Ribbon goes into the knot or under the box on one side and comes out on the other: a point that reaches the way
 * in is taken up, and once there's a point's worth of ribbon showing on the way out, a new point appears.
 */
function flow(R: Rope): boolean {
  const N = R.N,
    K = R.K
  let did = false
  if (R.head) {
    const b = N[0],
      E = R.head.E2,
      g = hyp(b, E)
    if (g > 1.6 * H) {
      const ux = (E.x - b.x) / g,
        uy = (E.y - b.y) / g,
        nm = b.m - H
      did = true
      if (nm <= 0) {
        N.unshift(mkN(b.x + ux * b.m, b.y + uy * b.m, 0, b))
        R.head = null
      } else N.unshift(mkN(b.x + ux * H, b.y + uy * H, nm, b))
    }
  }
  const past = (q: Pt, E: Pt, nn: Pt | undefined, g: number) => g < 0.3 * H || (!!nn && (q.x - E.x) * nn.x + (q.y - E.y) * nn.y > -0.25 * H)
  for (let i = 0; i < N.length - 1; i++) {
    const a = N[i],
      v = a.via
    if (!v || (v.t === 'K' && v.lock)) continue
    const b = N[i + 1],
      E1 = v.t === 'K' ? K : v.E1,
      E2 = v.t === 'K' ? K : v.E2,
      n1 = v.t === 'R' ? v.n1 : undefined,
      n2 = v.t === 'R' ? v.n2 : undefined,
      g1 = hyp(a, E1),
      g2 = hyp(b, E2)
    if (past(b, E2, n2, g2) && !b.pin && !b.via && i + 1 < N.length - 1) {
      N.splice(i + 1, 1)
      did = true
      continue
    }
    if (g2 > 1.6 * H && !b.pin && !(n2 && (b.x - E2.x) * n2.x + (b.y - E2.y) * n2.y > -0.25 * H)) {
      const ux = (E2.x - b.x) / g2,
        uy = (E2.y - b.y) / g2
      N.splice(i + 1, 0, mkN(b.x + ux * H, b.y + uy * H, b.m - H, b))
      did = true
      continue
    }
    if (g1 > 1.6 * H && !a.pin && !past(a, E1, n1, g1)) {
      const ux = (E1.x - a.x) / g1,
        uy = (E1.y - a.y) / g1,
        c = mkN(a.x + ux * H, a.y + uy * H, a.m + H, a)
      a.via = null
      c.via = v
      N.splice(i + 1, 0, c)
      did = true
      continue
    }
    if (past(a, E1, n1, g1) && !a.pin) {
      did = true
      if (v.t === 'K') R.drained += H
      if (i === 0) {
        if (v.t === 'R') {
          R.head = v
          N.shift()
          i--
        }
        continue
      }
      const pv = N[i - 1].via
      if (!pv) {
        N[i - 1].via = v
        N.splice(i, 1)
        i--
        continue
      }
      if (pv.t === 'K' && v.t === 'K') {
        N.splice(i, 1)
        if (pv.id === 'D') N[i - 1].via = { t: 'K', id: 'DE', lock: false }
        else if (pv.id === 'C') {
          N[i - 1].via = { t: 'K', id: 'CE', lock: false }
          untie(R)
        }
        i--
      }
      continue
    }
  }
  return did
}

/** Both loops are through: the knot lets go, and the ribbon that ran through it is laid out where it was, loose. */
function untie(R: Rope): void {
  R.tied = false
  const N = R.N,
    K = R.K
  for (let i = N.length - 2; i >= 0; i--) {
    const a = N[i],
      v = a.via
    if (!v || v.t !== 'K') continue
    const b = N[i + 1],
      d1 = hyp(a, K),
      d2 = hyp(K, b),
      r = b.m - a.m,
      tot = d1 + d2 || 1,
      add: RNode[] = []
    for (let mm = a.m + H; mm < b.m - H * 0.5; mm += H) {
      const s = ((mm - a.m) / r) * tot
      let x: number, y: number
      if (s <= d1) {
        const f = s / (d1 || 1)
        x = a.x + (K.x - a.x) * f
        y = a.y + (K.y - a.y) * f
      } else {
        const f = (s - d1) / (d2 || 1)
        x = K.x + (b.x - K.x) * f
        y = K.y + (b.y - K.y) * f
      }
      const c = mkN(x, y, mm, a)
      c.px = x - (Math.random() - 0.5) * 0.9
      c.py = y - (Math.random() - 0.5) * 0.9
      add.push(c)
    }
    a.via = null
    N.splice(i + 1, 0, ...add)
  }
}

/** The knot at the bow's middle, `s` its size (it shrinks away once untied). `px` the canvas's pixels per unit. */
function knot(R: Rope, x: CanvasRenderingContext2D, s: number, px: number): void {
  if (s <= 0.02) return
  x.save()
  x.translate(R.cx, R.cy)
  x.rotate(-0.08)
  x.scale(s, s)
  x.shadowColor = 'rgba(0,0,0,.5)'
  x.shadowBlur = 4 * px
  x.shadowOffsetY = 2 * px
  const g = x.createLinearGradient(-11, -13, 11, 13)
  g.addColorStop(0, shade(1.18))
  g.addColorStop(0.5, shade(0.86))
  g.addColorStop(1, shade(0.6))
  x.fillStyle = g
  rr(x, -11, -13, 22, 26, 7)
  x.fill()
  x.shadowColor = 'transparent'
  x.strokeStyle = 'rgba(12,28,36,.4)'
  x.lineWidth = 1
  x.beginPath()
  x.moveTo(-6, -11)
  x.quadraticCurveTo(-2, 0, -6, 11)
  x.moveTo(6, -11)
  x.quadraticCurveTo(2, 0, 6, 11)
  x.stroke()
  x.strokeStyle = 'rgba(255,255,255,.22)'
  x.beginPath()
  x.moveTo(-3, -10)
  x.quadraticCurveTo(0, 0, -3, 10)
  x.stroke()
  x.restore()
}

/** Draw the ribbon: under the box first, then round it, the loops, and the end. `held`: the end is in a hand. */
export function drawRope(R: Rope, x: CanvasRenderingContext2D, held: boolean, kk: number, px = DPR): void {
  const N = R.N,
    K = R.K,
    n = N.length
  if (!n) return
  interface Run {
    g: number
    air: boolean
    pts: StripPoint[]
  }
  const runs: Run[] = []
  let cur: Run | null = null
  const open = (g: number, air: boolean): Run => {
    const r: Run = { g, air, pts: [] }
    runs.push(r)
    return r
  }
  if (R.head) {
    const E = R.head.E2,
      b = N[0]
    cur = open(b.g, false)
    cur.pts.push({ x: E.x, y: E.y, m: b.m - hyp(b, E), b: bF(R, E), w: b.w })
  }
  for (let i = 0; i < n; i++) {
    const q = N[i],
      air = offBox(R, q)
    if (!cur || cur.g !== q.g || cur.air !== air) {
      const pr: StripPoint | null = cur && cur.pts.length ? cur.pts[cur.pts.length - 1] : null
      cur = open(q.g, air)
      if (pr) cur.pts.push(pr)
    }
    cur.pts.push({ x: q.x, y: q.y, m: q.m, b: bF(R, q), w: q.w, i })
    const v = q.via
    if (!v || i === n - 1) continue
    const b = N[i + 1]
    if (v.t === 'K') cur.pts.push({ x: K.x, y: K.y, m: q.m + hyp(q, K), b: 1, w: q.w })
    else {
      cur.pts.push({ x: v.E1.x, y: v.E1.y, m: q.m + hyp(q, v.E1), b: bF(R, v.E1), w: q.w })
      cur = open(b.g, offBox(R, b))
      cur.pts.push({ x: v.E2.x, y: v.E2.y, m: b.m - hyp(b, v.E2), b: bF(R, v.E2), w: b.w })
    }
  }
  const lift = (r: Run) => (r.air ? 1.1 : r.g === 3 && held ? 0.4 : 0)
  for (const g of [1, 0, 2, 3])
    for (const r of runs) {
      if (r.g !== g || r.pts.length < 2) continue
      if (g === 2 && R.tied) {
        x.fillStyle = 'rgba(0,0,0,.22)'
        x.beginPath()
        r.pts.forEach((p, k) => (k ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)))
        x.closePath()
        x.fill()
      }
      strip(x, r.pts, RW, { notchStart: !R.head && r.pts[0].i === 0, notchEnd: r.pts[r.pts.length - 1].i === n - 1, lift: lift(r), px })
    }
  knot(R, x, kk, px)
}
