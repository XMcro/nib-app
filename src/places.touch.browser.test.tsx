import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { forget } from './editor/kept'
import { placeOf } from './lib/places'
import { localDay } from './lib/time'

/**
 * On an iPhone: each document opens again as far down as it was left on this
 * device (lib/places), with the keyboard still down; and after following a
 * link, a quiet Back by the way to the library, named for where it goes
 * (components/useBack).
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, touchApp: true, showsShortcuts: false }))

const { App } = await import('./App')
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))
const frames = () => act(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const writing = () => document.querySelector<HTMLElement>('main [data-scroll] .ProseMirror')
/** The first line of what's on screen, which names it: a link's words are its document's name, so the rest won't tell them apart. */
const first = () => writing()?.firstElementChild?.textContent
const scroller = () => document.querySelector<HTMLElement>('main [data-scroll]')!
const editorFocused = () => document.activeElement?.closest('.ProseMirror') != null
/** Shown only to a coarse pointer, so found by its name rather than its role. */
const backButton = () => document.querySelector<HTMLButtonElement>('main button[aria-label^="Back to"]')

const line = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const boats = Array.from({ length: 80 }, (_, i) => line(`Boat ${i + 1} leaves on the hour.`))

async function open(id: string, text: string) {
  if (document.querySelector<HTMLElement>('.nib-library')!.dataset.open !== 'true') {
    await act(async () => document.querySelector<HTMLButtonElement>('.nib-chrome button')!.click())
  }
  await userEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>(`.nib-library [data-id="${id}"] > button`)!))
  await expect.poll(first).toBe(text)
  await frames()
}

beforeEach(async () => {
  // Noon, whatever hour the tests run at: across midnight a pack or the day's coins would come up over the test. Only the date; timers run as ever.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 1]])) // today's pack, opened already (rewards.browser.test)
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${localDay(Date.now())}`, day: localDay(Date.now()), sold: [], kind: 'login' }])) // today's coins, collected already (rewards.browser.test)
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away: a library already here is given them (firsts.browser.test)
  localStorage.removeItem('nib-places')
  await db.items.clear()
  const now = Date.now()
  await db.items.bulkAdd([
    { id: 'here', kind: 'note', version: 1, createdAt: now, updatedAt: now, body: { type: 'doc', content: [line('Ferry times'), ...boats.slice(0, 40), { type: 'paragraph', content: [{ type: 'text', text: 'See ' }, { type: 'noteLink', attrs: { id: 'away', title: 'Harbour' } }] }, ...boats.slice(40)] } },
    { id: 'away', kind: 'note', version: 1, createdAt: now, updatedAt: now - 1, body: { type: 'doc', content: [line('Harbour'), line('Nets on the wall.')] } },
  ])
  await page.viewport(375, 812)
})
afterEach(() => void vi.useRealTimers())
afterEach(cleanup)
afterEach(() => forget(() => false))

describe('in the iOS app', () => {
  it('opens a document again as far down as it was left, with the keyboard still down', async () => {
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'Ferry times')
    expect(scroller().scrollTop).toBe(0)
    scroller().scrollTop = 900
    await open('away', 'Harbour')
    await open('here', 'Ferry times')
    expect(scroller().scrollTop).toBe(900)
    await wait()
    expect(editorFocused()).toBe(false)
  })

  it('offers Back once a link is followed, named for where it goes, and goes there as it was left', async () => {
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'Ferry times')
    expect(backButton()).toBeNull()
    await userEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>('main [data-note-link="away"]')!))
    await expect.poll(first).toBe('Harbour')
    const back = await vi.waitFor(() => backButton()!)
    expect(back.getAttribute('aria-label')).toBe('Back to Ferry times')
    expect(back.textContent).toBe('Ferry times')

    await act(async () => back.click())
    await expect.poll(first).toBe('Ferry times')
    await frames()
    expect(placeOf('here')!.scroll).toBeGreaterThan(500)
    expect(scroller().scrollTop).toBe(placeOf('here')!.scroll)
    expect(backButton()).toBeNull()
    await wait()
    expect(editorFocused()).toBe(false)
  })
})
