import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from 'vitest/browser'
import '../index.css'
import { resetLook, setLookPlus } from '../lib/look'
import type { StampMarket } from '../lib/marketActions'
import { StyleTiles } from './StyleTiles'

afterEach(() => {
  cleanup()
  resetLook()
  setLookPlus({ active: false, known: false })
})

describe('a style kept with coins', () => {
  // On a phone the offer came up under all thirteen tiles, out of sight, so a tap on a top-row style seemed to do nothing.
  it('brings its offer into view', async () => {
    setLookPlus({ active: false, known: true }, [])
    // A legendary's 60 spares sold: 6,000 coins, enough for a style.
    const market = {
      received: Array.from({ length: 61 }, (_, i): [string, number] => [new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 191]),
      trades: [{ id: 'sold', day: '2026-11-25', sold: Array<number>(60).fill(191) }],
      points: 6000,
      styles: [],
      buyStyle: vi.fn(() => true),
    } as unknown as StampMarket
    render(
      <div data-testid="pane" style={{ height: 260, overflowY: 'auto', width: 360 }}>
        <StyleTiles plus={false} market={market} onPlus={vi.fn()} />
      </div>,
    )
    const pane = screen.getByTestId('pane')
    await userEvent.click(screen.getByRole('radio', { name: 'Notebook, Nib Plus' }))
    const offer = await screen.findByRole('group', { name: 'Notebook, Nib Plus' })
    await expect.poll(() => offer.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom, { timeout: 2000 }).toBeLessThanOrEqual(1)
    expect(offer.getBoundingClientRect().top).toBeGreaterThanOrEqual(pane.getBoundingClientRect().top - 1)
    // Scrolled away and the same style tapped again: back into view.
    pane.scrollTop = 0
    await userEvent.click(screen.getByRole('radio', { name: 'Notebook, Nib Plus' }))
    await expect.poll(() => offer.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom, { timeout: 2000 }).toBeLessThanOrEqual(1)
  })
})

// Its name is in the accent, which read at 3.1 to 4.5:1 in five themes (the audit of 2026-11-29): the shade of it that reads.
describe('Blueprint’s tile', () => {
  it('has its name in an accent that reads on the paper in every theme', async () => {
    const { applyTheme, NAMED } = await import('../lib/theme')
    const rgb = (color: string) => color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number)
    const luminance = (color: string) => {
      const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    setLookPlus({ active: true, known: true })
    render(<StyleTiles plus onPlus={vi.fn()} />)
    const name = screen.getByText('Blueprint')
    try {
      for (const theme of ['light', 'dark', ...NAMED.map((one) => one.id)] as const) {
        applyTheme(theme)
        const [hi, lo] = [luminance(getComputedStyle(name).color), luminance(getComputedStyle(name.closest('button')!).backgroundColor)].sort((x, y) => y - x)
        expect((hi + 0.05) / (lo + 0.05), theme).toBeGreaterThanOrEqual(4.5)
      }
    } finally {
      applyTheme('light')
    }
  })
})
