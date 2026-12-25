import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { DEFAULT_FEATURES, setFeature, setFeatures } from './lib/features'
import { localDay } from './lib/time'
import { listsOf, readTodos, replaceTodos, type Todos } from './lib/todoStore'
import { App } from './App'

/**
 * A to-do list's colour and icon (lib/todoStore; Docs/scope-1.21.0.md, B, the owner's pick of 19 December): a folder's
 * eight colours and drawn icons, set from the list's own page with Nib Plus, and shown with or without it: in the side
 * list, the list's title, a row's tag in Today and Upcoming, the line under a to-do on a phone, and beside the list in
 * a to-do's details.
 */

const state = vi.hoisted(() => ({ active: true, known: true }))
vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: state.active }, () => {}, state.known],
}))

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const todos = () => within(screen.getByRole('dialog', { name: 'To-dos' }))
/** The open book's drawing (lib/folderIcons), and the colour on what holds it, as a folder's mark is drawn. */
const book = (within: Element) => within.querySelector('path[d="M12 5v16"]')
const lightOf = (within: Element) => within.querySelector<HTMLElement>('[style*="--light"]')?.style.getPropertyValue('--light')
const today = () => localDay(Date.now())
/** The lists down the side, or on a phone the lists' own page. */
const side = () => within(screen.getByRole('dialog', { name: 'To-dos' }).querySelector<HTMLElement>('nav[aria-label="Lists"]')!)

const NOVEL: Todos = {
  l: { at: 1, list: true, name: 'Novel', made: 1 },
  r: { at: 1, list: true, name: 'Reading', made: 2 },
  a: { at: 1, made: 3, text: 'Finish chapter nine', list: 'l', due: today() },
  b: { at: 1, made: 4, text: 'Return the library books', list: 'r', due: today() },
}
const looked = (): Todos => ({ ...NOVEL, l: { at: 2, list: true, name: 'Novel', made: 1, color: 'purple', icon: 'book-open' } })

async function opened() {
  await act(async () => void render(<App />))
  await userEvent.click(await library().findByRole('button', { name: /^To-dos/ }))
  return todos()
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true')
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
  state.active = true
  state.known = true
  replaceTodos({})
  await db.items.clear()
  await page.viewport(1280, 800)
  setFeature('todos', true)
})
afterEach(() => {
  cleanup()
  replaceTodos({})
  setFeatures(DEFAULT_FEATURES)
  localStorage.clear()
})

describe('a to-do list’s colour and icon', () => {
  it('with Plus, are picked on the list’s own page as a folder’s are, kept with the list, and shown in its title, the side list and a row’s tag; and taken off again', async () => {
    replaceTodos(NOVEL)
    const dialog = await opened()
    // Nothing of it till one is given: no mark, and no room left for one.
    expect(side().getByRole('button', { name: /^Novel/ }).querySelector('[data-list-mark]')).toBeNull()
    await userEvent.click(side().getByRole('button', { name: /^Novel/ }))
    const button = dialog.getByRole('button', { name: 'Colour and icon' })
    expect(button.textContent).toBe('Colour and icon')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    await userEvent.click(within(dialog.getByRole('radiogroup', { name: 'Colour of Novel' })).getByRole('radio', { name: 'Purple' }))
    // A colour alone is a dot of it.
    expect(listsOf(readTodos()).find((list) => list.name === 'Novel')).toMatchObject({ color: 'purple' })
    expect(lightOf(dialog.getByRole('heading', { name: 'Novel' }).parentElement!)).toBe('#8345c9')
    expect(within(dialog.getByRole('radiogroup', { name: 'Icon of Novel' })).getByRole('radio', { name: 'No icon' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(within(dialog.getByRole('radiogroup', { name: 'Icon of Novel' })).getByRole('radio', { name: 'Open book' }))
    expect(listsOf(readTodos()).find((list) => list.name === 'Novel')).toMatchObject({ color: 'purple', icon: 'book-open' })
    expect(within(dialog.getByRole('radiogroup', { name: 'Icon of Novel' })).getByRole('radio', { name: 'Open book' }).getAttribute('aria-checked')).toBe('true')
    const title = dialog.getByRole('heading', { name: 'Novel' }).parentElement!
    expect(book(title)).toBeTruthy()
    expect(lightOf(title)).toBe('#8345c9')
    const inSide = side().getByRole('button', { name: /^Novel/ })
    expect(book(inSide)).toBeTruthy()
    expect(lightOf(inSide)).toBe('#8345c9')
    // The lists' names stay in line: one with no mark keeps the room of one.
    const left = (name: RegExp) => [...dialog.getByRole('button', { name }).querySelectorAll('span')].find((one) => one.textContent && !one.children.length)!.getBoundingClientRect().left
    expect(left(/^Reading/)).toBe(left(/^Novel/))
    expect(left(/^To-dos/)).toBe(left(/^Novel/))

    // In Today, on the tag that names a to-do's list; a list with none has its name alone.
    await userEvent.click(side().getByRole('button', { name: /^Today/ }))
    const tagOf = (words: string) => dialog.getByRole('checkbox', { name: words }).closest('[data-row]')!.querySelector<HTMLElement>('[data-list-tag]')!
    expect(tagOf('Finish chapter nine').textContent).toBe('Novel')
    expect(book(tagOf('Finish chapter nine'))).toBeTruthy()
    expect(lightOf(tagOf('Finish chapter nine'))).toBe('#8345c9')
    expect(tagOf('Return the library books').textContent).toBe('Reading')
    expect(tagOf('Return the library books').querySelector('svg')).toBeNull()
    // And beside the list in a to-do's details.
    await userEvent.click(dialog.getByText('Finish chapter nine'))
    expect(book(dialog.getByRole('combobox', { name: 'List' }).parentElement!)).toBeTruthy()

    // Taken off again, each.
    await userEvent.click(side().getByRole('button', { name: /^Novel/ }))
    await userEvent.click(dialog.getByRole('button', { name: 'Colour and icon' }))
    await userEvent.click(within(dialog.getByRole('radiogroup', { name: 'Colour of Novel' })).getByRole('radio', { name: 'No colour' }))
    await userEvent.click(within(dialog.getByRole('radiogroup', { name: 'Icon of Novel' })).getByRole('radio', { name: 'No icon' }))
    const plain = listsOf(readTodos()).find((list) => list.name === 'Novel')!
    expect('color' in plain || 'icon' in plain).toBe(false)
    expect(side().getByRole('button', { name: /^Novel/ }).querySelector('[data-list-mark]')).toBeNull()
    // The list everyone has takes none.
    await userEvent.click(side().getByRole('button', { name: /^To-dos/ }))
    expect(dialog.queryByRole('button', { name: /Colour and icon/ })).toBeNull()
  })

  it('without Plus, show as they were given, and the button, marked Plus, asks for Plus in place of the picker', async () => {
    state.active = false
    replaceTodos(looked())
    const dialog = await opened()
    expect(book(side().getByRole('button', { name: /^Novel/ }))).toBeTruthy()
    expect(lightOf(side().getByRole('button', { name: /^Novel/ }))).toBe('#8345c9')
    await userEvent.click(side().getByRole('button', { name: /^Novel/ }))
    const button = dialog.getByRole('button', { name: 'Colour and icon, Plus' })
    expect(button.textContent).toBe('Colour and iconPlus')
    await userEvent.click(button)
    expect(await screen.findByText('A colour and an icon for each list come with Nib Plus.')).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Icon of Novel' })).toBeNull()
    // Over To-dos, which stays as it was under it.
    const offer = document.getElementById('nib-plus-title')!.closest<HTMLElement>('[role=dialog]')!
    const box = offer.getBoundingClientRect()
    expect(offer.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 24))).toBe(true)
    expect(listsOf(readTodos()).find((list) => list.name === 'Novel')).toMatchObject({ color: 'purple', icon: 'book-open' })
  })

  it('marks nothing Plus till the App Store has said, as Nib opens', async () => {
    state.active = false
    state.known = false
    replaceTodos(NOVEL)
    const dialog = await opened()
    await userEvent.click(side().getByRole('button', { name: /^Novel/ }))
    expect(dialog.getByRole('button', { name: 'Colour and icon' }).textContent).toBe('Colour and icon')
  })

  it('shows a colour or an icon from a later Nib, one this Nib hasn’t, as none, and keeps it', async () => {
    replaceTodos({ ...NOVEL, l: { at: 2, list: true, name: 'Novel', made: 1, color: 'ultraviolet', icon: 'constructor' } })
    const dialog = await opened()
    expect(side().getByRole('button', { name: /^Novel/ }).querySelector('[data-list-mark]')).toBeNull()
    await userEvent.click(side().getByRole('button', { name: /^Novel/ }))
    await userEvent.click(dialog.getByRole('button', { name: 'Colour and icon' }))
    expect(within(dialog.getByRole('radiogroup', { name: 'Colour of Novel' })).getByRole('radio', { name: 'No colour' }).getAttribute('aria-checked')).toBe('true')
    expect(listsOf(readTodos()).find((list) => list.name === 'Novel')).toMatchObject({ color: 'ultraviolet', icon: 'constructor' })
  })

  it('on a phone, show in the lists, in the list’s title, and in the line under a to-do in Today, its buttons under its name', async () => {
    await page.viewport(390, 800)
    replaceTodos(looked())
    const dialog = await opened()
    expect(book(side().getByRole('button', { name: /^Novel/ }))).toBeTruthy()
    await userEvent.click(side().getByRole('button', { name: /^Today/ }))
    const row = dialog.getByRole('checkbox', { name: 'Finish chapter nine' }).closest('[data-row]')!
    expect(book(row)).toBeTruthy()
    expect(lightOf(row)).toBe('#8345c9')
    expect(row.textContent).toContain('Novel')
    await userEvent.click(dialog.getByRole('button', { name: 'Lists' }))
    await userEvent.click(side().getByRole('button', { name: /^Novel/ }))
    const heading = dialog.getByRole('heading', { name: 'Novel' })
    expect(book(heading.parentElement!)).toBeTruthy()
    // Room for the name: its three buttons on a line of their own under it, each a finger's height.
    const button = dialog.getByRole('button', { name: 'Colour and icon' })
    expect(button.getBoundingClientRect().top).toBeGreaterThanOrEqual(heading.getBoundingClientRect().bottom)
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(390)
    expect(dialog.getByRole('button', { name: 'Delete' }).getBoundingClientRect().right).toBeLessThanOrEqual(390)
    await userEvent.click(button)
    const swatch = within(dialog.getByRole('radiogroup', { name: 'Colour of Novel' })).getByRole('radio', { name: 'Teal' })
    expect(swatch.getBoundingClientRect().right).toBeLessThanOrEqual(390)
    await userEvent.click(swatch)
    expect(listsOf(readTodos()).find((list) => list.name === 'Novel')).toMatchObject({ color: 'teal', icon: 'book-open' })
  })

  it('on a phone, leave the dot before a list’s name where the line’s other dots are, with a mark or without', async () => {
    await page.viewport(390, 800)
    replaceTodos({ ...looked(), a: { ...NOVEL.a, time: '09:00', note: 'Ana' }, b: { ...NOVEL.b, time: '10:00', note: 'Tuesday' } } as Todos)
    const dialog = await opened()
    await userEvent.click(side().getByRole('button', { name: /^Today/ }))
    /** Where an element's own words start: after its dot, which is drawn and isn't text of the page. */
    const words = (within: Element) => {
      const range = document.createRange()
      range.selectNodeContents(document.createTreeWalker(within, NodeFilter.SHOW_TEXT).nextNode()!)
      return range.getBoundingClientRect().left
    }
    for (const name of ['Finish chapter nine', 'Return the library books']) {
      const list = dialog.getByRole('checkbox', { name }).closest('[data-row]')!.querySelector('[data-list-name]')!
      const [time, note] = [list.previousElementSibling!, list.nextElementSibling!]
      const starts = list.querySelector('[data-list-mark]')?.getBoundingClientRect().left ?? words(list)
      expect(Math.abs(starts - time.getBoundingClientRect().right - (words(note) - list.getBoundingClientRect().right))).toBeLessThan(0.5)
    }
  })
})
