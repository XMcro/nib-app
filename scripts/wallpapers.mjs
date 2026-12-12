// Nib's wallpapers (Settings → Look, components/Wallpaper): eight pictures
// behind the library, every colour one of the theme's own (var(--color-*)),
// so each goes with every theme, light or dark, and one's own.
//
//   node scripts/wallpapers.mjs
//
// writes src/assets/wallpapers/<id>.html: the layers of each, sized in
// container units (cqw, cqh, cqmin) of the box it's drawn in, so one picture
// fits a phone, a Mac and Settings' little tiles alike. Ids begin `nib-wp-`,
// and the component makes them its own. Seeded, so a run draws the same.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/assets/wallpapers')

// ---------- helpers ----------
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const n1 = (v) => Math.round(v * 10) / 10
const pt = (x, y) => `${n1(x)} ${n1(y)}`
const ip = (x, y) => `${Math.round(x)} ${Math.round(y)}`
const mix = (c, p, base = 'shell') => `color-mix(in srgb, var(--color-${c}) ${p}%, var(--color-${base}))`
const svg = (vb, body, par = 'xMidYMid slice') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="${par}" width="100%" height="100%">${body}</svg>`
const layer = (style, inner) => `<div class="nib-wallpaper-layer" style="${style}">${inner}</div>`
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
const ID = 'nib-wp-'
const LINE = 'vector-effect:non-scaling-stroke;fill:none'

// ---------- 1. Ridgeline: hills fading into the distance, a low sun ----------
function ridgeLine(r, w, n, base, amp, rough) {
  const ys = new Array(n + 1).fill(0)
  ys[0] = (r() - 0.5) * amp
  ys[n] = (r() - 0.5) * amp
  let step = n
  let a = amp
  while (step > 1) {
    const half = step / 2
    for (let i = half; i < n; i += step) ys[i] = (ys[i - half] + ys[i + half]) / 2 + (r() - 0.5) * a
    a *= rough
    step = half
  }
  return ys.map((y, i) => [(i / n) * w, base + y])
}

function ridgeline() {
  const r = rng(11)
  const W = 1600
  const H = 640
  let body = `<circle cx="930" cy="250" r="74" style="fill:${mix('accent', 18)}"/>`
  body += `<circle cx="930" cy="250" r="104" style="${LINE};stroke:${mix('accent', 12)};stroke-width:1.5"/>`
  const hills = [
    { base: 330, amp: 300, p: 9 },
    { base: 400, amp: 230, p: 13 },
    { base: 470, amp: 170, p: 18 },
    { base: 535, amp: 120, p: 23 },
    { base: 590, amp: 70, p: 29 },
  ]
  for (const h of hills) {
    const pts = ridgeLine(r, W, 64, h.base, h.amp, 0.55)
    body += `<path d="M0 ${H}L${pts.map(([x, y]) => pt(x, y)).join('L')}L${W} ${H}Z" style="fill:${mix('accent', h.p)}"/>`
  }
  for (const [x, y, s] of [
    [700, 170, 1],
    [735, 190, 0.75],
    [668, 200, 0.6],
  ])
    body += `<path d="M${pt(x - 10 * s, y - 2 * s)}Q${pt(x - 5 * s, y - 8 * s)} ${pt(x, y)}Q${pt(x + 5 * s, y - 8 * s)} ${pt(x + 10 * s, y - 2 * s)}" style="${LINE};stroke:${mix('ink', 40)};stroke-width:1.6;stroke-linecap:round"/>`
  return layer('left:0;right:0;bottom:0;height:50%', svg(`0 0 ${W} ${H}`, body, 'xMidYMax slice'))
}

// ---------- 2. Waves: rows of waves, rising from the bottom, a moon behind ----------
function waves() {
  const R = 44
  const W = 1600
  const H = 600
  const ring = mix('accent', 50)
  const scale = (cx, cy) => {
    let s = `<circle cx="${cx}" cy="${cy}" r="${R}" style="fill:var(--color-shell);stroke:${ring};stroke-width:2"/>`
    for (const k of [0.75, 0.5, 0.25]) s += `<circle cx="${cx}" cy="${cy}" r="${n1(R * k)}" style="fill:none;stroke:${ring};stroke-width:2"/>`
    return s
  }
  let tile = ''
  for (const [cx, cy] of [
    [-R, R / 2],
    [R, R / 2],
    [3 * R, R / 2],
    [0, R],
    [2 * R, R],
    [-R, 1.5 * R],
    [R, 1.5 * R],
    [3 * R, 1.5 * R],
  ])
    tile += scale(cx, cy)
  const body =
    `<defs><pattern id="${ID}waves" width="${2 * R}" height="${R}" patternUnits="userSpaceOnUse">${tile}</pattern>` +
    `<linearGradient id="${ID}waves-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".35" stop-color="#555"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
    `<mask id="${ID}waves-mask"><rect width="${W}" height="${H}" fill="url(#${ID}waves-fade)"/></mask></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#${ID}waves)" mask="url(#${ID}waves-mask)"/>`
  // A moon over the water, high on the right.
  const moon = svg('0 0 100 100', `<circle cx="50" cy="50" r="40" style="fill:${mix('accent', 22)}"/>`, 'xMidYMid meet')
  // The moon first, so the waves rise in front of it.
  return (
    layer('bottom:31%;right:12%;width:clamp(56px,16cqmin,150px);aspect-ratio:1', moon) +
    layer('left:0;right:0;bottom:0;height:44%', svg(`0 0 ${W} ${H}`, body, 'xMidYMax slice'))
  )
}

// ---------- 3. Fern: fronds reaching in from the corner ----------
function frond(base, angle, len, curl, size, pinnae = 18) {
  const dir = [Math.cos(angle), Math.sin(angle)]
  const perp = [-dir[1], dir[0]]
  const tip = [base[0] + dir[0] * len, base[1] + dir[1] * len]
  const ctrl = [base[0] + dir[0] * len * 0.5 + perp[0] * curl * len, base[1] + dir[1] * len * 0.5 + perp[1] * curl * len]
  const at = (t) => {
    const u = 1 - t
    return [u * u * base[0] + 2 * u * t * ctrl[0] + t * t * tip[0], u * u * base[1] + 2 * u * t * ctrl[1] + t * t * tip[1]]
  }
  const tan = (t) => {
    const dx = 2 * (1 - t) * (ctrl[0] - base[0]) + 2 * t * (tip[0] - ctrl[0])
    const dy = 2 * (1 - t) * (ctrl[1] - base[1]) + 2 * t * (tip[1] - ctrl[1])
    const l = Math.hypot(dx, dy)
    return [dx / l, dy / l]
  }
  const leaf = (p, d, l, w) => {
    const q = [p[0] + d[0] * l, p[1] + d[1] * l]
    const m = [p[0] + d[0] * l * 0.5, p[1] + d[1] * l * 0.5]
    const n = [-d[1] * l * w, d[0] * l * w]
    return `M${ip(...p)}Q${ip(m[0] + n[0], m[1] + n[1])} ${ip(...q)}Q${ip(m[0] - n[0], m[1] - n[1])} ${ip(...p)}Z`
  }
  let leaves = ''
  let ribs = ''
  for (let i = 0; i < pinnae; i++) {
    const t = 0.1 + (0.86 * i) / pinnae
    const env = Math.pow(1 - t, 0.85) * (0.5 + 0.5 * Math.sin((Math.min(t / 0.3, 1) * Math.PI) / 2))
    const L = size * env
    const p = at(t)
    const d = tan(t)
    for (const side of [1, -1]) {
      const pd = rot(d, side * 1.05)
      const end = [p[0] + pd[0] * L, p[1] + pd[1] * L]
      ribs += `M${ip(...p)}L${ip(...end)}`
      const lobes = 4
      for (let j = 0; j < lobes; j++) {
        const u = (j + 0.6) / (lobes + 0.4)
        const q = [p[0] + pd[0] * L * u, p[1] + pd[1] * L * u]
        const ll = L * 0.34 * (1 - u * 0.6)
        leaves += leaf(q, rot(pd, 0.75), ll, 0.28) + leaf(q, rot(pd, -0.75), ll, 0.28)
      }
      leaves += leaf(end, pd, L * 0.16, 0.3)
    }
  }
  leaves += leaf(tip, tan(1), size * 0.12, 0.3)
  return { stem: `M${ip(...base)}Q${ip(...ctrl)} ${ip(...tip)}`, ribs, leaves }
}

function fern() {
  const draw = (fronds) =>
    fronds
      .map(({ f, p }) => {
        const c = mix('accent', p)
        return `<path d="${f.stem}${f.ribs}" style="fill:none;stroke:${c};stroke-width:2.2;stroke-linecap:round"/><path d="${f.leaves}" style="fill:${c}"/>`
      })
      .join('')
  const corner = draw([
    { f: frond([660, 790], -2.05, 700, 0.16, 120, 20), p: 13 },
    { f: frond([690, 720], -2.6, 560, -0.2, 96, 17), p: 19 },
    { f: frond([600, 800], -1.7, 500, 0.14, 88, 16), p: 25 },
  ])
  const sprig = draw([{ f: frond([-20, 330], -0.55, 330, -0.18, 62, 14), p: 15 }])
  return (
    layer('right:0;bottom:0;width:min(92cqw,78cqh,640px);aspect-ratio:640/760', svg('0 0 640 760', corner, 'xMaxYMax meet')) +
    layer('left:0;top:26%;width:min(44cqw,30cqh,300px);aspect-ratio:300/420', svg('0 0 300 420', sprig, 'xMinYMid meet'))
  )
}

// ---------- 4. Star chart: a sky of dots, constellations and a crescent ----------
function starChart() {
  const r = rng(42)
  const W = 1200
  const H = 1200
  let grid = ''
  for (const rad of [520, 780, 1040]) grid += `<circle cx="-80" cy="1300" r="${rad}"/>`
  for (let a = -84; a <= -6; a += 13) {
    const t = (a * Math.PI) / 180
    grid += `<path d="M-80 1300L${pt(-80 + Math.cos(t) * 1700, 1300 + Math.sin(t) * 1700)}"/>`
  }
  let dots = ''
  for (let i = 0; i < 320; i++) {
    const x = r() * W
    const y = r() * H
    const rad = 0.8 + 2.4 * r() ** 4
    dots += `<circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="${n1(rad)}" fill-opacity="${(0.16 + 0.4 * r()).toFixed(2)}"/>`
  }
  let sparkles = ''
  for (let i = 0; i < 12; i++) {
    const x = 60 + r() * (W - 120)
    const y = 60 + r() * (H - 120)
    const s = 5 + r() * 5
    sparkles += `M${pt(x, y - s)}Q${pt(x, y)} ${pt(x + s, y)}Q${pt(x, y)} ${pt(x, y + s)}Q${pt(x, y)} ${pt(x - s, y)}Q${pt(x, y)} ${pt(x, y - s)}Z`
  }
  const shapes = [
    { at: [340, 960], pts: [[0, 0], [46, 18], [92, 14], [136, 34], [150, 86], [206, 92], [214, 40]], close: [6, 3] },
    { at: [560, 760], pts: [[0, 0], [40, 52], [84, 18], [124, 66], [170, 24]] },
    { at: [880, 520], pts: [[0, 0], [-30, 64], [24, 108], [70, 60], [0, 0], [-4, -60]] },
  ]
  let lines = ''
  let bright = ''
  for (const s of shapes) {
    const P = s.pts.map(([x, y]) => [s.at[0] + x, s.at[1] + y])
    lines += `M${P.map(([x, y]) => pt(x, y)).join('L')}`
    if (s.close) lines += `M${pt(...P[s.close[0]])}L${pt(...P[s.close[1]])}`
    for (const [x, y] of P) bright += `<circle cx="${x}" cy="${y}" r="7" fill-opacity=".07"/><circle cx="${x}" cy="${y}" r="2.6" fill-opacity=".62"/>`
  }
  const body =
    `<g style="${LINE};stroke:var(--color-ink);stroke-opacity:.08;stroke-width:1;stroke-dasharray:2 7">${grid}</g>` +
    `<g style="fill:var(--color-ink)">${dots}${bright}</g>` +
    `<path d="${lines}" style="${LINE};stroke:var(--color-ink);stroke-opacity:.22;stroke-width:1.2"/>` +
    `<path d="${sparkles}" style="fill:var(--color-accent);fill-opacity:.55"/>`
  const moon = svg(
    '0 0 100 100',
    `<defs><mask id="${ID}moon"><rect width="100" height="100" fill="#fff"/><circle cx="66" cy="40" r="37" fill="#000"/></mask></defs>` +
      `<circle cx="50" cy="50" r="42" mask="url(#${ID}moon)" style="fill:${mix('accent', 42)}"/>`,
    'xMidYMid meet',
  )
  return layer('inset:0', svg(`0 0 ${W} ${H}`, body)) + layer('bottom:20%;right:10%;width:clamp(52px,13cqmin,120px);aspect-ratio:1', moon)
}

// ---------- 5. Contours: the lines of a walker's map ----------
function contours() {
  const r = rng(5)
  const W = 1200
  const H = 1200
  const bumps = Array.from({ length: 11 }, () => ({ x: r() * W, y: r() * H, s: 110 + r() * 260, h: (r() < 0.3 ? -1 : 1) * (0.4 + r() * 0.8) }))
  const field = (x, y) => bumps.reduce((v, b) => v + b.h * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s * b.s)), 0.18 * Math.sin(x / 190 + y / 310))
  const S = 10
  const N = W / S
  const v = []
  let lo = Infinity
  let hi = -Infinity
  for (let j = 0; j <= N; j++) {
    v.push([])
    for (let i = 0; i <= N; i++) {
      const f = field(i * S, j * S)
      v[j].push(f)
      lo = Math.min(lo, f)
      hi = Math.max(hi, f)
    }
  }
  const LEVELS = 20
  const thin = []
  const thick = []
  for (let k = 1; k < LEVELS; k++) {
    const iso = lo + ((hi - lo) * k) / LEVELS
    const segs = []
    const lerp = (a, b, fa, fb) => a + ((iso - fa) / (fb - fa)) * (b - a)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = v[j][i]
        const b = v[j][i + 1]
        const c = v[j + 1][i + 1]
        const d = v[j + 1][i]
        const x = i * S
        const y = j * S
        const e = []
        if (a < iso !== b < iso) e.push([lerp(x, x + S, a, b), y])
        if (b < iso !== c < iso) e.push([x + S, lerp(y, y + S, b, c)])
        if (c < iso !== d < iso) e.push([lerp(x, x + S, d, c), y + S])
        if (d < iso !== a < iso) e.push([x, lerp(y, y + S, a, d)])
        if (e.length === 2) segs.push([e[0], e[1]])
        else if (e.length === 4) {
          segs.push([e[0], e[1]])
          segs.push([e[2], e[3]])
        }
      }
    // Join the cell segments into lines.
    const key = ([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`
    const ends = new Map()
    segs.forEach((s, n) => {
      for (const p of s) {
        const kk = key(p)
        if (!ends.has(kk)) ends.set(kk, [])
        ends.get(kk).push(n)
      }
    })
    const used = new Set()
    const lines = []
    for (let n = 0; n < segs.length; n++) {
      if (used.has(n)) continue
      used.add(n)
      const line = [segs[n][0], segs[n][1]]
      for (const dirn of [1, 0]) {
        for (;;) {
          const endP = dirn ? line[line.length - 1] : line[0]
          const next = (ends.get(key(endP)) || []).find((m) => !used.has(m))
          if (next === undefined) break
          used.add(next)
          const s = segs[next]
          const other = key(s[0]) === key(endP) ? s[1] : s[0]
          if (dirn) line.push(other)
          else line.unshift(other)
        }
      }
      if (line.length > 4) lines.push(simplify(line, 0.9))
    }
    const d = lines.map((l) => `M${l.map(([x, y]) => pt(x, y)).join('L')}`).join('')
    ;(k % 5 === 0 ? thick : thin).push(d)
  }
  // Two summits, marked as on a map: below the library's bar and folders.
  const peaks = bumps.filter((b) => b.h > 0 && b.x > 280 && b.x < 920 && b.y > 480 && b.y < 1040).sort((a, b) => b.h - a.h).slice(0, 2)
  const marks = peaks
    .map((p, n) => `<path d="M${pt(p.x, p.y - 7)}L${pt(p.x + 6, p.y + 4)}L${pt(p.x - 6, p.y + 4)}Z"/><text x="${n1(p.x + 10)}" y="${n1(p.y + 4)}">${[412, 368][n]}</text>`)
    .join('')
  const body =
    `<path d="${thin.join('')}" style="${LINE};stroke:var(--color-accent);stroke-opacity:.2;stroke-width:1.1"/>` +
    `<path d="${thick.join('')}" style="${LINE};stroke:var(--color-accent);stroke-opacity:.36;stroke-width:1.6"/>` +
    `<g style="fill:var(--color-muted);font:500 13px var(--font-mono)">${marks}</g>`
  return layer('inset:0', svg(`0 0 ${W} ${H}`, body))
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts
  const keep = new Array(pts.length).fill(false)
  keep[0] = keep[pts.length - 1] = true
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [x1, y1] = pts[a]
    const [x2, y2] = pts[b]
    const len = Math.hypot(x2 - x1, y2 - y1) || 1
    let best = 0
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const dd = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / len
      if (dd > best) {
        best = dd
        at = i
      }
    }
    if (best > tol) {
      keep[at] = true
      stack.push([a, at], [at, b])
    }
  }
  return pts.filter((_, i) => keep[i])
}

// ---------- 6. Penmanship: a practice sheet, loops and ovals in broad nib ----------
function nibRibbon(points, half = 5, angleDeg = 38) {
  const a = (angleDeg * Math.PI) / 180
  const n = [Math.cos(a) * half, -Math.sin(a) * half]
  let d = ''
  const CH = 10
  for (let s = 0; s < points.length - 1; s += CH) {
    const part = points.slice(s, Math.min(points.length, s + CH + 1))
    const left = part.map(([x, y]) => [x + n[0], y + n[1]])
    const right = part.map(([x, y]) => [x - n[0], y - n[1]]).reverse()
    let poly = left.concat(right)
    let area = 0
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i]
      const [x2, y2] = poly[(i + 1) % poly.length]
      area += x1 * y2 - x2 * y1
    }
    if (area < 0) poly = poly.reverse()
    d += `M${poly.map(([x, y]) => pt(x, y)).join('L')}Z`
  }
  return d
}

function curve(fn, t0, t1, steps) {
  const out = []
  for (let i = 0; i <= steps; i++) out.push(fn(t0 + ((t1 - t0) * i) / steps))
  return out
}

function penmanship() {
  const slant = 0.36
  const rows = [150, 310, 470]
  let guides = ''
  let slants = ''
  for (const b of rows) {
    guides += `M0 ${b - 92}H1000M0 ${b}H1000M0 ${b + 42}H1000`
    for (let x = -40; x < 1000; x += 46) slants += `M${pt(x, b + 42)}L${pt(x + 134 * slant, b - 92)}`
  }
  const xh = rows.map((b) => `M0 ${b - 42}H1000`).join('')
  const P = (b) => (x, yUp) => [x + yUp * slant, b - yUp]
  // Row 1: ascender loops.
  const r1 = P(rows[0])
  const loops = curve((t) => r1(70 + 14 * t + 24 * Math.sin(t), 88 * (1 - Math.cos(t)) * 0.5), -0.6, Math.PI * 2 * 9 + 0.2, 9 * 46)
  // Row 2: the oval drill, then small loops.
  const r2 = P(rows[1])
  const ovals = curve((t) => r2(70 + 3.2 * t + 24 * Math.sin(t), 42 * (1 - Math.cos(t)) * 0.5), 0, Math.PI * 2 * 15, 15 * 34)
  const es = curve((t) => r2(560 + 10 * t + 13 * Math.sin(t), 40 * (1 - Math.cos(t)) * 0.5), -0.5, Math.PI * 2 * 6 + 0.6, 6 * 34)
  // Row 3: arches, trailing off into a blot.
  const r3 = P(rows[2])
  const arches = curve((t) => r3(70 + 11 * t, 42 * Math.pow(Math.abs(Math.sin(t / 2)), 0.6)), 0, Math.PI * 2 * 6.5, 6.5 * 44)
  const ink = [loops, ovals, es, arches].map((p) => nibRibbon(p)).join('')
  const hair = [loops, ovals, es, arches].map((p) => `M${p.map(([x, y]) => pt(x, y)).join('L')}`).join('')
  const penInk = mix('accent', 45, 'ink')
  const end = arches[arches.length - 1]
  const blot = `<circle cx="${n1(end[0] + 18)}" cy="${n1(end[1] + 6)}" r="8"/><circle cx="${n1(end[0] + 27)}" cy="${n1(end[1] + 1)}" r="3.6"/><circle cx="${n1(end[0] + 10)}" cy="${n1(end[1] + 14)}" r="2.4"/>`
  const body =
    `<g transform="rotate(-5 500 280)">` +
    `<path d="${guides}" style="${LINE};stroke:var(--color-accent);stroke-opacity:.26;stroke-width:1"/>` +
    `<path d="${xh}" style="${LINE};stroke:var(--color-accent);stroke-opacity:.2;stroke-width:1;stroke-dasharray:5 5"/>` +
    `<path d="${slants}" style="${LINE};stroke:var(--color-faint);stroke-opacity:.35;stroke-width:1"/>` +
    `<g style="opacity:.3;fill:${penInk}"><path d="${ink}"/><path d="${hair}" style="${LINE};stroke:${penInk};stroke-width:1.1"/>${blot}</g>` +
    `</g>`
  return layer('left:0;bottom:4%;width:min(100cqw,600px);aspect-ratio:1000/560', svg('0 0 1000 560', body, 'xMinYMax meet'))
}

// ---------- 7. Airmail: a stamp, a postmark, and the stripes of the envelope ----------
function airmail() {
  const waves = Array.from({ length: 6 }, (_, i) => {
    const y = 150 + i * 15
    return `M0 ${y}` + curve((x) => [x, y + 6 * Math.sin(x / 21 + i * 0.4)], 0, 560, 80).map(([x, yy]) => `L${pt(x, yy)}`).join('')
  }).join('')
  // The stamp, with its perforated edge.
  const sx = 520
  const sy = 120
  const sw = 168
  const sh = 200
  let holes = ''
  for (let x = sx; x <= sx + sw + 0.1; x += 14) holes += `<circle cx="${n1(x)}" cy="${sy}" r="5"/><circle cx="${n1(x)}" cy="${sy + sh}" r="5"/>`
  for (let y = sy + 14; y < sy + sh; y += 14) holes += `<circle cx="${sx}" cy="${n1(y)}" r="5"/><circle cx="${sx + sw}" cy="${n1(y)}" r="5"/>`
  const cx = sx + sw / 2
  const cy = sy + 92
  const nib =
    `M${pt(cx, cy - 58)}C${pt(cx + 22, cy - 36)} ${pt(cx + 27, cy - 4)} ${pt(cx + 18, cy + 26)}L${pt(cx + 5, cy + 54)}L${pt(cx, cy + 60)}L${pt(cx - 5, cy + 54)}L${pt(cx - 18, cy + 26)}C${pt(cx - 27, cy - 4)} ${pt(cx - 22, cy - 36)} ${pt(cx, cy - 58)}Z`
  const stamp =
    `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" style="fill:var(--color-paper)"/>` +
    `<g style="fill:var(--color-shell)">${holes}</g>` +
    `<rect x="${sx + 14}" y="${sy + 14}" width="${sw - 28}" height="${sh - 28}" style="fill:${mix('accent', 16, 'paper')};stroke:${mix('accent', 55, 'paper')};stroke-width:1.5"/>` +
    `<path d="${nib}" style="fill:${mix('accent', 45, 'paper')}"/>` +
    `<path d="M${pt(cx, cy + 58)}L${pt(cx, cy + 2)}" style="fill:none;stroke:${mix('accent', 16, 'paper')};stroke-width:2.4"/><circle cx="${cx}" cy="${cy}" r="5" style="fill:${mix('accent', 16, 'paper')}"/>` +
    `<text x="${sx + 26}" y="${sy + sh - 24}" style="fill:${mix('accent', 70, 'paper')};font:600 20px var(--nib-serif, Georgia)">28</text>` +
    `<text x="${sx + sw - 26}" y="${sy + sh - 25}" text-anchor="end" style="fill:${mix('accent', 70, 'paper')};font:600 11px var(--font-sans);letter-spacing:2px">NIB</text>`
  // The postmark, struck across the stamp's corner.
  const pcx = 520
  const pcy = 178
  const postmark =
    `<defs><path id="${ID}ring" d="M${pcx - 54} ${pcy}a54 54 0 1 1 108 0a54 54 0 1 1 -108 0"/></defs>` +
    `<g style="fill:none;stroke:var(--color-ink);stroke-opacity:.42"><circle cx="${pcx}" cy="${pcy}" r="70" stroke-width="2.2"/><circle cx="${pcx}" cy="${pcy}" r="40" stroke-width="1.3"/></g>` +
    `<g style="fill:var(--color-ink);fill-opacity:.48;font:600 12.5px var(--font-sans);letter-spacing:3.4px"><text><textPath href="#${ID}ring">WRITTEN IN INK · POSTED BY HAND ·</textPath></text></g>` +
    `<g style="fill:var(--color-ink);fill-opacity:.5;font:600 13px var(--font-sans);letter-spacing:1.5px" text-anchor="middle"><text x="${pcx}" y="${pcy - 3}">28 NOV</text><text x="${pcx}" y="${pcy + 14}" style="font-size:10px">NIB</text></g>`
  const label =
    `<g transform="rotate(-6 120 40)"><rect x="6" y="6" width="228" height="68" rx="6" style="fill:${mix('accent', 14)};stroke:${mix('accent', 45)};stroke-width:1.5"/>` +
    `<text x="120" y="36" text-anchor="middle" style="fill:${mix('accent', 72)};font:700 19px var(--font-sans);letter-spacing:3px">PAR AVION</text>` +
    `<text x="120" y="58" text-anchor="middle" style="fill:${mix('accent', 60)};font:500 12px var(--font-sans);letter-spacing:2.6px">BY AIR MAIL</text></g>`
  const stripes = `repeating-linear-gradient(-45deg, ${mix('accent', 45)} 0 14px, transparent 14px 21px, ${mix('muted', 45)} 21px 35px, transparent 35px 42px)`
  return (
    layer(`left:0;right:0;bottom:0;height:7px;background:${stripes}`, '') +
    layer(`left:0;right:0;top:env(safe-area-inset-top,0px);height:7px;background:${stripes}`, '') +
    layer('right:0;bottom:4%;width:min(150cqw,640px);aspect-ratio:720/360', svg('0 0 720 360', `<path d="${waves}" style="${LINE};stroke:var(--color-ink);stroke-opacity:.2;stroke-width:2"/>${stamp}${postmark}`, 'xMaxYMax meet')) +
    layer('left:5%;top:38%;width:clamp(110px,30cqmin,220px);aspect-ratio:240/84', svg('0 0 240 84', label, 'xMinYMin meet'))
  )
}

// ---------- 8. Specimen: great letters from Nib's own type, half off the page ----------
function specimen() {
  const big =
    `<text x="0" y="420" style="fill:${mix('accent', 13)};font:600 440px var(--nib-serif, Georgia)">Aa</text>` +
    `<path d="M0 420H720M0 ${420 - 0.69 * 440}H720M0 ${420 - 0.49 * 440}H720" style="${LINE};stroke:var(--color-accent);stroke-opacity:.3;stroke-width:1"/>` +
    `<g style="fill:var(--color-muted);font:400 13px var(--font-mono)"><text x="712" y="${420 - 0.69 * 440 - 6}" text-anchor="end">cap height</text><text x="712" y="${420 - 0.49 * 440 - 6}" text-anchor="end">x-height</text><text x="712" y="414" text-anchor="end">baseline</text></g>`
  const amp =
    `<text x="400" y="360" text-anchor="end" style="fill:${mix('accent', 11)};font:italic 400 420px var(--nib-serif, Georgia)">&amp;</text>` +
    `<text x="392" y="410" text-anchor="end" style="fill:var(--color-muted);font:400 13px var(--font-mono)">ampersand · italic</text>`
  return (
    layer('left:-2%;bottom:-4%;width:min(130cqw,820px);aspect-ratio:720/460', svg('0 0 720 460', big, 'xMinYMax meet')) +
    layer('right:3%;bottom:34%;width:min(40cqw,34cqh,330px);aspect-ratio:400/420', svg('0 0 400 420', amp, 'xMaxYMin meet'))
  )
}

const WALLPAPERS = { ridgeline, waves, fern, 'star-chart': starChart, contours, penmanship, airmail, specimen }

for (const [id, make] of Object.entries(WALLPAPERS)) {
  const html = make()
  writeFileSync(join(OUT, `${id}.html`), `${html}\n`)
  console.log(id.padEnd(11), `${(html.length / 1024).toFixed(1)} KB`)
}
