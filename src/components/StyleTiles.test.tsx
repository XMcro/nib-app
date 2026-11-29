// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetLook, setLookPlus, useChosenLook, useLook } from '../lib/look'
import { STYLE_PRICE, type Trade } from '../lib/market'
import type { StampMarket } from '../lib/marketActions'
import { StyleTiles } from './StyleTiles'

const tiles = () => within(screen.getByRole('radiogroup', { name: 'Styles' }))
const shown = () => renderHook(() => useLook()).result.current.style
const chosen = () => renderHook(() => useChosenLook()).result.current.style

/** Coins from selling: a legendary's spares, enough for the style or not. */
function marketWith({ points, fromCodes = 0, kept = [], buys = true }: { points: number; fromCodes?: number; kept?: string[]; buys?: boolean }) {
  const trades: Trade[] = fromCodes ? [{ id: 'code:x', day: '2026-11-25', sold: [], kind: 'code', earned: fromCodes }] : []
  const market = {
    received: Array.from({ length: (points - fromCodes) / 100 + 1 }, (_, i): [string, number] => [new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 191]),
    trades: [...trades, ...(points - fromCodes > 0 ? [{ id: 'sold', day: '2026-11-25', sold: Array<number>((points - fromCodes) / 100).fill(191) }] : [])],
    points,
    styles: kept,
    buyStyle: vi.fn(() => buys),
  } as unknown as StampMarket
  return market
}

function show(plus: boolean, market?: StampMarket) {
  setLookPlus({ active: plus, known: true }, market?.styles)
  const onPlus = vi.fn()
  render(<StyleTiles plus={plus} market={market} onPlus={onPlus} />)
  return onPlus
}

afterEach(() => {
  cleanup()
  resetLook()
  setLookPlus({ active: false, known: false })
})

describe('the styles in Settings', () => {
  it('are all thirteen, Plain chosen to begin with', () => {
    show(true)
    expect(tiles().getAllByRole('radio')).toHaveLength(13)
    expect(tiles().getByRole('radio', { checked: true }).getAttribute('aria-label')).toBe('Plain')
  })

  it('with Plus, change the style at a tap', async () => {
    show(true)
    await userEvent.click(tiles().getByRole('radio', { name: 'Typewriter' }))
    expect(shown()).toBe('typewriter')
  })

  it('without Plus or coins, lead to Nib Plus, and Plain stays', async () => {
    const onPlus = show(false)
    expect(tiles().getByRole('radio', { name: 'Deco, Nib Plus' })).toBeTruthy()
    await userEvent.click(tiles().getByRole('radio', { name: 'Deco, Nib Plus' }))
    expect(onPlus).toHaveBeenCalled()
    expect(chosen()).toBe('plain')
  })

  it('without Plus, offer to keep one for good with enough coins, and use it once kept', async () => {
    const market = marketWith({ points: STYLE_PRICE })
    show(false, market)
    await userEvent.click(tiles().getByRole('radio', { name: 'Notebook, Nib Plus' }))
    const offer = within(screen.getByRole('group', { name: 'Notebook, Nib Plus' }))
    await userEvent.click(offer.getByRole('button', { name: 'Keep it · 5,000' }))
    expect(market.buyStyle).toHaveBeenCalledWith('notebook')
    expect(chosen()).toBe('notebook')
    expect(screen.queryByRole('group', { name: 'Notebook, Nib Plus' })).toBeNull()
  })

  it('say how many coins are still to go, and that coins from codes don’t count', async () => {
    show(false, marketWith({ points: STYLE_PRICE, fromCodes: 1000 }))
    await userEvent.click(tiles().getByRole('radio', { name: 'Pixel, Nib Plus' }))
    expect(screen.getByText(/1,000 more coins to go: coins from codes buy packs and re-rolls, not styles/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Keep it · 5,000' })).toHaveProperty('disabled', true)
  })

  it('say so when the coins went meanwhile', async () => {
    show(false, marketWith({ points: STYLE_PRICE, buys: false }))
    await userEvent.click(tiles().getByRole('radio', { name: 'Glass, Nib Plus' }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep it · 5,000' }))
    expect(screen.getByText(/couldn’t be bought/)).toBeTruthy()
    expect(chosen()).toBe('plain')
  })

  it('keep a style kept with coins open without Plus, and draw it', async () => {
    show(false, marketWith({ points: 0, kept: ['sketch'] }))
    await userEvent.click(tiles().getByRole('radio', { name: 'Sketch, kept' }))
    expect(shown()).toBe('sketch')
    act(() => setLookPlus({ active: false, known: true }, []))
    expect(shown()).toBe('plain')
  })
})
