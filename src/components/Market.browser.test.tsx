import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import '../index.css'
import type { StampMarket } from '../lib/marketActions'
import { BOOK } from '../lib/stampbook'
import { RARITY_PACKS } from '../lib/market'
import { applyTheme, NAMED } from '../lib/theme'
import { Market } from './Market'

// How many times the market's tiles are worked out from the whole log (lib/market forgeOf).
const workedOut = vi.hoisted(() => ({ forge: 0 }))
vi.mock('../lib/market', async (importOriginal) => {
  const market = await importOriginal<typeof import('../lib/market')>()
  return { ...market, forgeOf: (...args: Parameters<typeof market.forgeOf>) => (workedOut.forge++, market.forgeOf(...args)) }
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const market = {
  received: [['2026-11-25', 7]],
  trades: [],
  canReroll: true,
  subscribed: false,
  plusUntil: 0,
  today: '2026-11-25',
  behind: null,
  points: 1000,
  sell: vi.fn(),
  buyPack: vi.fn(),
  buyBetter: vi.fn(),
  daily: { packs: 10, rerolls: 10 },
  reroll: vi.fn(),
  buyPlus: vi.fn(),
  redeem: vi.fn(),
  addStar: vi.fn(),
  styles: [],
  stars: new Map(),
} as unknown as StampMarket

describe('The coins counting up', () => {
  // Each frame of the count drew the whole market again, its tiles worked out from the whole log each time: 88 ms a frame for a keen collector after a year (Docs/audit-2026-11-25.md H3).
  it('redraw only the number, not the market, at each frame', async () => {
    render(<Market market={market} onClose={vi.fn()} />)
    const before = workedOut.forge
    const sheet = screen.getByRole('dialog', { name: 'Market' })
    // Up from nothing, once the coin has landed.
    await waitFor(() => expect(within(sheet).getByText('1,000')).toBeTruthy(), { timeout: 4000 })
    expect(workedOut.forge - before).toBeLessThanOrEqual(1)
  })
})

describe('A tile opened out in the market', () => {
  // Seen on an iPhone in 1.10.16 (58): each panel, folded back into its tile, showed again whole for two frames before it went.
  // And as it folded, its words were squeezed into the tile with it: the box folds back empty now.
  it('folds back into its tile as an empty box, fading as it lands, and stays there till it goes, never whole again', async () => {
    await page.viewport(390, 820)
    render(<Market market={market} onClose={vi.fn()} />)
    const sheet = screen.getByRole('dialog', { name: 'Market' })
    await userEvent.click(within(sheet).getByRole('button', { name: /^Coins for writing/ }))
    const panel = await within(sheet).findByRole('region', { name: 'Coins for writing' })
    // Whole, and what's in it shown.
    const backButton = await within(panel).findByRole('button', { name: 'Back' })
    await Promise.all(panel.getAnimations({ subtree: true }).map((animation) => animation.finished))
    // What shows inside the panel as its folding back starts, and where it stands the moment that ends, before it's taken away.
    const started: string[][] = []
    const ended: { transform: string; opacity: string }[] = []
    const animate = Element.prototype.animate
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, ...args: Parameters<Element['animate']>) {
      if (this === panel) started.push([...panel.children].map((child) => getComputedStyle(child).visibility))
      const animation = animate.apply(this, args)
      if (this === panel) animation.addEventListener('finish', () => ended.push({ transform: getComputedStyle(panel).transform, opacity: getComputedStyle(panel).opacity }))
      return animation
    })
    await userEvent.click(backButton)
    await waitFor(() => expect(within(sheet).queryByRole('region', { name: 'Coins for writing' })).toBeNull())
    expect(started).toEqual([['hidden', 'hidden']])
    expect(ended).toHaveLength(1)
    expect(ended[0].transform).not.toBe('none')
    expect(ended[0].opacity).toBe('0')
  })

  // As it grew out of its tile, its header was squeezed in with it, a blur for a moment: it grows empty now, and what’s in it comes in once it’s whole.
  it('opens out of its tile as an empty box, and shows what’s in it once it’s whole, the way back focused', async () => {
    await page.viewport(390, 820)
    const started: string[][] = []
    const animate = Element.prototype.animate
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, ...args: Parameters<Element['animate']>) {
      if (this.getAttribute('role') === 'region') started.push([...this.children].map((child) => getComputedStyle(child).visibility))
      return animate.apply(this, args)
    })
    render(<Market market={market} onClose={vi.fn()} />)
    const sheet = screen.getByRole('dialog', { name: 'Market' })
    await userEvent.click(within(sheet).getByRole('button', { name: /^Coins for writing/ }))
    const panel = await within(sheet).findByRole('region', { name: 'Coins for writing' })
    expect(started).toEqual([['hidden', 'hidden']])
    await waitFor(() => expect([...panel.children].map((child) => getComputedStyle(child).visibility)).toEqual(['visible', 'visible']))
    await waitFor(() => expect(document.activeElement).toBe(within(panel).getByRole('button', { name: 'Back' })))
  })
})

describe('The Forge’s and Sell’s tiles', () => {
  // Docs/audit-2026-11-25.md, left from M10: a mythic stamp in their fans shimmered for as long as the market was open.
  it('draw their stamps still, and nothing of them moving with Motion at None', async () => {
    const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
    const twice = { ...market, received: [['2026-11-24', mythic], ['2026-11-25', mythic]] } as StampMarket
    render(<Market market={twice} onClose={vi.fn()} />)
    const tiles = [screen.getByRole('button', { name: /^Forge, / }), screen.getByRole('button', { name: /^Sell, 1 repeat/ })]
    for (const tile of tiles) {
      expect(tile.querySelector('svg[data-rarity="mythic"]')).not.toBeNull()
      expect(tile.querySelector('animate, animateTransform')).toBeNull()
    }
    cleanup()
    document.documentElement.dataset.motion = 'none'
    try {
      render(<Market market={twice} onClose={vi.fn()} />)
      for (const name of [/^Forge, /, /^Sell, 1 repeat/]) {
        const tile = screen.getByRole('button', { name }).parentElement!
        expect(tile.querySelector('animate, animateTransform')).toBeNull()
        expect(tile.getAnimations({ subtree: true }).every((animation) => animation.effect?.getComputedTiming().activeDuration === 0)).toBe(true)
      }
    } finally {
      delete document.documentElement.dataset.motion
    }
  })
})

// The audit of 2026-11-29.
// The audit of 12 December: Sell all asked before a legendary or mythic went, and one sold from its row didn't.
describe('Selling one repeat from its row', () => {
  const open = async (no: number) => {
    const sell = vi.fn()
    render(<Market market={{ ...market, sell, received: [['2026-11-24', no], ['2026-11-25', no]] } as StampMarket} onClose={vi.fn()} />)
    const sheet = screen.getByRole('dialog', { name: 'Market' })
    await userEvent.click(within(sheet).getByRole('button', { name: /^Sell, 1 repeat/ }))
    const panel = await within(sheet).findByRole('region', { name: 'Sell' })
    return { sell, row: await within(panel).findByRole('button', { name: new RegExp(`^Sell one copy of ${BOOK[no - 1].name} `) }), panel }
  }

  it('asks first when it’s mythic, and sells it only once asked', async () => {
    const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
    const { sell, row, panel } = await open(mythic)
    await userEvent.click(row)
    expect(sell).not.toHaveBeenCalled()
    expect(within(panel).getByText(`Sell one ${BOOK[mythic - 1].name}, a mythic stamp, for 500 coins? You keep one.`)).toBeTruthy()
    await userEvent.click(within(panel).getByRole('button', { name: 'Cancel' }))
    expect(sell).not.toHaveBeenCalled()
    await userEvent.click(row)
    await userEvent.click(within(panel).getByRole('button', { name: 'Sell' }))
    expect(sell).toHaveBeenCalledWith([mythic])
  })

  it('sells a common one at once, as before', async () => {
    const common = BOOK.findIndex(({ rarity }) => rarity === 'common') + 1
    const { sell, row } = await open(common)
    await userEvent.click(row)
    expect(sell).toHaveBeenCalledWith([common])
  })
})

describe('The market, read', () => {
  const rgb = (color: string) => (color.startsWith('#') ? [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) : color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number))
  const luminance = (color: string) => {
    const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  afterEach(() => applyTheme('light'))

  it('is headed by its name', () => {
    render(<Market market={market} onClose={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Market' })).toBeTruthy()
  })

  it('draws the Forge’s star at 3:1 on its tile in every theme', () => {
    render(<Market market={market} onClose={vi.fn()} />)
    const star = within(screen.getByRole('button', { name: /^Forge/ })).getByText('★')
    const tile = star.closest('.nib-bento-in')!
    for (const theme of ['light', 'dark', ...NAMED.map((one) => one.id)] as const) {
      applyTheme(theme)
      expect(contrast(getComputedStyle(star).color, getComputedStyle(tile).backgroundColor), theme).toBeGreaterThanOrEqual(3)
    }
  })

  it('says Today’s pick in white that reads on every pack’s colours', () => {
    render(<Market market={market} onClose={vi.fn()} />)
    const label = screen.getByText('Today’s pick')
    // And the lines under its name: what it is, and its odds.
    const words = [label, ...label.parentElement!.querySelectorAll('p')]
    expect(words).toHaveLength(3)
    for (const said of words) {
      expect(getComputedStyle(said).color).toBe('rgb(255, 255, 255)')
      for (const { wrapper } of RARITY_PACKS) for (const ground of [wrapper.from, wrapper.to]) expect(contrast('rgb(255, 255, 255)', ground)).toBeGreaterThanOrEqual(4.5)
    }
  })

  // The close of 2026-11-30: rung in the theme's ink, it was 1.8 to 2.9:1 on the pack's colours in the light themes.
  it('rings Buy on Today’s pick where the keyboard is, at 3:1 on every pack’s colours, in every theme', () => {
    render(<Market market={{ ...market, points: 5000 }} onClose={vi.fn()} />)
    const buy = screen.getByRole('button', { name: /^Buy today’s pick/ })
    for (const theme of ['light', 'dark', ...NAMED.map((one) => one.id)] as const) {
      applyTheme(theme)
      buy.focus({ focusVisible: true } as FocusOptions)
      const ring = getComputedStyle(buy)
      expect(ring.outlineStyle, theme).toBe('solid')
      for (const { wrapper } of RARITY_PACKS) for (const ground of [wrapper.from, wrapper.to]) expect(contrast(ring.outlineColor, ground), `${theme} on ${ground}`).toBeGreaterThanOrEqual(3)
    }
  })
})
