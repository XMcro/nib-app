import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { DEFAULT_FEATURES, TYPE_FEATURES } from './lib/features'
import { titleOf } from './lib/text'
import manuscript from './lib/__fixtures__/manuscript-pandoc.docx?url'
import { localDay } from './lib/time'

/**
 * The welcome (components/Welcome): shown once, by the app, on a device that
 * opens to an empty library with sync off, with three ways in: what you write
 * (lib/features), then a page about Nib. Sync itself stays Nib Plus.
 */

vi.mock('./lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/platform')>()),
  nativeApp: true,
}))

vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))

// The device, as the native lock reports it.
const unlock = vi.hoisted(() => ({ biometry: 'faceID' as 'faceID' | 'none' }))
vi.mock('./lib/lock', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/lock')>()),
  lock: { status: async () => ({ enabled: false, after: 0, available: true, biometry: unlock.biometry, device: 'iPhone' }), vault: async () => {} },
}))

const subscriber = vi.hoisted(() => ({ active: false }))
vi.mock('./lib/plus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/plus')>()
  return {
    ...actual,
    usePlus: () => [{ active: subscriber.active }, () => {}, true],
    store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
  }
})

const { App } = await import('./App')
const welcome = () => screen.findByRole('dialog', { name: 'Welcome to Nib' })
// Long enough for the sync code and the library to be read.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)))
const texts = async () => (await items.listAll()).map((item) => JSON.stringify(item.body))

beforeEach(async () => {
  // Noon, whatever hour the tests run at: across midnight a pack or the day's coins would come up over the test. Only the date; timers run as ever.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
  localStorage.clear()
  localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 1]])) // today's pack, opened already (rewards.browser.test)
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${localDay(Date.now())}`, day: localDay(Date.now()), sold: [], kind: 'login' }])) // today's coins, collected already (rewards.browser.test)
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away: a library already here is given them (firsts.browser.test)
  await db.items.clear()
  await page.viewport(1280, 800)
  subscriber.active = false
  unlock.biometry = 'faceID'
})
afterEach(() => void vi.useRealTimers())
afterEach(cleanup)

describe('a new device', () => {
  // One subscription covers a writer's devices (the owner's choice, 12 December): the code from the one that syncs is
  // taken here as a browser takes it, with no Plus of this device's own asked for first.
  it('is welcomed, and without Plus of its own goes straight to the code from the other device too', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Sync from another device' }))
    expect(await screen.findByText('Enter the sync code from your other device.')).toBeTruthy()
    expect(screen.queryByText('Keeping your writing in step with your other devices is part of Nib Plus.')).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Welcome to Nib' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Turn on sync' })).toBeNull()
  })

  it('with Plus, goes straight to the code from the other device, not to starting a new library', async () => {
    subscriber.active = true
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Sync from another device' }))
    expect(await screen.findByText('Enter the sync code from your other device.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Turn on sync' })).toBeNull()
  })

  // Copy draft §40, approved 14 December: the welcome opens on what they write, with Next to the page about Nib, and Skip to
  // a note at once. The page about Nib has Start writing.
  it('opens on what you write, with Next to the page about Nib and Skip to a note at once', async () => {
    await act(async () => void render(<App />))
    await welcome()
    expect(screen.getByRole('heading', { name: 'Welcome to Nib' })).toBeTruthy()
    expect(screen.getByText('How do you write? Pick where to start. Everything under it is yours to turn on or off, here and later in Settings → Features.')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^Note-taker/ })).toBeTruthy()
    // Seen as it opens: not asked again in a sheet of its own (lib/writerTypeAsked).
    await expect.poll(() => localStorage.getItem('nib-writer-type-asked')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Start writing' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Next' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('button', { name: 'Page 2 of 2' }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByRole('heading', { name: 'Yours, on this iPhone' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Start writing' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Page 1 of 2' }))
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await expect.poll(() => document.activeElement?.closest('.ProseMirror')).toBeTruthy()
    await userEvent.keyboard('Skipped to it')
    await expect.poll(texts, { timeout: 3000 }).toEqual([expect.stringContaining('Skipped to it')])
  })

  it('starts writing in a new note, ready to type into', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await expect.poll(() => document.activeElement?.closest('.ProseMirror')).toBeTruthy()
    await userEvent.keyboard('First line')
    await expect.poll(texts, { timeout: 3000 }).toEqual([expect.stringContaining('First line')])
  })

  // The ribbon on a new note (components/Ribbon, copy draft §42): on the note the welcome begins, and, with its switch
  // off, on none after it; with it on, on each.
  it('hangs the ribbon on the note it begins and, with the ribbon’s switch off, on no new note after it', async () => {
    const ribbon = () => screen.queryByRole('button', { name: 'An idea to begin with' })
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    await expect.poll(ribbon).toBeTruthy()
    await expect.poll(() => document.activeElement?.closest('.ProseMirror')).toBeTruthy()
    await userEvent.keyboard('First line')
    await expect.poll(ribbon).toBeNull()
    await expect.poll(texts, { timeout: 3000 }).toEqual([expect.stringContaining('First line')])

    // Back to the library, and a new note from there.
    const newNote = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Notes' }))
      await userEvent.click(await screen.findByRole('button', { name: 'New note' }))
      await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toBe('')
      await settle()
    }
    await newNote()
    expect(ribbon()).toBeNull()

    localStorage.setItem('nib-ribbon', 'on')
    await newNote()
    await expect.poll(ribbon).toBeTruthy()
  })

  // The coins came up 0.7 s after Start writing, then the pack, with the first words still to come.
  it('brings nothing up right after Start writing, till a minute without a key', async () => {
    const now = Date.now()
    vi.useFakeTimers({ toFake: ['Date'], now })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.removeItem('nib-trades') // today's coins, due
    localStorage.setItem('nib-features', JSON.stringify({ stamps: true })) // with stamps on (lib/features), or no coins would come at all
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(screen.queryByRole('dialog', { name: 'Today’s coins' })).toBeNull()
    vi.setSystemTime(now + 61_000)
    expect(await screen.findByRole('dialog', { name: 'Today’s coins' }, { timeout: 3000 })).toBeTruthy()
  })

  it('brings in another app’s notes', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.upload(screen.getByLabelText('Import notes'), new File(['# Groceries\n\nEggs and bread'], 'groceries.md', { type: 'text/markdown' }))
    expect(await screen.findByText('Imported one note.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Welcome to Nib' })).toBeNull()
    expect(await texts()).toEqual([expect.stringContaining('Eggs and bread')])
  })

  it('brings in a Word document as one page, its comments notes to self', async () => {
    await act(async () => void render(<App />))
    await welcome()
    const docx = await (await fetch(manuscript)).arrayBuffer()
    await userEvent.upload(screen.getByLabelText('Import notes'), new File([docx], 'The Crossing.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
    expect(await screen.findByText('Imported one page.')).toBeTruthy()
    const [page] = await items.listAll()
    expect(page.kind).toBe('page')
    expect(titleOf(page.body)).toBe('The Crossing')
    expect(JSON.stringify(page.body)).toContain('"text":"Ann: Is it ever dark by then?"')
  })

  it('is welcomed in two pages, one at a time: Next, the dots and the arrow keys go through them', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const showing = () => [...dialog.querySelectorAll('section')].filter((page) => page.getAttribute('aria-hidden') !== 'true').map((page) => page.getAttribute('aria-label'))
    const dot = () => screen.getAllByRole('button', { name: /^Page \d of 2$/ }).find((one) => one.getAttribute('aria-current') === 'step')!.getAttribute('aria-label')
    const track = dialog.querySelector('section')!.parentElement!
    expect(showing()).toEqual(['1 of 2'])
    expect(screen.getByRole('heading', { name: 'Welcome to Nib' })).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(showing()).toEqual(['2 of 2'])
    expect(dot()).toBe('Page 2 of 2')
    expect(screen.getByRole('heading', { name: 'Yours, on this iPhone' })).toBeTruthy()
    await waitFor(() => expect(track.scrollLeft).toBe(track.clientWidth))

    // Stamps have no page of their own: they're a tick among what's picked, off (the owner's word, 12 December).
    expect(screen.queryByRole('heading', { name: 'A pack of stamps each day' })).toBeNull()

    // Nothing after the last.
    await userEvent.keyboard('{ArrowRight}')
    expect(dot()).toBe('Page 2 of 2')

    await userEvent.keyboard('{ArrowLeft}')
    expect(dot()).toBe('Page 1 of 2')
    await waitFor(() => expect(track.scrollLeft).toBe(0))
    await userEvent.keyboard('{ArrowRight}')
    expect(showing()).toEqual(['2 of 2'])
    await userEvent.click(screen.getByRole('button', { name: 'Page 1 of 2' }))
    expect(showing()).toEqual(['1 of 2'])
    await waitFor(() => expect(track.scrollLeft).toBe(0))
  })

  // Copy draft §40: four points, the lock as the device has it.
  it.each([
    ['faceID', 'Lock it with Face ID.'],
    ['none', 'Lock it with your passcode.'],
  ] as const)('says on its page about Nib that it’s yours, on this device (%s)', async (biometry, locking) => {
    unlock.biometry = biometry
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('A quiet place to write, with nothing to set up.')).toBeTruthy()
    const points = [...screen.getByRole('heading', { name: 'Yours, on this iPhone' }).closest('section')!.querySelectorAll('li')].map((point) => point.textContent)
    expect(points).toEqual([
      'No accountNothing to sign up for. Open Nib and write.',
      'Works offlineWriting, saving and searching need no connection.',
      `PrivateYour writing leaves only if you share a draft, turn on sync, post it to a writing group, send it to your blog or back it up to a folder elsewhere. ${locking}`,
      'Kept on this iPhoneYour notes are only on this iPhone and its backups. Downloading a backup is free, any time, and so is Markdown export.',
      // Copy draft §43: letters after an update, on to start.
      'A letter when Nib updatesWhat’s new, waiting in your mailbox.',
    ])
  })

  // The owner's word, 12 December: Nib asks what kind of writer this is, turns on what that kind starts with, and every
  // switch is still theirs to change there. Stamps are in no kind's start.
  it('asks what kind of writer this is: a kind turns on its start, any switch can be changed there, and it’s kept', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await expect.poll(() => localStorage.getItem('nib-writer-type-asked')).toBe('true')
    const kind = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) })
    const chip = (name: string) => screen.getByRole('switch', { name })
    // A new device starts as a note-taker (below).
    expect(['Note-taker', 'Author', 'Screenwriter', 'All-rounder'].map((name) => kind(name).getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])
    expect(chip('Stamps').getAttribute('aria-checked')).toBe('false')

    await userEvent.click(kind('Note-taker'))
    expect(kind('Note-taker').getAttribute('aria-checked')).toBe('true')
    expect([chip('Books'), chip('To-dos'), chip('Voice notes'), chip('Stamps')].map((one) => one.getAttribute('aria-checked'))).toEqual(['false', 'true', 'true', 'false'])
    await userEvent.click(chip('Books'))
    expect(kind('Note-taker').getAttribute('aria-checked')).toBe('false')
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, todos: true, voiceNotes: true, stamps: false })
    // A pick doesn't move the pages along.
    expect(screen.getByRole('button', { name: 'Page 1 of 2' }).getAttribute('aria-current')).toBe('step')

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, todos: true, stamps: false })
  })

  // The audit of 2026-12-12: the pages not shown kept their boxes in Tab's way. The kinds of writer, on the first page,
  // were a stop from any page.
  it('keeps Tab to the page shown', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    await userEvent.tab()
    expect(document.activeElement).not.toBe(dialog)

    await userEvent.click(screen.getByRole('button', { name: 'Page 2 of 2' }))
    const shown = dialog.querySelector('section[aria-hidden="false"]')
    const elsewhere: string[] = []
    for (let stop = 0; stop < 12; stop++) {
      await userEvent.tab()
      const at = document.activeElement?.closest('section')
      if (at && at !== shown) elsewhere.push(`${at.getAttribute('aria-label')}: ${document.activeElement?.closest('label')?.textContent}`)
    }
    expect(elsewhere).toEqual([])
  })

  it('follows a swipe, and starts writing from there', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const track = dialog.querySelector('section')!.parentElement!
    // A swipe, as it ends: the track scrolled along by a page.
    await act(async () => {
      track.scrollLeft = track.clientWidth
      track.dispatchEvent(new Event('scroll'))
    })
    expect(screen.getByRole('button', { name: 'Page 2 of 2' }).getAttribute('aria-current')).toBe('step')
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('is welcomed only once', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()

    // Not welcomed again, nor asked what they write: they saw that as it opened.
    cleanup()
    await act(async () => void render(<App />))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // The owner's word, 14 December: a first open looks the same on every device, and Skip leaves a plain start, not
  // everything on. Nib as it was (lib/features DEFAULT_FEATURES) was no kind's start: Custom, picked, under the fold on a
  // phone. Inkwell is left unasked, as it was: Note-taker has it off, and it's offered later as ever.
  it.each([
    [390, 844],
    [1280, 800],
  ])('opens on Note-taker at %ix%i, and Skip leaves just that on', async (width, height) => {
    await page.viewport(width, height)
    await act(async () => void render(<App />))
    await welcome()
    await expect.poll(() => screen.getByRole('radio', { name: /^Note-taker/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getAllByRole('radio').map((kind) => kind.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])
    expect(screen.queryByRole('radio', { name: /^Custom/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toEqual({
      manuscripts: false,
      screenplays: false,
      todos: true,
      voiceNotes: true,
      templates: true,
      reminders: true,
      tabs: false,
      readAloud: false,
      styleCheck: false,
      notesToSelf: false,
      focusSounds: false,
      sprints: false,
      dailyGoal: false,
      shareDraft: true,
      groups: false,
      submissions: false,
      blog: false,
      stamps: false,
    })
    expect(localStorage.getItem('nib-buddy')).toBeNull()
  })

  // The owner's word, 14 December: nothing on the first screen reads as a paywall before anything's written. The marks
  // of Nib Plus are Settings → Features' alone.
  it('marks none of the chips Plus', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    expect(screen.getByRole('switch', { name: 'Books' }).getAttribute('aria-describedby')).toBeNull()
    expect(dialog.textContent).not.toMatch(/Plus/)
  })

  // The owner's word, 14 December: syncing from another device isn't a note-taker's start. The switches go back to
  // how a new device had them, and what the library was made with is turned on as it comes (lib/madeWith).
  it('puts the switches back as they were when Sync from another device is chosen, unless a kind was picked', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await expect.poll(() => screen.getByRole('radio', { name: /^Note-taker/ }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Sync from another device' }))
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toEqual(DEFAULT_FEATURES)
    cleanup()

    localStorage.clear()
    await act(async () => void render(<App />))
    await welcome()
    await expect.poll(() => screen.getByRole('radio', { name: /^Note-taker/ }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getByRole('radio', { name: /^Author/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Sync from another device' }))
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toEqual(TYPE_FEATURES.books)
  })

  // iOS may end Nib mid-welcome: opened again, the welcome still knows how the switches were before it.
  it('puts the switches back on Sync from another device after Nib was ended mid-welcome', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await expect.poll(() => screen.getByRole('radio', { name: /^Note-taker/ }).getAttribute('aria-checked')).toBe('true')
    cleanup()
    await act(async () => void render(<App />))
    await welcome()
    await settle()
    await userEvent.click(screen.getByRole('button', { name: 'Sync from another device' }))
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toEqual(DEFAULT_FEATURES)
  })

  it('keeps what was picked, should the welcome come back before it was left', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('radio', { name: /^Author/ }))
    cleanup()
    await act(async () => void render(<App />))
    await welcome()
    await settle()
    expect(screen.getByRole('radio', { name: /^Author/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('isn’t asked what they write a second time, having seen that page of the welcome', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('radio', { name: /^Author/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    cleanup()
    await act(async () => void render(<App />))
    await userEvent.click(document.body)
    await act(() => new Promise((resolve) => setTimeout(resolve, 6000)))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, stamps: false })
    // A kind leaves Inkwell to its own question (the owner's word, 14 December).
    expect(localStorage.getItem('nib-buddy')).toBeNull()
  })
})

// The owner's word, 12 December: everyone updating is asked once what they write, with what they have as it is and
// stamps off; a collector is told there where theirs went. And 14 December, after the merge: as the other questions are,
// once Nib has been touched and left alone a moment (unaskedQuestions.touch.browser.test has its taps).
describe('a writer from before Nib asked what they write', { timeout: 40_000 }, () => {
  beforeEach(async () => {
    localStorage.setItem('nib-device-asked', '1')
    await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Already here' }] }] })
  })
  /** Nib touched, and the few seconds and the two after a touch. */
  async function asked() {
    await userEvent.click(document.body)
    const sheet = await screen.findByRole('dialog', { name: 'How do you write?' }, { timeout: 9000 })
    // Past its first second, in which a tap on it reaches nothing (components/Sheet).
    await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
    return sheet
  }

  // The owner's word, 14 December, after the round: the keys held for its first second, as taps are.
  it('takes no Escape, arrow key or Return from the keyboard in its first second', async () => {
    await act(async () => void render(<App />))
    await userEvent.click(document.body)
    const sheet = await screen.findByRole('dialog', { name: 'How do you write?' }, { timeout: 9000, interval: 20 })
    await userEvent.keyboard('{Tab}{ArrowRight}{Enter}{Escape}')
    expect(screen.getByRole('dialog', { name: 'How do you write?' })).toBe(sheet)
    expect(localStorage.getItem('nib-features')).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
    expect(localStorage.getItem('nib-writer-type-put-off')).toBeNull()
    await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'How do you write?' })).toBeNull()
    expect(localStorage.getItem('nib-writer-type-put-off')).toBe('1')
  })

  // Found by the break test of 14 December, after the round: a key pressed in the first second and held went on after it.
  it('takes no key pressed in its first second and held past it: not Escape’s repeat, nor a Space let go after it', async () => {
    await act(async () => void render(<App />))
    await userEvent.click(document.body)
    const sheet = await screen.findByRole('dialog', { name: 'How do you write?' }, { timeout: 9000, interval: 20 })
    const escape = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }
    await cdp().send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...escape })
    const books = screen.getByRole('switch', { name: 'Books' })
    const was = books.getAttribute('aria-checked')
    books.focus()
    await userEvent.keyboard('[Space>]')
    // Not even made ready to press: WebKit kept it so after the focus left, and a Space let go on it later pressed it.
    expect(books.matches(':active')).toBe(false)
    await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
    await cdp().send('Input.dispatchKeyEvent', { type: 'rawKeyDown', autoRepeat: true, ...escape })
    await cdp().send('Input.dispatchKeyEvent', { type: 'keyUp', ...escape })
    await userEvent.keyboard('[/Space]')
    expect(screen.getByRole('dialog', { name: 'How do you write?' })).toBe(sheet)
    expect(books.getAttribute('aria-checked')).toBe(was)
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
    expect(localStorage.getItem('nib-writer-type-put-off')).toBeNull()
    // Pressed afresh, it's taken.
    await userEvent.keyboard('[Space]')
    expect(books.getAttribute('aria-checked')).not.toBe(was)
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')
  })

  it('is asked once Nib has been touched, with everything as they have it; a kind picked there is kept, and Inkwell left as it was', async () => {
    await act(async () => void render(<App />))
    await act(() => new Promise((resolve) => setTimeout(resolve, 5000)))
    expect(screen.queryByRole('dialog')).toBeNull()
    const sheet = await asked()
    expect(sheet.textContent).toContain('Nib now has only what you pick.')
    expect(sheet.textContent).not.toContain('Stamps are off to begin with')
    expect(screen.getAllByRole('radio').filter((one) => one.getAttribute('aria-checked') === 'true').map((one) => one.textContent)).toEqual(['CustomYour own mix of what’s below.'])
    expect(screen.getByRole('switch', { name: 'Books' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Stamps' }).getAttribute('aria-checked')).toBe('false')
    // Nothing else comes up over it or under it, then or after a while.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await settle()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)

    await userEvent.click(screen.getByRole('radio', { name: /^Note-taker/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: false, todos: true, voiceNotes: true, stamps: false })
    expect(localStorage.getItem('nib-buddy')).toBeNull()

    cleanup()
    await act(async () => void render(<App />))
    await userEvent.click(document.body)
    await act(() => new Promise((resolve) => setTimeout(resolve, 6000)))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // A device that has synced from its first day was never marked as welcomed (components/useWelcome leaves a syncing one
  // alone), and one with writing is marked only once its first launch is under way: both are from before all the same.
  it('is asked on a device never marked as welcomed, which has writing on it', async () => {
    localStorage.removeItem('nib-device-asked')
    await act(async () => void render(<App />))
    await asked()
    expect(screen.queryByRole('dialog', { name: 'Welcome to Nib' })).toBeNull()
  })

  // The owner's word, 14 December, after the merge: Escape closes it unanswered, and it comes back later.
  it('left as it is with Escape, keeps what they had, and is asked again the next launch', async () => {
    await act(async () => void render(<App />))
    await asked()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem('nib-features')).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
    // Only Inkwell's own question changes Inkwell (the owner's word, 14 December): it's left to be asked.
    expect(localStorage.getItem('nib-buddy')).toBeNull()
    cleanup()
    await act(async () => void render(<App />))
    expect(await asked()).toBeTruthy()
  })

  // The owner's word, 14 December: a Mac app may be left open for days, and coming back to it after eight hours is a new
  // launch. Here Nib is as on a Mac, not a touch app.
  it('left with Escape on a Mac, is asked again as Nib comes back after eight hours in the background, not before', async () => {
    await act(async () => void render(<App />))
    await asked()
    await userEvent.keyboard('{Escape}')
    const away = async (ms: number) => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      vi.setSystemTime(Date.now() + ms)
      delete (document as { visibilityState?: unknown }).visibilityState
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
    }
    await away(7 * 60 * 60 * 1000)
    await userEvent.click(document.body)
    await act(() => new Promise((resolve) => setTimeout(resolve, 6000)))
    expect(screen.queryByRole('dialog', { name: 'How do you write?' })).toBeNull()
    await away(8 * 60 * 60 * 1000)
    expect(await asked()).toBeTruthy()
  })

  it('closed with Done, leaves Inkwell to its own question', async () => {
    await act(async () => void render(<App />))
    await asked()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(localStorage.getItem('nib-buddy')).toBeNull()
  })

  it('keeps Inkwell on for a writer who had it', async () => {
    localStorage.setItem('nib-buddy', 'on')
    await act(async () => void render(<App />))
    await asked()
    expect(screen.getByRole('switch', { name: 'Inkwell' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(localStorage.getItem('nib-buddy')).toBe('on')
  })

  it('tells a collector of stamps theirs are off, and kept', async () => {
    localStorage.setItem('nib-stamps', JSON.stringify([localDay(Date.now() - 86_400_000), localDay(Date.now())]))
    await act(async () => void render(<App />))
    const sheet = await asked()
    await waitFor(() => expect(sheet.textContent).toContain('Stamps are off to begin with, and yours are kept: turn Stamps on under Keeping going to have them back.'))
  })
})

it('a device with writing on it is never welcomed', async () => {
  localStorage.setItem('nib-writer-type-asked', 'true')
  await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Already here' }] }] })
  await act(async () => void render(<App />))
  await settle()
  expect(screen.queryByRole('dialog')).toBeNull()

  // Nor later, once it's empty.
  cleanup()
  await db.items.clear()
  await act(async () => void render(<App />))
  await settle()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('a device that answered the question asked before the welcome is not welcomed', async () => {
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true')
  await act(async () => void render(<App />))
  await settle()
  expect(screen.queryByRole('dialog')).toBeNull()
})

describe('the welcome on a small phone', () => {
  // The audit of 2026-11-29: on a phone on its side only the picture showed, the words under it out of sight with nothing
  // to say they were there; on the first iPhone SE, upright, only the title and its line.

  /** Whether it's in sight in the page's own scroller, once the sheet has risen in. */
  const inSight = (element: Element, within: Element) => {
    document.getAnimations().forEach((animation) => animation.finish())
    const box = element.getBoundingClientRect()
    const seen = within.getBoundingClientRect()
    return box.top >= seen.top - 1 && box.bottom <= seen.bottom + 1 && box.left >= seen.left - 1 && box.right <= seen.right + 1
  }

  it.each([
    [844, 390],
    [568, 320],
  ])('on its side, %ix%i, has its words beside the picture, from the top', async (width, height) => {
    await page.viewport(width, height)
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    onTestFinished(() => void cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false }))
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const first = dialog.querySelector('section')!
    const title = screen.getByRole('heading', { name: 'Welcome to Nib' })
    expect(inSight(title, first)).toBe(true)
    expect(title.getBoundingClientRect().left).toBeGreaterThanOrEqual(first.querySelector('[role=img]')!.getBoundingClientRect().right)
  })

  // The owner's word, 14 December: on a standard iPhone, all four points of the page about Nib without scrolling. An
  // iPhone 16, 393x852, less its safe areas (59 over, 34 under), as the welcome keeps clear of them.
  it('on a standard iPhone, has all five points of the page about Nib in sight', async () => {
    await page.viewport(393, 852 - 59 - 34)
    await act(async () => void render(<App />))
    const dialog = await welcome()
    await act(async () => screen.getByRole('button', { name: 'Page 2 of 2' }).click())
    const section = dialog.querySelectorAll('section')[1]
    await expect.poll(() => Math.abs(section.getBoundingClientRect().left - dialog.getBoundingClientRect().left)).toBeLessThan(1)
    const points = section.querySelectorAll('li')
    expect(points).toHaveLength(5)
    expect(inSight(points[3], section), 'Kept on this iPhone').toBe(true)
    expect(inSight(points[4], section), 'A letter when Nib updates').toBe(true)
    expect(inSight(section.querySelector('h2')!, section), 'title').toBe(true)
  })

  // The hand test of 16 December: turned off, the line that says where to turn letters back on was half cut at the
  // page's foot until the page was scrolled.
  it('on a standard iPhone, brings what the letters’ switch says into sight when it’s turned off', async () => {
    await page.viewport(393, 852 - 59 - 34)
    await act(async () => void render(<App />))
    const dialog = await welcome()
    await act(async () => screen.getByRole('button', { name: 'Page 2 of 2' }).click())
    const section = dialog.querySelectorAll('section')[1]
    await expect.poll(() => Math.abs(section.getBoundingClientRect().left - dialog.getBoundingClientRect().left)).toBeLessThan(1)
    await userEvent.click(screen.getByRole('switch', { name: 'A letter when Nib updates' }))
    const off = screen.getByText('Off. You can turn letters back on any time in Settings → Features.')
    await expect.poll(() => inSight(off, section)).toBe(true)
    // Still that page, not gone sideways.
    expect(Math.abs(section.getBoundingClientRect().left - dialog.getBoundingClientRect().left)).toBeLessThan(1)
  })

  it('upright at 320x568, doesn’t go sideways', async () => {
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const first = dialog.querySelector('section')!
    expect(first.scrollWidth).toBeLessThanOrEqual(first.clientWidth)
  })

  // The close of 2026-11-30: a long line filled the room the page was given, and of its first point a sliver showed over
  // the dots, which said nothing of more below. Each page has its title, its line and its first point's name in sight
  // (the first page's first kind of writer), the rest cut by the foot, to say the page goes on.
  it.each([1, 2])('upright at 320x568, page %i has its title, its line and its first point’s name in sight', async (at) => {
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    const dialog = await welcome()
    await act(async () => screen.getByRole('button', { name: `Page ${at} of 2` }).click())
    const section = dialog.querySelectorAll('section')[at - 1]
    await expect.poll(() => section.getAttribute('aria-hidden')).toBe('false')
    await expect.poll(() => Math.abs(section.getBoundingClientRect().left - dialog.getBoundingClientRect().left)).toBeLessThan(1)
    expect(inSight(section.querySelector('h1, h2')!, section), 'title').toBe(true)
    expect(inSight(section.querySelector('p')!, section), 'line').toBe(true)
    expect(inSight(section.querySelector(at === 1 ? '[role=radio] span span' : 'li div div')!, section), 'first point’s name').toBe(true)
  })
})
