import { afterEach, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render, screen } from '@testing-library/react'
import type { PlusProduct } from '../lib/plus'
import '../index.css'

/**
 * The popup laid out for real, with Nib's own stylesheet: a sheet on a phone,
 * one column on an iPad held upright, two on a wide screen, and the way to
 * buy always on screen without scrolling.
 */

const store = vi.hoisted(() => ({ products: vi.fn(), purchase: vi.fn(), restore: vi.fn() }))
vi.mock('../lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/plus')>()),
  store,
}))

const { UpgradeDialog } = await import('./UpgradeDialog')
const { PLUS_WHY } = await import('../lib/plus')
const { PlusWelcome } = await import('./PlusWelcome')

const PRODUCTS: PlusProduct[] = [
  { id: 'app.nib.plus.monthly', displayName: 'Monthly', displayPrice: '$3.99', price: 3.99, currency: 'USD', period: 'month', trialDays: 14 },
  { id: 'app.nib.plus.yearly', displayName: 'Yearly', displayPrice: '$29.99', price: 29.99, currency: 'USD', period: 'year', trialDays: 14 },
]

const root = document.documentElement
const box = (element: Element) => element.getBoundingClientRect()
// The popup rises in; read where it settles.
const settled = () => document.getAnimations().forEach((animation) => animation.finish())

async function open(width: number, height: number, reason?: string) {
  await page.viewport(width, height)
  store.products.mockResolvedValue({ products: PRODUCTS })
  render(<UpgradeDialog reason={reason} onEntitlement={() => {}} onClose={() => {}} />)
  const buy = await screen.findByRole('button', { name: 'Try it free for 14 days' })
  settled()
  const dialog = screen.getByRole('dialog')
  // Never wider than the screen, and nothing inside wider than the popup.
  expect(box(dialog).left).toBeGreaterThanOrEqual(0)
  expect(box(dialog).right).toBeLessThanOrEqual(innerWidth)
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
  // The way to buy is on screen as it opens, whatever scrolls above it.
  expect(box(buy).bottom).toBeLessThanOrEqual(innerHeight)
  expect(box(buy).top).toBeGreaterThan(box(dialog).top)
  return { dialog, buy, side: screen.getByText('Make Nib entirely yours') }
}

afterEach(() => {
  cleanup()
  root.classList.remove('dark')
})

describe('the upgrade popup', () => {
  it('is a sheet from the bottom edge on a phone', async () => {
    const { dialog, side } = await open(390, 844)
    expect(box(dialog).width).toBe(390)
    expect(box(dialog).bottom).toBe(844)
    expect(side.checkVisibility()).toBe(false)
  })

  it('is one centred column on an iPad held upright', async () => {
    const { dialog, side } = await open(820, 1180)
    expect(box(dialog).width).toBe(520)
    expect(Math.round(box(dialog).left)).toBe(150)
    expect(side.checkVisibility()).toBe(false)
  })

  it('puts the looks beside the price on a wide screen, all of it in view', async () => {
    const { dialog, buy, side } = await open(1280, 800)
    expect(box(dialog).width).toBe(960)
    expect(side.checkVisibility()).toBe(true)
    expect(box(side).right).toBeLessThanOrEqual(box(buy).left)
    expect(box(dialog).top).toBeGreaterThanOrEqual(0)
    expect(box(dialog).bottom).toBeLessThanOrEqual(800)
  })

  // Why Plus is there, and that free stays free, all of it in view as the sheet opens, nothing over it, whatever the screen (copy draft §40);
  // and above it, still, what it was opened for, clear of the fade where what scrolls meets the price.
  const REASON = 'A backup once a day to a folder you choose, on iCloud Drive, Dropbox or a drive, is part of Nib Plus.'
  const inView = (element: Element) => {
    const { top, bottom, left, right } = box(element)
    expect(top).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThanOrEqual(innerHeight)
    // Inside its rounded corners.
    for (const [x, y] of [
      [left + 10, top + 10],
      [right - 10, bottom - 10],
      [(left + right) / 2, (top + bottom) / 2],
    ])
      expect(element.contains(document.elementFromPoint(x, y)), `${element.textContent?.slice(0, 20)} at ${Math.round(x)}, ${Math.round(y)}`).toBe(true)
  }
  it.each([
    [390, 844],
    [375, 812],
    [375, 667],
    [1280, 800],
  ])('says why Plus is there, all of it in view, at %i by %i, under the reason it opened for', async (width, height) => {
    await open(width, height, REASON)
    inView(screen.getByText(PLUS_WHY))
    const reason = screen.getByText(REASON)
    inView(reason)
    const scroller = reason.closest('.overflow-y-auto')!
    expect(box(reason).bottom).toBeLessThanOrEqual(box(scroller).bottom - 32)
  })

  // The hand test of 16 December: under a reason of two lines, the heading's second line met the prices, half gone in the
  // fade. An iPhone 17 Pro, 16 and 14, each less what its safe areas take of the sheet here, where there are none: the one
  // over it, and the 18 px by which the one under it deepens the price's foot (34 for 16). A 5.4-inch iPhone (375 by 812)
  // hasn't the room: there the second line still reaches the fade, as on an iPhone SE.
  it.each([
    [402, 874 - 62 - 18],
    [393, 852 - 59 - 18],
    [390, 844 - 47 - 18],
  ])('has its heading whole above the price at %i by %i, under a reason of two lines', async (width, height) => {
    const reason = 'With Nib Plus, the style check underlines each suggestion in your text.'
    await open(width, height, reason)
    const said = screen.getByText(reason)
    expect(box(said).height, 'two lines').toBeGreaterThan(40)
    const heading = screen.getByRole('heading', { name: 'Write anywhere. Make it entirely yours.' })
    expect(box(heading).bottom).toBeLessThanOrEqual(box(said.closest('.overflow-y-auto')!).bottom - 32)
  })

  // The owner's pick, 16 December: on a 5.4-inch iPhone (375 by 812, less its safe areas as above) the heading hadn't the
  // room even so, so under a reason the "Free for 14 days" pill gives its own: the button below says it.
  it('has its heading whole on a 5.4-inch iPhone too, the trial pill given up for it, and only under a reason', async () => {
    const [width, height] = [375, 812 - 50 - 18]
    const reason = 'With Nib Plus, the style check underlines each suggestion in your text.'
    await open(width, height, reason)
    const said = screen.getByText(reason)
    const heading = screen.getByRole('heading', { name: 'Write anywhere. Make it entirely yours.' })
    expect(box(heading).bottom).toBeLessThanOrEqual(box(said.closest('.overflow-y-auto')!).bottom - 32)
    expect(screen.getByText('Free for 14 days').checkVisibility()).toBe(false)
    cleanup()
    await open(width, height)
    expect(screen.getByText('Free for 14 days').checkVisibility()).toBe(true)
  })

  // An iPhone SE (375 by 667, less the status bar's 20) hasn't the room for the heading with or without the pill: left as it was.
  // A narrow window taller than any such iPhone (an iPad's, a Mac's) has the room for both.
  it.each([
    [393, 852 - 59 - 18],
    [375, 667 - 20],
    [375, 1000],
  ])('keeps the trial pill under a reason at %i by %i', async (width, height) => {
    await open(width, height, 'With Nib Plus, the style check underlines each suggestion in your text.')
    expect(screen.getByText('Free for 14 days').checkVisibility()).toBe(true)
  })

  // Only a phone needs it: an iPad held upright has the room, and keeps the picture whole.
  it('keeps the picture as tall under a reason on an iPad held upright', async () => {
    await open(820, 1180, 'With Nib Plus, the style check underlines each suggestion in your text.')
    expect(box(document.querySelector('.nib-plus-night.relative')!).height).toBe(214)
  })

  // Its colours are Nib's own addition, so held to the same 4.5:1 as text anywhere.
  it.each(['light', 'dark'])('reads at 4.5:1 or more in %s', async (mode) => {
    if (mode === 'dark') root.classList.add('dark')
    await open(1280, 800)
    const rgb = (color: string) => color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number)
    const luminance = (color: string) => {
      const [r, g, b] = rgb(color).map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
      return (hi + 0.05) / (lo + 0.05)
    }
    const color = (name: string) => {
      const probe = document.createElement('span')
      probe.style.color = `var(--color-${name})`
      document.body.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    }
    const buy = screen.getByRole('button', { name: 'Try it free for 14 days' })
    expect(contrast(getComputedStyle(buy).color, getComputedStyle(buy).backgroundColor), 'the button').toBeGreaterThanOrEqual(4.5)
    expect(contrast(color('plus-ink'), color('plus-wash')), 'blue text on the wash').toBeGreaterThanOrEqual(4.5)
    expect(contrast(color('plus-ink'), color('paper')), 'blue text on the page').toBeGreaterThanOrEqual(4.5)
    // The badge's graphite side.
    const graphite = 'rgb(24, 24, 28)'
    expect(contrast(getComputedStyle(screen.getByText('For iPhone, iPad and Mac')).color, graphite), 'grey text on the graphite').toBeGreaterThanOrEqual(4.5)
    // Why Plus is there, small and grey on the page (copy draft §40).
    expect(contrast(getComputedStyle(screen.getByText(PLUS_WHY)).color, color('paper')), 'the why on the page').toBeGreaterThanOrEqual(4.5)
  })
})

describe('the welcome', () => {
  afterEach(() => document.querySelectorAll('[data-plus-badge], [data-plus-landing]').forEach((badge) => badge.remove()))

  // Where the library's footer has it on a wide screen.
  function libraryBadge() {
    const badge = document.createElement('img')
    badge.dataset.plusBadge = ''
    badge.style.cssText = 'position: fixed; left: 24px; bottom: 18px; width: 14px; height: 14px'
    document.body.append(badge)
    return badge
  }

  it('lands the badge, flicks the ink and draws the line', async () => {
    render(<PlusWelcome onDone={() => {}} />)
    const welcome = screen.getByRole('status')
    const running = (element: Element) => element.getAnimations().some((animation) => animation.playState === 'running')
    const ink = [...welcome.querySelectorAll('.nib-welcome-drop')]
    expect(running(welcome.querySelector('img')!), 'the badge').toBe(true)
    expect(ink.length).toBeGreaterThan(0)
    expect(ink.every(running), 'the ink').toBe(true)
    expect(running(welcome.querySelector('svg path')!), 'the line').toBe(true)
  })

  it('then flies the badge down onto the library’s, which waits unseen till it lands', async () => {
    await page.viewport(1280, 800)
    const target = libraryBadge()
    const onDone = vi.fn()
    render(<PlusWelcome onDone={onDone} />)
    expect(getComputedStyle(target).visibility).toBe('hidden')
    const flier = screen.getByRole('status').querySelector('img')!
    screen.getByRole('status').click()
    const flight = flier.getAnimations().find((animation) => !(animation instanceof CSSAnimation))!
    flight.finish()
    const [landed, spot] = [box(flier), box(target)]
    expect(Math.abs(landed.left - spot.left)).toBeLessThan(1)
    expect(Math.abs(landed.top - spot.top)).toBeLessThan(1)
    expect(Math.abs(landed.width - spot.width)).toBeLessThan(1)
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    cleanup()
    expect(getComputedStyle(target).visibility).toBe('visible')
  })

  // Bought while writing, the library put away: in where Customize is, the
  // gear beside the text (App), fading as it goes in.
  it('flies into the gear instead, with the library put away', async () => {
    await page.viewport(1280, 800)
    const shut = document.createElement('div')
    shut.inert = true
    shut.append(libraryBadge())
    document.body.append(shut)
    const gear = document.createElement('button')
    gear.dataset.plusLanding = ''
    gear.style.cssText = 'position: fixed; right: 12px; top: 12px; width: 32px; height: 32px'
    document.body.append(gear)
    const onDone = vi.fn()
    render(<PlusWelcome onDone={onDone} />)
    const flier = screen.getByRole('status').querySelector('img')!
    screen.getByRole('status').click()
    const flight = flier.getAnimations().find((animation) => !(animation instanceof CSSAnimation))!
    flight.finish()
    const [landed, spot] = [box(flier), box(gear)]
    expect(Math.abs(landed.left + landed.width / 2 - (spot.left + spot.width / 2))).toBeLessThan(1)
    expect(Math.abs(landed.top + landed.height / 2 - (spot.top + spot.height / 2))).toBeLessThan(1)
    expect(getComputedStyle(flier).opacity).toBe('0')
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    shut.remove()
  })

  it('only fades when the library is shut', async () => {
    await page.viewport(1280, 800)
    const target = libraryBadge()
    const shut = document.createElement('div')
    shut.inert = true
    shut.append(target)
    document.body.append(shut)
    render(<PlusWelcome onDone={() => {}} />)
    const flier = screen.getByRole('status').querySelector('img')!
    screen.getByRole('status').click()
    expect(flier.getAnimations().filter((animation) => !(animation instanceof CSSAnimation))).toHaveLength(0)
    expect(screen.getByRole('status').getAnimations().some((animation) => !(animation instanceof CSSAnimation))).toBe(true)
    shut.remove()
  })

  it('with motion off, shows only where it ends', async () => {
    root.style.setProperty('--m', '0')
    render(<PlusWelcome onDone={() => {}} />)
    const drop = document.querySelector('.nib-welcome-drop')!
    const line = document.querySelector('.nib-welcome-stroke path')!
    expect(getComputedStyle(drop).opacity).toBe('0')
    expect(getComputedStyle(line).strokeDashoffset).toBe('0px')
    expect(getComputedStyle(screen.getByRole('status')).opacity).toBe('1')
    root.style.removeProperty('--m')
  })
})
