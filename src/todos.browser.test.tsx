import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { JSONContent } from '@tiptap/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { DEFAULT_FEATURES, setFeature, setFeatures } from './lib/features'
import { localDay } from './lib/time'
import { addDays } from './lib/earning'
import { addList, addTodo, changeTodo, readTodos, removeList, replaceTodos, todosOf } from './lib/todoStore'
import { App } from './App'

/**
 * To-dos, a feature of their own (Settings → Features): from the ticked
 * circle beside the library's search, with how many are due; Today, Upcoming
 * and the writer's lists beside the one picked, or on a phone one after the
 * other; added, ticked with Undo, given a day, put in a list, deleted; and
 * found by the library's search. A box in a note is the note's, not To-dos'.
 */

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const todos = () => within(screen.getByRole('dialog', { name: 'To-dos' }))
/** The to-dos the list shown has still to do, by their words. */
const shown = () => [...screen.getByRole('dialog', { name: 'To-dos' }).querySelectorAll('section [role=checkbox][aria-checked=false]')].map((one) => one.getAttribute('aria-label'))
const today = () => localDay(Date.now())
/** A part of To-dos, shown or not. */
const part = (selector: string) => screen.getByRole('dialog', { name: 'To-dos' }).querySelector(selector)!
const box = (text: string): JSONContent => ({ type: 'doc', content: [{ type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }] }] })

async function opened() {
  await act(async () => void render(<App />))
  await userEvent.click(await library().findByRole('button', { name: /^To-dos/ }))
  return todos()
}
async function add(words: string) {
  await userEvent.click(todos().getByRole('textbox', { name: 'Add a to-do' }))
  await userEvent.keyboard(`${words}{Enter}`)
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true')
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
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

describe('To-dos', () => {
  it('opens from the ticked circle beside search, which says how many are due, overdue too, and is gone with To-dos off', async () => {
    addTodo('Due today', { due: today() })
    addTodo('Overdue', { due: addDays(today(), -2) })
    addTodo('Some day')
    await act(async () => void render(<App />))
    expect(await library().findByRole('button', { name: 'To-dos, 2 due' })).toBeTruthy()
    act(() => setFeature('todos', false))
    await expect.poll(() => library().queryByRole('button', { name: /^To-dos/ })).toBeNull()
  })

  it('adds one in Today, due today; ticks it, with Undo; and a box in a note isn’t one', async () => {
    await items.create('note', box('A box in a note'))
    await opened()
    // Copy draft §40: empty, it says how to add one, and when that one's due.
    expect(screen.getByText('Nothing due today. Anything you add below is due today.')).toBeTruthy()
    await add('Send chapter four')
    expect(todosOf(readTodos()).map((one) => [one.text, one.due])).toEqual([['Send chapter four', today()]])
    expect(shown()).toEqual(['Send chapter four'])
    await userEvent.click(todos().getByRole('checkbox', { name: 'Send chapter four' }))
    expect(shown()).toEqual([])
    expect(todos().getByRole('status').textContent).toContain('Done: Send chapter four')
    await userEvent.click(todos().getByRole('button', { name: 'Undo' }))
    expect(shown()).toEqual(['Send chapter four'])
    expect(todosOf(readTodos())[0].done).toBeUndefined()
  })

  it('given another day in its details, is in Upcoming under it; deleted, Undo puts it back as it was', async () => {
    const id = addTodo('Proof the cover', { due: today(), note: 'The blue one' })!
    const dialog = await opened()
    await userEvent.click(dialog.getByRole('button', { name: /Proof the cover/ }))
    await userEvent.fill(dialog.getByLabelText('Day'), addDays(today(), 1))
    await userEvent.keyboard('{Tab}')
    await expect.poll(shown).toEqual([])
    await userEvent.click(dialog.getByRole('button', { name: /^Upcoming/ }))
    expect(shown()).toEqual(['Proof the cover'])
    expect(dialog.getByRole('heading', { name: 'Tomorrow' })).toBeTruthy()
    await userEvent.click(dialog.getByRole('button', { name: /Proof the cover/ }))
    const was = readTodos()[id]
    await userEvent.click(dialog.getByRole('button', { name: 'Delete to-do' }))
    expect(shown()).toEqual([])
    await userEvent.click(dialog.getByRole('button', { name: 'Undo' }))
    expect(readTodos()[id]).toEqual({ ...was, at: expect.any(Number) })
    expect(shown()).toEqual(['Proof the cover'])
  })

  it('makes a list, adds into it, renames it, and deleting it, asked first, deletes its to-dos', async () => {
    addTodo('Elsewhere')
    const dialog = await opened()
    await userEvent.click(dialog.getByRole('button', { name: '+ New list' }))
    await userEvent.keyboard('Book launch{Enter}')
    expect(dialog.getByRole('heading', { name: 'Book launch' })).toBeTruthy()
    expect(dialog.getByText('Nothing to do here yet. Add a to-do below.')).toBeTruthy()
    await add('Email the bookshop')
    await add('Order wine')
    expect(shown()).toEqual(['Email the bookshop', 'Order wine'])
    await userEvent.click(dialog.getByRole('button', { name: 'Rename' }))
    await userEvent.fill(dialog.getByRole('textbox', { name: 'List’s name' }), 'Launch party')
    await userEvent.keyboard('{Enter}')
    expect(dialog.getByRole('heading', { name: 'Launch party' })).toBeTruthy()
    await userEvent.click(dialog.getByRole('button', { name: 'Delete' }))
    const ask = dialog.getByRole('alertdialog', { name: 'Delete Launch party?' })
    expect(ask.textContent).toContain('Delete Launch party and its 2 to-dos?')
    await userEvent.click(within(ask).getByRole('button', { name: 'Delete' }))
    expect(todosOf(readTodos()).map((one) => one.text)).toEqual(['Elsewhere'])
    expect(dialog.queryByRole('button', { name: /^Launch party/ })).toBeNull()
    expect(shown()).toEqual(['Elsewhere'])
  })

  // The audit of 15 December (E3): the Return that picks a word from a Japanese or Chinese keyboard's choices made the
  // list, or renamed it, or closed the to-do, with the words half written. WebKit gives that Return key code 229.
  it('leaves a Return that picks a word from the keyboard’s choices to the keyboard: a list’s name, its new name and a to-do’s words', async () => {
    const dialog = await opened()
    const picks = (field: HTMLElement) => {
      fireEvent.keyDown(field, { key: 'Enter', isComposing: true })
      fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 })
    }
    await userEvent.click(dialog.getByRole('button', { name: '+ New list' }))
    await userEvent.keyboard('にほん')
    picks(dialog.getByRole('textbox', { name: 'New list’s name' }))
    expect(dialog.getByRole('textbox', { name: 'New list’s name' })).toBeTruthy()
    expect(dialog.queryByRole('heading', { name: 'にほん' })).toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(dialog.getByRole('heading', { name: 'にほん' })).toBeTruthy()
    await userEvent.click(dialog.getByRole('button', { name: 'Rename' }))
    picks(dialog.getByRole('textbox', { name: 'List’s name' }))
    expect(dialog.getByRole('textbox', { name: 'List’s name' })).toBeTruthy()
    await userEvent.keyboard('{Enter}')
    await add('Order wine')
    await userEvent.click(dialog.getByRole('button', { name: /^Order wine/, expanded: false }))
    const words = dialog.getByRole('textbox', { name: 'To-do' })
    words.focus()
    picks(words)
    expect(document.activeElement).toBe(words)
    // And a new to-do's, half written: nothing added, the words still in the field (the break test of the fixes: with
    // the field empty, as it was here, nothing would have been added either way).
    const adding = dialog.getByRole<HTMLInputElement>('textbox', { name: 'Add a to-do' })
    await userEvent.click(adding)
    await userEvent.keyboard('わいん')
    picks(adding)
    expect(shown()).toEqual(['Order wine'])
    expect(adding.value).toBe('わいん')
  })

  it('keeps what’s done under Done, cleared there in a list', async () => {
    const list = addList('Groceries')!
    changeTodo(addTodo('Milk', { list })!, { done: true })
    addTodo('Bread', { list })
    const dialog = await opened()
    await userEvent.click(dialog.getByRole('button', { name: /^Groceries/ }))
    await userEvent.click(dialog.getByRole('button', { name: /Done \(1\)/ }))
    expect(dialog.getByRole('checkbox', { name: 'Milk' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(dialog.getByRole('button', { name: 'Clear done' }))
    expect(todosOf(readTodos()).map((one) => one.text)).toEqual(['Bread'])
  })

  it('is found by the library’s search, done ones too, and opens at the one picked', async () => {
    const list = addList('Book')!
    addTodo('Edit chapter five', { list })
    changeTodo(addTodo('Send chapter four')!, { done: true })
    await act(async () => void render(<App />))
    await userEvent.click(library().getByRole('textbox', { name: 'Search' }))
    await userEvent.keyboard('chapter')
    const found = within(await library().findByRole('region', { name: 'To-dos found' }))
    expect(found.getAllByRole('button').map((one) => one.textContent)).toEqual(['Edit chapter five', 'Send chapter four'])
    expect(library().getByText(/^No notes match\./)).toBeTruthy()
    await userEvent.click(found.getByRole('button', { name: 'Edit chapter five' }))
    expect(todos().getByRole('heading', { name: 'Book' })).toBeTruthy()
    expect((todos().getByRole('textbox', { name: 'To-do' }) as HTMLInputElement).value).toBe('Edit chapter five')
  })

  it('on a phone, shows the lists first, then one, with the way back', async () => {
    await page.viewport(375, 812)
    addTodo('Due today', { due: today() })
    const dialog = await opened()
    expect(part('nav[aria-label="Lists"]').checkVisibility()).toBe(true)
    expect(part('section[aria-label="Today"]').checkVisibility()).toBe(false)
    await userEvent.click(dialog.getByRole('button', { name: /^Today/ }))
    expect(part('section[aria-label="Today"]').checkVisibility()).toBe(true)
    expect(part('nav[aria-label="Lists"]').checkVisibility()).toBe(false)
    await userEvent.click(dialog.getByRole('button', { name: 'Lists' }))
    expect(part('nav[aria-label="Lists"]').checkVisibility()).toBe(true)
    // And with Escape from a list's add field: the lists again, To-dos still open.
    await userEvent.click(dialog.getByRole('button', { name: /^Today/ }))
    await userEvent.click(dialog.getByRole('textbox', { name: 'Add a to-do' }))
    await userEvent.keyboard('{Escape}')
    expect(part('nav[aria-label="Lists"]').checkVisibility()).toBe(true)
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull()
  })

  it('keeps the day and time while one part of the day is being typed, and what was typed when it’s left by Escape or a press outside', async () => {
    const id = addTodo('Proof the cover', { due: today(), time: '15:00' })!
    const dialog = await opened()
    await userEvent.click(dialog.getByRole('button', { name: /Proof the cover/ }))
    await userEvent.click(dialog.getByLabelText('Day'))
    await userEvent.keyboard('{Backspace}')
    expect(readTodos()[id]).toMatchObject({ due: today(), time: '15:00' })
    await userEvent.click(dialog.getByRole('textbox', { name: 'To-do' }))
    expect(readTodos()[id]).toMatchObject({ due: today(), time: '15:00' })
    await userEvent.keyboard('{End} soon')
    await userEvent.keyboard('{Escape}')
    expect(readTodos()[id]).toMatchObject({ text: 'Proof the cover soon', due: today(), time: '15:00' })
    await userEvent.click(dialog.getByRole('button', { name: /Proof the cover soon/ }))
    await userEvent.click(dialog.getByRole('textbox', { name: 'Note' }))
    await userEvent.keyboard('The blue one')
    // The backdrop around the sheet, as a press there lands.
    act(() => void fireEvent.mouseDown(screen.getByRole('dialog', { name: 'To-dos' }).parentElement!))
    await expect.poll(() => screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull()
    expect(readTodos()[id]).toMatchObject({ note: 'The blue one' })
  })

  it('on a wide screen, closes with the first Escape, whatever list is shown', async () => {
    addList('Book')
    const dialog = await opened()
    await userEvent.click(dialog.getByRole('button', { name: /^Book/ }))
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull()
  })

  it('shows the general list when the list shown is deleted on another device, and adds there', async () => {
    const list = addList('Book')!
    const dialog = await opened()
    await userEvent.click(dialog.getByRole('button', { name: /^Book/ }))
    act(() => removeList(list))
    await expect.poll(() => dialog.queryByRole('heading', { name: 'To-dos', level: 3 })).toBeTruthy()
    expect(dialog.queryByRole('button', { name: 'Rename' })).toBeNull()
    await add('Typed after')
    expect(shown()).toEqual(['Typed after'])
  })

  it('opened from search at a done one, shows it, with what’s done open', async () => {
    changeTodo(addTodo('Send chapter four')!, { done: true })
    await act(async () => void render(<App />))
    await userEvent.click(library().getByRole('textbox', { name: 'Search' }))
    await userEvent.keyboard('chapter')
    await userEvent.click(within(await library().findByRole('region', { name: 'To-dos found' })).getByRole('button', { name: 'Send chapter four' }))
    expect(todos().getByRole('checkbox', { name: 'Send chapter four' }).getAttribute('aria-checked')).toBe('true')
    expect((todos().getByRole('textbox', { name: 'To-do' }) as HTMLInputElement).value).toBe('Send chapter four')
  })
})
