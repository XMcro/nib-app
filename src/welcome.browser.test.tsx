import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { titleOf } from './lib/text'
import manuscript from './lib/__fixtures__/manuscript-pandoc.docx?url'
import { localDay } from './lib/time'

/**
 * The welcome (components/Welcome): shown once, by the app, on a device that
 * opens to an empty library with sync off, with three ways in, and a page
 * to pick what you write (lib/features). Sync itself stays Nib Plus.
 */

vi.mock('./lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/platform')>()),
  nativeApp: true,
}))

vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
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

  // The owner's word, 13 December: the first page's button leads to what they write, where it used to start a note and
  // leave that page unseen. Seen, by this or any other way there, it's Start writing on every page.
  it('leads from its first page to what you write, and starts writing from there on', async () => {
    await act(async () => void render(<App />))
    await welcome()
    expect(screen.queryByRole('button', { name: 'Start writing' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Next' })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('button', { name: 'Page 2 of 3' }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByRole('dialog', { name: 'Welcome to Nib' })).toBeTruthy()
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Start writing' })).toBeTruthy()
    // Back on the first page, it stays Start writing: the page has been seen.
    await userEvent.click(screen.getByRole('button', { name: 'Page 1 of 3' }))
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    expect(screen.queryByRole('dialog')).toBeNull()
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

  it('is welcomed in three pages, one at a time: Next, the dots and the arrow keys go through them', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const showing = () => [...dialog.querySelectorAll('section')].filter((page) => page.getAttribute('aria-hidden') !== 'true').map((page) => page.getAttribute('aria-label'))
    const dot = () => screen.getAllByRole('button', { name: /^Page \d of 3$/ }).find((one) => one.getAttribute('aria-current') === 'step')!.getAttribute('aria-label')
    const track = dialog.querySelector('section')!.parentElement!
    expect(showing()).toEqual(['1 of 3'])
    expect(screen.getByRole('heading', { name: 'Welcome to Nib' })).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(showing()).toEqual(['2 of 3'])
    expect(dot()).toBe('Page 2 of 3')
    expect(screen.getByRole('heading', { name: 'How do you write?' })).toBeTruthy()
    await waitFor(() => expect(track.scrollLeft).toBe(track.clientWidth))

    // Stamps have no page of their own: they're a tick among what's picked, off (the owner's word, 12 December).
    expect(screen.queryByRole('heading', { name: 'A pack of stamps each day' })).toBeNull()

    await userEvent.keyboard('{ArrowRight}')
    expect(showing()).toEqual(['3 of 3'])
    expect(screen.getByRole('heading', { name: 'Yours alone' })).toBeTruthy()
    // Nothing after the last.
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    await userEvent.keyboard('{ArrowRight}')
    expect(dot()).toBe('Page 3 of 3')

    await userEvent.keyboard('{ArrowLeft}')
    expect(dot()).toBe('Page 2 of 3')
    await userEvent.click(screen.getByRole('button', { name: 'Page 1 of 3' }))
    expect(showing()).toEqual(['1 of 3'])
    await waitFor(() => expect(track.scrollLeft).toBe(0))
  })

  // The owner's word, 12 December: Nib asks what kind of writer this is, turns on what that kind starts with, and every
  // switch is still theirs to change there. Stamps are in no kind's start.
  it('asks what kind of writer this is: a kind turns on its start, any switch can be changed there, and it’s kept', async () => {
    await act(async () => void render(<App />))
    await welcome()
    // Not asked yet: left from page 1, by Escape, Sync or Import, it's asked in a sheet of its own, next launch.
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Page 2 of 3' }))
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')
    expect(screen.getByText(/^Pick where to start\./)).toBeTruthy()
    const kind = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) })
    const chip = (name: string) => screen.getByRole('switch', { name })
    expect(['Note-taker', 'Author', 'Screenwriter', 'All-rounder'].map((name) => kind(name).getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false'])
    expect(chip('Stamps').getAttribute('aria-checked')).toBe('false')

    await userEvent.click(kind('Note-taker'))
    expect(kind('Note-taker').getAttribute('aria-checked')).toBe('true')
    expect([chip('Books'), chip('To-dos'), chip('Voice notes'), chip('Stamps')].map((one) => one.getAttribute('aria-checked'))).toEqual(['false', 'true', 'true', 'false'])
    await userEvent.click(chip('Books'))
    expect(kind('Note-taker').getAttribute('aria-checked')).toBe('false')
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, todos: true, voiceNotes: true, stamps: false })
    // A pick doesn't move the pages along.
    expect(screen.getByRole('button', { name: 'Page 2 of 3' }).getAttribute('aria-current')).toBe('step')

    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, todos: true, stamps: false })
  })

  // The audit of 2026-12-12: the pages not shown kept their boxes in Tab's way. Not drawn yet, page 2's Books held Tab on
  // the welcome itself; drawn, it was a stop from any page.
  it('keeps Tab to the page shown', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    await userEvent.tab()
    expect(document.activeElement).not.toBe(dialog)

    await userEvent.click(screen.getByRole('button', { name: 'Page 2 of 3' }))
    await userEvent.click(screen.getByRole('button', { name: 'Page 1 of 3' }))
    const shown = dialog.querySelector('section[aria-hidden="false"]')
    const elsewhere: string[] = []
    for (let stop = 0; stop < 12; stop++) {
      await userEvent.tab()
      const at = document.activeElement?.closest('section')
      if (at && at !== shown) elsewhere.push(`${at.getAttribute('aria-label')}: ${document.activeElement?.closest('label')?.textContent}`)
    }
    expect(elsewhere).toEqual([])
  })

  it('follows a swipe, and starts writing from any page', async () => {
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const track = dialog.querySelector('section')!.parentElement!
    // A swipe, as it ends: the track scrolled along by two pages.
    await act(async () => {
      track.scrollLeft = track.clientWidth * 2
      track.dispatchEvent(new Event('scroll'))
    })
    expect(screen.getByRole('button', { name: 'Page 3 of 3' }).getAttribute('aria-current')).toBe('step')
    // As Settings says it, writing groups and all; and locked notes aren't in "Export everything" (the audit of 2026-11-29).
    expect(screen.getByText('Your writing stays on this device. It leaves only if you share a draft, turn on sync, post it to a writing group, send it to your blog or back it up to a folder elsewhere.')).toBeTruthy()
    expect(screen.getByText('Export your writing as Markdown, free, always.')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('is welcomed only once', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()

    cleanup()
    await act(async () => void render(<App />))
    await settle()
    // Not welcomed again. Left before its page about what they write, that's asked once now, in a sheet of its own.
    expect(screen.queryByRole('button', { name: 'Start writing' })).toBeNull()
    const sheet = screen.getByRole('dialog', { name: 'How do you write?' })
    expect(sheet.textContent).not.toContain('Stamps are off to begin with')
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    cleanup()
    await act(async () => void render(<App />))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('isn’t asked what they write a second time, having seen that page of the welcome', async () => {
    await act(async () => void render(<App />))
    await welcome()
    await userEvent.click(screen.getByRole('button', { name: 'Page 2 of 3' }))
    await userEvent.click(screen.getByRole('radio', { name: /^Author/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }))
    cleanup()
    await act(async () => void render(<App />))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, stamps: false })
    expect(localStorage.getItem('nib-buddy')).toBe('on')
  })
})

// The owner's word, 12 December: everyone updating is asked once what they write, with what they have as it is and
// stamps off; a collector is told there where theirs went.
describe('a writer from before Nib asked what they write', () => {
  beforeEach(async () => {
    localStorage.setItem('nib-device-asked', '1')
    await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Already here' }] }] })
  })

  it('is asked once, as Nib opens, with everything as they have it; a kind picked there is kept, and Inkwell’s offer isn’t made after', async () => {
    await act(async () => void render(<App />))
    const sheet = await waitFor(() => screen.getByRole('dialog', { name: 'How do you write?' }))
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
    expect(localStorage.getItem('nib-buddy')).toBe('off')

    cleanup()
    await act(async () => void render(<App />))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // A device that has synced from its first day was never marked as welcomed (components/useWelcome leaves a syncing one
  // alone), and one with writing is marked only once its first launch is under way: both are from before all the same.
  it('is asked on a device never marked as welcomed, which has writing on it', async () => {
    localStorage.removeItem('nib-device-asked')
    await act(async () => void render(<App />))
    await waitFor(() => screen.getByRole('dialog', { name: 'How do you write?' }))
    expect(screen.queryByRole('dialog', { name: 'Welcome to Nib' })).toBeNull()
  })

  it('left as it is with Escape, keeps what they had, and isn’t asked again', async () => {
    await act(async () => void render(<App />))
    await waitFor(() => screen.getByRole('dialog', { name: 'How do you write?' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem('nib-features')).toBeNull()
    // Inkwell's switch was there: its own offer isn't made after.
    expect(localStorage.getItem('nib-buddy')).toBe('off')
    cleanup()
    await act(async () => void render(<App />))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps Inkwell on for a writer who had it', async () => {
    localStorage.setItem('nib-buddy', 'on')
    await act(async () => void render(<App />))
    await waitFor(() => screen.getByRole('dialog', { name: 'How do you write?' }))
    expect(screen.getByRole('switch', { name: 'Inkwell' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(localStorage.getItem('nib-buddy')).toBe('on')
  })

  it('tells a collector of stamps theirs are off, and kept', async () => {
    localStorage.setItem('nib-stamps', JSON.stringify([localDay(Date.now() - 86_400_000), localDay(Date.now())]))
    await act(async () => void render(<App />))
    const sheet = await waitFor(() => screen.getByRole('dialog', { name: 'How do you write?' }))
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

  it('upright at 320x568, has its title, its line and the first of its points in sight', async () => {
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    const dialog = await welcome()
    const first = dialog.querySelector('section')!
    expect(inSight(screen.getByRole('heading', { name: 'Welcome to Nib' }), first)).toBe(true)
    expect(inSight(first.querySelector('li')!, first)).toBe(true)
    // Nor does it go sideways.
    expect(first.scrollWidth).toBeLessThanOrEqual(first.clientWidth)
  })

  // The close of 2026-11-30: page 3's longer line (every way the writing leaves) filled the room page 1 was given, and of its
  // first point a sliver showed over the dots, which said nothing of more below. Page 2's too. Each has its title, its line
  // and its first point's name in sight, the rest of the point cut by the foot, to say the page goes on.
  it.each([2, 3])('upright at 320x568, page %i has its title, its line and its first point’s name in sight', async (at) => {
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    const dialog = await welcome()
    await act(async () => screen.getByRole('button', { name: `Page ${at} of 3` }).click())
    const section = dialog.querySelectorAll('section')[at - 1]
    await expect.poll(() => section.getAttribute('aria-hidden')).toBe('false')
    await expect.poll(() => Math.abs(section.getBoundingClientRect().left - dialog.getBoundingClientRect().left)).toBeLessThan(1)
    expect(inSight(section.querySelector('h2')!, section), 'title').toBe(true)
    expect(inSight(section.querySelector('p')!, section), 'line').toBe(true)
    // Page 2 has the kinds of writer where the others have points.
    expect(inSight(section.querySelector(at === 2 ? '[role=radio] span span' : 'li div div')!, section), 'first point’s name').toBe(true)
  })
})
