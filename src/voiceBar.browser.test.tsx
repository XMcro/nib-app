// The Playwright provider's types, for cdp()'s send (touch emulation below).
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import type { Recording, Transcribing } from './lib/voiceNotes'
import { App } from './App'

/**
 * A voice note's bars (components/RecordingBar) over the library. Found 12
 * December 2026, in 1.10.17: started from the library, the note recorded
 * with its bar under the library, out of sight and out of reach, no Stop to
 * be had. Only a real layout shows what lies over what.
 */

// The recorder is the app's: here, only what it has App draw.
const voice = vi.hoisted(() => ({ recording: null as Recording | null, transcribing: null as Transcribing | null, consenting: false }))
vi.mock('./lib/useVoiceNote', async (actual) => ({
  ...(await actual<typeof import('./lib/useVoiceNote')>()),
  useVoiceNote: () => ({
    available: true,
    ready: null,
    left: null,
    commands: [],
    settle: async () => {},
    putOff: () => {},
    agree: async () => {},
    decline: () => {},
    pause: async () => {},
    resume: async () => {},
    stop: async () => {},
    finishLeft: async () => {},
    later: () => {},
    ...voice,
  }),
}))

const library = () => document.querySelector<HTMLElement>('.nib-library')!
/** What a tap in the middle of `element` lands on. */
const under = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return document.elementFromPoint(left + width / 2, top + height / 2)
}
const bar = () => screen.getByRole('toolbar', { name: 'Recording a voice note' })

beforeEach(async () => {
  localStorage.clear()
  await db.items.clear()
  await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tides' }] }] })
  Object.assign(voice, { recording: { elapsed: 5, level: 0.4, paused: false }, transcribing: null, consenting: false })
})
afterEach(cleanup)

describe.each([
  ['a small phone', 320, 568, true],
  ['a phone', 390, 844, true],
  ['a phone on its side', 844, 390, true],
  ['an iPad upright', 820, 1180, true],
  ['a desktop', 1280, 800, false],
])('a voice note recorded with the library showing, on %s', (_, width, height, touch) => {
  beforeEach(async () => {
    await page.viewport(width, height)
    if (!touch) return
    // A finger's sizes: the bar's letters and buttons are larger for one.
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    onTestFinished(() => void cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false }))
  })

  it('has its bar over the library, Pause and Stop within reach', async () => {
    await act(async () => void render(<App />))
    expect(library().dataset.open).toBe('true')
    for (const name of ['Pause', 'Stop']) {
      const button = within(bar()).getByRole('button', { name })
      expect(under(button)).toBe(button)
    }
  })

  it('leaves the library’s New note within reach', async () => {
    await act(async () => void render(<App />))
    const add = within(library()).getByRole('button', { name: 'New note' })
    expect(add.contains(under(add))).toBe(true)
  })

  // A phone's round New rises with the foot, taller for a notice in it (Library's --nib-foot): the bar, kept where it
  // was, lay across it then.
  it('leaves New within reach and the foot clear with a notice in the foot, and with notes being selected', async () => {
    await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Shoals' }] }] })
    await act(async () => void render(<App />))
    const foot = library().querySelector('footer')!
    const add = within(library()).getByRole('button', { name: 'New note' })
    const clear = () => {
      expect(add.contains(under(add))).toBe(true)
      expect(bar().getBoundingClientRect().bottom).toBeLessThanOrEqual(Math.min(foot.getBoundingClientRect().top, touch && width < 640 ? add.getBoundingClientRect().top : Infinity))
    }
    await act(async () => within(library()).getByRole('button', { name: 'Move Tides to trash' }).click())
    await expect.poll(() => foot.textContent).toContain('Undo')
    clear()
    await act(async () => within(foot).getByRole('button', { name: 'Dismiss' }).click())
    await act(async () => within(library()).getByRole('button', { name: 'Select' }).click())
    expect(within(foot).getByRole('button', { name: 'Move…' })).toBeTruthy()
    clear()
  })

  // Over the foot it lay across what the foot says and offers there: a notice's Undo, and Pin, Move and the rest of
  // what's done with the notes selected, on an iPad upright.
  it('keeps clear of the library’s foot', async () => {
    await act(async () => void render(<App />))
    expect(bar().getBoundingClientRect().bottom).toBeLessThanOrEqual(library().querySelector('footer')!.getBoundingClientRect().top)
  })

  it('says it’s turned into text over the library too', async () => {
    Object.assign(voice, { recording: null, transcribing: { done: 0, of: 1, preparing: false } })
    await act(async () => void render(<App />))
    const said = screen.getByText('Turning it into text…')
    // It takes no taps, so a tap's place says nothing of it: with taps let in, what's drawn on top there.
    said.style.pointerEvents = 'auto'
    expect(under(said)).toBe(said)
    expect(said.getBoundingClientRect().bottom).toBeLessThanOrEqual(library().querySelector('footer')!.getBoundingClientRect().top)
  })

  it('stays under a sheet', async () => {
    voice.consenting = true
    await act(async () => void render(<App />))
    const sheet = screen.getByRole('dialog', { name: 'Before you record' })
    expect(bar().contains(under(bar()))).toBe(false)
    // The sheet itself or the tint around it, the bar under either.
    expect(sheet.contains(under(bar())) || sheet.parentElement!.contains(under(bar()))).toBe(true)
  })

  it('has its bar over an open note as before', async () => {
    await act(async () => void render(<App />))
    await act(async () => within(library()).getByRole('button', { name: 'New note' }).click())
    await expect.poll(() => library().dataset.open).toBe('false')
    const stop = within(bar()).getByRole('button', { name: 'Stop' })
    await expect.poll(() => under(stop)).toBe(stop)
  })
})
