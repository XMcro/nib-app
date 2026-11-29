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
