// The Playwright provider's types, for cdp()'s send (touch emulation below).
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import type { Pull } from './lib/ribbonCloth'
import { RIBBON_LABEL } from './lib/ribbon'
import { App } from './App'

/**
 * The ribbon on a new note (components/Ribbon) in the app, as the break test of 14 December found it there: over the
 * notices at the top right, watching the device's movement under the library, and kept through focus mode. Only a
 * real layout shows what lies over what.
 */

// The device's hold and movement (lib/deviceMotion): who's watching it.
const sensor = vi.hoisted(() => ({ watching: new Set<(pull: Pull) => void>() }))
vi.mock('./lib/deviceMotion', () => ({
  watchMotion: (listener: (pull: Pull) => void) => {
    sensor.watching.add(listener)
    return () => void sensor.watching.delete(listener)
  },
}))

const library = () => document.querySelector<HTMLElement>('.nib-library')!
/** What a tap in the middle of `element` lands on. */
const under = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return document.elementFromPoint(left + width / 2, top + height / 2)
}
const ribbon = () => screen.queryByRole('button', { name: RIBBON_LABEL })
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-ribbon', 'on')
  await db.items.clear()
  await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tides' }] }] })
})
afterEach(async () => {
  cleanup()
  sensor.watching.clear()
  await page.viewport(414, 896)
})

describe.each([
  ['a phone', 390, 844, true],
  ['an iPad upright', 820, 1180, true],
  ['a desktop', 1280, 800, false],
])('the ribbon on a new note, on %s', (_, width, height, touch) => {
  beforeEach(async () => {
    await page.viewport(width, height)
    if (!touch) return
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    onTestFinished(() => void cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false }))
  })

  // M1: its button lay over Dismiss on a phone and Undo on an iPad upright, and took their taps; and it was drawn over them.
  it('leaves a notice at the top right within reach, and drawn over it', async () => {
    await act(async () => void render(<App />))
    const trash = await within(library()).findByRole('button', { name: 'Move Tides to trash' })
    await act(async () => trash.click())
    await act(async () => within(library()).getByRole('button', { name: 'New note' }).click())
    await expect.poll(() => library().dataset.open).toBe('false')
    await expect.poll(ribbon).toBeTruthy()
    await wait(1500)
    const notice = screen.getByText('Moved to the trash.').closest('.nib-notice')!
    const svg = document.querySelector<SVGElement>('main svg.fixed')!
    // They do lie over each other here.
    const [a, b] = [notice.getBoundingClientRect(), ribbon()!.getBoundingClientRect()]
    const over = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    for (const name of ['Undo', 'Dismiss']) {
      const button = within(notice as HTMLElement).getByRole('button', { name })
      expect(under(button), name).toBe(button)
      // It takes no taps, so a tap's place says nothing of it: with taps let in, what's drawn on top there.
      svg.style.pointerEvents = 'auto'
      expect(under(button), name).toBe(button)
      svg.style.pointerEvents = ''
    }
    if (width < 1000) expect(over).toBe(true)
  })

  // M4: under the library it watched the device's movement all the same: at launch, over the empty draft, and left for the library.
  it('watches the device’s movement only while its note is on screen', async () => {
    await act(async () => void render(<App />))
    expect(library().dataset.open).toBe('true')
    await wait(800)
    expect(sensor.watching.size).toBe(0)
    await act(async () => within(library()).getByRole('button', { name: 'New note' }).click())
    await expect.poll(() => sensor.watching.size).toBe(1)
    await userEvent.click(screen.getByRole('button', { name: 'Notes' }))
    await expect.poll(() => library().dataset.open).toBe('true')
    await expect.poll(() => sensor.watching.size).toBe(0)
  })
})

describe('the ribbon on a new note', () => {
  // L3: App asks for it only as a note opens, out of focus mode; it stayed through focus mode begun after.
  it('goes up when focus mode begins', async () => {
    await page.viewport(1280, 800)
    await act(async () => void render(<App />))
    await act(async () => within(library()).getByRole('button', { name: 'New note' }).click())
    await expect.poll(ribbon).toBeTruthy()
    await wait(1200)
    await userEvent.keyboard('{Meta>}{Shift>}f{/Shift}{/Meta}')
    await expect.poll(() => document.querySelector('.nib-chrome')?.getAttribute('data-hidden')).toBe('true')
    await wait(1200)
    expect(ribbon()).toBeNull()
    expect(document.querySelector('main svg.fixed')).toBeNull()
  })
})
