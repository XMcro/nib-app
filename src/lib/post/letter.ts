import type { PostLetter } from './scene'
import { E, MARK, SHADOW, ab, cv, esc, fillNib, markup, pat, type Letter, type Material, type Panel, type Run } from './kit'

/**
 * The letter: a sheet 244 × 330, or taller where its words want more (`third`), folded in three, its top third folded
 * down over the middle with Nib's cover on its back, the bottom third folded up behind. Each third is a panel with the whole letter in it, clipped to its third,
 * so the words fold with the paper; once it's open, one flat copy of the words is laid over the three (`flatten`),
 * the copy that's read aloud, focused and clicked.
 */

const PAPER_W = 244
/** How deep each third is, as the sketch drew it. */
export const THIRD = 110

function paperFace(w: number, h: number, kind: Material, k: number): HTMLCanvasElement {
  return cv(w, h, (x) => {
    x.fillStyle = pat(x, kind)
    x.fillRect(0, 0, w, h)
    const g = x.createLinearGradient(0, -k * h, 0, (3 - k) * h)
    g.addColorStop(0, 'rgba(255,255,255,.10)')
    g.addColorStop(1, 'rgba(0,0,0,.04)')
    x.fillStyle = g
    x.fillRect(0, 0, w, h)
    if (kind === 'paper') {
      x.fillStyle = 'rgba(0,0,0,.05)'
      if (k > 0) x.fillRect(0, 0, w, 1)
      x.fillStyle = 'rgba(255,255,255,.6)'
      if (k > 0) x.fillRect(0, 1, w, 1)
      x.fillStyle = 'rgba(0,0,0,.035)'
      if (k < 2) x.fillRect(0, h - 1, w, 1)
    }
  })
}

/** The folded letter's front: a ruled frame, Nib's mark pressed into its top, and "To you" in a hand. */
function noteCover(b: HTMLElement, third: number): void {
  // Its words and the line under them in the middle of a deeper third.
  const down = (third - THIRD) / 2
  b.appendChild(
    cv(PAPER_W, third, (x, w, h) => {
      x.strokeStyle = 'rgba(35,70,107,.42)'
      x.lineWidth = 1
      x.strokeRect(9.5, 9.5, w - 19, h - 19)
      x.lineWidth = 0.6
      x.strokeRect(12.5, 12.5, w - 25, h - 25)
      x.globalCompositeOperation = 'destination-out'
      x.fillRect(w / 2 - 13, 7, 26, 8)
      x.globalCompositeOperation = 'source-over'
      const mark = (dx: number, dy: number, fs: string) => {
        x.save()
        x.translate(w / 2 - 5.1 + dx, 3 + dy)
        x.scale(0.16, 0.16)
        x.fillStyle = fs
        fillNib(x)
        x.restore()
      }
      mark(-0.6, -0.6, 'rgba(255,255,255,.75)')
      mark(0.7, 0.7, 'rgba(110,92,64,.32)')
      mark(0, 0, '#ebe4d6')
      x.strokeStyle = 'rgba(35,70,107,.5)'
      x.lineWidth = 0.9
      x.lineCap = 'round'
      x.beginPath()
      x.moveTo(w / 2 - 44, 73 + down)
      x.bezierCurveTo(w / 2 - 18, 67.5 + down, w / 2 + 16, 78.5 + down, w / 2 + 44, 71.5 + down)
      x.stroke()
      x.fillStyle = 'rgba(35,70,107,.5)'
      x.beginPath()
      x.arc(w / 2 + 47, 70.8 + down, 1.1, 0, 7)
      x.fill()
    }),
  )
  markup(b, '<div class="post-cv1">To you</div><div class="post-cv2">from Nib</div>', true)
}

/** The letter's head: Nib's mark and name. No date (the owner's word, 21 December): a release that moves would need a new build. */
const HEAD = '<div class="hd"><span>' + MARK + 'Nib</span></div>'

export const letterHtml = (letter: PostLetter) => HEAD + '<div class="ti">' + esc(letter.title) + '</div>' + letter.body

/** The letter, folded, in `parent`, each third of its paper `third` deep. */
export function makeLetter(parent: HTMLElement, html: string, third = THIRD): Letter {
  const w = ab('left:50%;margin-left:-122px;width:244px;height:' + 3 * third + 'px', 'post-letter')
  w.style.setProperty('--post-third', third + 'px')
  const sh = ab('left:0;width:244px;top:' + third + 'px;height:' + third + 'px;border-radius:1px;background:#ece5d6')
  w.appendChild(sh)
  const panel = (k: number, z: number, origin: string, back?: 'cover' | 'plain'): Panel => {
    const p = document.createElement('div')
    p.className = 'post-pn'
    p.setAttribute('aria-hidden', 'true')
    p.setAttribute('inert', '')
    p.style.top = k * third + 'px'
    p.style.zIndex = String(z)
    p.style.transformOrigin = origin
    const f = document.createElement('div')
    f.className = 'post-pf'
    f.appendChild(paperFace(PAPER_W, third, 'paper', k))
    const c = document.createElement('div')
    c.className = 'post-lc'
    c.style.top = -k * third + 'px'
    markup(c, html)
    f.appendChild(c)
    p.appendChild(f)
    let b: HTMLElement | null = null
    if (back) {
      b = document.createElement('div')
      b.className = 'post-pf'
      b.style.transform = 'scaleY(-1)'
      b.style.display = 'none'
      b.appendChild(paperFace(PAPER_W, third, 'back', 0))
      if (back === 'cover') noteCover(b, third)
      p.appendChild(b)
    }
    const sd = document.createElement('div')
    sd.className = 'post-sd'
    p.appendChild(sd)
    w.appendChild(p)
    return { p, f, b, sd }
  }
  const mid = panel(1, 1, '50% 50%'),
    bot = panel(2, 2, '50% 0', 'plain'),
    top = panel(0, 3, '50% 100%', 'cover')
  const flat = document.createElement('div')
  flat.className = 'post-lc post-flat'
  flat.tabIndex = -1
  flat.style.top = '0px'
  flat.style.visibility = 'hidden'
  markup(flat, html)
  w.appendChild(flat)
  const L: Letter = { w, sh, third, mid, bot, top, tt: -180, bt: 180, flat, tip: false, seal: null }
  fold(L, 't', -180)
  fold(L, 'b', 180)
  parent.appendChild(w)
  return L
}

/** Fold the top ('t') or bottom ('b') third to `deg`: past a right angle its back shows, and it shades as it turns. */
export function fold(L: Letter, which: 't' | 'b', deg: number): void {
  const P = which === 't' ? L.top : L.bot,
    rad = (deg * Math.PI) / 180
  P.p.style.transform = 'perspective(760px) rotateX(' + deg.toFixed(2) + 'deg)'
  const back = Math.cos(rad) < 0
  P.f.style.display = back ? 'none' : ''
  if (P.b) P.b.style.display = back ? '' : 'none'
  P.sd.style.opacity = (0.46 * Math.abs(Math.sin(rad)) + (back ? 0.04 : 0)).toFixed(3)
  if (which === 't') L.tt = deg
  else L.bt = deg
  const te = L.third * Math.max(0, Math.cos((L.tt * Math.PI) / 180)),
    be = L.third * Math.max(0, Math.cos((L.bt * Math.PI) / 180))
  L.sh.style.top = L.third - te + 'px'
  L.sh.style.height = L.third + te + be + 'px'
}

/** The letter's shadow: `v` < 0 lying in its box, else lifted `v`. */
export const liftL = (L: Letter, v: number) => {
  L.sh.style.boxShadow = v < 0 ? '0 1px 2px rgba(0,0,0,.25)' : SHADOW(v)
}

/** Opened flat at once. Each panel's transform is then none, or Chrome draws its words slanted. */
export function openFlat(L: Letter): void {
  fold(L, 't', 0)
  fold(L, 'b', 0)
  L.top.p.style.transform = 'none'
  L.bot.p.style.transform = 'none'
}

/** Unfold the top third, then the bottom. */
export async function unfold(L: Letter, run: Run): Promise<void> {
  await run.tween(720, (t) => fold(L, 't', -180 + 180 * t), E.io)
  L.top.p.style.transform = 'none'
  await run.tween(720, (t) => fold(L, 'b', 180 - 180 * t), E.io)
  L.bot.p.style.transform = 'none'
}

/** Lay the one flat copy of the words over the open letter, in place of the three clipped ones (no change to see). */
export function flatten(L: Letter): void {
  for (const P of [L.top, L.mid, L.bot]) {
    const words = P.f.querySelector<HTMLElement>('.post-lc')
    if (words) words.style.visibility = 'hidden'
  }
  L.flat.style.visibility = ''
}
