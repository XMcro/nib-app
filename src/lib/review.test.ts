// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Item } from '../db/db'
import { APART_DAYS, FIRST_DAYS, firstUse, firstWords, goodMoment, madeHere, rateNib, reviewAsked, reviewDue, threeWritten, writeReviewLink } from './review'

const DAY = 86_400_000
const NOON = new Date(2026, 10, 27, 12).getTime()

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('when Nib may ask for a review', () => {
  // A device that has had Nib long past its first week.
  beforeEach(() => firstUse(NOON - 400 * DAY))

  it('asks only after a good moment while Nib is open, not after it has been closed', () => {
    expect(reviewDue(NOON)).toBe(false)
    goodMoment()
    expect(reviewDue(NOON)).toBe(true)
    // Closed and opened again: a new session.
    sessionStorage.clear()
    expect(reviewDue(NOON)).toBe(false)
  })

  it('asks at most once in 120 days, and not again with the clock set back', () => {
    expect(APART_DAYS).toBe(120)
    goodMoment()
    reviewAsked(NOON - APART_DAYS * DAY + 1)
    expect(reviewDue(NOON)).toBe(false)
    reviewAsked(NOON - APART_DAYS * DAY)
    expect(reviewDue(NOON)).toBe(true)
    reviewAsked(NOON + 30 * DAY)
    expect(reviewDue(NOON)).toBe(false)
  })
})

// From the first day this device ran Nib with the review ask: imported or synced documents of years ago don't skip it.
describe('the first week', () => {
  it('is counted from the first use on this device, kept the first time', () => {
    goodMoment()
    expect(reviewDue(NOON)).toBe(false)
    firstUse(NOON - FIRST_DAYS * DAY + 1)
    firstUse(NOON - 400 * DAY)
    expect(reviewDue(NOON)).toBe(false)
    expect(reviewDue(NOON + 1)).toBe(true)
  })
})

describe('a new document’s first words', () => {
  const doc = (text: string, more: Partial<Item> = {}) =>
    ({ body: { type: 'doc', content: text ? [{ type: 'paragraph', content: [{ type: 'text', text }] }] : [{ type: 'paragraph' }] }, ...more }) as Item

  it('make the third with three documents of words, a locked one among them, and not an empty one', () => {
    expect(threeWritten([doc('One'), doc('Two'), doc('')])).toBe(false)
    expect(threeWritten([doc('One'), doc('  '), doc('Three')])).toBe(false)
    expect(threeWritten([doc('One'), doc('Two'), doc('', { vault: { salt: 's', sealed: 'x' } })])).toBe(true)
    expect(threeWritten([doc('One'), doc('Two'), doc('Three'), doc('')])).toBe(true)
  })

  it('are known for a document made here, once', () => {
    madeHere('a')
    expect(firstWords('b')).toBe(false)
    expect(firstWords('a')).toBe(true)
    expect(firstWords('a')).toBe(false)
  })
})

describe('rating Nib when asked to, from Help & about or Commands', () => {
  afterEach(() => void vi.restoreAllMocks())

  it('opens the App Store at its own sheet for writing a review, the Mac App Store on a Mac', () => {
    expect(writeReviewLink(false)).toBe('https://apps.apple.com/app/id6815422995?action=write-review')
    expect(writeReviewLink(true)).toBe('macappstore://apps.apple.com/app/id6815422995?action=write-review')
  })

  it('hands it to the system, out of Nib', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    rateNib()
    expect(open).toHaveBeenCalledWith(writeReviewLink(false), '_blank')
  })

  it('holds off Apple’s own prompt for as long as an ask would, so a writer who has just rated isn’t asked to', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    firstUse(NOON - 400 * DAY)
    goodMoment()
    expect(reviewDue(NOON)).toBe(true)
    vi.useFakeTimers({ now: NOON })
    rateNib()
    vi.useRealTimers()
    expect(reviewDue(NOON + DAY)).toBe(false)
    expect(reviewDue(NOON + (APART_DAYS - 1) * DAY)).toBe(false)
    expect(reviewDue(NOON + APART_DAYS * DAY)).toBe(true)
  })
})
