import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { localDay } from './lib/time'

/**
 * What Nib asks once (lib/feedback), on an iPhone, through the whole app: the first tap after launch went to a question
 * come up a moment before it, and answered it, unseen (the owner's word, 14 December). Now a question waits for Nib to
 * have been touched this launch and left alone two seconds (lib/quiet), a tap outside one in its first second reaches
 * nothing (components/Sheet), and only its own buttons answer it.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, touchApp: true, showsShortcuts: false }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: true }, () => {}, true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))
// The Keychain, which outlives the app: whether feedback has been offered (lib/feedback).
const chain = vi.hoisted(() => ({ kept: new Map<string, string>() }))
vi.mock('./lib/keychain', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/keychain')>()),
  keychain: {
    get: async ({ key }: { key: string }) => ({ value: chain.kept.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void chain.kept.set(key, value),
    remove: async () => {},
    vaultStatus: async () => ({ biometry: 'none', stored: false }),
  },
}))

const { App } = await import('./App')

const COUNTS = 'Help make Nib better?'
const FEEDBACK = 'What should Nib do next?'
const CARD = 'Your 2026, as a card'
const BUDDY = 'Meet Inkwell?'
const INVITATIONS = 'Invitations to write'
const TYPE = 'How do you write?'
const sheet = (name: string) => screen.queryByRole('dialog', { name })
/** Past the sync and iCloud looks, the few seconds, and the two after a touch. */
const arrives = (name: string) => screen.findByRole('dialog', { name }, { timeout: 9000 })
const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
/** A tap on the page outside the question, in its corner. */
const tapOutside = (name: string) => userEvent.click(sheet(name)!.parentElement!, { position: { x: 5, y: 5 } })
/** Nib's nth launch: counted as main.tsx counts it before App is drawn (lib/feedback countLaunch). */
async function launch(n: number) {
  localStorage.setItem('nib-launches', String(n))
  await act(async () => void render(<App />))
}
/** Something touched that answers nothing: the Notes tab, already chosen. */
const touchNib = () => userEvent.click(screen.getByRole('tab', { name: 'Notes' }))
const relaunch = async (n: number) => {
  cleanup()
  await launch(n)
}

beforeEach(async () => {
  // Noon on 14 December, only the date faked, and going on from there: the year's card is offered in December, and
  // what's timed here is timed by the clock.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T12:00:00'), shouldAdvanceTime: true })
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer
  localStorage.setItem('nib-daily-asked', 'true') // the daily reminder, already offered
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away
  chain.kept.clear()
  await db.items.clear()
  await page.viewport(390, 844)
})
afterEach(() => void vi.useRealTimers())
afterEach(cleanup)

// Two launches each, with the few seconds before each question.
describe('a question Nib asks once, on an iPhone', { timeout: 40_000 }, () => {
  it('waits for the first tap, which reaches its button, and comes once Nib is left alone two seconds', async () => {
    await launch(2)
    await pause(6500)
    expect(sheet(COUNTS)).toBeNull()
    await userEvent.click(screen.getByRole('tab', { name: 'Pages' }))
    expect(screen.getByRole('tab', { name: 'Pages' }).getAttribute('aria-selected')).toBe('true')
    await pause(1200)
    expect(sheet(COUNTS)).toBeNull()
    expect(await arrives(COUNTS)).toBeTruthy()
  })

  it('takes no tap half a second after it comes, closes unanswered for one later, and comes back the next launch, till its own button answers it', async () => {
    await launch(2)
    await touchNib()
    await arrives(COUNTS)
    await pause(500)
    await tapOutside(COUNTS)
    expect(sheet(COUNTS)).toBeTruthy()
    expect(localStorage.getItem('nib-counts-answer')).toBeNull()
    await pause(800)
    await tapOutside(COUNTS)
    expect(sheet(COUNTS)).toBeNull()
    expect(localStorage.getItem('nib-counts-answer')).toBeNull()

    await relaunch(3)
    await touchNib()
    const counts = await arrives(COUNTS)
    await pause(1100)
    await userEvent.click(within(counts).getByRole('button', { name: 'No thanks' }))
    expect(sheet(COUNTS)).toBeNull()
    expect(localStorage.getItem('nib-counts-answer')).not.toBeNull()
  })

  it('feedback: a tap outside leaves it unoffered, and Not now keeps it offered', async () => {
    localStorage.setItem('nib-counts-answer', 'no')
    localStorage.setItem('nib-goal-card', JSON.stringify('2026'))
    await launch(3)
    await touchNib()
    await arrives(FEEDBACK)
    await pause(1100)
    await tapOutside(FEEDBACK)
    expect(sheet(FEEDBACK)).toBeNull()
    await pause(300)
    expect(chain.kept.has('feedback-offered')).toBe(false)

    await relaunch(4)
    await touchNib()
    const offer = await arrives(FEEDBACK)
    // Past its first second, when a tap on it reaches nothing (components/SmallSheet).
    await pause(1100)
    await userEvent.click(within(offer).getByRole('button', { name: 'Not now' }))
    await pause(300)
    expect(chain.kept.has('feedback-offered')).toBe(true)
  })

  it('the year’s card: a tap outside leaves it unoffered this year, and Not now keeps it offered', async () => {
    localStorage.setItem('nib-counts-answer', 'no')
    localStorage.setItem('nib-features', JSON.stringify({ dailyGoal: true })) // the daily goal on (lib/features): the card is its
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-12-13': 250 })) // yesterday's words: today's are counted afresh as Nib opens
    await launch(3)
    await touchNib()
    await arrives(CARD)
    await pause(1100)
    await tapOutside(CARD)
    expect(sheet(CARD)).toBeNull()
    expect(localStorage.getItem('nib-goal-card')).toBeNull()

    await relaunch(4)
    await touchNib()
    const card = await arrives(CARD)
    await userEvent.click(await within(card).findByRole('button', { name: 'Not now' }))
    expect(localStorage.getItem('nib-goal-card')).toBe(JSON.stringify('2026'))
  })

  it('Inkwell: a tap outside leaves it unanswered, Inkwell neither on nor off', async () => {
    localStorage.setItem('nib-counts-answer', 'no')
    localStorage.setItem('nib-goal-card', JSON.stringify('2026'))
    chain.kept.set('feedback-offered', '1')
    await launch(4)
    await touchNib()
    await arrives(BUDDY)
    await pause(1100)
    await tapOutside(BUDDY)
    expect(sheet(BUDDY)).toBeNull()
    expect(localStorage.getItem('nib-buddy')).toBeNull()

    await relaunch(5)
    await touchNib()
    const offer = await arrives(BUDDY)
    // Past its first second, when a tap on it reaches nothing (components/SmallSheet).
    await pause(1100)
    await userEvent.click(within(offer).getByRole('button', { name: 'Not now' }))
    expect(localStorage.getItem('nib-buddy')).not.toBeNull()
  })

  it('invitations: a tap outside leaves them unasked, and Not now turns them down', async () => {
    localStorage.setItem('nib-counts-answer', 'no')
    localStorage.setItem('nib-goal-card', JSON.stringify('2026'))
    localStorage.setItem('nib-buddy', 'off')
    chain.kept.set('feedback-offered', '1')
    await launch(5)
    await touchNib()
    await arrives(INVITATIONS)
    await pause(1100)
    await tapOutside(INVITATIONS)
    expect(sheet(INVITATIONS)).toBeNull()
    expect(localStorage.getItem('nib-invitations-asked')).toBeNull()

    await relaunch(6)
    await touchNib()
    const offer = await arrives(INVITATIONS)
    // Past its first second, when a tap on it reaches nothing (components/SmallSheet).
    await pause(1100)
    await userEvent.click(within(offer).getByRole('button', { name: 'Not now' }))
    expect(localStorage.getItem('nib-invitations-asked')).toBe('true')
  })
})

// The owner's word, 14 December, after the merge: "How do you write?" waits, closes and answers as the other questions
// do, and is the one question of its launch.
describe('how they write, asked of a writer from before, on an iPhone', { timeout: 60_000 }, () => {
  beforeEach(async () => {
    localStorage.removeItem('nib-writer-type-asked')
    await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Already here' }] }] })
  })

  it('waits for the first tap, takes none on it or outside it in its first second, closes unanswered for one outside later, and comes back the next launch, till Done answers it', async () => {
    await launch(1)
    await pause(6500)
    expect(sheet(TYPE)).toBeNull()
    await touchNib()
    const asked = await arrives(TYPE)
    await pause(500)
    await tapOutside(TYPE)
    await userEvent.click(within(asked).getByRole('radio', { name: /^Author/ }))
    expect(sheet(TYPE)).toBeTruthy()
    expect(within(asked).getByRole('radio', { name: /^Author/ }).getAttribute('aria-checked')).toBe('false')
    await pause(800)
    await tapOutside(TYPE)
    expect(sheet(TYPE)).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()

    await relaunch(1)
    await touchNib()
    const again = await arrives(TYPE)
    await pause(1100)
    await userEvent.click(within(again).getByRole('button', { name: 'Done' }))
    expect(sheet(TYPE)).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')

    await relaunch(1)
    await touchNib()
    await pause(6000)
    expect(sheet(TYPE)).toBeNull()
  })

  // The owner's word, 14 December: so it doesn't hold back the questions after it, launch after launch.
  it('closed unanswered twice, isn’t brought up again by itself, and the next question has its turn', async () => {
    await launch(2)
    await touchNib()
    await arrives(TYPE)
    await pause(1100)
    await tapOutside(TYPE)
    expect(sheet(TYPE)).toBeNull()

    await relaunch(3)
    await touchNib()
    await arrives(TYPE)
    await pause(1100)
    await userEvent.keyboard('{Escape}')
    expect(sheet(TYPE)).toBeNull()

    await relaunch(4)
    await touchNib()
    expect(await arrives(COUNTS)).toBeTruthy()
    expect(sheet(TYPE)).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
  })

  // The owner's word, 14 December: a kind picked is an answer, however the sheet is closed after.
  it('picked from, then closed by a tap outside, keeps the pick and is answered', async () => {
    await launch(1)
    await touchNib()
    const asked = await arrives(TYPE)
    await pause(1100)
    await userEvent.click(within(asked).getByRole('radio', { name: /^Author/ }))
    await tapOutside(TYPE)
    expect(sheet(TYPE)).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, todos: false })
  })

  it('is the one question of its launch: Inkwell’s waits for the next, and a kind picked leaves Inkwell as it was', async () => {
    localStorage.setItem('nib-counts-answer', 'no')
    localStorage.setItem('nib-goal-card', JSON.stringify('2026'))
    chain.kept.set('feedback-offered', '1')
    await launch(4)
    await touchNib()
    const asked = await arrives(TYPE)
    await pause(1100)
    await userEvent.click(within(asked).getByRole('radio', { name: /^Author/ }))
    await userEvent.click(within(asked).getByRole('button', { name: 'Done' }))
    expect(localStorage.getItem('nib-buddy')).toBeNull()
    await pause(8000)
    expect(sheet(BUDDY)).toBeNull()

    await relaunch(5)
    await touchNib()
    expect(await arrives(BUDDY)).toBeTruthy()
    expect(sheet(TYPE)).toBeNull()
  })
})

describe('today’s coins, on an iPhone', () => {
  it('take no tap half a second after they come, and after that are collected and closed by one, as before', async () => {
    localStorage.setItem('nib-features', JSON.stringify({ stamps: true }))
    localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 1]])) // today's pack, opened already
    localStorage.setItem('nib-counts-answer', 'no')
    onTestFinished(() => localStorage.clear())
    await launch(2)
    await arrives('Today’s coins')
    await pause(500)
    await tapOutside('Today’s coins')
    expect(sheet('Today’s coins')).toBeTruthy()
    expect(localStorage.getItem('nib-trades')).toBeNull()
    await pause(800)
    await tapOutside('Today’s coins')
    expect(sheet('Today’s coins')).toBeNull()
    expect(localStorage.getItem('nib-trades')).toContain(`login:${localDay(Date.now())}`)
  })
})
