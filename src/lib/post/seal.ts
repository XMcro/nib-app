import { DPR, cv, NIB, rr } from './kit'

/** The red wax seal with Nib's nib pressed in it: the envelope's, and the one the keep question presses on the letter. */

let seal: HTMLCanvasElement | null = null
let wax: HTMLCanvasElement | null = null

export function SEAL(): HTMLCanvasElement {
  return (seal ??= cv(96, 96, (x) => {
    const cx = 48,
      cy = 48,
      N = 56,
      pts: [number, number][] = []
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2
      const r = 31 + Math.sin(a * 3 + 1) * 1.4 + Math.sin(a * 7 + 2) * 0.9 + Math.sin(a * 13) * 0.5
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
    const blob = () => {
      x.beginPath()
      for (let i = 0; i < N; i++) {
        const p = pts[i],
          q = pts[(i + 1) % N]
        const mx = (p[0] + q[0]) / 2,
          my = (p[1] + q[1]) / 2
        if (i) x.quadraticCurveTo(p[0], p[1], mx, my)
        else x.moveTo(mx, my)
      }
      x.closePath()
    }
    x.save()
    x.shadowColor = 'rgba(30,0,0,.6)'
    x.shadowBlur = 7 * DPR
    x.shadowOffsetX = 1 * DPR
    x.shadowOffsetY = 3.5 * DPR
    blob()
    let g = x.createRadialGradient(cx - 11, cy - 13, 3, cx, cy, 36)
    g.addColorStop(0, '#d24a43')
    g.addColorStop(0.5, '#a62a27')
    g.addColorStop(1, '#6a1312')
    x.fillStyle = g
    x.fill()
    x.restore()
    x.save()
    blob()
    x.clip()
    x.lineWidth = 5
    x.strokeStyle = 'rgba(255,170,160,.18)'
    x.translate(1.5, 1.5)
    blob()
    x.stroke()
    x.restore()
    g = x.createLinearGradient(cx - 22, cy - 22, cx + 22, cy + 22)
    g.addColorStop(0, '#7a1716')
    g.addColorStop(1, '#b8322e')
    x.fillStyle = g
    x.beginPath()
    x.arc(cx, cy, 22, 0, 7)
    x.fill()
    x.lineWidth = 2
    x.strokeStyle = 'rgba(50,0,0,.55)'
    x.beginPath()
    x.arc(cx, cy, 22, Math.PI * 0.75, Math.PI * 1.75)
    x.stroke()
    x.strokeStyle = 'rgba(255,185,170,.45)'
    x.beginPath()
    x.arc(cx, cy, 22, -Math.PI * 0.25, Math.PI * 0.75)
    x.stroke()
    x.save()
    x.translate(cx - 9.6, cy - 16.2)
    x.scale(0.3, 0.3)
    x.lineJoin = 'round'
    x.translate(2.6, 2.6)
    x.strokeStyle = 'rgba(255,190,178,.38)'
    x.lineWidth = 4.6
    x.stroke(NIB())
    rr(x, 10.5, 90.1, 42.9, 13.3, 3.9)
    x.stroke()
    x.translate(-2.6, -2.6)
    x.strokeStyle = '#120c0c'
    x.lineWidth = 4.4
    x.stroke(NIB())
    rr(x, 10.5, 90.1, 42.9, 13.3, 3.9)
    x.stroke()
    x.restore()
    x.save()
    x.translate(cx - 13, cy - 16)
    x.rotate(-0.6)
    g = x.createRadialGradient(0, 0, 0, 0, 0, 10)
    g.addColorStop(0, 'rgba(255,255,255,.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.scale(1, 0.5)
    x.beginPath()
    x.arc(0, 0, 10, 0, 7)
    x.fill()
    x.restore()
  }))
}

/** The wax's outline alone, to keep the crack on the wax. */
export function SEAL_WAX(): HTMLCanvasElement {
  return (wax ??= cv(96, 96, (x) => {
    const N = 56
    x.beginPath()
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2,
        r = 31 + Math.sin(t * 3 + 1) * 1.4 + Math.sin(t * 7 + 2) * 0.9 + Math.sin(t * 13) * 0.5
      if (i) x.lineTo(48 + Math.cos(t) * r, 48 + Math.sin(t) * r)
      else x.moveTo(48 + Math.cos(t) * r, 48 + Math.sin(t) * r)
    }
    x.fillStyle = '#000'
    x.fill()
  }))
}

/** Where the wax cracks, top to bottom, from its middle. */
export const CRACK: [number, number][] = [
  [1, -34],
  [-3, -21],
  [3, -9],
  [-2, 3],
  [4, 15],
  [-1, 34],
]

/** The seal's left (-1) or right (1) half, along the crack. */
export function sealHalf(side: -1 | 1): HTMLCanvasElement {
  return cv(96, 96, (x) => {
    x.beginPath()
    x.moveTo(48 + CRACK[0][0], 48 + CRACK[0][1])
    for (const [a, b] of CRACK) x.lineTo(48 + a, 48 + b)
    x.lineTo(side < 0 ? 0 : 96, 96)
    x.lineTo(side < 0 ? 0 : 96, 0)
    x.closePath()
    x.clip()
    x.drawImage(SEAL(), 0, 0, 96, 96)
  })
}
