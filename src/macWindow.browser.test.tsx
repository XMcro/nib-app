import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { localDay } from './lib/time'

/**
 * The Mac app's window has no title bar (lib/macWindow): macOS's three buttons stand in Nib's own top row, which makes
 * room for them, and the row moves the window where there is nothing else to press.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))

const state = vi.hoisted(() => ({ full: false, move: vi.fn(async (_: { twice: boolean }) => {}) }))
vi.mock('./lib/keyboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/keyboard')>()),
  nibWindow: new Proxy({}, { get: (_, name) => (name === 'moveWindow' ? state.move : name === 'fullScreen' ? async () => ({ on: state.full }) : async () => ({})) }),
}))

const { App } = await import('./App')
const { startMacWindow } = await import('./lib/macWindow')
const { UpgradeDialog } = await import('./components/UpgradeDialog')
const { Welcome } = await import('./components/Welcome')
const { DEFAULT_FEATURES, setFeatures } = await import('./lib/features')

/** Where macOS puts the three buttons, in points from the window's top left corner (measured in the app on macOS 27, 21 December). */
const BUTTONS = { right: 79, bottom: 33, middle: 26 }
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))
const library = () => document.querySelector<HTMLElement>('.nib-library')!
const middle = (element: Element) => {
  const { top, bottom } = element.getBoundingClientRect()
  return (top + bottom) / 2
}
/** The system going into full screen, or out of it (MainViewController). */
const fullScreen = (on: boolean) => act(async () => void window.dispatchEvent(Object.assign(new Event('nibfullscreen'), { on })))
const press = (element: Element, { x = 0, y = 0, detail = 1, button = 0 } = {}) => {
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: x, clientY: y, detail, button })
  act(() => void element.dispatchEvent(down))
  return down
}

const { move } = state
let stop = () => {}

beforeEach(async () => {
  // Noon, whatever hour the tests run at: across midnight a pack or the day's coins would come up over the test. Only the date; timers run as ever.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true')
  localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 1]])) // today's pack, opened already (rewards.browser.test)
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${localDay(Date.now())}`, day: localDay(Date.now()), sold: [], kind: 'login' }])) // today's coins, collected already
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
  state.full = false
  move.mockClear()
  await db.items.clear()
  await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The lighthouse keeper' }] }] })
  await page.viewport(1100, 740)
})
afterEach(() => {
  stop()
  cleanup()
  vi.useRealTimers()
})

async function open() {
  stop = startMacWindow()
  await act(async () => void render(<App />))
  await wait()
}

describe('the Mac window’s three buttons', () => {
  it('have room beside Nib’s name in the library, on its line, down to the smallest window', async () => {
    await open()
    const header = library().querySelector('header')!
    for (const width of [1100, 756, 720]) {
      await page.viewport(width, 480)
      await wait()
      expect(header.querySelector('svg')!.getBoundingClientRect().left).toBeGreaterThanOrEqual(BUTTONS.right + 12)
      for (const name of ['New note', 'Settings']) expect(Math.abs(middle(within(header).getByRole('button', { name })) - BUTTONS.middle)).toBeLessThanOrEqual(1)
      const search = within(header).getByRole<HTMLInputElement>('textbox', { name: 'Search' })
      // Its placeholder whole: "Search notes" is 76 points wide, and 10 each side of it.
      expect(search.clientWidth).toBeGreaterThanOrEqual(96)
      expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth)
    }
  })

  it('have room beside the way back in the writing', async () => {
    await open()
    await act(async () => within(library()).getByRole('button', { name: /^The lighthouse keeper/ }).click())
    await expect.poll(() => library().dataset.open).toBe('false')
    const back = within(document.querySelector('main')!).getByRole('button', { name: 'Notes' })
    expect(back.getBoundingClientRect().left).toBeGreaterThanOrEqual(BUTTONS.right + 8)
    // Once the note is open: the way back comes in from above.
    await expect.poll(() => Math.abs(middle(back) - BUTTONS.middle)).toBeLessThanOrEqual(1)
  })

  it('have none kept for them in full screen, which has no buttons, nor in a browser', async () => {
    await open()
    const mark = library().querySelector('header svg')!
    const kept = mark.getBoundingClientRect().left
    await fullScreen(true)
    expect(mark.getBoundingClientRect().left).toBe(20)
    await fullScreen(false)
    expect(mark.getBoundingClientRect().left).toBe(kept)
    // Not the Mac app: nothing starts it (main.tsx), and the row is as it ever was.
    stop()
    expect(mark.getBoundingClientRect().left).toBe(20)
    expect(middle(screen.getByRole('button', { name: 'New note' }))).toBeCloseTo(27.5, 1)
    await page.viewport(390, 800)
    const { paddingLeft, paddingRight, paddingBottom } = getComputedStyle(library().querySelector('header')!)
    expect([paddingLeft, paddingRight, paddingBottom]).toEqual(['16px', '16px', '0px'])
  })

  it('have none kept when Nib opens in full screen, as it was left', async () => {
    state.full = true
    await open()
    expect(library().querySelector('header svg')!.getBoundingClientRect().left).toBe(20)
  })
})

// macOS draws them over everything in the page, a sheet too.
describe('a sheet as wide as the window', () => {
  it.each([
    ['the welcome', () => <Welcome onStart={() => {}} onSync={() => {}} onImport={() => {}} onClose={() => {}} />],
    ['Nib Plus’s offer', () => <UpgradeDialog onEntitlement={() => {}} onClose={() => {}} />],
  ])('stops short of the buttons: %s', async (_, sheet) => {
    stop = startMacWindow()
    await act(async () => void render(sheet()))
    for (const [width, height] of [[720, 480], [820, 600], [1000, 640], [1100, 740]]) {
      await page.viewport(width, height)
      const box = () => screen.getByRole('dialog').getBoundingClientRect()
      const clear = () => box().left > BUTTONS.right || box().top > BUTTONS.bottom
      await expect.poll(clear, { message: `${width} by ${height}` }).toBe(true)
    }
  })
})

describe('the top row', () => {
  it('moves the window, and pressed twice does what a title bar does', async () => {
    await open()
    const header = library().querySelector('header')!
    expect(press(header, { x: 300, y: 5 }).defaultPrevented).toBe(true)
    expect(move).toHaveBeenLastCalledWith({ twice: false })
    press(header, { x: 300, y: 5, detail: 2 })
    expect(move).toHaveBeenLastCalledWith({ twice: true })
    expect(move).toHaveBeenCalledTimes(2)
  })

  it('leaves alone what is pressed for itself: its buttons, search, and words in the writing', async () => {
    await open()
    const header = library().querySelector('header')!
    for (const element of [within(header).getByRole('button', { name: 'New note' }), within(header).getByRole('textbox', { name: 'Search' }), within(header).getByRole('button', { name: 'Settings' }).querySelector('svg')!])
      expect(press(element, { x: 500, y: 20 }).defaultPrevented).toBe(false)
    expect(press(document.querySelector('main .nib-editor')!, { x: 500, y: 50 }).defaultPrevented).toBe(false)
    expect(move).not.toHaveBeenCalled()
  })

  it('leaves alone the rest of the page, the other button, and WebKit’s own presses at -1', async () => {
    await open()
    press(library(), { x: 500, y: 57 })
    press(library().querySelector('header')!, { x: 300, y: 5, button: 2 })
    press(document.documentElement, { x: -1, y: -1 })
    expect(move).not.toHaveBeenCalled()
  })

  // A title bar moved the window with a sheet up; pressed beside one, the page closes it, with what was being written on it.
  it('moves the window from beside a sheet without closing it, and lower down still closes it', async () => {
    await open()
    await act(async () => within(library()).getByRole('button', { name: 'Settings' }).click())
    const sheet = await screen.findByRole('dialog', { name: 'Settings' })
    const overlay = sheet.closest('.nib-overlay')!
    press(overlay, { x: 10, y: 10 })
    expect(move).toHaveBeenCalledTimes(1)
    await wait()
    expect(screen.queryByRole('dialog', { name: 'Settings' })).not.toBeNull()
    press(overlay, { x: 10, y: 300 })
    await expect.poll(() => screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
    expect(move).toHaveBeenCalledTimes(1)
  })

  // Its button is in the row, under the sheet: pressed again, it's the sheet that is pressed.
  it('still closes Features, which opens from the row, by its button again', async () => {
    setFeatures({ ...DEFAULT_FEATURES, todos: true, stamps: true })
    onTestFinished(() => setFeatures(DEFAULT_FEATURES))
    await open()
    const features = within(library()).getByRole('button', { name: /^Features/ })
    const { left, top } = features.getBoundingClientRect()
    await act(async () => features.click())
    const sheet = await screen.findByRole('dialog', { name: 'Your features' })
    const under = document.elementFromPoint(left + 16, top + 16)!
    expect(under).toBe(sheet.closest('.nib-overlay'))
    press(under, { x: left + 16, y: top + 16 })
    await expect.poll(() => screen.queryByRole('dialog', { name: 'Your features' })).toBeNull()
  })

  it('moves nothing in full screen', async () => {
    await open()
    await fullScreen(true)
    expect(press(library().querySelector('header')!, { x: 300, y: 5 }).defaultPrevented).toBe(false)
    expect(move).not.toHaveBeenCalled()
  })
})
