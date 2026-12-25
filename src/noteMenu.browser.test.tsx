import { act, render, screen, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from './App'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { replaceFolderSettings } from './lib/folderSettings'
import { menu, onCard, openNoteMenu } from './test-menu'

/**
 * The ••• menu (components/NoteMenu): over an open note, and on its card in
 * the library, in a browser, where the app's own rows aren't offered.
 */

const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const libraryEl = () => document.querySelector<HTMLElement>('.nib-library')!
const library = () => within(libraryEl())
const titles = () => [...libraryEl().querySelectorAll('[data-id] [data-title]')].map((title) => title.textContent)
const cardOf = (id: string) => libraryEl().querySelector<HTMLElement>(`[data-id="${id}"]`)!
const rows = () => menu().getAllByRole('button').map((row) => row.querySelector('.font-medium')!.textContent)
const started = async (count: number) => {
  await act(async () => void render(<App />))
  await expect.poll(titles).toHaveLength(count)
}

let tides = ''
let ferry = ''

beforeEach(async () => {
  localStorage.clear()
  replaceFolderSettings({})
  await db.items.clear()
  await page.viewport(1280, 800)
  ferry = await items.create('note', doc('Ferry times'))
  tides = await items.create('note', doc('Tides'))
})

describe('over an open note', () => {
  it('has the most wanted side by side over the rest, a line only where a name doesn’t say enough, and Commands at its foot', async () => {
    await started(2)
    await userEvent.click(cardOf(tides).querySelector('button')!)
    await userEvent.click(await screen.findByRole('button', { name: 'Note menu' }))
    expect(menu().getByRole('heading', { name: 'Tides' })).toBeTruthy()
    expect(rows()).toEqual(['Pin', 'Folder', 'Find', 'Focus mode', 'Export', 'Version history', 'More…', 'Lock this note…', 'Move to the archive', 'Move to trash', 'All commands'])
    const tiles = [...document.querySelectorAll<HTMLElement>('.nib-tiles button')]
    expect(tiles.map((tile) => [tile.textContent, tile.getAttribute('aria-label')])).toEqual([
      ['Pin', 'Pin'],
      ['Folder', 'Move to folder…'],
      ['Find', 'Find in this note'],
    ])
    expect(new Set(tiles.map((tile) => tile.offsetTop)).size).toBe(1)
    const lines = menu().getAllByRole('button').map((row) => row.querySelector('.font-medium + .text-muted')?.textContent)
    expect(lines.filter(Boolean)).toEqual(['Hide everything but your words.', 'Duplicate, read-only and template.'])
    // What the others do is there for a pointer resting on one, and a screen reader.
    for (const row of menu().getAllByRole('button')) expect(row.title || row.querySelector('.font-medium + .text-muted')?.textContent, row.textContent!).toMatch(/\./)

    await userEvent.click(menu().getByRole('button', { name: /^All commands/ }))
    const search = within(await screen.findByRole('dialog', { name: 'Commands' })).getByRole('combobox')
    await expect.poll(() => document.activeElement).toBe(search)
    expect(screen.queryByRole('dialog', { name: 'Note menu' })).toBeNull()
  })

  it('has focus mode and Commands alone with nothing written yet, and goes in focus mode with a mouse, which has ⌘K', async () => {
    await db.items.clear()
    await started(0)
    await userEvent.click(library().getByRole('button', { name: 'New note' }))
    await expect.poll(() => libraryEl().dataset.open).toBe('false')
    await openNoteMenu()
    expect(rows()).toEqual(['Focus mode', 'All commands'])
    await userEvent.click(menu().getByRole('button', { name: /^Focus mode/ }))
    await expect.poll(() => screen.queryByRole('button', { name: 'Note menu' })).toBeNull()
  })

  it('is gone round with the arrows, closes with Escape, and gives the keyboard back to its button', async () => {
    await started(2)
    await userEvent.click(cardOf(tides).querySelector('button')!)
    const button = await screen.findByRole('button', { name: 'Note menu' })
    button.focus()
    await userEvent.keyboard('{Enter}')
    const on = () => document.activeElement?.querySelector('.font-medium')?.textContent
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    expect(on()).toBe('Folder')
    // Down from any of the ones side by side is to the row under them; up from there, the last of them.
    await userEvent.keyboard('{ArrowDown}')
    expect(on()).toBe('Focus mode')
    await userEvent.keyboard('{ArrowRight}')
    expect(on()).toBe('Focus mode')
    await userEvent.keyboard('{ArrowUp}')
    expect(on()).toBe('Find')
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}')
    expect(on()).toBe('All commands')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('opens a list in its own place, by the keyboard too, and goes back to the row it came from', async () => {
    await started(2)
    await userEvent.click(cardOf(tides).querySelector('button')!)
    const button = await screen.findByRole('button', { name: 'Note menu' })
    button.focus()
    await userEvent.keyboard('{Enter}')
    menu().getByRole('button', { name: /^More…/ }).focus()
    await userEvent.keyboard('{Enter}')
    const more = within(screen.getByRole('dialog', { name: 'More' }))
    expect(more.getAllByRole('button').map((row) => row.querySelector('.font-medium')?.textContent ?? row.textContent)).toEqual(['More', 'Duplicate', 'Make read-only', 'Save as template'])
    expect(document.activeElement?.textContent).toMatch(/^Duplicate/)
    await userEvent.keyboard('{ArrowUp}{Enter}')
    expect(document.activeElement?.textContent).toMatch(/^More…/)
    await userEvent.keyboard('{Enter}{ArrowDown}{Enter}')
    await expect.poll(async () => (await items.get(tides))?.readOnly).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    // Read-only, the way out of it is in the menu itself.
    await openNoteMenu()
    await userEvent.click(menu().getByRole('button', { name: /^Allow editing/ }))
    await expect.poll(async () => (await items.get(tides))?.readOnly).toBeFalsy()
  })

  it('keeps the keyboard to itself as a list is opened with a pointer, with no row ringed for it, and the arrows go on', async () => {
    await started(2)
    await userEvent.click(cardOf(tides).querySelector('button')!)
    await openNoteMenu()
    await userEvent.click(menu().getByRole('button', { name: /^More…/ }))
    const more = screen.getByRole('dialog', { name: 'More' })
    expect(document.activeElement).toBe(more)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(document.activeElement?.textContent).toMatch(/^Duplicate/)
    await userEvent.click(within(more).getByRole('button', { name: 'More' }))
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Note menu' }))
  })

  it('finds in the note, with the find bar taking the keyboard', async () => {
    await started(2)
    await userEvent.click(cardOf(tides).querySelector('button')!)
    await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toBe('Tides')
    await openNoteMenu()
    await userEvent.click(menu().getByRole('button', { name: /^Find in this note/ }))
    await expect.poll(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.getAttribute('placeholder')).toMatch(/find/i)
  })
})

describe('on a card', () => {
  it('opens at the pointer with the mouse’s other button, and all of it stays in the window', async () => {
    await started(2)
    await userEvent.click(cardOf(tides), { button: 'right' })
    expect(menu().getByRole('heading', { name: 'Tides' })).toBeTruthy()
    expect(rows()).toEqual(['Pin', 'Folder', 'Export', 'Version history', 'More…', 'Lock this note…', 'Move to the archive', 'Move to trash'])
    // Nothing opened under it.
    expect(libraryEl().dataset.open).toBe('true')
    await userEvent.keyboard('{Escape}')

    await page.viewport(700, 460)
    await userEvent.click(cardOf(ferry), { button: 'right' })
    document.getAnimations().forEach((animation) => animation.finish())
    const box = screen.getByRole('dialog').getBoundingClientRect()
    expect(box.top).toBeGreaterThanOrEqual(0)
    expect(box.bottom).toBeLessThanOrEqual(460)
    expect(box.right).toBeLessThanOrEqual(700)
  })

  it('pins, files, archives and copies that note, whichever is open', async () => {
    await started(2)
    await onCard('Ferry times', 'pin')
    await expect.poll(async () => (await items.get(ferry))?.pinnedAt).toBeDefined()
    await onCard('Ferry times', 'folder')
    const filing = within(await screen.findByRole('dialog', { name: 'Folder and categories' }))
    await userEvent.fill(filing.getByRole('textbox', { name: 'New folder' }), 'Harbour')
    await userEvent.keyboard('{Enter}')
    await expect.poll(async () => (await items.get(ferry))?.folder).toBe('Harbour')
    await userEvent.click(filing.getByRole('button', { name: 'Done' }))
    expect((await items.get(tides))?.folder).toBeUndefined()

    await onCard('Tides', 'archive')
    expect(await library().findByText('Moved to the archive.')).toBeTruthy()
    await expect.poll(titles).toEqual(['Ferry times'])

    await onCard('Ferry times', 'more', 'duplicate')
    await expect.poll(() => libraryEl().dataset.open).toBe('false')
    expect((await items.list('note')).filter((item) => item.archivedAt === undefined)).toHaveLength(2)
  })

  it('makes that one read-only, and a template of it, from More', async () => {
    await started(2)
    await onCard('Ferry times', 'more', 'read-only')
    await expect.poll(async () => (await items.get(ferry))?.readOnly).toBe(true)
    await onCard('Tides', 'more', 'save-template')
    expect(await screen.findByText('Saved as a template. It’s in Templates, in the library.')).toBeTruthy()
    expect((await items.list('note')).filter((item) => item.template).map((item) => item.id)).not.toContain(tides)
    expect((await items.get(tides))?.readOnly).toBeFalsy()
  })

  it('opens it under the library for its history, which shows there', async () => {
    await started(2)
    await userEvent.click(cardOf(ferry).querySelector('button')!)
    await userEvent.click(await screen.findByRole('button', { name: 'Notes' }))
    await onCard('Tides', 'history')
    expect(await library().findByText('History')).toBeTruthy()
    await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toBe('Tides')
    expect(libraryEl().dataset.open).toBe('true')
  })

  it('exports that one', async () => {
    let made: Promise<string> | undefined
    const kept = URL.createObjectURL.bind(URL)
    const url = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      made = (blob as Blob).text()
      return kept(blob as Blob)
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    onTestFinished(() => {
      url.mockRestore()
      click.mockRestore()
    })
    await started(2)
    await onCard('Tides', 'export')
    await expect.poll(() => made).toBeDefined()
    expect(await made).toContain('Tides')
    expect(await made).not.toContain('Ferry')
  })
})

describe('the row of folders', () => {
  it('counts what’s in each of the tab open, begins where the cards do, and has both in the folders’ own panel', async () => {
    await items.setFolder(tides, 'Harbour')
    await items.setFolder(ferry, 'Harbour')
    await items.create('page', doc('Chapter one'), { folder: 'Harbour' })
    await started(2)
    const chip = () => within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Harbour/ }).textContent
    expect(chip()).toBe('Harbour 2')
    document.getAnimations().forEach((animation) => animation.finish())
    // Whichever of the two is first: made in the same moment or not, either can be.
    expect(screen.getByRole('group', { name: 'Show' }).getBoundingClientRect().left).toBe(Math.min(...[tides, ferry].map((id) => cardOf(id).getBoundingClientRect().left)))
    await userEvent.click(screen.getByRole('tab', { name: 'Pages' }))
    await expect.poll(chip).toBe('Harbour 1')
    // The other tab's count, not one gone up or down: it doesn't roll.
    expect(libraryEl().querySelector('.nib-count[data-rolled]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Edit folders and categories' }))
    await expect.poll(() => library().getByRole('textbox', { name: 'New folder' })).toBeTruthy()
    expect(libraryEl().textContent).toMatch(/Harbour\s*3/)
  })
})
