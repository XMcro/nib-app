// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SETTLE_MS } from './quiet'
import { ENDED_WITHIN, endedOffer, endingNotice, LOOK_MS, PAUSE_MS, SETTLE_DAYS, watchUpsell } from './upsell'

const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const START = Date.UTC(2026, 9, 1)
const touch = () => window.dispatchEvent(new Event('pointerdown'))

describe('endedOffer', () => {
  const state = { first: START, times: 0 }
  const until = START + 10 * DAY

  it('is for free days of Plus once they have ended, and lately', () => {
    expect(endedOffer(0, state, until)).toBe(false) // none ever had
    expect(endedOffer(until, state, until - 1)).toBe(false) // still on
    expect(endedOffer(until, state, until)).toBe(true)
    expect(endedOffer(until, state, until + ENDED_WITHIN - 1)).toBe(true)
    expect(endedOffer(until, state, until + ENDED_WITHIN)).toBe(false) // too long ago to bring up
  })

  it('is once for each run of days', () => {
    expect(endedOffer(until, { ...state, endedFor: until }, until + DAY)).toBe(false)
    const later = until + 20 * DAY
    expect(endedOffer(later, { ...state, endedFor: until }, later + DAY)).toBe(true)
  })
})

describe('endingNotice', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())
  // Local times: the words say the writer's own day and hour.
  const until = new Date(2026, 10, 21, 8, 30).getTime()

  it('tells of the end the day before, once for each run of days', () => {
    expect(endingNotice(until, until - DAY - 1)).toBeNull() // more than a day off
    expect(endingNotice(until, new Date(2026, 10, 20, 9, 0).getTime())).toMatch(/^Your days of Nib Plus end tomorrow at 8:30\sAM\.$/)
    expect(endingNotice(until, new Date(2026, 10, 20, 10, 0).getTime())).toBeNull() // told already
    const later = new Date(2026, 10, 28, 18, 0).getTime()
    expect(endingNotice(later, new Date(2026, 10, 28, 9, 0).getTime())).toMatch(/^Your days of Nib Plus end today at 6:00\sPM\.$/)
  })

  it('says nothing once they have ended, or without storage, where it would come up every launch', () => {
    expect(endingNotice(until, until)).toBeNull()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(endingNotice(until, until - HOUR)).toBeNull()
  })
})

describe('watchUpsell', () => {
  let stop = () => {}
  const stored = () => JSON.parse(localStorage.getItem('nib-upsell')!)
  // Free days of Plus that ended yesterday, offered on as most offers come up.
  const UNTIL = START - DAY
  /** Watched, and Nib touched as it opens, unless not `touched`. */
  const watch = (until = UNTIL, touched = true) => {
    const show = vi.fn((shown: () => void) => shown())
    stop = watchUpsell(show, () => until)
    if (touched) touch()
    return show
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    localStorage.clear()
  })

  afterEach(() => {
    stop()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  // Retired in 1.10.19 (copy draft §40): Plus came up after three days, then weekly, then monthly, whatever was asked for.
  // The owner's word, 14 December, before the merge: like the questions Nib asks once (lib/useUnprompted).
  it('waits for Nib to be touched this launch and left alone a moment', () => {
    const show = watch(UNTIL, false)
    vi.advanceTimersByTime(3 * PAUSE_MS)
    expect(show).not.toHaveBeenCalled()
    touch()
    vi.advanceTimersByTime(SETTLE_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(PAUSE_MS)
    expect(show).toHaveBeenCalledOnce()
  })

  // Found by the break test of 14 December, after the merge: offered on as it's answered, maybe long after it came up.
  it('keeps what was written while the offer was up, as it’s answered', () => {
    let answer = () => {}
    stop = watchUpsell((shown) => void (answer = shown), () => UNTIL)
    touch()
    vi.advanceTimersByTime(SETTLE_MS + PAUSE_MS)
    const later = START + DAY / 2
    expect(endingNotice(later, START)).not.toBeNull()
    answer()
    expect(stored()).toMatchObject({ endedFor: UNTIL, warnedFor: later })
  })

  it('never offers Plus of its own accord, however long Nib has been used, without free days of Plus that have ended', () => {
    localStorage.setItem('nib-upsell', JSON.stringify({ first: START - 400 * DAY, times: 0 }))
    const show = watch(0)
    vi.advanceTimersByTime(PAUSE_MS + 60 * DAY)
    expect(show).not.toHaveBeenCalled()
  })

  it('starts the clock on first look, for the first days (pastFirstDays)', () => {
    watch(0)
    vi.advanceTimersByTime(PAUSE_MS)
    expect(stored()).toEqual({ first: START + PAUSE_MS, times: 0 })
  })

  it('offers on free days of Plus a moment after opening once they have ended, even in the first days, and only once', () => {
    const show = watch()
    vi.advanceTimersByTime(PAUSE_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledOnce()
    expect(stored()).toEqual({ first: START + PAUSE_MS, times: 0, endedFor: UNTIL })
    // Not again for the same days.
    vi.advanceTimersByTime(LOOK_MS)
    expect(show).toHaveBeenCalledOnce()
  })

  it('looks again on the hour while Nib stays open, for days that end while it is', () => {
    const show = watch(START + LOOK_MS / 2)
    vi.advanceTimersByTime(PAUSE_MS)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(LOOK_MS)
    expect(show).toHaveBeenCalledOnce()
  })

  it('waits while someone is typing', () => {
    const show = watch()
    vi.advanceTimersByTime(PAUSE_MS - 100)
    document.body.appendChild(document.createElement('textarea')).dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
    vi.advanceTimersByTime(100)
    expect(show).not.toHaveBeenCalled()
    // Still to be said, so the next hourly look after a quiet minute says it.
    vi.advanceTimersByTime(LOOK_MS)
    expect(show).toHaveBeenCalledOnce()
  })

  it('never stacks on another dialog', () => {
    document.body.innerHTML = '<div role="dialog"></div>'
    const show = watch()
    vi.advanceTimersByTime(PAUSE_MS)
    expect(show).not.toHaveBeenCalled()
    expect(stored()?.endedFor).toBeUndefined()
  })

  it('looks again a moment after Nib comes back to the front', () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const show = watch()
    vi.advanceTimersByTime(PAUSE_MS)
    expect(show).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(PAUSE_MS)
    expect(show).toHaveBeenCalledOnce()
  })

  it('never shows without storage, where it would ask on every launch', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const show = watch()
    vi.advanceTimersByTime(SETTLE_DAYS * DAY + LOOK_MS)
    expect(show).not.toHaveBeenCalled()
  })

  it('doesn’t bring up free days that ended long ago', () => {
    const show = watch(START - ENDED_WITHIN)
    vi.advanceTimersByTime(PAUSE_MS)
    expect(show).not.toHaveBeenCalled()
  })

  // Its look passed, and then something else came up, or the App Store had nothing to sell.
  it('looks again for ended days whose offer didn’t come up', () => {
    const show = vi.fn<(shown: () => void) => void>()
    stop = watchUpsell(show, () => UNTIL)
    touch()
    vi.advanceTimersByTime(PAUSE_MS)
    expect(stored().endedFor).toBeUndefined()
    vi.advanceTimersByTime(LOOK_MS)
    expect(show).toHaveBeenCalledTimes(2)
    show.mock.calls[1][0]()
    expect(stored().endedFor).toBe(UNTIL)
  })

  it('stops looking when stopped', () => {
    const show = watch()
    stop()
    vi.advanceTimersByTime(PAUSE_MS + LOOK_MS)
    expect(show).not.toHaveBeenCalled()
  })
})
