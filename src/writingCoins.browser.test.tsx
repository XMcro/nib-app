import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import type { Editor } from '@tiptap/react'
import './index.css'
import { loadAll } from './components/later'
import { db } from './db/db'
import { addDays, challengeName, challengesOf, progressOf } from './lib/earning'

/**
 * Coins for writing (lib/earning, lib/useWritingCoins) through the whole app,
 * as on the Mac: a note written to 500 words and past it, a week's streak,
 * and the week's challenges, each kept once and said.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: false }, () => {}, true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))

const { App } = await import('./App')
// The Stampbook, the Market and the pack load the first time they're opened (components/later): loaded here
// first, for these tests of what's in them. lazyStamps.browser.test.tsx opens them as their code comes.
await loadAll()

/** Wednesday the 25th of November: its week began on Monday the 23rd. */
const TODAY = '2026-11-25'
const WEEK = '2026-11-23'
type Kept = { id: string; kind?: string; earned?: number }
const kept = () => (JSON.parse(localStorage.getItem('nib-trades') ?? '[]') as Kept[]).filter(({ kind }) => kind === 'write' || kind === 'streak' || kind === 'challenge')
/** What a day's coins are said as, given what each day's words are: today's steps, and the week's challenges they meet (which turn each week). */
function said(steps: number, words: (day: string) => number, before: { coins: number; parts: string[] } = { coins: 0, parts: [] }) {
  const met = challengesOf(WEEK).filter(({ kind, target }) => progressOf(kind, WEEK, words) >= target)
  const parts = [...before.parts, ...met.map(({ kind, target }) => `the challenge of ${challengeName(kind, target)}`)]
  const coins = steps + before.coins + met.reduce((sum, { prize }) => sum + prize, 0)
  return { text: `${coins.toLocaleString()} coins for ${parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`}.`, met }
}
const writing = () => (document.querySelector('main [data-scroll] .ProseMirror') as HTMLElement & { editor: Editor }).editor
/** A new note, with `words` words written into it. */
async function writeNote(words: number) {
  await userEvent.click(screen.getByRole('button', { name: 'New note' }))
  await waitFor(() => expect(writing()).toBeTruthy())
  await addWords(words)
}
async function addWords(words: number) {
  act(() => void writing().commands.insertContentAt(writing().state.doc.content.size - 1, ` ${Array.from({ length: words }, () => 'word').join(' ')}`))
}

beforeEach(async () => {
  // Only the date is the 25th; timers run as ever.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00`) })
  localStorage.clear()
  localStorage.setItem('nib-features', JSON.stringify({ stamps: true })) // stamps on (lib/features): these are theirs
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  localStorage.setItem('nib-daily-asked', 'true')
  // Today's pack opened, and today's coins collected, already.
  localStorage.setItem('nib-stamps', JSON.stringify([TODAY]))
  localStorage.setItem('nib-book', JSON.stringify([[TODAY, 7]]))
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${TODAY}`, day: TODAY, sold: [], kind: 'login' }]))
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
  await db.items.clear()
  await page.viewport(1280, 800)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Coins for writing', () => {
  // The audit of 25 November (M6): a day split between devices was paid as two smaller days, or nothing at all.
  it('count a day written on two devices as the one day it is, and keep this one’s words for the other', async () => {
    // The iPad's 400 today, come by iCloud or sync (lib/collection's day words), under its own id.
    localStorage.setItem('nib-day-words', JSON.stringify({ ipadipadipad0001: { [TODAY]: 400 } }))
    await act(async () => void render(<App />))
    await writeNote(400)
    await waitFor(() => expect(kept().map(({ id }) => id)).toContain(`write:${TODAY}:500`), { timeout: 4000 })
    // This device's 400, kept under an id of its own, for the iPad to count.
    const shared = JSON.parse(localStorage.getItem('nib-day-words')!) as Record<string, Record<string, number>>
    expect(Object.entries(shared).find(([device]) => device !== 'ipadipadipad0001')?.[1]).toEqual({ [TODAY]: 400 })
  })

  it('come at 500 words, Nib’s own minimum, then at each 500 after, each once, and are said', async () => {
    await act(async () => void render(<App />))
    await writeNote(499)
    // A pause, and nothing at 499.
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(kept()).toEqual([])
    await addWords(1)
    const at500 = said(200, (day) => (day === TODAY ? 500 : 0), { coins: 0, parts: ['500 words today'] })
    expect(await screen.findByText(at500.text, undefined, { timeout: 4000 })).toBeTruthy()
    expect(kept()[0]).toEqual({ id: `write:${TODAY}:500`, day: TODAY, sold: [], kind: 'write', earned: 200 })
    // Past two steps at once: both, said as one, with any of the week's challenges they meet.
    await addWords(1000)
    const at1500 = said(100, (day) => (day === TODAY ? 1500 : 0), { coins: 0, parts: ['1,500 words today'] })
    const newly = at1500.met.filter(({ kind }) => !at500.met.some((one) => one.kind === kind))
    expect(await screen.findByText(said(100, () => 0, { coins: newly.reduce((sum, { prize }) => sum + prize, 0), parts: ['1,500 words today', ...newly.map(({ kind, target }) => `the challenge of ${challengeName(kind, target)}`)] }).text, undefined, { timeout: 4000 })).toBeTruthy()
    expect(kept().filter(({ kind }) => kind === 'write').map(({ id, earned }) => [id, earned])).toEqual([
      [`write:${TODAY}:500`, 200],
      [`write:${TODAY}:1000`, 50],
      [`write:${TODAY}:1500`, 50],
    ])
    // The sign is a coin's, not a warning's: over the writing, and at the library's foot.
    expect(document.querySelector('.nib-notice')?.textContent).not.toContain('⚠')
    await userEvent.click(screen.getByRole('button', { name: 'Notes' }))
    const foot = await screen.findByText(/^\d[\d,]* coins for 1,500 words today/)
    expect(foot.previousElementSibling?.textContent).not.toBe('⚠')
    expect(foot.previousElementSibling?.querySelector('svg')).not.toBeNull()
    // Opened again: nothing twice.
    cleanup()
    await act(async () => void render(<App />))
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(kept()).toHaveLength(3 + at1500.met.length)
  })

  // Docs/audit-2026-11-25.md M4: words pasted or dropped in, or moved from another page, were paid as written today.
  it('aren’t paid for words pasted in, only for those typed', async () => {
    await act(async () => void render(<App />))
    await writeNote(100)
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', Array.from({ length: 600 }, () => 'pasted').join(' '))
    act(() => void writing().view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })))
    expect(writing().getText()).toContain('pasted pasted')
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(kept()).toEqual([])
    // And again now it's saved, with its id: the first went in before its first save.
    act(() => void writing().view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })))
    await new Promise((resolve) => setTimeout(resolve, 0))
    await addWords(400)
    await waitFor(() => expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`]), { timeout: 4000 })
    await new Promise((resolve) => setTimeout(resolve, 2000))
    expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`])
  })

  it('pay for words typed when a passage of them is moved by cut and paste', async () => {
    await act(async () => void render(<App />))
    await writeNote(450)
    const editor = writing()
    // The last hundred words cut, and pasted back at the start.
    const end = editor.state.doc.content.size - 1
    act(() => void editor.commands.setTextSelection({ from: end - 500, to: end }))
    const moved = editor.state.doc.textBetween(end - 500, end)
    act(() => void editor.view.dom.dispatchEvent(new ClipboardEvent('cut', { bubbles: true, cancelable: true, clipboardData: new DataTransfer() })))
    // A cut, a paste and the typing after are each keys of their own, never in one go.
    await new Promise((resolve) => setTimeout(resolve, 0))
    act(() => void editor.commands.setTextSelection(1))
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', moved)
    act(() => void editor.view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })))
    await new Promise((resolve) => setTimeout(resolve, 0))
    await addWords(70)
    await waitFor(() => expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`]), { timeout: 4000 })
  })

  // Docs/audit-2026-11-25.md, left from M4: anything pasted after a cut gave the cut words back, as though they'd been moved.
  it('pay nothing back for words cut when what’s pasted after isn’t them', async () => {
    await act(async () => void render(<App />))
    await writeNote(450)
    const editor = writing()
    // The last hundred words cut, and a hundred others pasted in their place.
    const end = editor.state.doc.content.size - 1
    act(() => void editor.commands.setTextSelection({ from: end - 500, to: end }))
    act(() => void editor.view.dom.dispatchEvent(new ClipboardEvent('cut', { bubbles: true, cancelable: true, clipboardData: new DataTransfer() })))
    await new Promise((resolve) => setTimeout(resolve, 0))
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', Array.from({ length: 100 }, () => 'other').join(' '))
    act(() => void editor.view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })))
    await new Promise((resolve) => setTimeout(resolve, 0))
    // 350 typed and kept, and 100 more: not 500 yet.
    await addWords(100)
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(kept()).toEqual([])
    await addWords(50)
    await waitFor(() => expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`]), { timeout: 4000 })
  })

  // Docs/audit-2026-11-25.md, left from M4: undone, a paste stayed out of the count, and took as many words typed with it.
  it('pay for words typed when a paste is undone', async () => {
    await act(async () => void render(<App />))
    await writeNote(100)
    // Saved, so with its id; and a second on by the clock, which stands still here, so the paste is a change of its own to undo.
    await new Promise((resolve) => setTimeout(resolve, 2500))
    vi.setSystemTime(Date.now() + 1000)
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', Array.from({ length: 600 }, () => 'pasted').join(' '))
    act(() => void writing().view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })))
    await new Promise((resolve) => setTimeout(resolve, 0))
    act(() => void writing().commands.undo())
    expect(writing().getText()).not.toContain('pasted')
    expect(writing().getText().match(/word/g)).toHaveLength(100)
    await addWords(400)
    await waitFor(() => expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`]), { timeout: 4000 })
  })

  it('aren’t paid for a paste undone and redone', async () => {
    await act(async () => void render(<App />))
    await writeNote(100)
    await new Promise((resolve) => setTimeout(resolve, 2500))
    vi.setSystemTime(Date.now() + 1000)
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', Array.from({ length: 600 }, () => 'pasted').join(' '))
    act(() => void writing().view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })))
    await new Promise((resolve) => setTimeout(resolve, 0))
    act(() => void writing().commands.undo())
    expect(writing().getText().match(/word/g)).toHaveLength(100)
    act(() => void writing().commands.redo())
    expect(writing().getText()).toContain('pasted pasted')
    // 500 typed, and the 600 pasted not with them.
    await addWords(400)
    await waitFor(() => expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`]), { timeout: 4000 })
    await new Promise((resolve) => setTimeout(resolve, 2000))
    expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`])
  })

  // Docs/audit-2026-11-25.md M5: quit within the pause after a step, and the day's coins were never paid.
  it('are paid at once as Nib leaves the screen, without waiting for the pause', async () => {
    await act(async () => void render(<App />))
    await writeNote(500)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    onTestFinished(() => void delete (document as { visibilityState?: unknown }).visibilityState)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(kept().map(({ id }) => id)).toEqual([`write:${TODAY}:500`]), { timeout: 1000 })
  })

  it('pay a streak on the 7th day of 500 words in a row, the days before kept on any device', async () => {
    const before = Array.from({ length: 6 }, (_, i) => addDays(TODAY, i - 6)).map((day) => ({ id: `write:${day}:500`, day, sold: [], kind: 'write', earned: 200 }))
    // And the challenges of last week those days met, as the device that kept them kept them: a look pays the week before today's too.
    const lastWeek = addDays(WEEK, -7)
    const lastWeeks = challengesOf(lastWeek).filter(({ kind, target }) => progressOf(kind, lastWeek, (day) => (before.some((one) => one.day === day) ? 500 : 0)) >= target)
    const paid = lastWeeks.map(({ kind, prize }) => ({ id: `challenge:${lastWeek}:${kind}`, day: addDays(WEEK, -1), sold: [], kind: 'challenge', earned: prize }))
    localStorage.setItem('nib-trades', JSON.stringify([...JSON.parse(localStorage.getItem('nib-trades')!), ...before, ...paid]))
    await act(async () => void render(<App />))
    await writeNote(500)
    // Monday and Tuesday's 500 words, kept by their coins, count for the week too.
    const words = (day: string) => (day < TODAY ? 500 : day === TODAY ? 500 : 0)
    const met = challengesOf(WEEK).filter(({ kind, target }) => progressOf(kind, WEEK, words) >= target)
    const said = ['500 words today', 'a 7-day streak', ...met.map(({ kind, target }) => `the challenge of ${challengeName(kind, target)}`)]
    const total = 200 + 500 + met.reduce((sum, { prize }) => sum + prize, 0)
    expect(await screen.findByText(`${total.toLocaleString()} coins for ${said.slice(0, -1).join(', ')} and ${said.at(-1)}.`, undefined, { timeout: 4000 })).toBeTruthy()
    expect(kept().find(({ id }) => id === `streak:${TODAY}`)?.earned).toBe(500)
  })

  it('pay the week’s challenges by this device’s words each day, once each', async () => {
    // Monday's and Tuesday's words, written here, with coins for writing here since the week before (lib/marketActions coinsFrom).
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-11-23': 2600, '2026-11-24': 2600 }))
    localStorage.setItem('nib-writing-coins-from', JSON.stringify('2026-11-16'))
    await act(async () => void render(<App />))
    await writeNote(500)
    const words = (day: string) => ({ '2026-11-23': 2600, '2026-11-24': 2600, [TODAY]: 500 })[day] ?? 0
    const met = challengesOf(WEEK).filter(({ kind, target }) => progressOf(kind, WEEK, words) >= target)
    // 5,700 words and three days of 500: all but five days met, whichever the week's sizes are.
    expect(met.length).toBeGreaterThanOrEqual(2)
    await waitFor(() => expect(kept().filter(({ kind }) => kind === 'challenge').map(({ id }) => id)).toEqual(met.map(({ kind }) => `challenge:${WEEK}:${kind}`)), { timeout: 4000 })
    // Opened again: nothing twice.
    cleanup()
    await act(async () => void render(<App />))
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(kept().filter(({ kind }) => kind === 'challenge')).toHaveLength(met.length)
  })

  it('show in the market: today’s words to the next coins, the streak, and the week’s challenges, opening out', async () => {
    const before = Array.from({ length: 3 }, (_, i) => addDays(TODAY, i - 3)).map((day) => ({ id: `write:${day}:500`, day, sold: [], kind: 'write', earned: 200 }))
    localStorage.setItem('nib-trades', JSON.stringify([...JSON.parse(localStorage.getItem('nib-trades')!), ...before]))
    await act(async () => void render(<App />))
    await writeNote(700)
    await waitFor(() => expect(kept().some(({ id }) => id === `write:${TODAY}:500`)).toBe(true), { timeout: 4000 })
    await userEvent.keyboard('{Meta>}k{/Meta}')
    await userEvent.click(await screen.findByRole('button', { name: /^Stampbook/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Stampbook' })).getByRole('button', { name: /^Market, / }))
    const market = within(screen.getByRole('dialog', { name: 'Market' }))
    const tile = market.getByRole('button', { name: /^Coins for writing: / })
    expect(tile.getAttribute('aria-label')).toMatch(/^Coins for writing: 300 words to 50 more, a 4-day streak, \d of 3 of this week’s challenges done$/)
    expect(tile.textContent).toContain('+200 today')
    await userEvent.click(tile)
    const panel = within(market.getByRole('region', { name: 'Coins for writing' }))
    // Once it's whole and what's in it shown.
    await panel.findByRole('list', { name: 'Today’s coins for writing' })
    expect(
      within(panel.getByRole('list', { name: 'Today’s coins for writing' }))
        .getAllByRole('listitem')
        .map((step) => step.getAttribute('aria-label')),
    ).toEqual(['500 words, 200 coins, earned', '1,000 words, 50 coins', '1,500 words, 50 coins', '2,000 words, 50 coins', '2,500 words, 50 coins'])
    expect(panel.getByText('4 days of 500 words in a row.')).toBeTruthy()
    expect(panel.getByText(/^3 more days for 500 coins, and 26 more for 3,000\./)).toBeTruthy()
    expect(within(panel.getByRole('list', { name: 'This week’s challenges' })).getAllByRole('listitem').map((one) => one.getAttribute('aria-label'))).toEqual(
      challengesOf(WEEK).map(({ kind, target, prize }) => expect.stringMatching(new RegExp(`^${challengeName(kind, target)}, ${prize} coins, `))),
    )
  })
})
