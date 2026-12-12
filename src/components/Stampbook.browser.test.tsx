import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import '../index.css'
import type { StampMarket } from '../lib/marketActions'
import { applyTheme, NAMED } from '../lib/theme'
import { Stampbook } from './Stampbook'

// How many times what's been found is worked out from the whole log (lib/market gotOf).
const workedOut = vi.hoisted(() => ({ got: 0 }))
vi.mock('../lib/market', async (importOriginal) => {
  const market = await importOriginal<typeof import('../lib/market')>()
  return { ...market, gotOf: (...args: Parameters<typeof market.gotOf>) => (workedOut.got++, market.gotOf(...args)) }
})

afterEach(cleanup)

describe('the Stampbook searched', () => {
  // Every key typed drew the book again, what's been found worked out from the whole log each time (Docs/audit-2026-11-25.md H3).
  it('works out what’s been found once, not at every key', async () => {
    const market = { received: [['2026-11-24', 7]], trades: [], today: '2026-11-24', points: 0, sell: vi.fn() } as unknown as StampMarket
    render(<Stampbook stamps={[]} market={market} firstSteps={null} written={null} birthday={null} onto={null} onClose={vi.fn()} />)
    const before = workedOut.got
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search the Stampbook' }), 'gold')
    expect(workedOut.got).toBe(before)
  })
})

describe('the Stampbook’s buttons', () => {
  // With five-digit coins on an iPhone, past the contents, Close dropped to a line of its own under the words.
  it('stay together, Close at the right, with five-digit coins on a phone', async () => {
    await page.viewport(402, 874)
    const market = { received: [], trades: [], today: '2026-11-24', points: 31410, sell: vi.fn() } as unknown as StampMarket
    render(<Stampbook stamps={[]} market={market} firstSteps={null} written={null} birthday={null} onto={null} onClose={vi.fn()} />)
    const book = screen.getByRole('dialog', { name: 'Stampbook' })
    await userEvent.click(within(book).getByRole('button', { name: /^Common, / }))
    const back = await within(book).findByRole('button', { name: 'Back to Stampbook' })
    const market_ = within(book).getByRole('button', { name: 'Market, 31,410 coins' })
    const close = within(book).getByRole('button', { name: 'Close' })
    const middle = (button: HTMLElement) => button.getBoundingClientRect().top + button.getBoundingClientRect().height / 2
    for (const button of [back, market_]) expect(Math.abs(middle(button) - middle(close))).toBeLessThanOrEqual(1)
    // The header's padding is 16.
    expect(Math.abs(book.getBoundingClientRect().right - 1 - 16 - close.getBoundingClientRect().right)).toBeLessThanOrEqual(1)
  })
})

describe('a tale’s banner', () => {
  const luminance = (color: string) => {
    const [r, g, b] = color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => {
      const c = Number(v) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  // A see-through colour as drawn on a ground, by the browser itself: whatever it's written as (oklab, color-mix).
  const over = (tint: string, ground: string) => {
    const pen = document.createElement('canvas').getContext('2d')!
    pen.fillStyle = ground
    pen.fillRect(0, 0, 1, 1)
    pen.fillStyle = tint
    pen.fillRect(0, 0, 1, 1)
    const [r, g, b] = pen.getImageData(0, 0, 1, 1).data
    return `rgb(${r}, ${g}, ${b})`
  }

  // The audit of 2026-11-29: its words were white on the accent, which in Purple Green is a bright green (1.2:1), and in drcl another.
  // And the round after it: paper on the plain accent was worse than the white had been in five themes (the close of 2026-11-30).
  it('says its words in the paper’s colour on the accent, as every control on the accent does, at 4.5:1 in all 20 themes, Read too', async () => {
    const market = { received: [], trades: [], today: '2026-11-24', points: 0, sell: vi.fn() } as unknown as StampMarket
    render(<Stampbook stamps={[]} market={market} firstSteps={null} written={null} birthday={null} onto={null} onClose={vi.fn()} />)
    const book = screen.getByRole('dialog', { name: 'Stampbook' })
    await userEvent.click(within(book).getByRole('tab', { name: 'Series' }))
    await userEvent.click(within(book).getAllByRole('button', { name: / found, .* pages$/ })[0])
    await expect.poll(() => book.querySelector('[data-opens^="tale:"]')).not.toBeNull()
    const banner = book.querySelector<HTMLElement>('[data-opens^="tale:"]')!
    const paper = document.body.appendChild(document.createElement('div'))
    paper.className = 'bg-paper'
    try {
      for (const theme of ['light', 'dark', ...NAMED.map((one) => one.id)] as const) {
        applyTheme(theme)
        const words = getComputedStyle(banner.querySelector('span span')!).color
        const ground = getComputedStyle(banner).backgroundColor
        expect(words, theme).toBe(getComputedStyle(paper).backgroundColor)
        // On the accent's shade for words where the theme has one: on the accent itself, 3.1 to 4.5:1 in five themes.
        expect(contrast(words, ground), theme).toBeGreaterThanOrEqual(4.5)
        // Its pages open said as strongly: at 85% it was 2.7 to 4.3:1 in nine.
        const pages = [...banner.querySelectorAll<HTMLElement>('span span')].find((span) => /pages open$/.test(span.textContent!))!
        expect(getComputedStyle(pages).opacity, theme).toBe('1')
        expect(contrast(getComputedStyle(pages).color, ground), theme).toBeGreaterThanOrEqual(4.5)
        // And Read, on its tint of the banner.
        const read = [...banner.querySelectorAll<HTMLElement>('span')].find((span) => span.textContent === 'Read')!
        expect(contrast(getComputedStyle(read).color, over(getComputedStyle(read).backgroundColor, ground)), theme).toBeGreaterThanOrEqual(4.5)
      }
    } finally {
      paper.remove()
      applyTheme('light')
    }
  })
})
