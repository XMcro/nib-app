import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import '../index.css'
import type { StampMarket } from '../lib/marketActions'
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
