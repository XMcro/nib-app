import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Profiler } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { App } from './App'
import { DEFAULT_FEATURES, setFeature, setFeatures } from './lib/features'
import { menu } from './test-menu'

/**
 * The library (components/Library): Notes and Pages a screen of their own,
 * a document the whole window, and Settings a screen too.
 */

const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const textOf = (item: { body: unknown }) => JSON.stringify(item.body).match(/"text":"([^"]*)"/)![1]
const libraryEl = () => document.querySelector<HTMLElement>('.nib-library')
const library = () => within(libraryEl()!)
const writing = () => within(document.querySelector('main')!)
const cards = () => [...document.querySelectorAll('.nib-library [data-id] [data-title]')].map((title) => title.textContent)

beforeEach(async () => {
  localStorage.clear()
  await db.items.clear()
  await page.viewport(1280, 800)
  // A moment apart, so which came first can't tie on the millisecond.
  await items.create('note', doc('Research notes'), { folder: 'Novel', categories: [{ name: 'Draft', color: 'blue' }], createdAt: Date.now() - 1000 })
  await items.create('note', doc('Groceries'))
  await items.create('page', doc('Chapter one'), { folder: 'Novel' })
})
afterEach(cleanup)

describe('the library', () => {
  // Two greys of its own, whatever the theme.
  it('draws the lock at its foot in the theme’s colour, as the words beside it', async () => {
    await act(async () => void render(<App />))
    const words = await library().findByText('Stored on this device')
    expect(getComputedStyle(words.previousElementSibling!).color).toBe(getComputedStyle(words).color)
  })

  // The owner's check of 14 December: a card read "Dec 1969" for a note whose dates were next to zero.
  it('dates a card with no time of its last change by when it was made, and one with neither by nothing', async () => {
    await db.items.clear()
    await db.items.bulkPut([
      { id: 'made', kind: 'note', body: doc('Ferry times'), version: 1, createdAt: new Date(2025, 2, 10).getTime(), updatedAt: 0 },
      { id: 'neither', kind: 'note', body: doc('Tide tables'), version: 1, createdAt: 2, updatedAt: 0 },
    ])
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    const card = (id: string) => libraryEl()!.querySelector<HTMLElement>(`[data-id="${id}"]`)!.textContent!
    expect(card('made')).toMatch(/Mar 2025/)
    for (const id of ['made', 'neither']) expect(card(id)).not.toMatch(/19(69|70)/)
  })

  // The owner's word, 14 December: on a phone the New button is a pen and no words, and the empty line says so.
  it('names the New button in an empty library as it’s drawn: its words on a wide screen, the pen on a phone', async () => {
    await db.items.clear()
    localStorage.setItem('nib-device-asked', '1')
    localStorage.setItem('nib-writer-type-asked', 'true')
    localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
    const shown = () => [...libraryEl()!.querySelectorAll('span')].filter((span) => !span.children.length && /^No notes yet\./.test(span.textContent!) && span.getClientRects().length > 0).map((span) => span.textContent)
    await act(async () => void render(<App />))
    await expect.poll(shown).toEqual(['No notes yet. Click New note to jot one down.'])
    await page.viewport(390, 844)
    await expect.poll(shown).toEqual(['No notes yet. Click the pen to jot one down.'])
    // The button the line names: a pen and no words.
    const button = library().getByRole('button', { name: 'New note' })
    expect(button.querySelector(':scope > svg')!.getClientRects().length).toBeGreaterThan(0)
    expect(button.querySelector(':scope > span')!.getClientRects().length).toBe(0)
  })

  it('shows Notes and Pages as cards, and opens one with the whole window to itself', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    expect(libraryEl()!.dataset.open).toBe('true')

    await userEvent.click(library().getByRole('tab', { name: 'Pages' }))
    await expect.poll(cards).toEqual(['Chapter one'])
    await userEvent.click(library().getByRole('tab', { name: 'Notes' }))
    await expect.poll(cards).toHaveLength(2)

    await userEvent.click(library().getByText('Research notes'))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toBe('Research notes')
    // Where it's filed, beside the way back.
    expect(writing().getByText('Novel')).toBeTruthy()

    await userEvent.click(writing().getByRole('button', { name: 'Notes' }))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('true')
  })

  it('opens a search’s result at the match its card shows, with find open on what was searched; any other way, as ever', async () => {
    const lines = (...texts: string[]) => ({ type: 'doc', content: texts.map((text) => doc(text).content[0]) })
    await items.create('note', lines('Lamps', 'Nothing lit yet.', 'Then the lamp was lit.'))
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(3)
    const findField = () => screen.queryByLabelText<HTMLInputElement>('Find in this document')
    const active = () => document.querySelector('main .ProseMirror-active-search-match')

    await userEvent.fill(library().getByLabelText('Search'), 'lamp')
    await expect.poll(cards).toEqual(['Lamps'])
    expect(library().getByText('lamp', { selector: 'mark' }).parentElement!.textContent).toBe('Then the lamp was lit.')
    await userEvent.click(library().getByText('Lamps'))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await expect.poll(() => findField()?.value).toBe('lamp')
    await expect.poll(() => active()?.closest('p')?.textContent).toBe('Then the lamp was lit.')
    expect(active()!.textContent).toBe('lamp')
    // A search finds; it doesn't open on Replace, as book find does.
    expect(screen.queryByLabelText('Replace with')).toBeNull()

    await userEvent.click(writing().getByRole('button', { name: 'Notes' }))
    await userEvent.fill(library().getByLabelText('Search'), '')
    await expect.poll(cards).toHaveLength(3)
    await userEvent.click(library().getByText('Groceries'))
    await expect.poll(() => document.querySelector('main .ProseMirror')?.textContent).toBe('Groceries')
    await new Promise((settle) => setTimeout(settle, 300))
    expect(findField()).toBeNull()
  })

  // They changed what was under the library and left it up, so nothing seemed to happen.
  it('goes away for a document chosen in Commands', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    await userEvent.keyboard('{Meta>}k{/Meta}')
    await userEvent.keyboard('Groceries')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Commands' })).getByRole('button', { name: /^Groceries/ }))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toBe('Groceries')
  })

  it.each([
    ['New note', ''],
    ['New page', '.nib-editor-page'],
  ])('goes away for Commands’ %s', async (row, editor) => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    await userEvent.keyboard('{Meta>}k{/Meta}')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Commands' })).getByRole('button', { name: new RegExp(`^${row}`) }))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await expect.poll(() => document.querySelector(`main .ProseMirror${editor}`)?.textContent).toBe('')
  })

  it('goes away for the new note shortcut', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    await userEvent.keyboard('{Meta>}{Alt>}n{/Alt}{/Meta}')
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
  })

  it('comes back from focus mode when Commands’ Show library or the shortcut asks', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    const command = async (row: string) => {
      await userEvent.keyboard('{Meta>}k{/Meta}')
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Commands' })).getByRole('button', { name: new RegExp(`^${row}`) }))
    }
    await command('Focus mode')
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await command('Show library')
    await expect.poll(() => libraryEl()!.dataset.open).toBe('true')
    expect(document.querySelector('main')!.inert).toBe(true)

    await command('Focus mode')
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await userEvent.keyboard('{Meta>}\\{/Meta}')
    await expect.poll(() => libraryEl()!.dataset.open).toBe('true')
    await userEvent.keyboard('{Meta>}\\{/Meta}')
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
  })

  it('starts a new note over the library', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    await userEvent.click(library().getByRole('button', { name: 'New note' }))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    expect(document.querySelector('.ProseMirror')?.textContent).toBe('')
  })

  // Just wider than a phone, as an iPhone Duo is open (669 points), the bar
  // still fits: New's label on one line and nothing past the edge.
  it('keeps the bar to one line just wider than a phone', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    const label = () => library().getByRole('button', { name: 'New note' }).querySelector('span')!
    const oneLine = label().offsetHeight
    for (const width of [640, 669]) {
      await page.viewport(width, 951)
      await expect.poll(() => innerWidth).toBe(width)
      expect(label().offsetHeight).toBe(oneLine)
      const header = libraryEl()!.querySelector('header')!
      expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth)
    }
  })

  // Crumpled into a ball and tossed into Trash, which jolts as it lands; the
  // card is gone once it's in, not before.
  // Asked 2026-11-13: room was kept for the pin and what's beside it while they were unseen, and the title stopped short of nothing.
  it('runs a title to the card’s edge, on two lines, its first fading under the pin and ••• as they come, with not a word moved', async () => {
    await items.create('note', doc('A loose title long enough to run all the way across its card'))
    await items.create('note', doc('A pinned title long enough to run all the way across its card'), { pinnedAt: Date.now() })
    await act(async () => void render(<App />))
    const title = (start: string) => [...document.querySelectorAll<HTMLElement>('.nib-library [data-title]')].find((one) => one.textContent?.startsWith(start))!
    const room = (start: string) => getComputedStyle(title(start)).paddingRight
    await expect.poll(() => title('A loose')).toBeTruthy()
    expect(room('A loose')).toBe('0px')
    // A pin that's in stays, at the edge, and keeps its room; the ••• doesn't.
    expect(room('A pinned')).toBe('28px')
    const lines = () => title('A loose').getBoundingClientRect().height / (parseFloat(getComputedStyle(title('A loose')).fontSize) * 1.35)
    expect(Math.round(lines())).toBe(2)
    const fade = () => getComputedStyle(title('A loose')).maskPosition.split(' ')[0]
    expect(fade()).toMatch(/^0(px|%)$/)
    await userEvent.hover(title('A loose'))
    await expect.poll(fade).toBe('100%')
    await expect.poll(() => getComputedStyle(library().getByRole('button', { name: /^Menu for A loose / })).opacity).toBe('1')
    expect(room('A loose')).toBe('0px')
    expect(Math.round(lines())).toBe(2)
  })

  it('crumples a trashed card and tosses it into the trash', async () => {
    // Each flight paused as it starts, to be finished by hand: a busy machine could see one out before this looks.
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args: Parameters<typeof animate>) {
      const animation = animate.apply(this, args)
      animation.pause()
      return animation
    }
    onTestFinished(() => void (Element.prototype.animate = animate))
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    expect(library().queryByRole('button', { name: /^Trash/ })).toBeNull()
    await userEvent.click(within(libraryEl()!.querySelector<HTMLElement>('[data-id]')!).getByLabelText(/^Menu for /))
    await userEvent.click(menu().getByRole('button', { name: /^Move to trash/ }))
    const ball = document.querySelector<HTMLElement>('body > .nib-toss > .nib-ball')!
    expect(ball).not.toBeNull()
    // Thrown once it's drawn.
    await expect.poll(() => ball.getAnimations().length).toBeGreaterThan(0)
    expect(await items.listTrash()).toHaveLength(0)
    ball.getAnimations().forEach((animation) => animation.finish())
    await expect.poll(async () => (await items.listTrash()).length).toBe(1)
    await expect.poll(() => library().queryByRole('button', { name: 'Trash (1)' })).toBeTruthy()
    expect(document.querySelector('.nib-toss')).toBeNull()
    await expect.poll(cards).toHaveLength(1)
    expect(libraryEl()!.querySelector('[data-trash-bin] .nib-bin')!.hasAttribute('data-jolted')).toBe(true)
  })

  // The audit of 2026-12-12: trashed by the keyboard, the card went with the focus in it, and the next Tab began at the top.
  it('gives the focus to the next card when one is trashed by the keyboard', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    const [first, second] = libraryEl()!.querySelectorAll<HTMLElement>('[data-id]')
    within(first).getByLabelText(/^Menu for /).focus()
    await userEvent.keyboard('{Enter}')
    // The last row: up from the top goes round to it.
    await userEvent.keyboard('{ArrowUp}{Enter}')
    await expect.poll(cards, { timeout: 3000 }).toHaveLength(1)
    expect(document.activeElement).toBe(second.querySelector(':scope > button'))
  })

  // The audit of 2026-12-12: archived, cards went with not a word, and no way back but from the archive.
  it('says what it has archived, with Undo, as it says what it has trashed', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    await userEvent.click(library().getByRole('button', { name: 'Select' }))
    await userEvent.click(libraryEl()!.querySelector<HTMLElement>('[data-id] > button')!)
    await userEvent.click(library().getByRole('button', { name: 'Archive' }))
    expect(await library().findByText('Moved to the archive.')).toBeTruthy()
    await expect.poll(cards).toHaveLength(1)
    await userEvent.click(library().getByRole('button', { name: 'Undo' }))
    await expect.poll(cards).toHaveLength(2)
  })

  // Pinned, a card glides to the top over the others as its pin is pressed
  // in; played once, and not again when the card is moved for another.
  // Every move of the pointer drew the whole library again: at 3,000 cards, 4 frames a second.
  it('moves a held card without drawing anything else', async () => {
    let commits = 0
    await act(async () => void render(<Profiler id="app" onRender={() => commits++}><App /></Profiler>))
    await expect.poll(cards).toHaveLength(2)
    const card = libraryEl()!.querySelector<HTMLElement>('[data-id]')!
    const { left, top } = card.getBoundingClientRect()
    const move = (x: number, y: number) => act(async () => void window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true })))
    act(() => void fireEvent.pointerDown(card, { button: 0, pointerType: 'mouse', clientX: left + 20, clientY: top + 20 }))
    await move(left + 40, top + 40)
    await expect.poll(() => document.querySelector('.nib-held')).not.toBeNull()

    const before = commits
    for (let i = 0; i < 5; i++) await move(left + 60 + i * 10, top + 60)
    expect(commits).toBe(before)
    expect(parseFloat(document.querySelector<HTMLElement>('.nib-held')!.style.left)).toBeCloseTo(left + 60 + 40 + 14, 1)
    act(() => void window.dispatchEvent(new PointerEvent('pointercancel')))
  })

  it('lifts a pinned card to the top over the others, pressing its pin in once', async () => {
    // data-pinning lasts as long as the card's animation, 640 ms: paused as it starts, so settle() ends it, not a busy machine.
    const held = document.createElement('style')
    held.textContent = '[data-pinning] { animation-play-state: paused !important; }'
    document.head.append(held)
    onTestFinished(() => held.remove())
    await act(async () => void render(<App />))
    await expect.poll(cards).toEqual(['Groceries', 'Research notes'])
    const card = (title: string) => [...libraryEl()!.querySelectorAll<HTMLElement>('[data-id]')].find((each) => each.textContent!.includes(title))!
    const research = card('Research notes')
    const settle = () => research.getAnimations({ subtree: true }).forEach((animation) => animation.finish())

    await userEvent.click(within(research).getByLabelText(/^Pin /))
    await expect.poll(cards).toEqual(['Research notes', 'Groceries'])
    expect(research.dataset.pinning).toBe('in')
    expect(within(research).getByLabelText(/^Unpin /).hasAttribute('data-pinned')).toBe(true)
    settle()
    await expect.poll(() => research.dataset.pinning).toBeUndefined()

    // Groceries pinned above it moves it in the page: it doesn't press again.
    await userEvent.click(within(card('Groceries')).getByLabelText(/^Pin /))
    await expect.poll(cards).toEqual(['Groceries', 'Research notes'])
    expect(research.dataset.pinning).toBeUndefined()
    expect(research.getAnimations({ subtree: true }).map((animation) => (animation as CSSAnimation).animationName).filter(Boolean)).toEqual([])

    await userEvent.click(within(research).getByLabelText(/^Unpin /))
    await expect.poll(() => research.dataset.pinning).toBe('out')
    expect(within(research).getByLabelText(/^Pin /).hasAttribute('data-pinned')).toBe(false)
  })

  // In the trash: restored, a note lifts out; deleted for good, it's cut into
  // strips that fall away; emptied, they all are. Each happens once it's done.
  it('lifts a restored note out of the trash, and shreds one deleted for good, or all of them', async () => {
    const all = await items.list('note')
    for (const item of all) await items.remove(item.id)
    await act(async () => void render(<App />))
    await userEvent.click(await library().findByRole('button', { name: 'Trash (2)' }))
    const row = (text: string) => [...libraryEl()!.querySelectorAll<HTMLElement>('.nib-trash-row')].find((each) => each.textContent!.includes(text))!
    const settle = (element: Element) => element.getAnimations({ subtree: true }).forEach((animation) => animation.finish())

    await userEvent.click(within(row('Groceries')).getByRole('button', { name: 'Restore' }))
    expect((await items.listTrash()).length).toBe(2)
    settle(row('Groceries'))
    await expect.poll(async () => (await items.listTrash()).map((item) => textOf(item))).toEqual(['Research notes'])

    await items.remove((await items.list('note'))[0].id)
    await expect.poll(() => libraryEl()!.querySelectorAll('.nib-trash-row').length).toBe(2)
    await userEvent.click(within(row('Research')).getByRole('button', { name: 'Delete' }))
    await userEvent.click(within(row('Research')).getByRole('button', { name: 'Delete for good?' }))
    await expect.poll(() => document.querySelectorAll('body > .nib-shreds > .nib-strip').length).toBeGreaterThan(0)
    expect((await items.listTrash()).length).toBe(2)
    settle(document.querySelector('.nib-shreds')!)
    settle(row('Research'))
    await expect.poll(async () => (await items.listTrash()).map((item) => textOf(item))).toEqual(['Groceries'])
    expect(document.querySelector('.nib-shreds')).toBeNull()

    await userEvent.click(library().getByRole('button', { name: 'Empty trash' }))
    await userEvent.click(library().getByRole('button', { name: 'Empty for good?' }))
    expect(document.querySelectorAll('body > .nib-shreds')).toHaveLength(1)
    settle(document.body)
    await expect.poll(async () => (await items.listTrash()).length).toBe(0)
    expect(await library().findByText('Trash is empty. What you delete waits here until you empty it.')).toBeTruthy()
  })

  it('opens Settings as a screen of its own, from the library and from the text', async () => {
    await act(async () => void render(<App />))
    await expect.poll(cards).toHaveLength(2)
    await userEvent.click(library().getByRole('button', { name: 'Settings' }))
    const settings = await screen.findByRole('dialog', { name: 'Settings' })
    expect(within(settings).getByRole('button', { name: /^Look,/ })).toBeTruthy()
    await userEvent.click(within(settings).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()

    await userEvent.click(library().getByText('Groceries'))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    await userEvent.click(writing().getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('dialog', { name: 'Settings' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  })
})


describe('a browser copy', () => {
  // Left on by 1.20.0's default, a browser has no switch to turn it off (lib/featureList APP_ONLY).
  it('has none of the submission tracker’s ways in, the tracker left on from before 1.21.0 (the audit of 19 December)', async () => {
    setFeature('submissions', true)
    onTestFinished(() => setFeatures(DEFAULT_FEATURES))
    await act(async () => void render(<App />))
    await library().findByText('Groceries')
    expect(library().queryByRole('button', { name: /^Submissions/ })).toBeNull()
    await userEvent.click(library().getByText('Groceries'))
    await expect.poll(() => libraryEl()!.dataset.open).toBe('false')
    expect(screen.queryByRole('button', { name: /^Sent it/ })).toBeNull()
  })
})
