/**
 * The forge's effects (components/ForgeRoom), on the page's own animation
 * clock (Web Animations): sparks and embers, a shake, a flash, a ring going
 * out. Each element is made, played and gone; none is kept. Where a browser
 * has no Web Animations, nothing is drawn.
 */

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const can = (element: Element) => typeof element.animate === 'function'

type Particle = { x: number; y: number; dx: number; dy: number; size?: number; color?: string; dur?: number; delay?: number; shape?: '' | 'flake' | 'star'; rot?: number; fall?: number; glow?: boolean }

/** One spark, ember, flake or star, from (x, y) by (dx, dy), falling `fall` as it goes, and gone. */
export function particle(layer: HTMLElement, { x, y, dx, dy, size = 5, color = '#fff', dur = 900, delay = 0, shape = '', rot = 0, fall = 0, glow = false }: Particle) {
  if (!can(layer)) return
  const p = document.createElement('i')
  p.className = `nib-forge-p ${shape}`
  p.style.width = `${size}px`
  p.style.height = `${shape === 'flake' ? size * 0.55 : size}px`
  p.style.background = color
  if (glow) p.style.boxShadow = `0 0 ${size * 2}px ${color}`
  layer.append(p)
  const at = (k: number, f: number) => `translate(${x + dx * k - size / 2}px, ${y + dy * k + fall * f - size / 2}px) rotate(${rot * k}deg)`
  const played = p.animate(
    [
      { transform: at(0, 0), opacity: 1 },
      { transform: at(0.7, 0.25), opacity: 1, offset: 0.55 },
      { transform: at(1, 1), opacity: 0 },
    ],
    { duration: dur, delay, easing: 'cubic-bezier(.15,.7,.35,1)', fill: 'both' },
  )
  played.onfinish = () => p.remove()
}

/** So many particles at once, out from (x, y) between the angles of `spread`, in degrees. */
export function burst(layer: HTMLElement, x: number, y: number, { n = 24, colors = ['#fff'], dist = [50, 150], size = [3, 7], dur = [600, 1100], fall = 0, shape = '', spread = [0, 360], glow = true, rot = 0 }: { n?: number; colors?: string[]; dist?: number[]; size?: number[]; dur?: number[]; fall?: number; shape?: Particle['shape']; spread?: number[]; glow?: boolean; rot?: number } = {}) {
  for (let i = 0; i < n; i++) {
    const angle = (rand(spread[0], spread[1]) * Math.PI) / 180
    const d = rand(dist[0], dist[1])
    particle(layer, { x, y, dx: Math.cos(angle) * d, dy: Math.sin(angle) * d, size: rand(size[0], size[1]), color: colors[i % colors.length], dur: rand(dur[0], dur[1]), fall, shape, glow, rot: rot ? rand(-rot, rot) : 0 })
  }
}

/** The whole scene shaken, `mag` pixels at first, dying away. */
export function shake(element: HTMLElement, mag = 8, dur = 380) {
  if (!can(element)) return
  const frames = Array.from({ length: 9 }, (_, i) => {
    const f = 1 - i / 8
    return { transform: i === 8 ? 'translate(0, 0)' : `translate(${rand(-mag, mag) * f}px, ${rand(-mag, mag) * f}px)` }
  })
  element.animate(frames, { duration: dur })
}

/** A flash of `color` over it all, up to `peak`. */
export function flash(element: HTMLElement, color = '#fff', peak = 0.85, dur = 420) {
  if (!can(element)) return
  element.style.background = color
  element.animate([{ opacity: 0 }, { opacity: peak, offset: 0.15 }, { opacity: 0 }], { duration: dur, easing: 'ease-out' })
}

/** A ring going out from (x, y) to `scale` times its size, and gone. */
export function ring(layer: HTMLElement, x: number, y: number, color = '#fff', size = 60, scale = 5, dur = 700, width = 3) {
  if (!can(layer)) return
  const r = document.createElement('i')
  r.className = 'nib-forge-p'
  Object.assign(r.style, { width: `${size}px`, height: `${size}px`, border: `${width}px solid ${color}`, boxShadow: `0 0 14px ${color}` })
  layer.append(r)
  const at = `translate(${x - size / 2}px, ${y - size / 2}px)`
  r.animate([{ transform: `${at} scale(.2)`, opacity: 1 }, { transform: `${at} scale(${scale})`, opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => r.remove()
}

export { rand }
