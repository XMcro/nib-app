// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { cheer, daysAway, hush, lineFor, passed, SAY_MS, saying, spoke, useCheer, useCheers, type Open } from './cheers'
import type { Item } from '../db/db'
import type { DailyGoal } from './goal'
import { firstUse, madeHere, reviewDue } from './review'
import type { Sprint, SprintDone } from './sprint'
import { localDay } from './time'

const DAY = 86_400_000
const NOON = new Date(2026, 10, 12, 12).getTime()
const daysAgo = (n: number) => localDay(NOON - n * DAY)
// As the app counts them, from now.
const daysBack = (n: number) => localDay(Date.now() - n * DAY)

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('nib-features', JSON.stringify({ stamps: true })) // stamps on (lib/features): these are theirs
  sessionStorage.clear()
  // A device long past the review's first week (lib/review).
  firstUse(Date.now() - 400 * DAY)
})
afterEach(() => hush())

describe('what the buddy says', () => {
  it('names the piece it welcomes you back to, cut short if it’s long, or says hello without one', () => {
    expect(lineFor({ kind: 'back', title: 'The Lighthouse' }, () => 0)).toBe('Welcome back. “The Lighthouse” is where you left off.')
    expect(lineFor({ kind: 'back', title: 'A'.repeat(60) }, () => 0)).toBe(`Welcome back. “${'A'.repeat(39)}…” is where you left off.`)
    expect(lineFor({ kind: 'back' }, () => 0.99)).toBe('Good to see you again.')
  })

  it('counts the milestone and the sprint as a writer reads them', () => {
    expect(lineFor({ kind: 'milestone', words: 1_000 })).toBe('1,000 words in this one. A real start.')
    expect(lineFor({ kind: 'milestone', words: 100_000 })).toBe('100,000 words in this one. Remarkable.')
    expect(lineFor({ kind: 'sprint', minutes: 25, written: 1_204 }, () => 0)).toBe('1,204 words in 25 minutes. Good sprint.')
    expect(lineFor({ kind: 'sprint', minutes: 15, written: 1 }, () => 0)).toBe('1 word in 15 minutes. Good sprint.')
    expect(lineFor({ kind: 'goal' }, () => 0)).toBe('That’s today’s goal met. Nicely done.')
  })
})

describe('when the buddy speaks', () => {
  it('counts the days since you last wrote, not today, nor days with nothing', () => {
    expect(daysAway({}, NOON)).toBeNull()
    expect(daysAway({ [daysAgo(5)]: 300, [daysAgo(0)]: 50 }, NOON)).toBe(5)
    expect(daysAway({ [daysAgo(5)]: 300, [daysAgo(2)]: 0 }, NOON)).toBe(5)
    expect(daysAway({ [daysAgo(1)]: 10 }, NOON)).toBe(1)
  })

  it('sees a piece pass the largest milestone it went by, once', () => {
    expect(passed(900, 1_100)).toBe(1_000)
    expect(passed(999, 1_000)).toBe(1_000)
    expect(passed(900, 6_000)).toBe(5_000)
    expect(passed(1_000, 1_200)).toBeNull()
    expect(passed(1_200, 900)).toBeNull()
  })

  it('says one thing a day, keeping the first that comes till it’s said', () => {
    const { result } = renderHook(() => useCheer())
    act(() => cheer({ kind: 'goal' }, NOON))
    const first = result.current
    expect(first).toMatch(/goal|words/i)
    act(() => cheer({ kind: 'milestone', words: 1_000 }, NOON))
    expect(result.current).toBe(first)
    act(() => spoke(NOON))
    expect(result.current).toBeNull()
    act(() => cheer({ kind: 'milestone', words: 1_000 }, NOON + DAY / 4))
    expect(result.current).toBeNull()
    act(() => cheer({ kind: 'milestone', words: 1_000 }, NOON + DAY))
    expect(result.current).toBe('1,000 words in this one. A real start.')
  })
})

// What comes up unasked waits for it (lib/useUnprompted): the review.
describe('while the buddy has something to say', () => {
  it('is a line waiting, or one by the corner till it has faded, and not one said later than now, the clock set back', () => {
    // A day of its own: the tests above have the buddy speak at NOON.
    const at = NOON + 30 * DAY
    expect(saying(at)).toBe(false)
    act(() => cheer({ kind: 'goal' }, at))
    expect(saying(at)).toBe(true)
    act(() => spoke(at))
    expect(saying(at + SAY_MS)).toBe(true)
    expect(saying(at + SAY_MS + 500)).toBe(false)
    expect(saying(at - 60 * 60 * 1000)).toBe(false)
  })
})

describe('what the buddy watches for', () => {
  type Seen = { on: boolean; ready: boolean; goal: DailyGoal | null; sprint: SprintDone | null; running: Sprint | null; open: Open | null; here: number; documents: () => readonly Item[] }
  const start: Seen = { on: true, ready: true, goal: null, sprint: null, running: null, open: null, here: 0, documents: () => [] }
  // A sprint under way, its end still to come, as Nib sees it.
  const underWay = (): Sprint => ({ endsAt: Date.now() + 60_000, written: 0 })
  function watch(first: Partial<Seen>, title?: string) {
    const said = renderHook(() => useCheer())
    const watched = renderHook((seen: Seen) => useCheers({ ...seen, last: () => title }), { initialProps: { ...start, ...first } })
    return { said: () => said.result.current, then: (next: Partial<Seen>) => act(() => watched.rerender({ ...start, ...first, ...next })) }
  }

  it('welcomes you back after three days away, with the piece last written in', () => {
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [daysBack(3)]: 400 }))
    expect(watch({}, 'The Lighthouse').said()).toMatch(/“The Lighthouse”/)
  })

  it('doesn’t, after two days, nor before the library is in', () => {
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [daysBack(2)]: 400 }))
    expect(watch({}).said()).toBeNull()
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [daysBack(9)]: 400 }))
    const later = watch({ ready: false })
    expect(later.said()).toBeNull()
    later.then({ ready: true })
    expect(later.said()).toMatch(/Welcome back|Good to see you/)
  })

  // Every device's days (lib/dayWords): the evening's writing on the Mac is no days away on the iPhone the next morning.
  it('doesn’t, after writing on another device in the days away', () => {
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [daysBack(9)]: 400 }))
    localStorage.setItem('nib-day-words', JSON.stringify({ macmacmacmac0002: { [daysBack(1)]: 300 } }))
    expect(watch({}).said()).toBeNull()
  })

  it('cheers the goal as it’s met, not one met already', () => {
    const met = watch({ goal: { goal: 500, written: 520, streak: 1 } })
    met.then({ goal: { goal: 500, written: 600, streak: 1 } })
    expect(met.said()).toBeNull()
    const meeting = watch({ goal: { goal: 500, written: 480, streak: 0 }, here: 100 })
    meeting.then({ goal: { goal: 500, written: 510, streak: 1 }, here: 130 })
    expect(meeting.said()).toMatch(/goal|words are in/i)
  })

  it('cheers a sprint as it ends with words in it, not one ended before', () => {
    const before = watch({ sprint: { minutes: 25, written: 300 } })
    before.then({ sprint: { minutes: 25, written: 300 } })
    expect(before.said()).toBeNull()
    const empty = watch({})
    empty.then({ sprint: { minutes: 15, written: 0 } })
    expect(empty.said()).toBeNull()
    const ending = watch({ running: underWay() })
    ending.then({ sprint: { minutes: 25, written: 640 } })
    expect(ending.said()).toMatch(/640 words/)
  })

  it('cheers a piece passing a milestone as you write, not one opened past it', () => {
    const opening = watch({ open: { id: 'a', words: 200 } })
    opening.then({ open: { id: 'b', words: 12_000 } })
    expect(opening.said()).toBeNull()
    const writing = watch({ open: { id: 'b', words: 9_950 }, here: 10 })
    writing.then({ open: { id: 'b', words: 10_020 }, here: 80 })
    expect(writing.said()).toBe('10,000 words in this one. That’s a proper body of work.')
  })

  it('keeps Nell’s sentence finished as it’s written past, and says so, even on a day it’s spoken already, once', () => {
    act(() => spoke())
    localStorage.setItem('nib-inkwell-finishing', JSON.stringify({ id: 'nell', words: 28 }))
    const other = watch({ open: { id: 'other', words: 10 } })
    other.then({ open: { id: 'other', words: 40 } })
    const opened = watch({ open: { id: 'nell', words: 28 } })
    expect(opened.said()).toBeNull()
    expect(localStorage.getItem('nib-inkwell-delivered')).toBeNull()
    opened.then({ open: { id: 'nell', words: 31 } })
    expect(localStorage.getItem('nib-inkwell-delivered')).toBe(localDay(Date.now()))
    expect(opened.said()).toBe('Delivered, at last. Nell would be glad: there’s a stamp for it with your keepsakes.')
    act(() => spoke())
    opened.then({ open: { id: 'nell', words: 40 } })
    expect(opened.said()).toBeNull()
  })

  // Stamps off (lib/features): the stamp is kept all the same, and not spoken of.
  it('with stamps off, says Nell’s sentence is delivered without a word of the stamp, which is kept', () => {
    localStorage.removeItem('nib-features')
    localStorage.setItem('nib-inkwell-finishing', JSON.stringify({ id: 'nell', words: 28 }))
    const opened = watch({ open: { id: 'nell', words: 28 } })
    opened.then({ open: { id: 'nell', words: 31 } })
    expect(localStorage.getItem('nib-inkwell-delivered')).toBe(localDay(Date.now()))
    expect(opened.said()).toBe('Delivered, at last. Nell would be glad.')
  })

  it('says nothing while it’s off, and forgets what it had to say when turned off', () => {
    const off = watch({ on: false, goal: { goal: 500, written: 480, streak: 0 }, here: 100 })
    off.then({ on: false, goal: { goal: 500, written: 510, streak: 1 }, here: 130 })
    expect(off.said()).toBeNull()
    const turned = watch({ goal: { goal: 500, written: 480, streak: 0 }, here: 100 })
    turned.then({ goal: { goal: 500, written: 510, streak: 1 }, here: 130 })
    expect(turned.said()).not.toBeNull()
    turned.then({ on: false, goal: { goal: 500, written: 510, streak: 1 }, here: 130 })
    expect(turned.said()).toBeNull()
  })

  // The same moments, kept for a review to be asked for at a pause (lib/review), whether the buddy is on or not.
  describe('for a review', () => {
    const moment = () => reviewDue(Date.now())
    const doc = (text: string) => ({ body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }) as Item
    const three = () => [doc('One'), doc('Two'), doc('Three')]

    it('keeps the goal met, a sprint ended and a piece past a milestone as good moments, the buddy on or off', () => {
      for (const on of [true, false]) {
        sessionStorage.clear()
        const goal = watch({ on, goal: { goal: 500, written: 480, streak: 0 }, here: 100 })
        expect(moment()).toBe(false)
        goal.then({ on, goal: { goal: 500, written: 510, streak: 1 }, here: 130 })
        expect(moment()).toBe(true)
        sessionStorage.clear()
        watch({ on, running: underWay() }).then({ on, sprint: { minutes: 25, written: 640 } })
        expect(moment()).toBe(true)
        sessionStorage.clear()
        watch({ on, open: { id: 'b', words: 990 }, here: 10 }).then({ on, open: { id: 'b', words: 1_010 }, here: 30 })
        expect(moment()).toBe(true)
      }
    })

    // Before the library is read the day has no words (lib/goal): the goal met already, found as it comes in, on this
    // device or another, is neither cheered nor kept. Seen on the iPhone simulator, 2026-11-28.
    it('cheers and keeps nothing for a goal met already, found as the library comes in', () => {
      const found = watch({ ready: false, goal: { goal: 400, written: 0, streak: 0 } })
      // The day's words on this device come in with the library.
      found.then({ ready: true, goal: { goal: 400, written: 441, streak: 1 }, here: 441 })
      expect(found.said()).toBeNull()
      expect(moment()).toBe(false)
      found.then({ ready: true, goal: { goal: 400, written: 460, streak: 1 }, here: 441 })
      expect(moment()).toBe(false)
    })

    it('keeps none for what was done already, an empty sprint, or a welcome back', () => {
      localStorage.setItem('nib-goal-calendar', JSON.stringify({ [daysBack(9)]: 400 }))
      const done = watch({ goal: { goal: 500, written: 520, streak: 1 }, sprint: { minutes: 25, written: 300 }, open: { id: 'b', words: 12_000 } })
      done.then({ goal: { goal: 500, written: 600, streak: 1 }, sprint: { minutes: 25, written: 300 }, open: { id: 'b', words: 12_050 } })
      expect(done.said()).toMatch(/Welcome back|Good to see you/)
      watch({}).then({ sprint: { minutes: 15, written: 0 } })
      expect(moment()).toBe(false)
    })

    // A goal or a milestone is the writer's when this device's words made it, as they wrote: not words come from
    // another device, a version restored, or a lower goal.
    it('keeps none for a goal met by another device’s words, or by lowering it, nor a milestone passed by words from elsewhere', () => {
      const synced = watch({ goal: { goal: 500, written: 480, streak: 0 }, here: 200 })
      synced.then({ goal: { goal: 500, written: 520, streak: 1 }, here: 200 })
      expect(synced.said()).toBeNull()
      watch({ goal: { goal: 1000, written: 600, streak: 0 }, here: 600 }).then({ goal: { goal: 500, written: 600, streak: 1 }, here: 600 })
      const piece = watch({ open: { id: 'b', words: 990 }, here: 50 })
      piece.then({ open: { id: 'b', words: 1_010 }, here: 50 })
      expect(piece.said()).toBeNull()
      expect(moment()).toBe(false)
    })

    // Its summary still shows (lib/sprint); it just isn't seen happen.
    it('keeps none for a sprint that ended while Nib was closed, found as it opens', () => {
      const found = watch({ running: { endsAt: Date.now() - 60_000, written: 300 } })
      found.then({ running: null, sprint: { minutes: 25, written: 300 } })
      expect(found.said()).toBeNull()
      expect(moment()).toBe(false)
    })

    it('keeps a new document’s first words as one with three written: a new writer’s third, or an older writer’s next', () => {
      madeHere('third')
      watch({ on: false, documents: three }).then({ open: { id: 'third', words: 3 } })
      expect(moment()).toBe(true)
      sessionStorage.clear()
      madeHere('next')
      watch({ documents: () => [...three(), ...three(), ...three()] }).then({ open: { id: 'next', words: 12 } })
      expect(moment()).toBe(true)
      // Saved first with no words in it, then written in.
      sessionStorage.clear()
      madeHere('blank')
      const blank = watch({ documents: three, open: { id: 'blank', words: 0 } })
      expect(moment()).toBe(false)
      blank.then({ open: { id: 'blank', words: 2 } })
      expect(moment()).toBe(true)
    })

    it('keeps none for a new document with fewer than three written, nor one made elsewhere or opened', () => {
      madeHere('second')
      const second = watch({ documents: () => [doc('One'), doc('Two')] })
      second.then({ open: { id: 'second', words: 5 } })
      // Its first words have been: a third arriving later doesn't make them so again.
      second.then({ open: { id: 'second', words: 9 }, documents: three })
      watch({ documents: three }).then({ open: { id: 'synced', words: 40 } })
      expect(moment()).toBe(false)
    })
  })
})
