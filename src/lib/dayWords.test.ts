// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepStamps, readDayWords } from './collection'
import { calendarEverywhere, shareWords } from './dayWords'
import { addDays } from './earning'

/**
 * Each device's words of each day, kept for the others (lib/dayWords): for coins for writing, and for the goal, its
 * streak, the calendar, the stats and the year's card, which count every device's.
 */

const TODAY = '2026-11-27'
const IPAD = 'ipadipadipad0001'
const MAC = 'macmacmacmac0002'
const mine = () => Object.values(readDayWords())[0]

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})
afterEach(() => {
  vi.runOnlyPendingTimers()
  vi.useRealTimers()
})

describe('this device’s words, shared', () => {
  it('are its calendar’s, as far back as it keeps (400 days), each to the 50 below, and today’s as written so far', () => {
    const calendar = { [addDays(TODAY, -400)]: 900, [addDays(TODAY, -399)]: 1240, [addDays(TODAY, -30)]: 40, [addDays(TODAY, -1)]: 610 }
    shareWords(TODAY, 333, calendar)
    expect(mine()).toEqual({ [addDays(TODAY, -399)]: 1200, [addDays(TODAY, -1)]: 600, [TODAY]: 300 })
  })

  it('are never less of a day than shared already: every device keeps the more, so less would only come back', () => {
    shareWords(TODAY, 700, {})
    // As Nib opens, before the library is in: nothing written today, as far as it knows yet.
    shareWords(TODAY, 0, { [TODAY]: 0 })
    expect(mine()).toEqual({ [TODAY]: 700 })
  })
})

describe('every device’s calendar', () => {
  it('is this device’s, exactly, with each other device’s words added, day by day', () => {
    shareWords(TODAY, 300, { [TODAY]: 300 })
    keepStamps({ words: { ...readDayWords(), [IPAD]: { [TODAY]: 400, [addDays(TODAY, -200)]: 1000 }, [MAC]: { [TODAY]: 50 } } })
    // This device's own, as its calendar has them, not as shared.
    expect(calendarEverywhere({ [TODAY]: 320, [addDays(TODAY, -3)]: 90 })).toEqual({ [TODAY]: 770, [addDays(TODAY, -3)]: 90, [addDays(TODAY, -200)]: 1000 })
  })
})
