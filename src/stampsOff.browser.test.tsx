import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { localDay } from './lib/time'

/**
 * Stamps as one of Settings → Features (lib/features), through the whole app
 * as on the Mac: off till turned on, for a writer who collected them before
 * too, and off, nothing of them comes up, waits or has a way in. What was
 * collected is kept for the day they're on.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: false }, () => {}, true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))
// iCloud has looked, at once: the day's coins don't wait for it.
vi.mock('./lib/cloud', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/cloud')>()), keepInCloud: (looked: () => void) => (looked(), () => {}) }))

const { App } = await import('./App')
const { setFeature } = await import('./lib/features')
const { forgetKeptOff } = await import('./lib/keptOff')

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
/** Commands, opened, with what's typed in it. */
async function commands(typed: string) {
  await userEvent.keyboard('{Meta>}k{/Meta}')
  const palette = await screen.findByRole('dialog', { name: 'Commands' })
  await userEvent.keyboard(typed)
  return within(palette)
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  localStorage.setItem('nib-daily-asked', 'true') // the daily reminder, already offered
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away
  // A collector from before: yesterday's pack opened and its stamp in the book; today's coins and pack both due.
  const yesterday = localDay(Date.now() - 86_400_000)
  localStorage.setItem('nib-stamps', JSON.stringify([yesterday]))
  localStorage.setItem('nib-book', JSON.stringify([[yesterday, 7]]))
  await db.items.clear()
  await db.items.add({ id: 'a', kind: 'note', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A note' }] }] }, version: 1, createdAt: Date.now() - 172_800_000, updatedAt: Date.now() - 172_800_000 })
  await page.viewport(1280, 800)
})
afterEach(() => {
  cleanup()
  // The module's own memory of what's chosen, back to what a new launch reads.
  localStorage.clear()
  setFeature('stamps', false)
  localStorage.clear()
  forgetKeptOff()
})

describe('Stamps, one of Settings → Features', () => {
  it('are off till turned on, for a collector from before too: nothing in the library, nothing comes up, nothing waits, and Commands has no Stampbook', async () => {
    await act(async () => void render(<App />))
    await screen.findByText('A note')
    expect(library().queryByRole('button', { name: 'Stampbook' })).toBeNull()
    expect(library().queryByRole('button', { name: /^Market/ })).toBeNull()
    // Longer than the day's coins take to come, and the pack after them.
    await wait(2500)
    expect(screen.queryByRole('dialog', { name: 'Today’s coins' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Today’s pack' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Today’s coins' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Today’s pack' })).toBeNull()
    const palette = await commands('stamp')
    expect(palette.queryByText('Stampbook')).toBeNull()
  })

  // That nothing came in the test above could have been the wait being too short (the break attempt of 13 December).
  // Off, the day's coins and pack are kept all the same, quietly (lib/keptOff, the owner's word, 13 December).
  it('off, keep the day’s coins and pack quietly; turned on, a card says what was kept, and the day’s coins don’t come again', async () => {
    await act(async () => void render(<App />))
    await screen.findByText('A note')
    await wait(2500)
    expect(screen.queryByRole('dialog', { name: 'Today’s coins' })).toBeNull()
    const day = localDay(Date.now())
    expect(JSON.parse(localStorage.getItem('nib-book')!).some(([on]: [string]) => on === day)).toBe(true)
    expect(JSON.parse(localStorage.getItem('nib-trades')!).some((trade: { id: string }) => trade.id === `login:${day}`)).toBe(true)
    act(() => setFeature('stamps', true))
    const card = await screen.findByRole('dialog', { name: 'Kept while Stamps was off' }, { timeout: 4000 })
    expect(card.textContent).toMatch(/Nib went on collecting for you: \d+ stamps?.* \d+ coins\./)
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }))
    await wait(2500)
    expect(screen.queryByRole('dialog', { name: 'Today’s coins' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Kept while Stamps was off' })).toBeNull()
  })

  it('off, say under the switch in Settings → Features what’s waiting; on, the card comes once Settings is closed', async () => {
    // Today's coins collected and pack opened before; what was kept on days before.
    const day = localDay(Date.now())
    localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${day}`, day, sold: [], kind: 'login' }]))
    localStorage.setItem('nib-stamps', JSON.stringify([day]))
    localStorage.setItem('nib-book', JSON.stringify([[day, 7]]))
    localStorage.setItem('nib-kept-off', JSON.stringify({ stamps: 12, rare: 2, coins: 1340 }))
    await act(async () => void render(<App />))
    await screen.findByText('A note')
    fireEvent.click(library().getByRole('button', { name: 'Settings' }))
    const dialog = await screen.findByRole('dialog', { name: 'Settings' })
    const settings = within(dialog)
    fireEvent.click(settings.getByRole('button', { name: /^Features/ }))
    await settings.findByText('Waiting for you: 12 stamps, 2 of them rare or better, and 1,340 coins. Turn on Stamps to see them.')
    fireEvent.click(await settings.findByRole('switch', { name: 'Stamps' }))
    expect(settings.queryByText(/^Waiting for you/)).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Kept while Stamps was off' })).toBeNull()
    // Escape goes back to Settings' first page, then closes it.
    await vi.waitFor(() => {
      const open = screen.queryByRole('dialog', { name: 'Settings' })
      if (open) fireEvent.keyDown(document.activeElement ?? open, { key: 'Escape' })
      expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
    })
    const card = await screen.findByRole('dialog', { name: 'Kept while Stamps was off' }, { timeout: 4000 })
    expect(card.textContent).toContain('Nib went on collecting for you: 12 stamps, 2 of them rare or better, and 1,340 coins.')
    fireEvent.click(within(card).getByRole('button', { name: 'Stampbook' }))
    expect(await screen.findByRole('dialog', { name: 'Stampbook' }, { timeout: 4000 })).toBeTruthy()
  })

  it('on, are as they were: the Stampbook and the Market in the library, the day’s coins coming up, and the Stampbook in Commands', async () => {
    // Without writing groups, which would fold the bar's three into one (barFeatures.browser.test).
    localStorage.setItem('nib-features', JSON.stringify({ stamps: true, groups: false }))
    await act(async () => void render(<App />))
    await screen.findByText('A note')
    expect(library().getByRole('button', { name: 'Stampbook' })).toBeTruthy()
    expect(library().getByRole('button', { name: /^Market/ })).toBeTruthy()
    const coins = await screen.findByRole('dialog', { name: 'Today’s coins' }, { timeout: 4000 })
    // Closed before Collect, the coins are collected, and the pack comes after them: put off, it waits beside the way back.
    fireEvent.keyDown(coins, { key: 'Escape' })
    const pack = await screen.findByRole('dialog', { name: 'Today’s pack' }, { timeout: 4000 })
    fireEvent.keyDown(pack, { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Today’s pack' })).toBeNull())
    const palette = await commands('stamp')
    expect(palette.getByText('Stampbook')).toBeTruthy()
  })

  it('turn on in Settings → Features, and off again, at once: what was collected was kept meanwhile', async () => {
    localStorage.setItem('nib-features', JSON.stringify({ groups: false }))
    // Today's coins collected and pack opened before, so nothing comes up over Settings.
    const day = localDay(Date.now())
    localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${day}`, day, sold: [], kind: 'login' }]))
    localStorage.setItem('nib-stamps', JSON.stringify([day]))
    localStorage.setItem('nib-book', JSON.stringify([[day, 7]]))
    await act(async () => void render(<App />))
    await screen.findByText('A note')
    expect(library().queryByRole('button', { name: 'Stampbook' })).toBeNull()

    fireEvent.click(library().getByRole('button', { name: 'Settings' }))
    const settings = within(await screen.findByRole('dialog', { name: 'Settings' }))
    fireEvent.click(settings.getByRole('button', { name: /^Features/ }))
    const stamps = await settings.findByRole('switch', { name: 'Stamps' })
    expect(stamps.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(stamps)
    expect(stamps.getAttribute('aria-checked')).toBe('true')
    expect(library().getByRole('button', { name: 'Stampbook' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('nib-features')!).stamps).toBe(true)
    // The stamp from before is still in the book.
    expect(JSON.parse(localStorage.getItem('nib-book')!)).toEqual([[day, 7]])

    fireEvent.click(stamps)
    expect(library().queryByRole('button', { name: 'Stampbook' })).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-book')!)).toEqual([[day, 7]])
  })

  it('off, leave Goals without the pack’s reminder and the switch for the day’s cards; on, both are there', async () => {
    const day = localDay(Date.now())
    localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${day}`, day, sold: [], kind: 'login' }]))
    localStorage.setItem('nib-stamps', JSON.stringify([day]))
    await act(async () => void render(<App />))
    await screen.findByText('A note')
    fireEvent.click(library().getByRole('button', { name: 'Settings' }))
    const settings = within(await screen.findByRole('dialog', { name: 'Settings' }))
    fireEvent.click(settings.getByRole('button', { name: /^Goals/ }))
    await settings.findByText('Daily goal')
    expect(settings.queryByRole('switch', { name: 'Today’s coins and pack as Nib opens' })).toBeNull()
    expect(settings.queryByRole('switch', { name: 'Daily reminder' })).toBeNull()

    act(() => setFeature('stamps', true))
    expect(settings.getByRole('switch', { name: 'Today’s coins and pack as Nib opens' })).toBeTruthy()
  })
})
