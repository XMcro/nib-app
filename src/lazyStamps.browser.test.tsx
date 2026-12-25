import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { localDay } from './lib/time'

/**
 * The Stampbook, the Market (with the Forge in it) and the pack, through the
 * whole app as on the Mac, as their code arrives: it's loaded the first time
 * each is opened, not at launch (components/useRewardSheets). The other tests
 * of them load it before they start; these don't.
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

// The Market's code, held back till a test lets it come, for what's on the screen meanwhile.
const marketCode = vi.hoisted(() => {
  let arrive = () => {}
  const arrived = new Promise<void>((resolve) => (arrive = resolve))
  return { arrived, arrive: () => arrive() }
})
vi.mock('./components/Market', async (importOriginal) => {
  await marketCode.arrived
  return importOriginal()
})

const { App } = await import('./App')

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
/** Anything on the page hidden while something loads, as a Suspense above it hides what it holds. */
function hidden() {
  const seen: Element[] = []
  const watcher = new MutationObserver((changes) => {
    for (const { target } of changes) if (target instanceof HTMLElement && target.style.display === 'none') seen.push(target)
  })
  watcher.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] })
  onTestFinished(() => watcher.disconnect())
  return seen
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-features', JSON.stringify({ stamps: true, groups: false })) // stamps on (lib/features): these are theirs, each with its own button in the bar
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  localStorage.setItem('nib-daily-asked', 'true') // the daily reminder, already offered
  const day = localDay(Date.now())
  // Today's coins collected.
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${day}`, day, sold: [], kind: 'login' }]))
  await db.items.clear()
  await page.viewport(1280, 800)
})
afterEach(cleanup)

describe('The Stampbook, the Market and the pack, loaded as they’re first opened', () => {
  it('opens the Market from the library as its code comes, the rest of Nib carrying on meanwhile, then the Stampbook, and the Market from the Stampbook', async () => {
    // Today's pack opened already, and its stamp in the book.
    localStorage.setItem('nib-stamps', JSON.stringify([localDay(Date.now())]))
    localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 7]]))
    await act(async () => void render(<App />))
    const shown = document.querySelector('.nib-library')
    const gone = hidden()
    // Asked for twice before it's there.
    const market = library().getByRole('button', { name: 'Market, 0 coins' })
    fireEvent.click(market)
    fireEvent.click(market)
    // Meanwhile Nib carries on: Commands opens, and goes again.
    await userEvent.keyboard('{Meta>}k{/Meta}')
    expect(await screen.findByRole('dialog', { name: 'Commands' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Commands' })).toBeNull())
    expect(screen.queryByRole('dialog', { name: 'Market' })).toBeNull()
    // Its code come, it opens, once.
    marketCode.arrive()
    expect(within(await screen.findByRole('dialog', { name: 'Market' })).getByText('0 coins')).toBeTruthy()
    expect(screen.getAllByRole('dialog', { name: 'Market' })).toHaveLength(1)
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Market' })).toBeNull())
    await userEvent.click(library().getByRole('button', { name: 'Stampbook' }))
    const stampbook = within(await screen.findByRole('dialog', { name: 'Stampbook' }))
    // The Market in it comes with it, and opens at once.
    await userEvent.click(stampbook.getByRole('button', { name: 'Market, 0 coins' }))
    expect(screen.getByRole('dialog', { name: 'Market' })).toBeTruthy()
    expect(document.querySelector('.nib-library')).toBe(shown)
    expect(gone).toEqual([])
  })

  it('has today’s pack come up of its own accord, and wait beside the way back once put off', async () => {
    await act(async () => void render(<App />))
    const pack = await screen.findByRole('dialog', { name: 'Today’s pack' }, { timeout: 3000 })
    await userEvent.click(within(pack).getByRole('button', { name: 'Later' }))
    await userEvent.click(screen.getByRole('button', { name: 'New note' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Today’s pack' }))
    expect(within(await screen.findByRole('dialog', { name: 'Today’s pack' })).getByRole('button', { name: 'Open the pack' })).toBeTruthy()
  })
})
