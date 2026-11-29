// The Playwright provider's types, for cdp()'s send (reduced motion below).
/// <reference types="@vitest/browser-playwright" />
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cdp } from 'vitest/browser'
import { cleanup, render } from '@testing-library/react'
import '../index.css'
import { stampFor } from '../lib/rewards'
import type { Rarity } from '../lib/stampbook'
import { MOTIFS } from '../lib/stampWords'
import { BirthdayPresent } from './BirthdayGift'
import { StampArt } from './StampArt'

/** Each rarity's finish (components/StampArt), as drawn: plain, patterned, framed, gold, shimmering. */

const draw = (rarity: Rarity, width = 120, ground = rarity === 'common' ? ('plain' as const) : ('dots' as const)) =>
  render(<StampArt stamp={{ ...stampFor('2026-11-04'), rarity, ground }} width={width} />).container.querySelector('svg')!

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.motion
  vi.restoreAllMocks()
})

describe('StampArt', () => {
  it('prints NIB in the corners', () => {
    expect(draw('common').textContent).toContain('NIB')
  })

  it('is patterned from rare up, and framed twice with corner diamonds from unique up', () => {
    expect(draw('common').querySelector('pattern')).toBeNull()
    expect(draw('rare').querySelector('pattern')).not.toBeNull()
    const frames = (rarity: Rarity) => draw(rarity).querySelectorAll('rect').length
    expect(frames('unique')).toBeGreaterThan(frames('rare'))
  })

  it('is in gold foil when legendary, and in a rainbow that moves when mythic', () => {
    expect(draw('legendary').querySelector('linearGradient stop')).not.toBeNull()
    expect(draw('mythic').querySelector('animateTransform, animate')).not.toBeNull()
  })

  it('keeps the mythic shimmer still with Motion at none', () => {
    document.documentElement.dataset.motion = 'none'
    const mythic = draw('mythic')
    expect(mythic.querySelector('animateTransform')).toBeNull()
    expect(mythic.querySelectorAll('path > animate')).toHaveLength(0)
  })

  // Docs/audit-2026-11-25.md M10: on a library card and over the open note, they turned for as long as they were on the screen.
  it('keeps a four-star stamp and a mythic still where it’s drawn small, its foil and sheen kept', () => {
    const four = render(<StampArt stamp={{ ...stampFor('2026-11-04'), rarity: 'rare', stars: 4 }} width={30} still />).container.querySelector('svg')!
    const mythic = render(<StampArt stamp={{ ...stampFor('2026-11-04'), rarity: 'mythic' }} width={13} still />).container.querySelector('svg')!
    for (const svg of [four, mythic]) {
      expect(svg.querySelector('animateTransform, animate')).toBeNull()
      expect(svg.querySelector('linearGradient')).not.toBeNull()
    }
    expect(render(<StampArt stamp={{ ...stampFor('2026-11-04'), rarity: 'rare', stars: 4 }} width={30} />).container.querySelector('animateTransform')).not.toBeNull()
  })

  // Docs/audit-2026-11-25.md, Low: each drawing asked the system and the page's style for the Motion setting.
  it('reads the Motion setting once, not at every drawing, and still follows it as it changes', async () => {
    draw('mythic')
    cleanup()
    const styles = vi.spyOn(window, 'getComputedStyle')
    const media = vi.spyOn(window, 'matchMedia')
    for (let i = 0; i < 5; i++) draw('mythic')
    expect(styles.mock.calls.filter(([element]) => element === document.documentElement)).toHaveLength(0)
    expect(media).not.toHaveBeenCalled()
    document.documentElement.dataset.motion = 'none'
    expect(draw('mythic').querySelector('animateTransform')).toBeNull()
    delete document.documentElement.dataset.motion
    expect(draw('mythic').querySelector('animateTransform')).not.toBeNull()
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    try {
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(draw('mythic').querySelector('animateTransform')).toBeNull()
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] })
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(draw('mythic').querySelector('animateTransform')).not.toBeNull()
  })

  it('drops the fine print and the ground when too small to read them', () => {
    const small = draw('rare', 30)
    expect(small.querySelector('pattern')).toBeNull()
    expect(small.textContent).not.toContain('NIB')
    expect(small.getAttribute('data-rarity')).toBe('rare')
  })

  it('draws every motif about the middle of its stamp', () => {
    // Each drawing is placed by its 0 0; a box whose middle is more than three quarters of a unit from that shows as off-centre.
    const off = MOTIFS.filter((_, motif) => {
      const box = render(<StampArt stamp={{ ...stampFor('2026-11-04'), motif }} width={120} />).container.querySelector<SVGPathElement>('path[transform="translate(30 31)"]')!.getBBox()
      cleanup()
      return Math.max(Math.abs(box.x + box.width / 2), Math.abs(box.y + box.height / 2)) > 0.75
    })
    expect(off).toEqual([])
  })
})

describe('The birthday present', () => {
  /** How long anything in it moves for, as drawn. */
  const longest = (element: Element) => Math.max(0, ...element.getAnimations({ subtree: true }).map((animation) => Number(animation.effect?.getComputedTiming().activeDuration ?? 0)))
  const present = () => render(<BirthdayPresent onOpen={() => {}} />).getByRole('button', { name: 'A birthday present' })

  // Docs/audit-2026-11-25.md, left from M10: its mythic stamp shimmered beside the writing for as long as it waited there.
  it('keeps its mythic stamp still, and nothing of it moving with Motion at None or less motion asked for', async () => {
    const waiting = present()
    expect(waiting.querySelector('svg')?.getAttribute('data-rarity')).toBe('mythic')
    expect(waiting.querySelector('animate, animateTransform')).toBeNull()
    cleanup()
    document.documentElement.dataset.motion = 'none'
    const none = present()
    expect(none.querySelector('animate, animateTransform')).toBeNull()
    expect(longest(none)).toBe(0)
    cleanup()
    delete document.documentElement.dataset.motion
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    try {
      await new Promise((resolve) => setTimeout(resolve, 50))
      const reduced = present()
      expect(reduced.querySelector('animate, animateTransform')).toBeNull()
      expect(longest(reduced)).toBeLessThanOrEqual(1)
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] })
    }
  })
})
