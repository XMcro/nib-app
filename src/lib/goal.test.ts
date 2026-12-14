// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { JSONContent } from '@tiptap/react'
import { db, type Item } from '../db/db'
import * as items from '../db/items'
import { asGoal, describeGoal, perDay } from './documentGoal'
import { readCalendar, recordDay, streakAfter, streakRecord, useDailyGoal } from './goal'
import { STAMPS_SYNCED, WORDS_KEPT } from './collection'
import { cardToOffer, rememberCardOffered } from './yearCard'
import { KEEP_DAYS, readFolders, readHours } from './writingStats'
import { useSprint } from './sprint'
import { cutHere, draftBegun, leftOut, notWrittenHere, pastedHere, startedHere, wordsToday } from './writtenHere'
import { localDay } from './time'

const words = (n: number): JSONContent => ({
  type: 'doc',
  content: n ? [{ type: 'paragraph', content: [{ type: 'text', text: Array.from({ length: n }, () => 'word').join(' ') }] }] : [],
})
const doc = (id: string, n: number, createdAt: number): Item => ({ id, kind: 'page', body: words(n), createdAt, updatedAt: createdAt, version: 1 })

// Local noon, so a day either side is a calendar day either side.
const MONDAY = new Date(2026, 8, 21, 12).getTime()
const DAY = 86_400_000
const LAST_WEEK = MONDAY - 7 * DAY

beforeEach(async () => {
  localStorage.clear()
  await db.items.clear()
})

describe('wordsToday', () => {
  it('counts what was added to older documents today, from where each stood when the day began', () => {
    expect(wordsToday([doc('a', 100, LAST_WEEK), doc('b', 40, LAST_WEEK)], MONDAY)).toBe(0)
    expect(wordsToday([doc('a', 130, LAST_WEEK), doc('b', 60, LAST_WEEK)], MONDAY + 1000)).toBe(50)
  })

  it('counts everything typed into a document started in the editor, including what was typed before its first save', () => {
    wordsToday([], MONDAY)
    startedHere('new', MONDAY)
    expect(wordsToday([doc('new', 12, MONDAY)], MONDAY + 1000)).toBe(12)
    expect(wordsToday([doc('new', 75, MONDAY)], MONDAY + 2000)).toBe(75)
  })

  it('still counts it when the count happened to run before the editor said so', () => {
    expect(wordsToday([doc('new', 12, MONDAY)], MONDAY)).toBe(0)
    startedHere('new', MONDAY)
    expect(wordsToday([doc('new', 12, MONDAY)], MONDAY + 1000)).toBe(12)
  })

  it('does not count a document that arrives already written: imported, duplicated or synced', () => {
    wordsToday([], MONDAY)
    expect(wordsToday([doc('imported', 1600, MONDAY), doc('synced', 2000, LAST_WEEK)], MONDAY + 1000)).toBe(0)
    expect(wordsToday([doc('imported', 1610, MONDAY), doc('synced', 2000, LAST_WEEK)], MONDAY + 2000)).toBe(10)
  })

  it('never goes below zero for a document cut down, so cutting does not undo writing elsewhere', () => {
    wordsToday([doc('a', 100, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY)
    expect(wordsToday([doc('a', 20, LAST_WEEK), doc('b', 130, LAST_WEEK)], MONDAY + 1000)).toBe(30)
  })

  // Synced in, they were counted as written here; hidden by a lock, they
  // took the day's writing in that note away.
  it('counts neither words synced in from another device nor words a lock hides', () => {
    wordsToday([doc('a', 100, LAST_WEEK)], MONDAY)
    expect(wordsToday([doc('a', 130, LAST_WEEK)], MONDAY + 1000)).toBe(30)
    notWrittenHere('a', 200, MONDAY + 2000)
    expect(wordsToday([doc('a', 330, LAST_WEEK)], MONDAY + 2000)).toBe(30)
    notWrittenHere('a', -330, MONDAY + 3000)
    expect(wordsToday([doc('a', 0, LAST_WEEK)], MONDAY + 3000)).toBe(30)
  })

  // Docs/audit-2026-11-25.md M4: a chapter moved to another page was paid as 2,600 words written.
  it('counts neither words pasted in nor a passage moved by cut and paste, within a document or to another', () => {
    wordsToday([doc('a', 2600, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY)
    // 300 typed into the chapter, then all of it cut and pasted into the other page, and 250 typed there.
    expect(wordsToday([doc('a', 2900, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY + 1000)).toBe(300)
    cutHere('a', 2900, 'the chapter')
    expect(wordsToday([doc('a', 0, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY + 2000)).toBe(0)
    pastedHere('b', 2900, { text: 'the chapter', now: MONDAY + 3000 })
    expect(wordsToday([doc('a', 0, LAST_WEEK), doc('b', 3000, LAST_WEEK)], MONDAY + 3000)).toBe(300)
    expect(wordsToday([doc('a', 0, LAST_WEEK), doc('b', 3250, LAST_WEEK)], MONDAY + 4000)).toBe(550)
    // Pasted again: a copy, not written.
    pastedHere('b', 2900, { text: 'the chapter', now: MONDAY + 5000 })
    expect(wordsToday([doc('a', 0, LAST_WEEK), doc('b', 6150, LAST_WEEK)], MONDAY + 5000)).toBe(550)
    // A paragraph moved within a document: as it was.
    cutHere('b', 50, 'a paragraph')
    pastedHere('b', 50, { text: 'a paragraph', now: MONDAY + 6000 })
    expect(wordsToday([doc('a', 0, LAST_WEEK), doc('b', 6150, LAST_WEEK)], MONDAY + 6000)).toBe(550)
    // Words from somewhere else altogether.
    pastedHere('a', 700, { text: 'from elsewhere', now: MONDAY + 7000 })
    expect(wordsToday([doc('a', 700, LAST_WEEK), doc('b', 6150, LAST_WEEK)], MONDAY + 7000)).toBe(550)
    // Dropped in: not written here, and no cut is put back by it.
    cutHere('b', 100, 'more')
    pastedHere('a', 100, { dropped: true, now: MONDAY + 8000 })
    expect(wordsToday([doc('a', 800, LAST_WEEK), doc('b', 6050, LAST_WEEK)], MONDAY + 8000)).toBe(450)
  })

  // Docs/audit-2026-11-25.md, left from M4: anything pasted after a cut gave the cut words back, as though they'd been moved.
  it('gives words cut back only to a paste of what was cut', () => {
    wordsToday([doc('a', 500, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY)
    // 300 typed into the one, then 200 of them cut, and something else pasted into the other.
    expect(wordsToday([doc('a', 800, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY + 1000)).toBe(300)
    cutHere('a', 200, 'two hundred of them')
    pastedHere('b', 200, { text: 'two hundred others', now: MONDAY + 2000 })
    expect(wordsToday([doc('a', 600, LAST_WEEK), doc('b', 300, LAST_WEEK)], MONDAY + 2000)).toBe(100)
    // Within a document too.
    cutHere('a', 50, 'fifty of them')
    pastedHere('a', 50, { text: 'fifty others', now: MONDAY + 3000 })
    expect(wordsToday([doc('a', 600, LAST_WEEK), doc('b', 300, LAST_WEEK)], MONDAY + 3000)).toBe(50)
    // What was cut, pasted elsewhere, then something else: only the first is a move.
    cutHere('a', 50, 'fifty more')
    pastedHere('b', 50, { text: 'fifty more', now: MONDAY + 4000 })
    pastedHere('b', 50, { text: 'fifty besides', now: MONDAY + 5000 })
    expect(wordsToday([doc('a', 550, LAST_WEEK), doc('b', 400, LAST_WEEK)], MONDAY + 5000)).toBe(50)
  })

  // Docs/audit-2026-11-25.md, left from M4: undone, a paste stayed out of the count, and took as many words typed with it.
  it('puts the words a paste left out back in the count as it’s undone, and leaves them out again as it’s redone', () => {
    wordsToday([doc('a', 100, LAST_WEEK), doc('b', 100, LAST_WEEK)], MONDAY)
    // 40 typed into each; 30 of the one's cut and pasted into the other.
    cutHere('a', 30, 'thirty')
    const pasted = pastedHere('b', 30, { text: 'thirty', now: MONDAY + 1000 })!
    expect(wordsToday([doc('a', 110, LAST_WEEK), doc('b', 170, LAST_WEEK)], MONDAY + 1000)).toBe(80)
    // Undone: back out of the other, as though only cut.
    leftOut('b', pasted, false, MONDAY + 2000)
    expect(wordsToday([doc('a', 110, LAST_WEEK), doc('b', 140, LAST_WEEK)], MONDAY + 2000)).toBe(50)
    leftOut('b', pasted, true, MONDAY + 3000)
    expect(wordsToday([doc('a', 110, LAST_WEEK), doc('b', 170, LAST_WEEK)], MONDAY + 3000)).toBe(80)
  })

  it('counts a new document from the words pasted into it before its first save, and only its own', () => {
    wordsToday([], MONDAY)
    draftBegun()
    pastedHere(null, 600, { now: MONDAY })
    startedHere('new', MONDAY)
    expect(wordsToday([doc('new', 650, MONDAY)], MONDAY + 1000)).toBe(50)
    // One pasted into and left unsaved: nothing of it is taken from the next.
    draftBegun()
    pastedHere(null, 300, { now: MONDAY + 2000 })
    draftBegun()
    startedHere('next', MONDAY + 3000)
    expect(wordsToday([doc('new', 650, MONDAY), doc('next', 20, MONDAY)], MONDAY + 3000)).toBe(70)
  })

  it('starts again the next day', () => {
    wordsToday([doc('a', 100, LAST_WEEK)], MONDAY)
    expect(wordsToday([doc('a', 300, LAST_WEEK)], MONDAY + 1000)).toBe(200)
    expect(wordsToday([doc('a', 300, LAST_WEEK)], MONDAY + DAY)).toBe(0)
    expect(wordsToday([doc('a', 310, LAST_WEEK)], MONDAY + DAY + 1000)).toBe(10)
  })
})

describe('streakAfter', () => {
  it('counts days in a row the goal was met, and holds through the next day until it is missed', () => {
    expect(streakAfter(100, 500, MONDAY)).toBe(0)
    expect(streakAfter(500, 500, MONDAY)).toBe(1)
    expect(streakAfter(900, 500, MONDAY)).toBe(1) // once per day
    expect(streakAfter(0, 500, MONDAY + DAY)).toBe(1) // Tuesday, not written yet: the run is still alive
    expect(streakAfter(600, 500, MONDAY + DAY)).toBe(2)
    expect(streakAfter(0, 500, MONDAY + 3 * DAY)).toBe(0) // Wednesday was missed
    expect(streakAfter(500, 500, MONDAY + 3 * DAY)).toBe(1)
  })

  // Every device's words (lib/dayWords calendarEverywhere): a day met on the Mac is met here too, though this device never saw it.
  it('carries the run through days met on other devices', () => {
    expect(streakAfter(500, 500, MONDAY)).toBe(1)
    const tuesday = { [localDay(MONDAY + DAY)]: 600 }
    expect(streakAfter(0, 500, MONDAY + 2 * DAY, tuesday)).toBe(2) // Wednesday, not written yet
    expect(streakRecord()).toEqual({ last: localDay(MONDAY + DAY), count: 2 })
    expect(streakAfter(500, 500, MONDAY + 2 * DAY, tuesday)).toBe(3)
    expect(streakRecord()).toEqual({ last: localDay(MONDAY + 2 * DAY), count: 3 })
  })

  it('takes in the days before a run begun here, met on another device and come since', () => {
    expect(streakAfter(500, 500, MONDAY)).toBe(1)
    expect(streakAfter(500, 500, MONDAY, { [localDay(MONDAY - DAY)]: 500, [localDay(MONDAY - 2 * DAY)]: 800, [localDay(MONDAY - 3 * DAY)]: 100 })).toBe(3)
  })

  it('keeps the days a run was met by, at the goal they were met at', () => {
    streakAfter(300, 300, MONDAY)
    expect(streakAfter(300, 300, MONDAY + DAY)).toBe(2)
    expect(streakAfter(500, 500, MONDAY + 2 * DAY, { [localDay(MONDAY)]: 300, [localDay(MONDAY + DAY)]: 300 })).toBe(3)
  })

  it('keeps the run whole while the device’s date is behind its last day: a flight west, or the clock set back', () => {
    localStorage.setItem('nib-goal-streak', JSON.stringify({ last: localDay(MONDAY), count: 60 }))
    const week = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [localDay(MONDAY - (i + 2) * DAY), 1000]))
    expect(streakAfter(0, 1000, MONDAY - DAY, week)).toBe(60)
    expect(streakRecord()).toEqual({ last: localDay(MONDAY), count: 60 })
  })

  it('uses the writer’s own calendar day', () => {
    expect(localDay(new Date(2026, 8, 21, 23, 59).getTime())).toBe('2026-09-21')
    expect(localDay(new Date(2026, 8, 22, 0, 1).getTime())).toBe('2026-09-22')
  })
})

describe('useDailyGoal', () => {
  it('recounts when a new document is marked after its save was already counted', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') }) // noon: the test's days can't change under it
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal', '20')
    const typed = doc('new', 12, Date.now())
    const { result } = renderHook(() => useDailyGoal([typed], [], true))
    expect(result.current[0]!.written).toBe(0) // first seen with its words already in
    act(() => startedHere('new'))
    expect(result.current[0]!.written).toBe(12)
  })

  it('counts today’s words on every device towards the goal, and its run, as they come; and this one’s own for its coins', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal', '500')
    const page = doc('a', 100, LAST_WEEK)
    const { result, rerender } = renderHook(({ pages }) => useDailyGoal([], pages, true), { initialProps: { pages: [page] } })
    rerender({ pages: [{ ...page, body: words(300) }] })
    expect(result.current[0]).toEqual({ goal: 500, written: 200, streak: 0 })
    // The iPad's, yesterday's and today's, come by iCloud or sync (lib/collection's day words).
    act(() => {
      localStorage.setItem('nib-day-words', JSON.stringify({ ipadipadipad0001: { '2026-11-03': 600, '2026-11-04': 300 } }))
      window.dispatchEvent(new Event(STAMPS_SYNCED))
    })
    expect(result.current[0]).toEqual({ goal: 500, written: 500, streak: 2 })
    expect(result.current[3]).toBe(200)
    expect(result.current[4]).toBe(500)
  })

  it('shows nothing without Plus, or with no goal set', () => {
    localStorage.setItem('nib-goal', '20')
    expect(renderHook(() => useDailyGoal([], [], false)).result.current[0]).toBeNull()
    localStorage.setItem('nib-goal', '0')
    expect(renderHook(() => useDailyGoal([], [], true)).result.current[0]).toBeNull()
  })
})

describe('a document’s goal', () => {
  it('spreads what is left over the days to the deadline, counting today', () => {
    expect(perDay({ words: 5000, deadline: '2026-09-24' }, 1240, MONDAY)).toBe(940) // 3,760 over Mon–Thu
    expect(perDay({ words: 5000, deadline: '2026-09-21' }, 1240, MONDAY)).toBe(3760) // due today: all of it
    expect(perDay({ words: 5000, deadline: '2026-09-20' }, 1240, MONDAY)).toBeNull() // passed
    expect(perDay({ words: 5000 }, 1240, MONDAY)).toBeNull()
    expect(perDay({ words: 5000, deadline: '2026-09-24' }, 5000, MONDAY)).toBeNull()
  })

  it('reads as progress and pace in the status line', () => {
    expect(describeGoal({ words: 5000, deadline: '2026-09-24' }, 1240, MONDAY)).toBe('1,240 of 5,000 · 940/day to make Sep 24')
    expect(describeGoal({ words: 5000, deadline: '2027-01-15' }, 1240, MONDAY)).toMatch(/to make Jan 15, 2027$/)
    expect(describeGoal({ words: 5000, deadline: '2026-09-20' }, 1240, MONDAY)).toBe('1,240 of 5,000 · Sep 20 has passed')
    expect(describeGoal({ words: 5000 }, 1240, MONDAY)).toBe('1,240 of 5,000')
    expect(describeGoal({ words: 5000, deadline: '2026-09-20' }, 5012, MONDAY)).toBe('5,012 of 5,000 · Goal met')
  })

  it('takes only a whole number of words and a real day from outside, and null as removed', () => {
    expect(asGoal(null)).toBeNull()
    expect(asGoal(undefined)).toBeUndefined()
    expect(asGoal({ words: 1.5 })).toBeUndefined()
    expect(asGoal([5000])).toBeUndefined()
    expect(asGoal({ words: 10, deadline: 'soon' })).toEqual({ words: 10 })
    expect(asGoal({ words: 10, deadline: '2026-11-30', extra: 1 })).toEqual({ words: 10, deadline: '2026-11-30' })
  })
})

describe('the writing calendar', () => {
  it('keeps each day’s words whenever Plus is on, with or without a daily goal', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') }) // noon: the test's days can't change under it
    onTestFinished(() => void vi.useRealTimers())
    const page = doc('a', 100, LAST_WEEK)
    const { rerender } = renderHook(({ pages }) => useDailyGoal([], pages, true), { initialProps: { pages: [page] } })
    rerender({ pages: [{ ...page, body: words(160) }] })
    expect(readCalendar()[localDay(Date.now())]).toBe(60)
  })

  // Phase 13: the same words, by the hour they came in and the book they went into (lib/writingStats).
  it('keeps the hour the words came in, and the book or folder they went into', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    const page = { ...doc('a', 100, LAST_WEEK), folder: 'Novel/Part 1' }
    const { rerender } = renderHook(({ pages }) => useDailyGoal([], pages, true), { initialProps: { pages: [page] } })
    rerender({ pages: [{ ...page, body: words(160) }] })
    expect(readHours()['2026'][12]).toBe(60)
    expect(readFolders()['2026-11-04']).toEqual({ Novel: 60 })
  })

  it('keeps nothing without Plus', () => {
    const page = doc('a', 100, LAST_WEEK)
    const { rerender } = renderHook(({ pages }) => useDailyGoal([], pages, false), { initialProps: { pages: [page] } })
    rerender({ pages: [{ ...page, body: words(160) }] })
    expect(readCalendar()).toEqual({})
  })

  // Every device's words are kept as long (lib/collection), for every device's calendar, stats and year's card.
  it('is kept as long as every device’s words are', () => {
    expect(WORDS_KEPT).toBe(KEEP_DAYS)
  })

  // Kept past a year (lib/writingStats KEEP_DAYS) for the year's stats; the calendar shows 26 weeks of it.
  it('lets go of days older than KEEP_DAYS, and skips days with nothing written', () => {
    recordDay(300, MONDAY)
    recordDay(0, MONDAY + DAY)
    recordDay(40, MONDAY + (KEEP_DAYS - 1) * DAY)
    expect(Object.keys(readCalendar())).toEqual(['2026-09-21', localDay(MONDAY + (KEEP_DAYS - 1) * DAY)])
    recordDay(50, MONDAY + KEEP_DAYS * DAY)
    expect(readCalendar()).not.toHaveProperty('2026-09-21')
  })
})

describe('useSprint', () => {
  const flush = async () => {}
  const all = async () => [...(await items.list('note')), ...(await items.list('page'))]

  it('counts only what is written during the sprint, by the day’s rules', async () => {
    const older = await items.create('page', words(100))
    const { result, rerender } = renderHook(({ documents }) => useSprint(documents, flush), { initialProps: { documents: await all() } })
    await act(() => result.current.start(25))
    expect(result.current.sprint?.written).toBe(0)

    await items.update(older, words(130))
    await items.create('note', words(2000)) // arrives already written, so counts nothing
    const started = await items.create('note', words(12))
    act(() => startedHere(started))
    rerender({ documents: await all() })
    expect(result.current.sprint?.written).toBe(42)
  })

  it('ends with a quiet summary that stays until dismissed', async () => {
    const older = await items.create('page', words(100))
    const { result } = renderHook(() => useSprint([], flush))
    await act(() => result.current.start(15))
    await items.update(older, words(150))
    await act(() => result.current.stop())
    expect(result.current.sprint).toBeNull()
    expect(result.current.done).toEqual({ minutes: 1, written: 50 })
    expect(renderHook(() => useSprint([], flush)).result.current.done).toEqual({ minutes: 1, written: 50 })
    act(() => result.current.dismiss())
    expect(result.current.done).toBeNull()
  })

  it('carries on after a relaunch, and finishes one that ended while Nib was away', async () => {
    const older = await items.create('page', words(100))
    const first = renderHook(() => useSprint([], flush))
    await act(() => first.result.current.start(45))
    first.unmount()

    const { result } = renderHook(() => useSprint([], flush))
    expect(result.current.sprint?.endsAt).toBeGreaterThan(Date.now())

    await items.update(older, words(400))
    const stored = JSON.parse(localStorage.getItem('nib-sprint')!)
    const ended = Date.now() - 60_000
    localStorage.setItem('nib-sprint', JSON.stringify({ ...stored, startedAt: ended - 45 * 60_000, endsAt: ended }))
    act(() => startedHere('nothing')) // any recount: the new end is due at once
    await waitFor(() => expect(result.current.done).toEqual({ minutes: 45, written: 300 }))
  })
})

describe('the year’s card, offered unasked', () => {
  const december = new Date(2026, 11, 3, 12).getTime()

  it('is offered in December to a writer with words this year, once a year', () => {
    localStorage.clear()
    expect(cardToOffer(december)).toBe(false)
    recordDay(300, new Date(2026, 9, 2, 12).getTime())
    expect(cardToOffer(new Date(2026, 10, 30, 12).getTime())).toBe(false)
    expect(cardToOffer(december)).toBe(true)
    rememberCardOffered(december)
    expect(cardToOffer(december)).toBe(false)
    recordDay(300, new Date(2027, 1, 2, 12).getTime())
    expect(cardToOffer(new Date(2027, 11, 3, 12).getTime())).toBe(true)
  })

  it('is offered for words this year on another device', () => {
    localStorage.clear()
    localStorage.setItem('nib-day-words', JSON.stringify({ macmacmacmac0002: { '2026-10-02': 300 } }))
    expect(cardToOffer(december)).toBe(true)
  })

  it('isn’t offered for words only from the year before', () => {
    localStorage.clear()
    recordDay(300, new Date(2026, 9, 2, 12).getTime())
    expect(cardToOffer(new Date(2027, 11, 3, 12).getTime())).toBe(false)
  })
})
