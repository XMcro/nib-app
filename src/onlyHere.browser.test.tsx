import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import type { PlusProduct } from './lib/plus'
import { localDay } from './lib/time'

/**
 * Where free notes are kept, said once on a device after the third note or
 * page with words in it, at a quiet moment, with one tap to Nib Plus's backup
 * (copy draft §40). In the app on a phone; Chromium here is taken for an
 * iPhone (lib/platform deviceKind).
 */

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
const state = vi.hoisted(() => ({ active: false, syncCode: null as string | null }))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: state.active }, () => {}, true],
  store: { products: async () => ({ products: PRODUCTS }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn(), review: async () => ({ asked: false }) },
}))
// A library that syncs is on Nib's server too.
vi.mock('./sync', async (importOriginal) => {
  const real = await importOriginal<typeof import('./sync')>()
  return { ...real, useSync: (...args: Parameters<typeof real.useSync>) => ({ ...real.useSync(...args), code: state.syncCode }) }
})

const { App } = await import('./App')

const NOTICE = 'Your notes are only on this iPhone and its backups. Downloading a backup is free, in Settings.'
const REASON = 'Nib Plus keeps an encrypted copy of your library off this iPhone, and puts it on your iPad and Mac too.'
const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
const written = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
/** Nib touched, which it waits for (lib/quiet leftAlone). */
const touch = () => act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
/** Touched, up to the few seconds it waits for a pause, and iCloud's and sync's looks before them. */
const arrives = () => {
  touch()
  return screen.findByText(NOTICE, {}, { timeout: 9000 })
}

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
  Object.assign(state, { active: false, syncCode: null })
  await db.items.clear()
  await page.viewport(390, 844)
})
afterEach(() => void vi.useRealTimers())
afterEach(cleanup)

describe('Where your notes are kept', () => {
  it('is said once, after the third with words in it, calmly, in the library’s foot, with one tap to Nib Plus saying why', async () => {
    await items.create('note', written('A first thought'))
    await items.create('note', written('A second'))
    await items.create('page', written('And a page'))
    await act(async () => void render(<App />))
    const said = await arrives()
    // Not a warning: no sign.
    expect(said.parentElement!.parentElement!.textContent).not.toContain('⚠')
    await userEvent.click(screen.getByRole('button', { name: 'Back up with Nib Plus' }))
    // The Plus sheet, saying why.
    expect(await screen.findByText(REASON)).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByRole('radio', { name: /Yearly/ })).toBeTruthy()
    expect(screen.queryByText(NOTICE)).toBeNull()

    // Not again on this device.
    cleanup()
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
  }, 30_000)

  // Both as small grey words, its one thing to do didn't read as something to press (the review of step 4).
  it('has Back up with Nib Plus as a button, and Dismiss as the other choice beside it', async () => {
    for (const text of ['One', 'Two', 'Three']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    await arrives()
    const backUp = getComputedStyle(screen.getByRole('button', { name: 'Back up with Nib Plus' }))
    const dismiss = getComputedStyle(screen.getByRole('button', { name: 'Dismiss' }))
    expect(backUp.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(parseFloat(backUp.paddingLeft)).toBeGreaterThanOrEqual(8)
    expect(dismiss.backgroundColor).not.toBe(backUp.backgroundColor)
    expect(parseFloat(dismiss.borderTopWidth)).toBeGreaterThanOrEqual(1)
    expect(parseFloat(dismiss.paddingLeft)).toBeGreaterThanOrEqual(8)
  }, 30_000)

  // Over the writing it's as wide as the text on a phone: the writing starts below it, not under it (the review of step 4).
  it('leaves the writing’s first line clear of it on a phone, and gives the room back when it goes', async () => {
    for (const text of ['One', 'Two', 'A first line to keep clear']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    await arrives()
    await userEvent.click(screen.getByText('A first line to keep clear'))
    const firstLine = () => document.querySelector('main .ProseMirror > *')!.getBoundingClientRect().top
    await expect.poll(() => document.querySelector('main .ProseMirror')?.textContent).toBe('A first line to keep clear')
    const said = screen.getByText(NOTICE).closest('.nib-notice')!
    await expect.poll(() => firstLine() - said.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(12)
    const clear = firstLine()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    await expect.poll(() => firstLine()).toBeLessThan(clear)
  }, 30_000)

  // The hand test of 16 December: it came as Nib opened, and the pen moved up as it came, from under a first tap.
  it('waits for Nib to be touched, so the pen isn’t moved from under a first tap', async () => {
    for (const text of ['One', 'Two', 'Three']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    const pen = () => screen.getAllByRole('button', { name: 'New note' })[0].getBoundingClientRect().top
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
    const before = pen()
    await arrives()
    await expect.poll(() => pen()).toBeLessThan(before)
  }, 30_000)

  it('waits for the third, and an empty one isn’t one', async () => {
    await items.create('note', written('A first thought'))
    await items.create('note', written('A second'))
    await items.create('note', { type: 'doc', content: [{ type: 'paragraph' }] })
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
    await act(async () => void (await items.create('note', written('The third with words'))))
    expect(await arrives()).toBeTruthy()
  }, 30_000)

  it('isn’t said while writing: it waits for the caret to leave the text', async () => {
    for (const text of ['One', 'Two', 'Three']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    await userEvent.click(screen.getAllByRole('button', { name: 'New note' })[0])
    // On a phone a new note waits for a tap in the text.
    await expect.poll(() => document.querySelector('main .ProseMirror')).not.toBeNull()
    await userEvent.click(document.querySelector<HTMLElement>('main .ProseMirror')!)
    await expect.poll(() => document.activeElement?.closest('.ProseMirror') != null).toBe(true)
    vi.setSystemTime(Date.now() + 61_000)
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
    act(() => (document.activeElement as HTMLElement).blur())
    expect(await arrives()).toBeTruthy()
  }, 30_000)

  it('is dismissed, and then not said again', async () => {
    for (const text of ['One', 'Two', 'Three']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    await arrives()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(NOTICE)).toBeNull()
    cleanup()
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
  }, 30_000)

  it('isn’t said with a Nib Plus subscription', async () => {
    state.active = true
    for (const text of ['One', 'Two', 'Three']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
  }, 30_000)

  it('isn’t said with sync on: the library is elsewhere too', async () => {
    state.syncCode = 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF'
    for (const text of ['One', 'Two', 'Three']) await items.create('note', written(text))
    await act(async () => void render(<App />))
    touch()
    await pause(6000)
    expect(screen.queryByText(NOTICE)).toBeNull()
  }, 30_000)
})
