import type { CSSProperties } from 'react'

/**
 * The forge's smithy (components/ForgeRoom), as picked from Docs/forge-art.html
 * on 2026-11-25: a stone wall lit from the fire below, the crucible on a brick
 * hearth of coals, tongs on a post, and a London anvil on an oak stump. Each
 * piece is drawn in the frame ForgeRoom moves it in, so the pour, the strikes
 * and the fourth star's crack fit as they did. One forge is open at a time,
 * so its ids are its own.
 */

/** The stage, 340 by 560, as ForgeRoom's. */
const [W, H] = [340, 560]

/** The same wall every time: a small seeded random, so the stones don't move between openings. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The wall's stones, row on row, each a little different in width and tone. */
const STONES = (() => {
  const next = seeded(7)
  const pick = <T,>(of: T[]) => of[Math.floor(next() * of.length)]
  const tones = ['#3d2c22', '#36271e', '#433126', '#3a2a20', '#2f221a']
  const stones: { x: number; y: number; w: number; tone: string }[] = []
  for (let y = 40, row = 0; y < 432; y += 30, row++) {
    for (let x = row % 2 ? -20 : -46; x < W; ) {
      const w = pick([48, 56, 62, 70, 78])
      stones.push({ x, y, w, tone: pick(tones) })
      x += w
    }
  }
  return stones
})()

/** Sparks drifting up from the hearth and round the anvil: x, y, size, and how fast each flickers. */
const EMBERS = [
  [58, 112, 3.2, 2.1],
  [96, 96, 2.4, 2.7],
  [122, 124, 2, 1.8],
  [40, 88, 1.8, 3.1],
  [84, 70, 1.6, 2.4],
  [140, 150, 2.2, 2.9],
  [262, 300, 2, 2.3],
  [286, 380, 2.6, 3.3],
  [52, 360, 2.2, 2.6],
  [30, 250, 1.8, 2.2],
]

/** The hearth's bricks under the crucible: x, y, width, colour. */
const BRICKS: [number, number, number, string][] = [
  [-4, 148, 30, '#7a3a22'],
  [28, 148, 34, '#6c321d'],
  [64, 148, 32, '#7e3d24'],
  [98, 148, 44, '#6a301b'],
  [-4, 160, 18, '#6c321d'],
  [16, 160, 34, '#7a3a22'],
  [52, 160, 30, '#66301c'],
  [84, 160, 34, '#7a3a22'],
  [120, 160, 22, '#6c321d'],
  [-4, 172, 30, '#5e2a18'],
  [28, 172, 36, '#6c321d'],
  [66, 172, 34, '#5e2a18'],
  [102, 172, 40, '#66301c'],
]

/** The wall, the hearth and its coals, the post with the tongs, the floor and the stump: everything behind the pieces. */
export function ForgeBackdrop() {
  return (
    <svg aria-hidden viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="absolute inset-0 block">
      <defs>
        <radialGradient id="nib-forge-base" cx="170" cy="430" r="330" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6e2e12" />
          <stop offset=".38" stopColor="#2b150c" />
          <stop offset="1" stopColor="#100806" />
        </radialGradient>
        <radialGradient id="nib-forge-hearth" cx="74" cy="150" r="120" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff9a3c" stopOpacity=".7" />
          <stop offset=".45" stopColor="#ff5a1e" stopOpacity=".22" />
          <stop offset="1" stopColor="#ff5a1e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nib-forge-under" cx="170" cy="440" r="260" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff8a3c" stopOpacity=".45" />
          <stop offset=".55" stopColor="#ff6a24" stopOpacity=".1" />
          <stop offset="1" stopColor="#ff6a24" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="nib-forge-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".7" />
          <stop offset=".5" stopColor="#000" stopOpacity=".2" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="nib-forge-ember">
          <stop offset="0" stopColor="#fff1b0" />
          <stop offset=".35" stopColor="#ffa040" />
          <stop offset="1" stopColor="#ff5a1e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="nib-forge-post" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2a180d" />
          <stop offset=".4" stopColor="#5a3820" />
          <stop offset="1" stopColor="#2a180d" />
        </linearGradient>
        <linearGradient id="nib-forge-stump" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1c110a" />
          <stop offset=".35" stopColor="#4a2e1a" />
          <stop offset=".7" stopColor="#2e1c10" />
          <stop offset="1" stopColor="#140b06" />
        </linearGradient>
        <radialGradient id="nib-forge-pool" cx="170" cy="462" r="160" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 323) scale(1 .3)">
          <stop offset="0" stopColor="#ff8a3c" stopOpacity=".5" />
          <stop offset="1" stopColor="#ff8a3c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nib-forge-vignette" cx="170" cy="270" r="400" gradientUnits="userSpaceOnUse">
          <stop offset=".5" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".7" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#nib-forge-base)" />
      {/* The stone wall, its mortar the dark between, each stone catching a line of light along its top. */}
      <rect y="40" width={W} height="392" fill="#1d120c" />
      {STONES.map(({ x, y, w, tone }) => (
        <g key={`${x} ${y}`}>
          <rect x={x + 1.6} y={y + 1.6} width={w - 3.2} height={26.8} rx={3.5} fill={tone} />
          <path d={`M${x + 5} ${y + 3} H${x + w - 6}`} stroke="#5a4334" strokeWidth={1} opacity={0.55} />
        </g>
      ))}
      <rect width={W} height="432" fill="url(#nib-forge-under)" />
      <rect width={W} height="432" fill="url(#nib-forge-hearth)" />
      <rect width={W} height="300" fill="url(#nib-forge-top)" />
      {/* The hearth: a brick ledge, and the coals the crucible sits on. */}
      <rect x="-4" y="146" width="150" height="34" fill="#5c2817" />
      {BRICKS.map(([x, y, w, color]) => (
        <rect key={`${x} ${y}`} x={x} y={y} width={w} height={10} rx={1.5} fill={color} />
      ))}
      <path d="M-4 147 H146" stroke="#c0643a" strokeWidth="1.2" opacity=".7" />
      {[
        [20, 142, 12, 6],
        [40, 140, 11, 6],
        [62, 141, 13, 6.5],
        [86, 140, 12, 6],
        [108, 142, 12, 6],
        [128, 143, 10, 5],
      ].map(([cx, cy, rx, ry]) => (
        <ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} fill="#24130c" />
      ))}
      <path d="M14 141 L22 139 L26 143 M36 138 L44 140 M56 140 L62 137 L70 141 M80 139 L90 141 M102 141 L110 138 L116 142 M124 142 L132 141" stroke="#ff8a2a" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      {[
        [24, 141, 1.4],
        [63, 139, 1.6],
        [88, 140, 1.2],
        [110, 140, 1.4],
      ].map(([cx, cy, r]) => (
        <circle key={cx} cx={cx} cy={cy} r={r} fill="#ffd27a" />
      ))}
      {/* A post at the right, the tongs on a peg. */}
      <rect x="306" y="40" width="22" height="400" fill="url(#nib-forge-post)" />
      <path d="M310 50 Q312 240 309 430 M315 50 Q317 240 314 430 M320 50 Q322 240 319 430 M325 50 Q327 240 324 430" stroke="#22140a" strokeWidth=".8" opacity=".6" fill="none" />
      <rect x="296" y="150" width="14" height="5" rx="2" fill="#3a2414" />
      <path d="M300 156 L292 252 M304 156 L300 254 M292 252 Q288 262 294 268 M300 254 Q306 262 300 268" stroke="#141416" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M300 156 L292 252" stroke="#6a7078" strokeWidth=".8" fill="none" />
      {/* The flagstone floor, the fire's light on it, and the oak stump the anvil stands on. */}
      <rect y="432" width={W} height="128" fill="#1a110b" />
      <path d="M-10 452 L350 446 M-10 486 L350 480 M-10 526 L350 520 M60 446 L40 560 M150 448 L146 560 M250 446 L268 560 M110 482 L104 520 M206 480 L214 520" stroke="#2d1d15" strokeWidth="1.4" fill="none" />
      <rect y="430" width={W} height="130" fill="url(#nib-forge-pool)" />
      <path d="M94 452 L92 532 Q90 546 76 552 L264 552 Q250 546 248 532 L246 452 Z" fill="url(#nib-forge-stump)" />
      <path
        d={Array.from({ length: 13 }, (_, i) => 104 + i * 11)
          .map((x) => `M${x} 452 Q${x + 3} 490 ${x - 1} 540`)
          .join(' ')}
        stroke="#140b06"
        strokeWidth="1.2"
        opacity=".6"
        fill="none"
      />
      <ellipse cx="170" cy="452" rx="76" ry="10" fill="#5e3d24" />
      <ellipse cx="170" cy="452" rx="62" ry="7" fill="none" stroke="#3e2716" />
      <ellipse cx="170" cy="452" rx="44" ry="5" fill="none" stroke="#3e2716" />
      {/* Embers, flickering with Motion on (index.css .nib-forge-ember). */}
      {EMBERS.map(([cx, cy, r, beat]) => (
        <circle key={`${cx} ${cy}`} className="nib-forge-ember" cx={cx} cy={cy} r={r} fill="url(#nib-forge-ember)" style={{ '--beat': `${beat}s` } as CSSProperties} />
      ))}
      <rect width={W} height={H} fill="url(#nib-forge-vignette)" />
    </svg>
  )
}

/** The anvil's outline, London pattern: the horn to the left, the face, the heel and its step, the waist and the feet. */
export const ANVIL =
  'M62 9 H236 Q238 9 238 11 V22 Q238 26 233 27 L206 33 Q198 35 196 42 L172 46 Q160 50 160 62 L162 76 Q166 84 184 90 L198 96 Q202 98 202 104 V110 Q202 113 198 113 H62 Q58 113 58 110 V104 Q58 98 62 96 L76 90 Q94 84 98 76 L100 62 Q100 50 88 46 L64 42 Q50 40 34 34 Q16 28 4 22 Q12 14 30 11 Q46 9 62 9 Z'

/** The anvil, in ForgeRoom's 240 by 120 frame: shaded steel, its polished face, the hardy and pritchel holes, the fire on its underside, and Nib's mark cast in its waist. */
export function AnvilArt() {
  return (
    <>
      <defs>
        <linearGradient id="nib-forge-anvil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7b838e" />
          <stop offset=".2" stopColor="#4b515a" />
          <stop offset=".6" stopColor="#2b2f35" />
          <stop offset="1" stopColor="#16181c" />
        </linearGradient>
        <linearGradient id="nib-forge-face" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9aa2ad" />
          <stop offset=".35" stopColor="#eef1f5" />
          <stop offset=".6" stopColor="#b9c0c9" />
          <stop offset="1" stopColor="#7d858f" />
        </linearGradient>
      </defs>
      <path d={ANVIL} fill="url(#nib-forge-anvil)" stroke="#0e0f11" strokeWidth="1.2" />
      <path d="M100 62 Q100 50 88 46 L172 46 Q160 50 160 62 L162 76 Q140 71 98 76 Z" fill="#000" opacity=".28" />
      <path d="M60 9 H236 Q238 9 238 11 V15 H58 Z" fill="url(#nib-forge-face)" />
      <path d="M58 15 H238" stroke="#1a1d21" strokeWidth="1" />
      <rect x="72" y="9.8" width="70" height="1.3" fill="#fff" opacity=".7" />
      <path d="M60 10 Q44 10 30 12 Q14 16 5 21" stroke="#dfe4ea" strokeWidth="1.3" fill="none" opacity=".85" />
      <path d="M206 33 L236 27" stroke="#5a616b" strokeWidth="1" fill="none" />
      <rect x="213" y="9.6" width="8" height="3.6" fill="#0b0c0e" />
      <circle cx="229" cy="11.4" r="1.7" fill="#0b0c0e" />
      <path d="M62 96 L76 90 Q94 84 98 76" stroke="#727a85" strokeWidth="1" fill="none" />
      <path d="M198 96 L184 90 Q166 84 162 76" stroke="#5a616b" strokeWidth="1" fill="none" />
      <path d="M4 22 Q16 28 34 34 Q50 40 64 42" stroke="#ff8a3a" strokeWidth="1.6" fill="none" opacity=".6" />
      <path d="M58 110 V104 Q58 98 62 96 L76 90" stroke="#ff8a3a" strokeWidth="1.4" fill="none" opacity=".5" />
      <text x="130" y="68" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7" fontWeight="700" letterSpacing="1.6" fill="#1e2126">
        NIB
      </text>
      <text x="130" y="67.4" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7" fontWeight="700" letterSpacing="1.6" fill="#59606a" opacity=".7">
        NIB
      </text>
    </>
  )
}

/** The crucible's belly, its mouth at the top where ForgeRoom's melt glows, its lip to the right where it pours. */
const CRUCIBLE = 'M9 20 C9 14 83 14 83 20 L79 34 C85 46 81 61 69 68 C56 75 36 75 23 68 C11 61 7 46 13 34 Z'

/** The crucible, in ForgeRoom's 92 by 80 frame: graphite, lit from the coals below, two riveted iron hoops and a pouring lip. */
export function CrucibleArt() {
  return (
    <>
      <defs>
        <linearGradient id="nib-forge-crucible" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#242120" />
          <stop offset=".32" stopColor="#4c4743" />
          <stop offset=".62" stopColor="#36322f" />
          <stop offset="1" stopColor="#191615" />
        </linearGradient>
        <radialGradient id="nib-forge-crucible-hot" cx=".5" cy="1.05" r=".75">
          <stop offset="0" stopColor="#ff7a2a" stopOpacity=".9" />
          <stop offset=".55" stopColor="#ff5a1e" stopOpacity=".25" />
          <stop offset="1" stopColor="#ff5a1e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={CRUCIBLE} fill="url(#nib-forge-crucible)" stroke="#120f0e" strokeWidth="1.5" />
      <path d={CRUCIBLE} fill="url(#nib-forge-crucible-hot)" />
      {[
        [20, 46],
        [31, 58],
        [52, 50],
        [63, 44],
        [70, 57],
        [40, 66],
        [26, 30],
        [58, 30],
      ].map(([cx, cy]) => (
        <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r=".7" fill="#7b726b" opacity=".6" />
      ))}
      <path d="M12 35 Q46 45 80 35 M14 55 Q46 65 78 55" stroke="#5e5048" strokeWidth="3.4" fill="none" />
      <path d="M12 34 Q46 44 80 34 M14 54 Q46 64 78 54" stroke="#a39184" strokeWidth=".7" fill="none" />
      {[
        [24, 39],
        [46, 41.5],
        [68, 39],
        [27, 59],
        [46, 61.5],
        [65, 59],
      ].map(([cx, cy]) => (
        <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r="1.3" fill="#b3a296" />
      ))}
      <path d="M19 27 Q15 44 24 60" stroke="#fff" strokeOpacity=".16" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M78 15 Q88 11 91 9 Q91 14 84 21 Z" fill="#4c4743" stroke="#120f0e" strokeWidth="1" />
      <ellipse cx="46" cy="19" rx="37" ry="6.6" fill="#140f0c" stroke="#8d7f73" strokeWidth="3" />
      <ellipse cx="46" cy="18.4" rx="36" ry="6" fill="none" stroke="#d2c6ba" strokeWidth=".7" opacity=".6" />
    </>
  )
}

/** The hammer, in ForgeRoom's 140 by 140 frame, its head at (28, 28) and its handle down to the bottom right: a cross-peen head, an ash handle wrapped in leather at the grip. */
export function HammerArt() {
  return (
    <>
      <defs>
        <linearGradient id="nib-forge-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e8b476" />
          <stop offset=".45" stopColor="#b8783f" />
          <stop offset="1" stopColor="#6a3e1e" />
        </linearGradient>
        <linearGradient id="nib-forge-head" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f4f6f9" />
          <stop offset=".32" stopColor="#a6adb7" />
          <stop offset=".68" stopColor="#5a616b" />
          <stop offset="1" stopColor="#2a2f36" />
        </linearGradient>
      </defs>
      <g transform="translate(28 28) rotate(45)">
        <path d="M-12 -4.6 L60 -4 Q100 -3.6 112 -5.4 L140 -6 Q146 -6 146 0 Q146 6 140 6 L112 5.4 Q100 3.6 60 4 L-12 4.6 Z" fill="url(#nib-forge-wood)" stroke="#4a2a14" strokeWidth=".8" />
        <path d="M20 -1.6 Q60 -2.6 100 -1.2 M30 1.8 Q70 .6 106 2.2 M46 -.2 Q72 -.8 96 .2" stroke="#7a4824" strokeWidth=".55" opacity=".55" fill="none" />
        <ellipse cx="74" cy="-.4" rx="3" ry="1.2" fill="none" stroke="#7a4824" strokeWidth=".55" opacity=".6" />
        {Array.from({ length: 8 }, (_, i) => 108 + i * 4).map((x, i) => (
          <path key={x} d={`M${x} -6.3 L${x + 3.4} -6.3 L${x + 1.2} 6.3 L${x - 2.2} 6.3 Z`} fill={i % 2 ? '#5a3420' : '#3c2216'} />
        ))}
        <path d="M108 -6.3 H140 M108 6.3 H140" stroke="#2a160c" strokeWidth=".6" />
        <path d="M-14 31 H14 V-12 L5 -34 H-5 L-14 -12 Z" fill="url(#nib-forge-head)" stroke="#1d2126" strokeWidth="1.2" />
        <rect x="-14" y="25.5" width="28" height="5.5" fill="#3d434b" />
        <path d="M-14 25.5 H14" stroke="#e0e5ea" strokeWidth=".7" />
        <path d="M-12.5 -10 V24" stroke="#fff" strokeWidth="1" opacity=".6" />
        <path d="M-12.5 -11.5 L-4.5 -32" stroke="#fff" strokeWidth=".9" opacity=".6" />
        <path d="M14 -12 L5 -34" stroke="#1d2126" strokeWidth="1" />
        <rect x="-17" y="-4.4" width="3.4" height="8.8" rx=".6" fill="#c98f55" stroke="#4a2a14" strokeWidth=".6" />
        <path d="M-15.3 -4 V4" stroke="#2a2f36" strokeWidth="1" />
      </g>
    </>
  )
}
