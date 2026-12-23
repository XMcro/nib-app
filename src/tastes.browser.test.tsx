import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { useState } from 'react'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { ALOUD_TASTED, forgetTastes, tasted } from './lib/tastes'
import { localDay } from './lib/time'

/**
 * A taste of Nib Plus without it (lib/tastes), in the Mac app, where Plus is
 * sold: Read aloud reads one paragraph, once, and focus sounds open for their
 * minute. Each says it's Plus's, and only its own line offers Plus.
 */

vi.mock('./lib/platform', async (importOriginal) => {
  const real = await importOriginal<typeof import('./lib/platform')>()
  return { ...real, nativeApp: true, macApp: true, touchApp: false }
})

// In the app Read aloud speaks in the app's voice: here, the stand-in voice below (speech.test.helper).
vi.mock('@capacitor/core', async (original) => (await import('./speech.test.helper')).withAppVoice(await original()))

// Known, and without Nib Plus.
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [...useState({ active: false }), true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))

const { App } = await import('./App')
const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const commands = async () => {
  await act(async () => void window.dispatchEvent(Object.assign(new Event('nibmenu'), { id: 'palette' })))
  return within(screen.getByRole('dialog', { name: 'Commands' }))
}

/** The system's voice, as far as Read aloud uses it. */
class Utterance {
  rate = 1
  onend: (() => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  text: string
  constructor(text: string) {
    this.text = text
  }
}
const spoken: Utterance[] = []
const voice = { speak: vi.fn((utterance: Utterance) => void spoken.push(utterance)), cancel: vi.fn() }

beforeEach(async () => {
  // Noon, whatever hour the tests run at: across midnight a pack or the day's coins would come up over the test. Only the date; timers run as ever.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') })
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  localStorage.setItem('nib-book', JSON.stringify([[localDay(Date.now()), 1]])) // today's pack, opened already (rewards.browser.test)
  localStorage.setItem('nib-trades', JSON.stringify([{ id: `login:${localDay(Date.now())}`, day: localDay(Date.now()), sold: [], kind: 'login' }])) // today's coins, collected already (rewards.browser.test)
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away: a library already here is given them (firsts.browser.test)
  localStorage.setItem('nib-features', JSON.stringify({ readAloud: true, focusSounds: true }))
  await db.items.clear()
  forgetTastes()
  spoken.length = 0
  vi.clearAllMocks()
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', voice)
})
afterEach(() => void vi.useRealTimers())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open(...paragraphs: string[]) {
  await page.viewport(1024, 768)
  await items.create('page', { type: 'doc', content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) })
  await act(async () => void render(<App />))
  await userEvent.click(library().getByRole('tab', { name: 'Pages' }))
  await userEvent.click(await library().findByText(paragraphs[0]))
  await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toContain(paragraphs[0])
}
const said = () => spoken.map((utterance) => utterance.text)
const end = (index: number) => act(async () => void spoken[index].onend!())

describe('a taste of Read aloud without Nib Plus', () => {
  it('reads one paragraph from its row, marked as Plus’s, then says so and offers Plus; asked again, the row asks for Plus', async () => {
    await open('One goes on for a good while longer than a title would. Two goes on for a while as well.', 'Three goes.')
    const row = (await commands()).getByText('Read aloud').closest('button')!
    expect(row.textContent).toContain('Plus')
    await userEvent.click(row)
    expect(said()).toEqual(['One goes on for a good while longer than a title would.'])
    expect(screen.queryByText(ALOUD_TASTED)).toBeNull()
    await end(0)
    expect(said()).toHaveLength(2)
    await end(1)
    // The paragraph's end, not the page's.
    expect(said()).toEqual(['One goes on for a good while longer than a title would.', 'Two goes on for a while as well.'])
    expect(await screen.findByText(ALOUD_TASTED)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull() // only said: nothing in the way

    await userEvent.click(screen.getByRole('button', { name: 'Nib Plus' }))
    expect(await screen.findByText('Hearing your writing read aloud is part of Nib Plus.')).toBeTruthy()
    await userEvent.keyboard('{Escape}')

    await userEvent.click((await commands()).getByText('Read aloud'))
    expect(said()).toHaveLength(2)
    expect(await screen.findByText('Hearing your writing read aloud is part of Nib Plus.')).toBeTruthy()
  })

  it('reads on past a title and a short line to the paragraph after them: a title alone is no taste', async () => {
    await open('Re: proofs', 'A short line.', 'The kettle had boiled twice before she sat down at the table by the window. Outside it rained.', 'Four goes.')
    await userEvent.click((await commands()).getByText('Read aloud'))
    for (let index = 0; index < 4; index++) await end(index)
    expect(said()).toEqual(['Re: proofs', 'A short line.', 'The kettle had boiled twice before she sat down at the table by the window.', 'Outside it rained.'])
    expect(await screen.findByText(ALOUD_TASTED)).toBeTruthy()
  })

  it('says nothing after a page of one paragraph, read whole', async () => {
    await open('One goes. Two goes.')
    await userEvent.click((await commands()).getByText('Read aloud'))
    await end(0)
    await end(1)
    expect(said()).toEqual(['One goes.', 'Two goes.'])
    expect(screen.queryByText(ALOUD_TASTED)).toBeNull()
    expect((await commands()).getByText('Read aloud')).toBeTruthy()
  })

  it('with nothing to read, the taste is still to be had', async () => {
    await open('* * *')
    await userEvent.click((await commands()).getByText('Read aloud'))
    expect(voice.speak).not.toHaveBeenCalled()
    expect(screen.getByText('There’s nothing here to read.')).toBeTruthy()
    expect(tasted('aloud')).toBe(false)
    // Asked again, it's still the taste that answers, not the Plus sheet.
    await userEvent.click((await commands()).getByText('Read aloud'))
    expect(screen.queryByText('Hearing your writing read aloud is part of Nib Plus.')).toBeNull()
  })
})

describe('a taste of focus sounds without Nib Plus', () => {
  it('opens from its row, marked as Plus’s, and says what it is', async () => {
    await open('One goes.')
    const row = (await commands()).getByText('Focus sounds…').closest('button')!
    expect(row.textContent).toContain('Plus')
    await userEvent.click(row)
    const sheet = within(await screen.findByRole('dialog', { name: 'Focus sounds' }))
    expect(sheet.getByRole('status').textContent).toBe('Focus sounds are part of Nib Plus. Here is a minute of them, to hear what they’re like.')
    expect(sheet.getByRole('button', { name: 'Play' })).toBeTruthy()
  })
})
