// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import type { StampMarket } from './marketActions'

/**
 * Coins for writing with stamps on and off (lib/features): off, they're earned all the same, not said, and counted as
 * kept while off (lib/keptOff); and the day's words are kept for the writer's other devices either way.
 */

const shared = vi.hoisted(() => ({ shareWords: vi.fn() }))
vi.mock('./dayWords', async (actual) => ({ ...(await actual<typeof import('./dayWords')>()), shareWords: shared.shareWords }))

const { useWritingCoins } = await import('./useWritingCoins')
const { forgetKeptOff, takeKeptOff } = await import('./keptOff')

const earn = vi.fn(() => ({ got: [{ id: 'words:2026-12-12:1', day: '2026-12-12', sold: [], kind: 'words', earned: 5 }], trades: [] }))
const market = { earn } as unknown as StampMarket
const say = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  forgetKeptOff()
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('coins for writing', () => {
  it('with stamps on, are earned and said a moment after the day’s words stop moving', () => {
    renderHook(() => useWritingCoins({ enabled: true, saying: true, written: 120, today: '2026-12-12', market, say }))
    act(() => void vi.advanceTimersByTime(1600))
    expect(earn).toHaveBeenCalledTimes(1)
    expect(say).toHaveBeenCalledTimes(1)
    expect(say.mock.calls[0][0]).toMatchObject({ coins: true })
  })

  it('with stamps off, are earned all the same, not said, and counted as kept while off; the words kept for the other devices', () => {
    renderHook(() => useWritingCoins({ enabled: true, saying: false, written: 120, today: '2026-12-12', market, say }))
    act(() => void vi.advanceTimersByTime(1600))
    expect(earn).toHaveBeenCalledTimes(1)
    expect(say).not.toHaveBeenCalled()
    expect(takeKeptOff()).toEqual({ stamps: 0, rare: 0, coins: 5 })
    expect(shared.shareWords).toHaveBeenCalledWith('2026-12-12', 120, expect.anything())
  })
})
