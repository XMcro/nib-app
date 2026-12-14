import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import type { Editor } from '@tiptap/core'
import './index.css'
import { db } from './db/db'
import { forget } from './editor/kept'
import { keepPlace, placeOf } from './lib/places'
import { localDay } from './lib/time'

/**
 * In the Mac app: each document opens again where it was left on this device
 * (lib/places), unless it's opened at a place of its own; and after following
 * a link, Back goes to the document it was followed from (components/useBack),
 * from Commands, ⌃⌘← and Go → Back.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))

const { App } = await import('./App')
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))
const frames = () => act(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const menu = (id: string) => act(async () => void window.dispatchEvent(Object.assign(new Event('nibmenu'), { id })))
const writing = () => document.querySelector('main [data-scroll] .ProseMirror') as (HTMLElement & { editor: Editor }) | null
const scroller = () => document.querySelector<HTMLElement>('main [data-scroll]')!
/** The first line of what's on screen, which names it: a link's words are its document's name, so the rest won't tell them apart. */
const first = () => writing()?.firstElementChild?.textContent
const MOD = /Mac|iP(hone|ad|od)/.test(navigator.userAgent) ? 'Meta' : 'Control'

const line = (text: string, blockId?: string) => ({ type: 'paragraph', ...(blockId && { attrs: { blockId } }), content: [{ type: 'text', text }] })
const boats = Array.from({ length: 80 }, (_, i) => line(`Boat ${i + 1} leaves on the hour.`, i === 4 ? 'abcd1234' : undefined))
const link = (attrs: object) => ({ type: 'paragraph', content: [{ type: 'text', text: 'See ' }, { type: 'noteLink', attrs }] })

/** Opens `id` from the library, and waits for it to settle: on the Mac a new one's caret goes to its end a frame later. */
async function open(id: string, text: string) {
  if (document.querySelector<HTMLElement>('.nib-library')!.dataset.open !== 'true') await menu('library')
  await userEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>(`.nib-library [data-id="${id}"] > button`)!))
  await expect.poll(first).toBe(text)
  await frames()
}

async function commands() {
  await menu('palette')
  return within(screen.getByRole('dialog', { name: 'Commands' }))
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
    { id: 'here', kind: 'note', version: 1, createdAt: now, updatedAt: now, body: { type: 'doc', content: [line('Ferry times'), ...boats.slice(0, 40), link({ id: 'away', title: 'Harbour' }), ...boats.slice(40)] } },
    { id: 'away', kind: 'note', version: 1, createdAt: now, updatedAt: now - 1, body: { type: 'doc', content: [line('Harbour'), ...boats] } },
    { id: 'other', kind: 'note', version: 1, createdAt: now, updatedAt: now - 2, body: { type: 'doc', content: [line('Nets on the wall.')] } },
  ])
  await page.viewport(1024, 768)
})
afterEach(() => void vi.useRealTimers())
afterEach(cleanup)
afterEach(() => forget(() => false))

describe('in the Mac app, a document opened again', () => {
  it('is where it was left: the caret, and as far down as it was', async () => {
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'Ferry times')
    act(() => void writing()!.editor.commands.setTextSelection(500))
    scroller().scrollTop = 900
    await open('other', 'Nets on the wall.')
    await open('here', 'Ferry times')
    expect(writing()!.editor.state.selection.from).toBe(500)
    expect(scroller().scrollTop).toBe(900)
    // With the cursor ready there, as a new note's is.
    await expect.poll(() => document.activeElement === writing()).toBe(true)
  })

  it('opens at the line a link is to, and not where it was left', async () => {
    keepPlace('away', { anchor: 1500, head: 1500, scroll: 2400 })
    await db.items.update('here', { body: { type: 'doc', content: [link({ id: 'away', title: 'Harbour', block: 'abcd1234', part: 'Boat 5 leaves on the hour.' })] } })
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'See Harbour › Boat 5 leaves on the hour.')
    await userEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>('main [data-note-link="away"]')!))
    const arrived = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('main .ProseMirror .nib-arrived')
      expect(found).not.toBeNull()
      return found!
    })
    expect(arrived.textContent).toBe('Boat 5 leaves on the hour.')
    const editor = writing()!.editor
    expect(editor.state.doc.resolve(editor.state.selection.from).parent.textContent).toBe('Boat 5 leaves on the hour.')
    await vi.waitFor(() => expect(arrived.getBoundingClientRect().bottom).toBeLessThan(window.innerHeight))
  })
})

describe('in the Mac app, back after following a link', () => {
  /** Follows the link in "here" to "away", from as far down "here" as the link is. */
  async function follow() {
    await userEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>('main [data-note-link="away"]')!))
    await expect.poll(first).toBe('Harbour')
    await frames()
  }
  /** Back in "here", as far down as it was left. */
  async function backHere() {
    await expect.poll(first).toBe('Ferry times')
    await frames()
    expect(placeOf('here')!.scroll).toBeGreaterThan(500)
    expect(scroller().scrollTop).toBe(placeOf('here')!.scroll)
  }

  it('goes back to where it was left, from Commands, from ⌃⌘← and from Go → Back, and is offered only then', async () => {
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'Ferry times')
    expect((await commands()).queryByRole('button', { name: /^Back to/ })).toBeNull()
    await menu('palette')

    await follow()
    const row = (await commands()).getByRole('button', { name: /^Back to Ferry times/ })
    expect(row.textContent).toContain('⌃⌘←')
    await userEvent.click(row)
    await backHere()
    expect((await commands()).queryByRole('button', { name: /^Back to/ })).toBeNull()
    await menu('palette')

    await follow()
    await userEvent.keyboard(`{Control>}{${MOD}>}[ArrowLeft]{/${MOD}}{/Control}`)
    await backHere()

    await follow()
    await menu('back')
    await backHere()
    // Nowhere further back to go.
    await menu('back')
    await wait()
    expect(first()).toBe('Ferry times')
  })

  it('goes back along each link followed, the last first', async () => {
    await db.items.update('away', { body: { type: 'doc', content: [line('Harbour'), link({ id: 'other', title: 'Nets' })] } })
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'Ferry times')
    await follow()
    await userEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>('main [data-note-link="other"]')!))
    await expect.poll(first).toBe('Nets on the wall.')
    await menu('back')
    await expect.poll(first).toBe('Harbour')
    await menu('back')
    await backHere()
  })

  it('ends once a document is opened some other way', async () => {
    await act(async () => void render(<App />))
    await wait()
    await open('here', 'Ferry times')
    await follow()
    await open('other', 'Nets on the wall.')
    expect((await commands()).queryByRole('button', { name: /^Back to/ })).toBeNull()
    await menu('palette')
    await menu('back')
    await wait()
    expect(first()).toBe('Nets on the wall.')
  })
})
