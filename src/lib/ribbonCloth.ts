/**
 * The ribbon on a new note (components/Ribbon) as cloth: a chain of points hung from a pin under the top of the page,
 * stepped 120 times a second. Lying on the page it has friction, so it slides only when the page tilts or moves enough,
 * and then slowly, as a ribbon on paper does; lifted, while it's taken up out of sight or let down, it swings in the
 * air. As the preview the owner approved on 14 December moved.
 */

/** Its points, the first two pinned. */
const POINTS = 16
/** A step: the cloth moves in these, whatever the screen's rate. */
export const TICK = 1 / 120
const TICK2 = TICK * TICK
/** The pull of a page held upright, in points a second a second: tilted back, less of it is along the page. */
const GRAVITY = 900
/** Friction on the page: what's less than this, across the ribbon, moves nothing. */
const FRICTION = 95
/** The most of the phone's own movement it feels, as a hand moves it. */
const JOLT = 2600

export type Cloth = {
  x: Float64Array
  y: Float64Array
  /** Where each point was a step ago: its speed. */
  px: Float64Array
  py: Float64Array
  /** The pin. */
  ax: number
  ay: number
  /** Its length now, how fast that's changing, and what it's going to, by a spring of this stiffness and damping. */
  len: number
  lenV: number
  lenTo: number
  lenK: number
  lenD: number
  /** Off the page, 0 to 1, and where that's going: lifted, it has no friction and a bigger shadow. */
  lift: number
  liftTo: number
  /** The end held by a finger, or null. */
  held: { x: number; y: number } | null
  /** Each link's length at the last step. */
  seg: number
  /** What of the page it may lie on, or null for all of it: its middle between `left` and `right`, and, out from the pin, no higher than `top`. */
  bounds: { left: number; right: number; top: number } | null
}

/** What pulls on it: the page's down (gravity across the screen, as much as 1 when the page is upright), and the phone's own movement, in points a second a second. */
export type Pull = { gx: number; gy: number; jx: number; jy: number }

/** Upright and still: a Mac, a browser, or a phone with no motion to give. */
export const STILL: Pull = { gx: 0, gy: 1, jx: 0, jy: 0 }

/** The shortest a link is: taken up, it's still a line, so it comes down straight and never folded on itself. */
const LEAST = 0.01 / POINTS

/** A ribbon pinned at (ax, ay), taken up out of sight: let it down with `aim`. */
export function cloth(ax: number, ay: number): Cloth {
  const at = (v: (i: number) => number) => Float64Array.from({ length: POINTS + 1 }, (_, i) => v(i))
  return {
    x: at(() => ax),
    y: at((i) => ay + LEAST * i),
    px: at(() => ax),
    py: at((i) => ay + LEAST * i),
    ax,
    ay,
    len: 0,
    lenV: 0,
    lenTo: 0,
    lenK: 0.02,
    lenD: 0.86,
    lift: 0,
    liftTo: 0,
    held: null,
    seg: LEAST,
    bounds: null,
  }
}

/** Sets the length it's going to, by a spring: stiffer and less damped for a quick tug, softer for a fall. */
export function aim(c: Cloth, length: number, stiffness = 0.02, damping = 0.86) {
  c.lenTo = Math.max(0, length)
  c.lenK = stiffness
  c.lenD = damping
}

/** A push sideways, to every point by how far down it is: the swing it's let down with. */
export function nudge(c: Cloth, by: number) {
  for (let i = 2; i <= POINTS; i++) c.px[i] = c.x[i] - (by * i) / POINTS
}

/** One step. `still`: hung straight at its length, with no movement at all (Reduce Motion). */
export function step(c: Cloth, pull: Pull, still = false) {
  const { x, y, px, py } = c
  c.lift += (c.liftTo - c.lift) * 0.06
  if (still) {
    c.len = c.lenTo
    c.lenV = 0
  } else if (!c.held) {
    c.lenV += (c.lenTo - c.len) * c.lenK
    c.lenV *= c.lenD
    c.len += c.lenV
    if (c.len < 0) c.len = c.lenV = 0
  }
  // Up, and staying up: laid straight, and still.
  if (c.lenTo === 0 && c.len < 0.05 && !c.held) c.len = c.lenV = 0
  const seg = Math.max(c.len, 0.01) / POINTS
  if (still || c.len === 0) {
    for (let i = 0; i <= POINTS; i++) {
      x[i] = px[i] = c.ax
      y[i] = py[i] = c.ay + seg * i
    }
    c.seg = seg
    return
  }
  // Longer or shorter, the whole of it, from the pin, as it's let out or taken up: its speed kept. Left to the links
  // to catch up, the slack would fold it back on itself.
  const r = seg / c.seg
  if (r !== 1)
    for (let i = 1; i <= POINTS; i++) {
      const nx = c.ax + (x[i] - c.ax) * r
      const ny = c.ay + (y[i] - c.ay) * r
      px[i] += nx - x[i]
      py[i] += ny - y[i]
      x[i] = nx
      y[i] = ny
    }
  c.seg = seg
  const lift = c.lift
  const g = GRAVITY + 600 * lift
  const clamp = (v: number) => Math.max(-JOLT, Math.min(JOLT, v))
  const gx = g * pull.gx + clamp(pull.jx)
  const gy = g * pull.gy + clamp(pull.jy)
  const friction = FRICTION * Math.max(0, 1 - lift * 2.2)
  const bend = 40 + 260 * lift
  const damp = 0.95 + 0.043 * lift
  x[0] = c.ax
  y[0] = c.ay
  x[1] = c.ax
  y[1] = c.ay + seg
  for (let i = 2; i <= POINTS; i++) {
    // Its pull and a soft bend; friction holds back what doesn't pull along the ribbon, which the chain takes up.
    const fx = gx + (2 * x[i - 1] - x[i - 2] - x[i]) * bend
    const fy = gy + (2 * y[i - 1] - y[i - 2] - y[i]) * bend
    let tx = x[i] - x[i - 1]
    let ty = y[i] - y[i - 1]
    const tm = Math.hypot(tx, ty)
    if (tm < 1e-6) {
      tx = 0
      ty = 1
    } else {
      tx /= tm
      ty /= tm
    }
    const along = fx * tx + fy * ty
    let ux = (x[i] - px[i]) * damp + (fx - along * tx) * TICK2
    let uy = (y[i] - py[i]) * damp + (fy - along * ty) * TICK2
    if (friction > 0) {
      const speed = Math.hypot(ux, uy)
      const held = friction * TICK2
      if (speed <= held) ux = uy = 0
      else {
        const left = (speed - held) / speed
        ux *= left
        uy *= left
      }
    }
    px[i] = x[i]
    py[i] = y[i]
    x[i] += ux + along * tx * TICK2
    y[i] += uy + along * ty * TICK2
  }
  for (let k = 0; k < 12; k++) {
    for (let i = 1; i < POINTS; i++) {
      const dx = x[i + 1] - x[i]
      const dy = y[i + 1] - y[i]
      const d = Math.hypot(dx, dy)
      if (d < 1e-5) {
        x[i + 1] = x[i]
        y[i + 1] = y[i] + seg
        continue
      }
      const q = (d - seg) / d
      if (i === 1) {
        x[2] -= dx * q
        y[2] -= dy * q
      } else {
        x[i] += dx * q * 0.5
        y[i] += dy * q * 0.5
        x[i + 1] -= dx * q * 0.5
        y[i + 1] -= dy * q * 0.5
      }
    }
    if (c.held) {
      x[POINTS] = c.held.x
      y[POINTS] = c.held.y
    }
    // Against the edge of what it may lie on, as on a table's: turned on its side, or further, it lies along it, never
    // over the screen's edge or up over the top. Taken up, its points are nearer the pin than `top`, and stay so.
    const b = c.bounds
    if (b)
      for (let i = 2; i <= POINTS; i++) {
        x[i] = Math.min(b.right, Math.max(b.left, x[i]))
        y[i] = Math.max(y[i], Math.min(b.top, c.ay + seg * i))
      }
  }
}

/** Nothing moving, and nothing about to: no step is needed till something pulls or it's told to move. */
export function settled(c: Cloth): boolean {
  if (Math.abs(c.len - c.lenTo) > 0.05 || Math.abs(c.lenV) > 0.01 || Math.abs(c.lift - c.liftTo) > 0.01 || c.held) return false
  for (let i = 2; i <= POINTS; i++) if (Math.abs(c.x[i] - c.px[i]) > 0.002 || Math.abs(c.y[i] - c.py[i]) > 0.002) return false
  return true
}

/** The end of it, where a finger takes hold. */
export const tail = (c: Cloth) => ({ x: c.x[POINTS], y: c.y[POINTS] })

const f = (v: number) => v.toFixed(1)

/**
 * How to draw it, `half` wide each side: its outline with the notched end, a line just in from each edge (the woven
 * selvedge), where it's darker for a bend (an offset along it, 0 to 1, and how dark), and the line a finger can take it by.
 * Drawn through a smoothed line, so a quick fold never shows as a crease.
 */
export function drawn(c: Cloth, half: number) {
  const sx = Float64Array.from(c.x)
  const sy = Float64Array.from(c.y)
  for (let pass = 0; pass < 2; pass++) {
    const ox = Float64Array.from(sx)
    const oy = Float64Array.from(sy)
    for (let i = 2; i < POINTS; i++) {
      sx[i] = (ox[i - 1] + 2 * ox[i] + ox[i + 1]) / 4
      sy[i] = (oy[i - 1] + 2 * oy[i] + oy[i + 1]) / 4
    }
  }
  const w = half * (1 + 0.07 * c.lift)
  const left: string[] = []
  const right: string[] = []
  const inLeft: string[] = []
  const inRight: string[] = []
  const bends: number[] = []
  let ex = 0
  let ey = 1
  for (let i = 0; i <= POINTS; i++) {
    let a = i === 0 ? sx[1] - sx[0] : i === POINTS ? sx[POINTS] - sx[POINTS - 2] : sx[i + 1] - sx[i - 1]
    let b = i === 0 ? sy[1] - sy[0] : i === POINTS ? sy[POINTS] - sy[POINTS - 2] : sy[i + 1] - sy[i - 1]
    const m = Math.hypot(a, b)
    if (m < 1e-6) {
      a = 0
      b = 1
    } else {
      a /= m
      b /= m
    }
    let bend = 0
    if (i > 0 && i < POINTS) {
      const from = Math.atan2(sy[i] - sy[i - 1], sx[i] - sx[i - 1])
      const to = Math.atan2(sy[i + 1] - sy[i], sx[i + 1] - sx[i])
      bend = Math.atan2(Math.sin(to - from), Math.cos(to - from))
    }
    bends.push(bend)
    left.push(`${f(sx[i] - b * w)},${f(sy[i] + a * w)}`)
    right.push(`${f(sx[i] + b * w)},${f(sy[i] - a * w)}`)
    inLeft.push(`${f(sx[i] - b * (w - 1.2))},${f(sy[i] + a * (w - 1.2))}`)
    inRight.push(`${f(sx[i] + b * (w - 1.2))},${f(sy[i] - a * (w - 1.2))}`)
    if (i === POINTS) {
      ex = a
      ey = b
    }
  }
  const notch = Math.min(half + 1, c.len * 0.16)
  const outline = `M${left.join('L')}L${f(sx[POINTS] - ex * notch)},${f(sy[POINTS] - ey * notch)}L${right.reverse().join('L')}Z`
  const cx = c.x[POINTS] - c.x[0]
  const cy = c.y[POINTS] - c.y[0]
  const chord = cx * cx + cy * cy
  const out = chord >= 200
  const shade: { offset: number; dark: boolean; opacity: number }[] = []
  let was = 0
  for (let i = 0; i <= POINTS; i++) {
    const o = Math.min(1, Math.max(was, out ? ((c.x[i] - c.x[0]) * cx + (c.y[i] - c.y[0]) * cy) / chord : i / POINTS))
    was = o
    const dark = Math.min(0.2, Math.abs(bends[i]) * 1.6)
    const light = 0.07 * c.lift
    shade.push({ offset: o, dark: dark > light, opacity: Math.max(dark, light) })
  }
  let grip = ''
  if (out) {
    grip = `M${f(c.x[2])},${f(c.y[2])}`
    for (let i = 3; i <= POINTS; i++) grip += `L${f(c.x[i])},${f(c.y[i])}`
  }
  return {
    outline,
    edges: out ? [`M${inLeft.join('L')}`, `M${inRight.join('L')}`] : ['', ''],
    /** From the pin to the end: where `shade`'s offsets run. */
    along: { x1: c.x[0], y1: c.y[0], x2: c.x[POINTS], y2: c.y[POINTS] },
    shade: out ? shade : [],
    grip,
  }
}
