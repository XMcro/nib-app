// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { STAMPS_SYNCED } from './collection'
import { useStamps } from './useStamps'

// How many times the coins are worked out from the whole log (lib/market pointsOf).
const workedOut = vi.hoisted(() => ({ points: 0 }))
vi.mock('./market', async (importOriginal) => {
  const market = await importOriginal<typeof import('./market')>()
  return { ...market, pointsOf: (...args: Parameters<typeof market.pointsOf>) => (workedOut.points++, market.pointsOf(...args)) }
})

describe('the day, as Nib knows it', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ now: new Date('2026-11-04T23:50:00') })
  })
  afterEach(() => void vi.useRealTimers())

  // A Mac that sleeps through midnight: the timer set for it hasn't run, and Nib is on the screen, so nothing else says so.
  it('moves within a minute of waking on a new day', () => {
    const { result } = renderHook(() => useStamps(false))
    expect(result.current.today).toBe('2026-11-04')
    vi.setSystemTime(new Date('2026-11-05T07:30:00'))
    act(() => void vi.advanceTimersByTime(60_000))
    expect(result.current.today).toBe('2026-11-05')
  })

  // Every stamp drawn reads it (lib/stars): a new one each render would draw them all again at every keystroke.
  it('keeps the stars the same till the stamps or trades change', () => {
    localStorage.setItem('nib-book', JSON.stringify([['2026-11-01', 191], ['2026-11-02', 191]]))
    localStorage.setItem('nib-trades', JSON.stringify([{ id: 's', day: '2026-11-03', sold: [], kind: 'star', gave: [191], earned: 200 }]))
    const { result, rerender } = renderHook(() => useStamps(false))
    const stars = result.current.stars
    expect(stars.get(191)).toBe(1)
    rerender()
    expect(result.current.stars).toBe(stars)
    localStorage.setItem('nib-trades', '[]')
    act(() => void window.dispatchEvent(new Event(STAMPS_SYNCED)))
    expect(result.current.stars.get(191)).toBeUndefined()
  })

  // The whole log is read for them (Docs/audit-2026-11-25.md H3): every render, it was 46 ms a render for a keen collector after a year.
  it('works out the coins, the days of Plus and the styles once a change of the stamps or trades, not every render', () => {
    localStorage.setItem('nib-book', JSON.stringify([['2026-11-01', 191], ['2026-11-02', 191]]))
    localStorage.setItem('nib-trades', JSON.stringify([{ id: 'sold', day: '2026-11-03', sold: [191] }]))
    const { result, rerender } = renderHook(() => useStamps(false))
    const { points, styles } = result.current.market
    expect(points).toBe(100)
    const before = workedOut.points
    rerender()
    rerender()
    expect(workedOut.points).toBe(before)
    expect(result.current.market.styles).toBe(styles)
    localStorage.setItem('nib-trades', '[]')
    act(() => void window.dispatchEvent(new Event(STAMPS_SYNCED)))
    expect(result.current.market.points).toBe(0)
    expect(workedOut.points).toBe(before + 1)
  })
})
