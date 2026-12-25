import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { setFeature } from './lib/features'
import { replaceSubmissions } from './lib/submissions'
import type { PlusProduct } from './lib/plus'
import { localDay } from './lib/time'

vi.mock('./lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/platform')>()),
  nativeApp: true,
  touchApp: true,
}))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))

const PRODUCTS: PlusProduct[] = [
  { id: 'app.nib.plus.monthly', displayName: 'Monthly', displayPrice: '$3.99', price: 3.99, currency: 'USD', period: 'month' },
  { id: 'app.nib.plus.yearly', displayName: 'Yearly', displayPrice: '$29.99', price: 29.99, currency: 'USD', period: 'year' },
]
const state = vi.hoisted(() => ({ active: false, known: true, syncCode: null as string | null }))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: state.active }, () => {}, state.known],
  store: { products: async () => ({ products: PRODUCTS }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn(), review: async () => ({ asked: false }) },
}))
// A library that syncs is on Nib's server too.
vi.mock('./sync', async (importOriginal) => {
  const real = await importOriginal<typeof import('./sync')>()
  return { ...real, useSync: (...args: Parameters<typeof real.useSync>) => ({ ...real.useSync(...args), code: state.syncCode }) }
})

const { App } = await import('./App')

/**
 * Submissions starts off from 1.21.0, turned off once as it first opened (lib/features): a writer who has a submission
 * kept is told so once, at a pause, with the switch on the card (copy draft words approved 18 December).
 */
const TITLE = 'Submissions now starts off'
const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
/** Nib touched, which it waits for (lib/quiet leftAlone). */
const touch = () => act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
const card = () => screen.queryByRole('dialog', { name: TITLE })
/** Turned off at this update, with a submission kept, as lib/features and lib/submissions keep them. */
function turnedOff({ kept = true, on = false } = {}) {
  localStorage.setItem('nib-submissions-off', 'tell')
  localStorage.setItem('nib-features', JSON.stringify({ submissions: on }))
  replaceSubmissions(kept ? { s1: { at: 1, piece: { document: 'd1' }, where: 'The Quarterly', sent: '2026-10-01' } } : {})
}
const stored = () => JSON.parse(localStorage.getItem('nib-features')!).submissions

beforeEach(async () => {
  // Noon, whatever hour the tests run at: across midnight a pack or the day's coins would come up over the test. Only the date.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  localStorage.setItem('nib-daily-asked', 'true') // the daily reminder, already offered
  localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 1]])) // today's pack, opened already (rewards.browser.test)
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${localDay(Date.now())}`, day: localDay(Date.now()), sold: [], kind: 'login' }])) // today's coins, collected already
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away (firsts.browser.test)
  Object.assign(state, { active: false, known: true, syncCode: null })
  await db.items.clear()
  await page.viewport(390, 844)
})
afterEach(() => void vi.useRealTimers())
afterEach(cleanup)

describe('Submissions, off from 1.21.0', () => {
  it('tells a writer with a submission kept, once, at a pause, with its switch on the card', async () => {
    turnedOff()
    await act(async () => void render(<App />))
    touch()
    const told = await screen.findByRole('dialog', { name: TITLE }, { timeout: 9000 })
    expect(told.textContent).toContain('From this update the submission tracker is off until you turn it on, as To-dos and Stamps are. Every submission of yours is kept, and its follow-up reminder still comes.')
    expect(told.textContent).toContain('Also in Settings → Features.')
    // Past its first second, when a tap on it reaches nothing (components/SmallSheet).
    await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
    const tracker = within(told).getByRole('switch', { name: 'Submissions' })
    expect(tracker.getAttribute('aria-checked')).toBe('false')
    await userEvent.click(tracker)
    expect(tracker.getAttribute('aria-checked')).toBe('true')
    expect(stored()).toBe(true)
    await userEvent.click(within(told).getByRole('button', { name: 'Done' }))
    expect(card()).toBeNull()

    // Not again.
    cleanup()
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(card()).toBeNull()
  }, 30_000)

  it('leaves it off when Done is all that’s pressed', async () => {
    turnedOff()
    await act(async () => void render(<App />))
    touch()
    const told = await screen.findByRole('dialog', { name: TITLE }, { timeout: 9000 })
    await userEvent.click(within(told).getByRole('button', { name: 'Done' }))
    expect(stored()).toBe(false)
  }, 30_000)

  // The review of 18 December: owed still, it came to a writer who'd turned it on and off again herself.
  it('says nothing to a writer who has changed it since', async () => {
    turnedOff({ on: true })
    await act(async () => void render(<App />))
    act(() => setFeature('submissions', false))
    touch()
    await pause(6000)
    expect(card()).toBeNull()
  }, 30_000)

  // Not before what kind of writer this is, which waits for it (lib/useUnprompted).
  it('waits for the App Store to say whether Plus is on, as the questions do', async () => {
    state.known = false
    turnedOff()
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(card()).toBeNull()
  }, 30_000)

  it('says nothing to a writer with none kept, or who turned it on again already', async () => {
    turnedOff({ kept: false })
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(card()).toBeNull()

    cleanup()
    turnedOff({ on: true })
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(card()).toBeNull()
  }, 30_000)
})
