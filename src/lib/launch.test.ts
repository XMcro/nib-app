// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'

const device = vi.hoisted(() => ({ touch: false }))
vi.mock('./platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./platform')>()),
  get touchApp() {
    return device.touch
  },
}))

const { LAUNCH_AWAY_MS, useLaunch } = await import('./launch')
const { launches } = await import('./feedback')

/** In the background `ms` by the clock, and back. */
function away(ms: number) {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  vi.setSystemTime(Date.now() + ms)
  delete (document as { visibilityState?: unknown }).visibilityState
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  localStorage.clear()
  device.touch = false
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// The owner's word, 14 December: a Mac app, or a browser's tab, may be left open for days.
describe('a launch, on a Mac and in a browser', () => {
  it('is begun afresh as Nib comes back after eight hours or more in the background, and counted as Nib opening is', () => {
    expect(LAUNCH_AWAY_MS).toBe(8 * 60 * 60 * 1000)
    const { result } = renderHook(() => useLaunch())
    const first = result.current
    away(LAUNCH_AWAY_MS - 60_000)
    expect(result.current).toBe(first)
    expect(launches()).toBe(0)
    away(LAUNCH_AWAY_MS)
    expect(result.current).toBe(first + 1)
    expect(launches()).toBe(1)
  })

  // Found by the break test of 14 December: a Mac's page isn't told it's away while the Mac sleeps or is locked, or while
  // Nib sits behind another app (NibLockPlugin, useReadAloud): eight hours with nothing done in Nib are as many away.
  it('is begun afresh by the first thing done in Nib after eight hours with nothing done in it, its page never hidden', () => {
    const { result } = renderHook(() => useLaunch())
    const first = result.current
    const done = (type: string) => act(() => void window.dispatchEvent(new Event(type)))
    vi.setSystemTime(Date.now() + LAUNCH_AWAY_MS - 60_000)
    done('keydown')
    vi.setSystemTime(Date.now() + LAUNCH_AWAY_MS - 60_000)
    done('pointermove')
    vi.setSystemTime(Date.now() + LAUNCH_AWAY_MS - 60_000)
    done('wheel')
    expect(result.current).toBe(first)
    expect(launches()).toBe(0)
    vi.setSystemTime(Date.now() + LAUNCH_AWAY_MS)
    done('pointerdown')
    expect(result.current).toBe(first + 1)
    expect(launches()).toBe(1)
  })

  it('is counted once, however much of Nib minds it', () => {
    const one = renderHook(() => useLaunch())
    const other = renderHook(() => useLaunch())
    away(LAUNCH_AWAY_MS)
    expect(one.result.current).toBe(other.result.current)
    expect(launches()).toBe(1)
  })
})

it('on an iPhone or an iPad, is only Nib opened', () => {
  device.touch = true
  const { result } = renderHook(() => useLaunch())
  const first = result.current
  away(3 * LAUNCH_AWAY_MS)
  vi.setSystemTime(Date.now() + 3 * LAUNCH_AWAY_MS)
  act(() => void window.dispatchEvent(new Event('pointerdown')))
  expect(result.current).toBe(first)
  expect(launches()).toBe(0)
})
