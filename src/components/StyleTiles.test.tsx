// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetLook, setLookPlus, useChosenLook, useLook } from '../lib/look'
import { putBack, readTried } from '../lib/trying'
import { STYLE_PRICE, type Trade } from '../lib/market'
import type { StampMarket } from '../lib/marketActions'
import { StyleTiles, WallpaperTiles } from './StyleTiles'
import { Wallpaper } from './Wallpaper'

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
  act(() => putBack())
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

  // Tried on rather than asked for (the owner's word, 16 December 2026).
  it('without Plus or coins, are tried on at a tap: drawn, Plain still the one chosen, and Nib Plus not opened', async () => {
    const onPlus = show(false)
    expect(tiles().getByRole('radio', { name: 'Deco, Nib Plus' })).toBeTruthy()
    await userEvent.click(tiles().getByRole('radio', { name: 'Deco, Nib Plus' }))
    expect(onPlus).not.toHaveBeenCalled()
    expect(shown()).toBe('deco')
    expect(tiles().getByRole('radio', { checked: true }).getAttribute('aria-label')).toBe('Deco, Nib Plus')
    expect(chosen()).toBe('plain')
    expect(readTried().trials).toEqual([{ part: 'style', name: 'Deco', reason: 'Deco is one of the Nib Plus styles.' }])
    await userEvent.click(tiles().getByRole('radio', { name: 'Plain' }))
    expect(shown()).toBe('plain')
    expect(readTried().trials).toEqual([])
  })

  it('without Plus, offer to keep one for good with enough coins, and use it once kept', async () => {
    const market = marketWith({ points: STYLE_PRICE })
    show(false, market)
    await userEvent.click(tiles().getByRole('radio', { name: 'Notebook, Nib Plus' }))
    // Tried on meanwhile, the offer under the tiles.
    expect(shown()).toBe('notebook')
    expect(chosen()).toBe('plain')
    const offer = within(screen.getByRole('group', { name: 'Notebook, Nib Plus' }))
    await userEvent.click(offer.getByRole('button', { name: 'Keep it · 5,000' }))
    expect(market.buyStyle).toHaveBeenCalledWith('notebook')
    expect(chosen()).toBe('notebook')
    // Theirs now: no longer tried.
    expect(readTried().trials).toEqual([])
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

describe('the wallpapers in Settings', () => {
  const wallpapers = () => within(screen.getByRole('radiogroup', { name: 'Wallpapers' }))
  const shownWallpaper = () => renderHook(() => useLook()).result.current.wallpaper
  const chosenWallpaper = () => renderHook(() => useChosenLook()).result.current.wallpaper

  function showWallpapers(plus: boolean) {
    setLookPlus({ active: plus, known: true })
    render(<WallpaperTiles plus={plus} />)
  }

  it('are None and eight pictures, None chosen to begin with, each tile drawing its own', async () => {
    const { container } = render(<WallpaperTiles plus />)
    expect(wallpapers().getAllByRole('radio')).toHaveLength(9)
    expect(wallpapers().getByRole('radio', { checked: true }).getAttribute('aria-label')).toBe('None')
    await waitFor(() => expect(container.querySelectorAll('.nib-wallpaper svg').length).toBeGreaterThanOrEqual(8))
  })

  it('with Plus, change the wallpaper at a tap', async () => {
    showWallpapers(true)
    await userEvent.click(wallpapers().getByRole('radio', { name: 'Fern' }))
    expect(shownWallpaper()).toBe('fern')
  })

  it('without Plus, Ridgeline is free and the rest are tried on: drawn, Ridgeline still the one chosen', async () => {
    showWallpapers(false)
    await userEvent.click(wallpapers().getByRole('radio', { name: 'Ridgeline' }))
    expect(shownWallpaper()).toBe('ridgeline')
    await userEvent.click(wallpapers().getByRole('radio', { name: 'Waves, Nib Plus' }))
    expect(shownWallpaper()).toBe('waves')
    expect(wallpapers().getByRole('radio', { checked: true }).getAttribute('aria-label')).toBe('Waves, Nib Plus')
    expect(chosenWallpaper()).toBe('ridgeline')
    expect(readTried().trials).toEqual([{ part: 'wallpaper', name: 'Waves', reason: 'Waves is one of the Nib Plus wallpapers.' }])
    await userEvent.click(wallpapers().getByRole('radio', { name: 'Ridgeline' }))
    expect(readTried().trials).toEqual([])
  })
})

describe('a wallpaper', () => {
  // Waves fills with a pattern by id: two copies with the same ids would both
  // draw the first copy's, in its colours, or nothing if it's hidden.
  it('makes its ids its own, in each copy, and points only at its own', async () => {
    const { container } = render(
      <>
        <div data-copy="a"><Wallpaper id="waves" /></div>
        <div data-copy="b"><Wallpaper id="waves" /></div>
      </>,
    )
    await waitFor(() => expect(container.querySelectorAll('pattern')).toHaveLength(2))
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const copy of container.querySelectorAll('[data-copy]')) {
      const own = new Set([...copy.querySelectorAll('[id]')].map((element) => element.id))
      const pointed = [...copy.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1])
      expect(pointed.length).toBeGreaterThan(0)
      for (const id of pointed) expect(own.has(id)).toBe(true)
    }
  })
})
