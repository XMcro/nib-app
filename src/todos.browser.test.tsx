import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { JSONContent } from '@tiptap/react'
import '@fontsource-variable/inter'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { DEFAULT_FEATURES, setFeature, setFeatures } from './lib/features'
import { dateOf, localDay } from './lib/time'
import { addDays } from './lib/earning'
import { addList, addTodo, changeTodo, readTodos, removeList, replaceTodos, todosOf } from './lib/todoStore'
import { App } from './App'
import { Todos } from './components/Todos'

/**
 * To-dos, a feature of their own (Settings → Features): from the ticked
 * circle in the library's bar, with how many are due; Today, Upcoming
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
  it('opens from the ticked circle in the library’s bar, which says how many are due, overdue too, and is gone with To-dos off', async () => {
    addTodo('Due today', { due: today() })
    addTodo('Overdue', { due: addDays(today(), -2) })
    addTodo('Some day')
    await act(async () => void render(<App />))
    expect(await library().findByRole('button', { name: 'To-dos, 2 due' })).toBeTruthy()
    act(() => setFeature('todos', false))
    await expect.poll(() => library().queryByRole('button', { name: /^To-dos/ })).toBeNull()
  })

  it.each([
    [1280, 800],
    [390, 844],
  ])('stands each to-do’s words level with its circle, %i wide', async (width, height) => {
    await page.viewport(width, height)
    addTodo('Buy printer ink', { due: today() })
    await opened()
    // A phone opens on the lists, with each a screen of its own.
    if (width < 768) await userEvent.click(todos().getByRole('button', { name: /^Today/ }))
    // Once it’s open: measured as it grows, everything is small, and so is any gap.
    await expect.poll(() => Math.round(part('[data-circle]').getBoundingClientRect().height)).toBe(18)
    const middle = (selector: string) => {
      const { top, height } = part(selector).getBoundingClientRect()
      return top + height / 2
    }
    await expect.poll(() => Math.abs(middle('[data-words]') - middle('[data-circle]'))).toBeLessThanOrEqual(1)
  })

  it('adds one in Today, due today; ticks it, with Undo; and a box in a note isn’t one', async () => {
    await items.create('note', box('A box in a note'))
    await opened()
    // Copy draft §40: empty, it says how to add one, and when that one's due; the field above it on a wide screen since
    // 1.21.0 (step 6, Docs/scope-1.21.0.md), below it on a phone.
    expect(screen.getByText('Nothing due today. Anything you add above is due today.')).toBeTruthy()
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
    expect(dialog.getByText('Nothing to do here yet. Add a to-do above.')).toBeTruthy()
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

describe('To-dos, a calm list (A, Docs/scope-1.21.0.md, 18 December)', () => {
  const dialog = () => screen.getByRole('dialog', { name: 'To-dos' })
  /** A to-do's row, by its words. */
  const row = (words: string) => dialog().querySelector(`[role=checkbox][aria-label="${words}"]`)!.closest<HTMLElement>('[data-row]')!
  /** The field to add one, with what's beside it or under it. */
  const adder = () => within(todos().getByRole('textbox', { name: 'Add a to-do' }).parentElement!)
  const dueOf = (words: string) => Object.values(readTodos()).find((one) => 'text' in one && one.text === words) as { due?: string; done?: number } | undefined
  /** Gone into Done, its moment through. */
  const settled = { timeout: 4000 }
  /** "1 of 4 done", its numbers rolled up. */
  const progress = () => [...dialog().querySelectorAll('p')].find((line) => / of \d+ done$/.test(line.textContent ?? ''))?.textContent
  /** What's moving in To-dos: not what's played through and kept, as it was grown. */
  const running = () => dialog().getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running')
  /** Customize → Motion: None, as lib/look's applyLook puts it on the page: once Nib is up, or its own look would take it off. */
  function still() {
    document.documentElement.dataset.motion = 'none'
    onTestFinished(() => void delete document.documentElement.dataset.motion)
  }
  async function openToday() {
    await opened()
    await userEvent.click(within(part('nav[aria-label="Lists"]') as HTMLElement).getByRole('button', { name: /^Today/ }))
  }

  it('says how far the day has come under its date, and moves on once one ticked has folded into Done', async () => {
    addTodo('Revise chapter three', { due: today() })
    addTodo('Email the editor', { due: today() })
    addTodo('Read the rules', { due: addDays(today(), -1) })
    changeTodo(addTodo('Post the letter', { due: today() })!, { done: true })
    await openToday()
    await expect.poll(progress).toBe('1 of 4 done')
    expect(part('[data-day-bar]').getAttribute('style')).toContain('width: 25%')
    expect(todos().getByRole('button', { name: /^Done \(1\)/ })).toBeTruthy()
    await userEvent.click(todos().getByRole('checkbox', { name: 'Email the editor' }))
    // Held where it was, struck through, time to undo it.
    expect(row('Email the editor')).toBeTruthy()
    expect(progress()).toBe('1 of 4 done')
    await expect.poll(progress, settled).toBe('2 of 4 done')
    expect(part('[data-day-bar]').getAttribute('style')).toContain('width: 50%')
    expect(todos().getByRole('button', { name: /^Done \(2\)/ })).toBeTruthy()
    expect(shown()).toEqual(['Read the rules', 'Revise chapter three'])
  })

  it('ticks with the circle inking, the tick drawn and a line drawn through the words', async () => {
    addTodo('Email the editor', { due: today() })
    await openToday()
    await userEvent.click(todos().getByRole('checkbox', { name: 'Email the editor' }))
    for (const name of ['circle', 'mark', 'words']) expect(row('Email the editor').querySelector(`[data-${name}]`)!.getAnimations()).toHaveLength(1)
  })

  it('moves an overdue one to today with its Today button, and Overdue goes once it’s empty', async () => {
    addTodo('Read the rules', { due: addDays(today(), -2) })
    addTodo('Email the editor', { due: today() })
    await openToday()
    expect(todos().getByText('Overdue')).toBeTruthy()
    await userEvent.click(within(row('Read the rules')).getByRole('button', { name: /to today$/ }))
    expect(dueOf('Read the rules')!.due).toBe(today())
    expect(dialog().querySelector('h4:not([data-ghost])')).toBeNull()
    expect(within(row('Read the rules')).queryByRole('button', { name: /to today$/ })).toBeNull()
  })

  it('on a wide screen, keeps each time on one line, however long, with the words beside them level (App Store pictures of 1.21.0)', async () => {
    for (const [i, time] of ['12:30', '22:45', '09:05'].entries()) addTodo(`Timed ${i}`, { due: today(), time })
    addTodo('No time', { due: today() })
    await opened()
    await expect.poll(shown).toHaveLength(4)
    // Nib's own type, a little wider than the one a test would stand in with.
    await document.fonts.load('12.5px "Inter Variable"')
    const rows = [...dialog().querySelectorAll('section [data-row]')].map((row) => ({ time: row.querySelector('[data-time]')!, words: row.querySelector('[data-words]')! }))
    for (const { time, words } of rows) {
      const written = document.createRange()
      written.selectNodeContents(time)
      const boxes = [...written.getClientRects()]
      expect(new Set(boxes.map((box) => Math.round(box.top))).size, time.textContent ?? '').toBeLessThan(2)
      if (boxes.length) expect(boxes[0].right).toBeLessThan(words.getBoundingClientRect().left)
    }
    expect(new Set(rows.map(({ words }) => Math.round(words.getBoundingClientRect().left))).size).toBe(1)
  })

  it('says “All done for today” as the last is ticked, with drops of ink', async () => {
    addTodo('Email the editor', { due: today() })
    await openToday()
    await userEvent.click(todos().getByRole('checkbox', { name: 'Email the editor' }))
    await expect.poll(() => todos().queryByText('All done for today'), settled).toBeTruthy()
    const drops = [...dialog().querySelectorAll('[data-drop]')]
    expect(drops).toHaveLength(6)
    for (const drop of drops) expect(drop.getAnimations()).toHaveLength(1)
    await expect.poll(progress).toBe('1 of 1 done')
  })

  it('on a wide screen, adds at the top for its date: the list’s own till another’s picked, or none (the owner’s word on build 83)', async () => {
    await openToday()
    const picker = () => adder().getByLabelText('Pick a date') as HTMLInputElement
    const said = () => adder().getByRole('group', { name: 'When it’s due' }).textContent
    const words = (day: string) => dateOf(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(day.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) })
    // One date, said as a date: no Today, Tomorrow or Next week to choose from.
    expect(adder().getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toEqual(['No day'])
    expect(picker().value).toBe(today())
    expect(said()).toBe(words(today()))
    await add('For today')
    expect(dueOf('For today')!.due).toBe(today())
    const later = addDays(today(), 12)
    fireEvent.change(picker(), { target: { value: later } })
    expect(said()).toBe(words(later))
    await add('For later')
    expect(dueOf('For later')!.due).toBe(later)
    // Kept for the next one, till it's taken off.
    await add('For later too')
    expect(dueOf('For later too')!.due).toBe(later)
    await userEvent.click(adder().getByRole('button', { name: 'No day' }))
    expect(said()).toBe('Pick a date')
    expect(adder().queryByRole('button', { name: 'No day' })).toBeNull()
    await add('Some day')
    expect(dueOf('Some day')!.due).toBeUndefined()
    // The field above the list.
    const field = todos().getByRole('textbox', { name: 'Add a to-do' })
    expect(field.compareDocumentPosition(row('For today')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('on a wide screen, the date begins as the list’s own: tomorrow in Upcoming, none in a list', async () => {
    addList('Book launch')
    await openToday()
    const pick = (name: RegExp) => userEvent.click(within(part('nav[aria-label="Lists"]') as HTMLElement).getByRole('button', { name }))
    await pick(/^Upcoming/)
    expect((adder().getByLabelText('Pick a date') as HTMLInputElement).value).toBe(addDays(today(), 1))
    await pick(/^Book launch/)
    expect((adder().getByLabelText('Pick a date') as HTMLInputElement).value).toBe('')
  })

  it('on a wide screen, the calendar opens as the date’s pressed, and gone, the words have the keyboard again for Return', async () => {
    const show = vi.spyOn(HTMLInputElement.prototype, 'showPicker').mockImplementation(() => {})
    onTestFinished(() => show.mockRestore())
    await openToday()
    const field = todos().getByRole('textbox', { name: 'Add a to-do' })
    const picker = adder().getByLabelText('Pick a date') as HTMLInputElement
    await userEvent.click(field)
    await userEvent.keyboard('Proof the cover')
    await userEvent.click(picker)
    expect(show).toHaveBeenCalledTimes(1)
    const later = addDays(today(), 3)
    fireEvent.change(picker, { target: { value: later } })
    act(() => picker.blur())
    expect(document.activeElement).toBe(field)
    await userEvent.keyboard('{Enter}')
    expect(dueOf('Proof the cover')!.due).toBe(later)
  })

  it('on a phone, adds at the foot: Today for today, and Pick a date for the day picked', async () => {
    await page.viewport(375, 812)
    addTodo('Email the editor', { due: today() })
    await openToday()
    const field = todos().getByRole('textbox', { name: 'Add a to-do' })
    expect(field.compareDocumentPosition(row('Email the editor')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    const picker = () => dialog().querySelector<HTMLInputElement>('input[type=date][aria-label="Pick a date"]')!
    // Nothing typed, nothing to add.
    expect(adder().getByRole('button', { name: 'Today' }).hasAttribute('disabled')).toBe(true)
    expect(picker().disabled).toBe(true)
    await userEvent.click(field)
    await userEvent.keyboard('Call the printer')
    await userEvent.click(adder().getByRole('button', { name: 'Today' }))
    expect(dueOf('Call the printer')!.due).toBe(today())
    expect((field as HTMLInputElement).value).toBe('')
    await userEvent.keyboard('Proof the cover')
    fireEvent.change(picker(), { target: { value: addDays(today(), 3) } })
    expect(dueOf('Proof the cover')!.due).toBe(addDays(today(), 3))
    // Another day picked while the picker's open moves it there.
    fireEvent.change(picker(), { target: { value: addDays(today(), 4) } })
    expect(dueOf('Proof the cover')!.due).toBe(addDays(today(), 4))
    expect(Object.keys(readTodos())).toHaveLength(3)
  })

  it('on a phone, a swipe right ticks one, a swipe left deletes it, and a short one springs back', async () => {
    await page.viewport(375, 812)
    addTodo('Tick me', { due: today() })
    addTodo('Delete me', { due: today() })
    addTodo('Leave me', { due: today() })
    await openToday()
    const swipe = (words: string, by: number, pointerType = 'touch') => {
      const front = row(words).querySelector('[data-front]')!
      fireEvent.pointerDown(front, { pointerType, pointerId: 1, clientX: 150, clientY: 300 })
      fireEvent.pointerMove(front, { pointerType, pointerId: 1, clientX: 150 + by / 2, clientY: 300 })
      fireEvent.pointerMove(front, { pointerType, pointerId: 1, clientX: 150 + by, clientY: 300 })
      fireEvent.pointerUp(front, { pointerType, pointerId: 1, clientX: 150 + by, clientY: 300 })
    }
    swipe('Leave me', 40)
    expect(dueOf('Leave me')!.done).toBeUndefined()
    expect(row('Leave me').querySelector<HTMLElement>('[data-front]')!.style.transform).toBe('')
    // Not by a mouse.
    swipe('Leave me', 250, 'mouse')
    expect(dueOf('Leave me')!.done).toBeUndefined()
    swipe('Tick me', 250)
    expect(dueOf('Tick me')!.done).toBeTypeOf('number')
    expect(screen.getByRole('status').textContent).toContain('Done: Tick me')
    swipe('Delete me', -250)
    await expect.poll(() => dueOf('Delete me')).toBeUndefined()
    expect(screen.getByRole('status').textContent).toContain('Deleted: Delete me')
  })

  it('brings one deleted while it’s being ticked back ticked, with Undo (the review of 19 December)', async () => {
    addTodo('Email the editor', { due: today() })
    addTodo('Proof the cover', { due: today() })
    await openToday()
    await userEvent.click(todos().getByRole('checkbox', { name: 'Email the editor' }))
    await userEvent.click(within(row('Email the editor')).getByRole('button', { name: 'Email the editor', expanded: false }))
    await userEvent.click(todos().getByRole('button', { name: 'Delete to-do' }))
    expect(dueOf('Email the editor')).toBeUndefined()
    await userEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }))
    expect(dueOf('Email the editor')!.done).toBeTypeOf('number')
  })

  it('on a wide screen, keeps what’s typed to add as another list is picked', async () => {
    addList('Book launch')
    await openToday()
    await userEvent.click(todos().getByRole('textbox', { name: 'Add a to-do' }))
    await userEvent.keyboard('Email the bookshop')
    await userEvent.click(within(part('nav[aria-label="Lists"]') as HTMLElement).getByRole('button', { name: /^Book launch/ }))
    expect((todos().getByRole('textbox', { name: 'Add a to-do' }) as HTMLInputElement).value).toBe('Email the bookshop')
  })

  it('on a phone, says Return adds for tomorrow in Upcoming; Pick a date is 16 points, so an iPhone doesn’t zoom to it; and is off again once its picker’s gone with nothing typed', async () => {
    await page.viewport(375, 812)
    await opened()
    await userEvent.click(within(part('nav[aria-label="Lists"]') as HTMLElement).getByRole('button', { name: /^Upcoming/ }))
    expect(todos().getByRole('textbox', { name: 'Add a to-do' }).getAttribute('placeholder')).toBe('Add a to-do for tomorrow')
    const picker = () => dialog().querySelector<HTMLInputElement>('input[type=date][aria-label="Pick a date"]')!
    expect(getComputedStyle(picker()).fontSize).toBe('16px')
    await userEvent.click(todos().getByRole('textbox', { name: 'Add a to-do' }))
    await userEvent.keyboard('Proof the cover')
    fireEvent.change(picker(), { target: { value: addDays(today(), 3) } })
    expect(picker().disabled).toBe(false)
    fireEvent.blur(picker())
    expect(picker().disabled).toBe(true)
  })

  it('on a phone, springs back from a swipe the system takes, and still answers a key after a swipe', async () => {
    await page.viewport(375, 812)
    addTodo('Leave me', { due: today() })
    await openToday()
    const front = row('Leave me').querySelector<HTMLElement>('[data-front]')!
    fireEvent.pointerDown(front, { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 300 })
    fireEvent.pointerMove(front, { pointerType: 'touch', pointerId: 1, clientX: 220, clientY: 300 })
    fireEvent.pointerMove(front, { pointerType: 'touch', pointerId: 1, clientX: 340, clientY: 300 })
    fireEvent.pointerCancel(front, { pointerType: 'touch', pointerId: 1 })
    expect(dueOf('Leave me')!.done).toBeUndefined()
    expect(front.style.transform).toBe('')
    // No click comes after a swipe: a key a moment later is the writer's own.
    await new Promise((resolve) => setTimeout(resolve, 500))
    todos().getByRole('checkbox', { name: 'Leave me' }).focus()
    await userEvent.keyboard(' ')
    expect(dueOf('Leave me')!.done).toBeTypeOf('number')
  })

  it('names each Today button by its to-do, and folds Overdue away once it’s empty', async () => {
    addTodo('Read the rules', { due: addDays(today(), -2) })
    addTodo('Email the editor', { due: today() })
    await openToday()
    await userEvent.click(todos().getByRole('button', { name: 'Move “Read the rules” to today' }))
    const folding = dialog().querySelector<HTMLElement>('[data-ghost]')!
    expect(folding.textContent).toBe('Overdue')
    expect(folding.getAnimations()).toHaveLength(1)
    await act(async () => {
      folding.getAnimations()[0].finish()
      await folding.getAnimations()[0]?.finished
    })
    await expect.poll(() => dialog().querySelector('[data-ghost]')).toBeNull()
  })

  it('keeps the keyboard in To-dos as one ticked folds into Done', async () => {
    addTodo('Email the editor', { due: today() })
    addTodo('Proof the cover', { due: today() })
    await openToday()
    todos().getByRole('checkbox', { name: 'Email the editor' }).focus()
    await userEvent.keyboard(' ')
    await expect.poll(() => dialog().querySelector('[role=checkbox][aria-label="Email the editor"][aria-checked=false]'), settled).toBeNull()
    await expect.poll(() => document.activeElement, settled).toBe(todos().getByRole('checkbox', { name: 'Proof the cover' }))
  })

  it('isn’t closed by a closing screen it took the place of', async () => {
    const onClose = vi.fn()
    const { unmount } = render(<Todos onClose={onClose} from={{ x: 100, y: 20 }} />)
    await userEvent.click(todos().getByRole('button', { name: 'Done' }))
    const going = dialog().getAnimations().filter((animation) => !(animation instanceof CSSAnimation))
    expect(going.length).toBeGreaterThan(0)
    unmount()
    await act(async () => {
      going.forEach((animation) => animation.finish())
      await Promise.all(going.map((animation) => animation.finished))
    })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows Upcoming by day, with the week ahead in a strip that takes you to a day', async () => {
    addTodo('Proof the cover', { due: addDays(today(), 1) })
    addTodo('Edit chapter five', { due: addDays(today(), 3) })
    await opened()
    await userEvent.click(within(part('nav[aria-label="Lists"]') as HTMLElement).getByRole('button', { name: /^Upcoming/ }))
    const days = within(todos().getByRole('group', { name: 'The week ahead' })).getAllByRole('button')
    expect(days).toHaveLength(7)
    expect(days.map((day) => !day.hasAttribute('disabled'))).toEqual([true, false, true, false, false, false, false])
    expect(days[0].getAttribute('aria-label')).toBe('Tomorrow, 1 to-do')
    const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    onTestFinished(() => scrolled.mockRestore())
    await userEvent.click(days[2])
    expect(scrolled.mock.contexts[0]).toBe(part(`[data-day="${addDays(today(), 3)}"]`))
  })

  it('grows from the bar’s circle and shrinks back into it as it closes', async () => {
    addTodo('Email the editor', { due: today() })
    await opened()
    expect(dialog().classList.contains('nib-grow')).toBe(true)
    expect(dialog().style.transformOrigin).not.toBe('')
    await userEvent.click(todos().getByRole('button', { name: 'Done' }))
    // Shrinking, still there till it's through.
    const [shrink] = dialog().getAnimations().filter((animation) => !(animation instanceof CSSAnimation))
    expect(shrink.playState).toBe('running')
    await act(async () => {
      shrink.finish()
      await shrink.finished
    })
    await expect.poll(() => screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull()
  })

  it('with Motion off, ticks, folds and closes without moving', async () => {
    addTodo('Email the editor', { due: today() })
    addTodo('Proof the cover', { due: today() })
    await act(async () => void render(<App />))
    still()
    await userEvent.click(await library().findByRole('button', { name: /^To-dos/ }))
    await userEvent.click(within(part('nav[aria-label="Lists"]') as HTMLElement).getByRole('button', { name: /^Today/ }))
    expect(running()).toHaveLength(0)
    expect(progress()).toBe('0 of 2 done')
    await userEvent.click(todos().getByRole('checkbox', { name: 'Email the editor' }))
    expect(running()).toHaveLength(0)
    await expect.poll(progress, settled).toBe('1 of 2 done')
    expect(running()).toHaveLength(0)
    await userEvent.click(todos().getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull()
  })

  it('draws no row again as each letter of one to add is typed (the audit of 19 December)', async () => {
    const list = addList('Book launch')!
    for (const words of ['Email the editor', 'Proof the cover', 'Call the printer']) addTodo(words, { due: today(), list })
    await openToday()
    await userEvent.click(todos().getByRole('textbox', { name: 'Add a to-do' }))
    // Drawn again, the list reads each row's place (Rows).
    const read = vi.spyOn(Element.prototype, 'getBoundingClientRect')
    onTestFinished(() => read.mockRestore())
    await userEvent.keyboard('Thank the ')
    expect(read.mock.contexts.filter((one) => one instanceof HTMLElement && one.matches('[data-row]'))).toHaveLength(0)
    expect((todos().getByRole('textbox', { name: 'Add a to-do' }) as HTMLInputElement).value).toBe('Thank the ')
    // Each still says its list.
    expect(within(row('Email the editor')).getByText('Book launch')).toBeTruthy()
  })

  it('leaves the keyboard on a to-do’s tick as its Today button goes (the audit of 19 December)', async () => {
    addTodo('Read the rules', { due: addDays(today(), -2) })
    await openToday()
    within(row('Read the rules')).getByRole('button', { name: /to today$/ }).focus()
    await userEvent.keyboard('{Enter}')
    expect(dueOf('Read the rules')!.due).toBe(today())
    expect(document.activeElement).toBe(todos().getByRole('checkbox', { name: 'Read the rules' }))
  })

  it('gives today as it is when pressed, a moment after midnight (the audit of 19 December)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    onTestFinished(() => void vi.useRealTimers())
    vi.setSystemTime(new Date(2026, 11, 18, 23, 59, 30))
    addTodo('Read the rules', { due: '2026-12-16' })
    await openToday()
    vi.setSystemTime(new Date(2026, 11, 19, 0, 0, 10))
    await userEvent.click(within(row('Read the rules')).getByRole('button', { name: /to today$/ }))
    expect(dueOf('Read the rules')!.due).toBe('2026-12-19')
    await userEvent.click(todos().getByRole('textbox', { name: 'Add a to-do' }))
    await userEvent.keyboard('Email the editor{Enter}')
    expect(dueOf('Email the editor')!.due).toBe('2026-12-19')
    // And Today shows them, the day it now is.
    expect(shown()).toEqual(expect.arrayContaining(['Read the rules', 'Email the editor']))
    // No Overdue, but for its heading's copy as it fades.
    expect(dialog().querySelector('h4[data-head="Overdue"]:not([data-ghost])')).toBeNull()
  })

  it('on a phone, Today adds for today as it is when pressed, a moment after midnight (the audit of 19 December)', async () => {
    await page.viewport(375, 812)
    vi.useFakeTimers({ toFake: ['Date'] })
    onTestFinished(() => void vi.useRealTimers())
    vi.setSystemTime(new Date(2026, 11, 18, 23, 59, 30))
    await openToday()
    vi.setSystemTime(new Date(2026, 11, 19, 0, 0, 10))
    await userEvent.click(todos().getByRole('textbox', { name: 'Add a to-do' }))
    await userEvent.keyboard('Call the printer')
    await userEvent.click(adder().getByRole('button', { name: 'Today' }))
    expect(dueOf('Call the printer')!.due).toBe('2026-12-19')
  })
})
