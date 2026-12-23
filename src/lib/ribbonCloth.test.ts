import { describe, expect, it } from 'vitest'
import { STILL, aim, cloth, drawn, nudge, settled, step, tail, type Cloth, type Pull } from './ribbonCloth'

const run = (c: Cloth, seconds: number, pull: Pull = STILL) => {
  for (let i = 0; i < Math.round(seconds * 120); i++) step(c, pull)
}
const finite = (c: Cloth) => [...c.x, ...c.y, c.len].every(Number.isFinite)
/** The page tilted `degrees` to the side, and lying back from upright by `back` (0 upright, 1 flat). */
const tilted = (degrees: number, back = 0): Pull => {
  const a = (degrees * Math.PI) / 180
  return { gx: Math.sin(a) * (1 - back), gy: Math.cos(a) * (1 - back), jx: 0, jy: 0 }
}
const hung = () => {
  const c = cloth(100, 20)
  aim(c, 58, 0.014, 0.82)
  run(c, 3)
  return c
}

describe('the ribbon as cloth', () => {
  it('is let down to its length and comes to rest hanging straight, with no overshoot past it', () => {
    const c = cloth(100, 20)
    aim(c, 58, 0.014, 0.82)
    let most = 0
    for (let i = 0; i < 360; i++) {
      step(c, STILL)
      most = Math.max(most, c.len)
    }
    expect(finite(c)).toBe(true)
    expect(most).toBeLessThan(58 * 1.06)
    expect(c.len).toBeCloseTo(58, 0)
    expect(tail(c).x).toBeCloseTo(100, 0)
    expect(tail(c).y).toBeGreaterThan(70)
    expect(settled(c)).toBe(true)
  })

  it('is held by friction on the page when it tilts a little, and slides, slowly, when it tilts more', () => {
    const small = hung()
    run(small, 2, tilted(5))
    expect(Math.abs(tail(small).x - 100)).toBeLessThan(1)

    const more = hung()
    const at = () => tail(more).x
    run(more, 0.25, tilted(25))
    const early = at() - 100
    run(more, 3, tilted(25))
    expect(early).toBeGreaterThan(0)
    expect(at() - 100).toBeGreaterThan(early)
    expect(at() - 100).toBeGreaterThan(8)
    expect(finite(more)).toBe(true)
  })

  it('lying flat, it has nothing to slide it', () => {
    const c = hung()
    run(c, 2, tilted(40, 1))
    expect(Math.abs(tail(c).x - 100)).toBeLessThan(1)
  })

  it('swings with the phone’s own movement, however hard, and comes back to rest', () => {
    const c = hung()
    run(c, 0.1, { gx: 0, gy: 1, jx: 90_000, jy: -50_000 })
    expect(finite(c)).toBe(true)
    expect(Math.abs(tail(c).x - 100)).toBeGreaterThan(1)
    run(c, 6)
    expect(finite(c)).toBe(true)
    expect(settled(c)).toBe(true)
    // Kept to its length: a hard shake never balls it up.
    expect(Math.hypot(tail(c).x - 100, tail(c).y - 20)).toBeGreaterThan(40)
  })

  it('is taken up out of sight, after a tug down, and stays there', () => {
    const c = hung()
    aim(c, 67, 0.03, 0.85)
    run(c, 0.13)
    expect(c.len).toBeGreaterThan(58)
    aim(c, 0, 0.022, 0.84)
    c.liftTo = 1
    run(c, 0.4)
    c.liftTo = 0
    run(c, 1)
    expect(c.len).toBe(0)
    expect(finite(c)).toBe(true)
    expect(tail(c).y).toBeCloseTo(20, 0)
  })

  it('is let down with a swing to one side that it comes back from', () => {
    const c = cloth(100, 20)
    aim(c, 58, 0.014, 0.82)
    c.liftTo = 1
    run(c, 0.05)
    nudge(c, 0.25)
    run(c, 0.5)
    c.liftTo = 0
    run(c, 4)
    expect(finite(c)).toBe(true)
    expect(Math.abs(tail(c).x - 100)).toBeLessThan(6)
  })

  it('follows a finger that holds its end, and falls back when let go', () => {
    const c = hung()
    c.held = { x: 130, y: 70 }
    run(c, 0.5)
    expect(tail(c).x).toBeCloseTo(130, 0)
    c.held = null
    run(c, 6)
    expect(finite(c)).toBe(true)
    expect(settled(c)).toBe(true)
  })

  // The break test of 14 December, L6: on a phone on its side its end went past the screen's edge, and turned further,
  // up over the top, out of sight.
  it('keeps within what it’s given of the page, however the page is turned, and still comes up out of sight', () => {
    for (const degrees of [90, -90, 110, -130, 180]) {
      const c = hung()
      c.bounds = { left: 70, right: 140, top: 27 }
      const within = (when: string) => {
        expect(finite(c), when).toBe(true)
        for (let i = 0; i < c.x.length; i++) {
          expect(c.x[i], `${when}, ${i}`).toBeGreaterThanOrEqual(70)
          expect(c.x[i], `${when}, ${i}`).toBeLessThanOrEqual(140)
          if (i > 1) expect(c.y[i], `${when}, ${i}`).toBeGreaterThanOrEqual(27)
        }
      }
      run(c, 4, tilted(degrees))
      within(`${degrees}°`)
      // It did lie over, as far as it's let.
      if (Math.abs(degrees) === 90) expect(Math.abs(tail(c).x - 100), `${degrees}°`).toBeGreaterThan(25)
      run(c, 0.1, { gx: 0, gy: 1, jx: 90_000, jy: -90_000 })
      within(`${degrees}°, shaken`)
      aim(c, 0, 0.022, 0.84)
      run(c, 2, tilted(degrees))
      expect(c.len, `${degrees}°`).toBe(0)
      expect(tail(c).y, `${degrees}°`).toBeCloseTo(20, 0)
    }
  })

  it('with less motion asked for, hangs straight at once', () => {
    const c = cloth(100, 20)
    aim(c, 58)
    step(c, tilted(30), true)
    expect(c.len).toBe(58)
    expect(tail(c)).toEqual({ x: 100, y: 78 })
  })

  it('draws as a closed outline, with its shading in order along it, and nothing at all while it’s up', () => {
    const c = hung()
    const out = drawn(c, 6)
    expect(out.outline).toMatch(/^M[\d.,L-]+Z$/)
    expect(out.outline).not.toContain('NaN')
    const offsets = out.shade.map((one) => one.offset)
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b))
    expect(offsets.at(-1)).toBeLessThanOrEqual(1)
    expect(out.grip).not.toBe('')

    const up = cloth(100, 20)
    step(up, STILL)
    const none = drawn(up, 6)
    expect(none.outline).not.toContain('NaN')
    expect(none.shade).toEqual([])
    expect(none.grip).toBe('')
  })
})
