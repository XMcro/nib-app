import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { localDay } from './lib/time'
import { addDays } from './lib/earning'

/**
 * The library's bar, 1.21.0 (the owner's rule of 18 December, Docs/scope-1.21.0.md): To-dos, the Stampbook and the
 * Market each keep a button of their own while two or fewer of them are on, and fold into one features button, left of
 * the mailbox, when there are more. The mailbox never folds. To-dos sits with the others beside the gear, out of the
 * search row, and every button up to the gear is the same distance from the next, whatever is on, on any screen.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true }))
// The links Nib is opened with (a widget's, a notification's): kept, to open one as the app would.
const links = vi.hoisted(() => [] as ((event: { url: string }) => void)[])
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async (_: string, listener: (event: { url: string }) => void) => (links.push(listener), { remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: false }, () => {}, true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))
vi.mock('./lib/cloud', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/cloud')>()), keepInCloud: (looked: () => void) => (looked(), () => {}) }))

const { App } = await import('./App')
const { DEFAULT_FEATURES, setFeatures } = await import('./lib/features')
const { latestLetter, markRead, setLetters } = await import('./lib/letters')
const { addTodo, replaceTodos } = await import('./lib/todoStore')
const { forgetKeptOff } = await import('./lib/keptOff')
const { replaceSubmissions } = await import('./lib/submissions')

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const header = () => document.querySelector<HTMLElement>('.nib-library header')!
const today = () => localDay(Date.now())
/** The bar's buttons from the first that can fold to the gear, left to right. */
const BAR = /^(To-dos|Submissions|Writing groups|Stampbook|Market|Features|Mailbox|Settings)\b/
const barButtons = () =>
  [...header().querySelectorAll<HTMLElement>('button')]
    .filter((button) => BAR.test(button.getAttribute('aria-label') ?? ''))
    .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
const names = () => barButtons().map((button) => (button.getAttribute('aria-label') ?? '').match(BAR)![1])

/** As wide as a title's first letter and the ellipsis after it, in its own type. */
function firstLetter(title: HTMLElement) {
  const probe = document.createElement('span')
  const style = getComputedStyle(title)
  probe.textContent = `${title.textContent![0]}…`
  Object.assign(probe.style, { position: 'absolute', font: style.font, letterSpacing: style.letterSpacing, whiteSpace: 'nowrap' })
  document.body.append(probe)
  const width = probe.getBoundingClientRect().width
  probe.remove()
  return width
}

async function opened(features: { todos?: boolean; stamps?: boolean; submissions?: boolean; groups?: boolean }) {
  setFeatures({ ...DEFAULT_FEATURES, todos: false, stamps: false, submissions: false, groups: false, ...features })
  await act(async () => void render(<App />))
  await screen.findByText('A note')
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true')
  localStorage.setItem('nib-daily-asked', 'true')
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
  // Today's coins collected and pack opened, so nothing comes up over the library; one stamp, no. 7, in the book.
  const day = today()
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${day}`, day, sold: [], kind: 'login' }]))
  localStorage.setItem('nib-stamps', JSON.stringify([day]))
  localStorage.setItem('nib-book', JSON.stringify([[day, 7]]))
  markRead(latestLetter().version)
  replaceTodos({})
  await db.items.clear()
  await db.items.add({ id: 'a', kind: 'note', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A note' }] }] }, version: 1, createdAt: Date.now(), updatedAt: Date.now() })
  await page.viewport(1280, 800)
})
afterEach(() => {
  cleanup()
  replaceTodos({})
  setFeatures(DEFAULT_FEATURES)
  localStorage.clear()
  forgetKeptOff()
})

describe('The library’s bar', () => {
  it('with two or fewer that fold, gives each its own button beside the mailbox and the gear: stamps alone as before', async () => {
    await opened({ stamps: true })
    expect(names()).toEqual(['Stampbook', 'Market', 'Mailbox', 'Settings'])
    expect(library().queryByRole('button', { name: /^Features/ })).toBeNull()
  })

  it('has To-dos beside the gear, out of the search row, with how many are due', async () => {
    addTodo('Due today', { due: today() })
    addTodo('Overdue', { due: addDays(today(), -2) })
    await opened({ todos: true })
    expect(names()).toEqual(['To-dos', 'Mailbox', 'Settings'])
    const search = library().getByRole('textbox', { name: 'Search' })
    expect(search.parentElement!.querySelector('button')).toBeNull()
    expect(library().getByRole('button', { name: 'To-dos, 2 due' }).parentElement).toBe(library().getByRole('button', { name: 'Settings' }).parentElement)
  })

  it('folds more than two into one features button left of the mailbox, whose list has each with its count and opens it', async () => {
    addTodo('Due today', { due: today() })
    addTodo('Overdue', { due: addDays(today(), -2) })
    // The Market's own button says how many coins there are; the list's row must say the same.
    await opened({ stamps: true })
    const coins = library().getByRole('button', { name: /^Market/ }).getAttribute('aria-label')!.replace('Market, ', '')
    cleanup()
    await opened({ todos: true, stamps: true })
    expect(names()).toEqual(['Features', 'Mailbox', 'Settings'])
    for (const name of [/^To-dos/, 'Stampbook', /^Market/]) expect(library().queryByRole('button', { name })).toBeNull()

    const list = async () => {
      await userEvent.click(library().getByRole('button', { name: /^Features/ }))
      return within(await screen.findByRole('dialog', { name: 'Your features' }))
    }
    let shown = await list()
    expect(shown.getAllByRole('button').map((row) => row.getAttribute('aria-label') ?? row.textContent)).toEqual([
      'To-dos, 2 due',
      'Stampbook, 1 of 425 found',
      `Market, ${coins}`,
      'Choose what’s here in Settings → Features',
    ])
    // The mailbox stays in the bar, not in the list.
    expect(shown.queryByRole('button', { name: /^Mailbox/ })).toBeNull()

    await userEvent.click(shown.getByRole('button', { name: 'To-dos, 2 due' }))
    expect(await screen.findByRole('dialog', { name: 'To-dos' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Your features' })).toBeNull()
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'To-dos' }), { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull())

    shown = await list()
    await userEvent.click(shown.getByRole('button', { name: 'Stampbook, 1 of 425 found' }))
    const book = await screen.findByRole('dialog', { name: 'Stampbook' }, { timeout: 4000 })
    fireEvent.keyDown(book, { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Stampbook' })).toBeNull())

    shown = await list()
    await userEvent.click(shown.getByRole('button', { name: `Market, ${coins}` }))
    const market = await screen.findByRole('dialog', { name: 'Market' }, { timeout: 4000 })
    fireEvent.keyDown(market, { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Market' })).toBeNull())

    shown = await list()
    await userEvent.click(shown.getByRole('button', { name: 'Choose what’s here in Settings → Features' }))
    const settings = within(await screen.findByRole('dialog', { name: 'Settings' }))
    expect(await settings.findByRole('switch', { name: 'Stamps' })).toBeTruthy()
  })

  it('takes the keyboard to the list, and closes it with Escape or a press outside it, the bar usable again', async () => {
    await opened({ todos: true, stamps: true })
    await userEvent.click(library().getByRole('button', { name: /^Features/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Your features' })
    expect(dialog.closest('[inert]')).toBeNull()
    expect(dialog.contains(document.activeElement)).toBe(true)
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('To-dos')
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Your features' })).toBeNull())
    await userEvent.click(library().getByRole('button', { name: /^Features/ }))
    await screen.findByRole('dialog', { name: 'Your features' })
    // Pressed in the middle of the window, away from the list.
    await userEvent.click(document.body, { position: { x: 400, y: 400 } })
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Your features' })).toBeNull())
    await userEvent.click(library().getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('dialog', { name: 'Settings' })).toBeTruthy()
  })

  it('leaves the keyboard on the gear as Settings, opened from the list, goes with the features button folded away (the audit of 19 December)', async () => {
    await opened({ todos: true, stamps: true })
    await userEvent.click(library().getByRole('button', { name: /^Features/ }))
    const shown = within(await screen.findByRole('dialog', { name: 'Your features' }))
    await userEvent.click(shown.getByRole('button', { name: 'Choose what’s here in Settings → Features' }))
    const settings = within(await screen.findByRole('dialog', { name: 'Settings' }))
    await userEvent.click(await settings.findByRole('switch', { name: 'Stamps' }))
    await userEvent.click(settings.getByRole('button', { name: 'Done' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull())
    expect(library().queryByRole('button', { name: /^Features/ })).toBeNull()
    expect(document.activeElement).toBe(library().getByRole('button', { name: 'Settings' }))
  })

  // The review of 18 December: drawn over everything, it stayed over a sheet a link opened, and over the note one opened.
  it('closes the list when another sheet comes up, or the library goes, as a link opens one', async () => {
    await opened({ todos: true, stamps: true })
    const list = async () => {
      await userEvent.click(library().getByRole('button', { name: /^Features/ }))
      return screen.findByRole('dialog', { name: 'Your features' })
    }
    await list()
    await act(async () => links.at(-1)!({ url: 'nib://plus' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Your features' })).toBeNull())
    const sheet = screen.getByRole('dialog')
    fireEvent.keyDown(sheet, { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await list()
    await act(async () => links.at(-1)!({ url: 'nib://open/a' }))
    await vi.waitFor(() => expect(document.querySelector<HTMLElement>('.nib-library')!.dataset.open).toBe('false'))
    expect(screen.queryByRole('dialog', { name: 'Your features' })).toBeNull()
    expect(document.querySelector('[data-under-sheets]')!.hasAttribute('inert')).toBe(false)
  })

  it('on a phone, raises the list over everything, Inkwell’s corner too, each row there to be pressed', async () => {
    localStorage.setItem('nib-buddy', 'on')
    await page.viewport(390, 844)
    await opened({ todos: true, stamps: true })
    await userEvent.click(library().getByRole('button', { name: /^Features/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Your features' })
    // Where it rests: its own coming up finished (Inkwell's breathing goes on for ever).
    dialog.parentElement!.getAnimations({ subtree: true }).forEach((animation) => animation.finish())
    const box = dialog.getBoundingClientRect()
    expect(Math.round(box.bottom)).toBe(844)
    for (const row of within(dialog).getAllByRole('button')) {
      const { left, right, top, bottom } = row.getBoundingClientRect()
      for (const x of [left + 4, (left + right) / 2, right - 4]) expect(row.contains(document.elementFromPoint(x, (top + bottom) / 2)), `${row.textContent} at ${x}`).toBe(true)
    }
    await userEvent.click(within(dialog).getByRole('button', { name: /^To-dos/ }))
    expect(await screen.findByRole('dialog', { name: 'To-dos' })).toBeTruthy()
  })

  it('puts a dot on the features button while a to-do is due, and says so', async () => {
    await opened({ todos: true, stamps: true })
    const button = library().getByRole('button', { name: /^Features/ })
    expect(button.getAttribute('aria-label')).toBe('Features')
    expect(button.querySelector('[data-dot]')).toBeNull()
    cleanup()
    addTodo('Due today', { due: today() })
    await opened({ todos: true, stamps: true })
    const due = library().getByRole('button', { name: /^Features/ })
    expect(due.getAttribute('aria-label')).toBe('Features, 1 to-do due')
    expect(due.querySelector('[data-dot]')).not.toBeNull()
  })

  it.each([
    ['a Mac', 1280, 800],
    ['a phone', 390, 844],
  ])('on %s, has the same space between every button up to the gear, whatever is on', async (_, width, height) => {
    await page.viewport(width, height)
    for (const letters of [true, false])
      for (const features of [{ todos: true }, { stamps: true }, { todos: true, stamps: true }, { groups: true }, { todos: true, groups: true }, { stamps: true, groups: true }]) {
        setLetters(letters)
        addTodo('Due today', { due: today() })
        await opened(features)
        const rects = barButtons().map((button) => button.getBoundingClientRect())
        expect(rects.length, JSON.stringify({ letters, features })).toBeGreaterThanOrEqual(2)
        const gaps = rects.slice(1).map((rect, i) => Math.round(rect.left - rects[i].right))
        expect(new Set(gaps), `${JSON.stringify({ letters, features })}: ${names()} ${gaps}`).toEqual(new Set([4]))
        // In one row.
        expect(new Set(rects.map((rect) => Math.round(rect.top + rect.height / 2))).size).toBe(1)
        cleanup()
        replaceTodos({})
      }
  })

  it('fits a 320-point phone at iOS’s largest text, the title and every button in the row, none over another', async () => {
    // Stood in for by a root of 32px, as iOS's adjustment doubles it (lib/textSize).
    document.documentElement.style.fontSize = '32px'
    onTestFinished(() => {
      document.documentElement.style.removeProperty('font-size')
      replaceSubmissions({})
    })
    await page.viewport(320, 568)
    // The tracker's button with nothing kept, marked Plus (no Plus here), and with a follow-up due, its count (1.21.0).
    const due = { late: { at: 1, piece: { document: 'a' }, where: 'Granta', sent: '2026-01-01', followUp: '2026-02-01', answer: 'waiting' as const } }
    for (const [features, kept] of [
      [{ todos: true }, {}],
      [{ stamps: true }, {}],
      [{ todos: true, stamps: true }, {}],
      [{ todos: true, submissions: true }, {}],
      [{ todos: true, submissions: true }, due],
      [{ submissions: true, stamps: true }, due],
      // Writing groups' (24 December), beside each, and as a new writer has them: the tracker's marked Plus.
      [{ groups: true }, {}],
      [{ todos: true, groups: true }, {}],
      [{ submissions: true, groups: true }, {}],
      [{ submissions: true, groups: true }, due],
      [{ stamps: true, groups: true }, {}],
    ] as const) {
      replaceSubmissions(structuredClone(kept))
      addTodo('Due today', { due: today() })
      await opened(features)
      const rects = barButtons().map((button) => button.getBoundingClientRect())
      for (const rect of rects) expect(rect.left >= 0 && rect.right <= 320, JSON.stringify(features)).toBe(true)
      rects.slice(1).forEach((rect, i) => expect(rect.left, JSON.stringify(features)).toBeGreaterThanOrEqual(rects[i].right))
      const h1 = header().querySelector('h1')!
      const title = h1.getBoundingClientRect()
      // At least its first letter, cut after it: "N…", as it was with the coins (the check of 2026-12-11).
      expect(title.width, JSON.stringify(features)).toBeGreaterThanOrEqual(firstLetter(h1) - 0.5)
      expect(title.right).toBeLessThanOrEqual(rects[0].left)
      cleanup()
      replaceTodos({})
    }
  })
})
