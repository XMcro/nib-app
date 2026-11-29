// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countUp } from './countUp'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a count rising', () => {
  // Seen in 1.10.16 (57): on a device that had slept with Nib open, the day's coins showed a number far wider than their
  // card for half a second before counting up. The frames' clock had stopped while it slept and performance.now()'s hadn't.
  it('stays between its start and its end when the frames are timed by a clock hours behind performance.now()', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => frames.push(step))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const asleep = 12 * 3_600_000
    const shown: number[] = []
    countUp(100, 200, 900, 250, (count) => shown.push(count))
    vi.advanceTimersByTime(250)
    for (let i = 0; i < 120 && frames.length; i++) frames.shift()!(performance.now() - asleep + i * 16)
    expect(Math.min(...shown)).toBeGreaterThanOrEqual(100)
    expect(Math.max(...shown)).toBeLessThanOrEqual(200)
    expect(shown.at(-1)).toBe(200)
    // Rising all the way, never back.
    expect(shown.every((count, i) => i === 0 || count >= shown[i - 1])).toBe(true)
  })

  it('shows its end at once with no span, as with motion off', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => frames.push(step))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const shown: number[] = []
    countUp(100, 200, 0, 0, (count) => shown.push(count))
    vi.advanceTimersByTime(0)
    frames.shift()!(5000)
    expect(shown).toEqual([200])
    expect(frames).toHaveLength(0)
  })
})
