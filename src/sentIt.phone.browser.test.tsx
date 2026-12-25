// The Playwright provider's types, for cdp()'s send (touch emulation below).
/// <reference types="@vitest/browser-playwright" />
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page } from 'vitest/browser'
import { act, cleanup, render, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'

/**
 * "Sent it?" over a note on a phone (Docs/scope-1.21.0.md, step 5): beside Commands and Settings, with the way back and
 * the folder's name across from it. Without Plus it says Plus too, and the room kept for it was "Sent it?"'s alone:
 * at 390 points the folder's name ran 26 points under it (the review of 19 December).
 */

const state = vi.hoisted(() => ({ active: false }))
vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: false, touchApp: true }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: state.active }, () => {}, true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))

const { App } = await import('./App')
const { DEFAULT_FEATURES, setFeatures } = await import('./lib/features')
const { makeFolder, removeFolder } = await import('./lib/folders')

const library = () => document.querySelector<HTMLElement>('.nib-library')!
const main = () => document.querySelector('main')!

afterEach(() => {
  cleanup()
  document.documentElement.style.removeProperty('font-size')
  localStorage.clear()
})

describe('“Sent it?” across from the way back, on a phone', () => {
  it.each([
    [320, 568, 16],
    [375, 667, 16],
    [390, 844, 16],
    [402, 874, 16],
    [320, 568, 32],
    [375, 667, 32],
    [390, 844, 32],
    [402, 874, 32],
  ])('leaves the way back and the folder room enough to stay clear of it, with Plus and without, at %ix%i, a root of %ipx', async (width, height, root) => {
    for (const active of [true, false]) {
      state.active = active
      localStorage.clear()
      localStorage.setItem('nib-device-asked', '1')
      localStorage.setItem('nib-writer-type-asked', 'true')
      localStorage.setItem('nib-daily-asked', 'true')
      localStorage.setItem('nib-firsts', JSON.stringify({ done: ['write'] }))
      setFeatures({ ...DEFAULT_FEATURES, submissions: true })
      await db.items.clear()
      makeFolder('Poems 2026', { folders: [], categories: [] })
      onTestFinished(() => removeFolder('Poems 2026'))
      const id = crypto.randomUUID()
      await items.createMany([{ kind: 'note', id, folder: 'Poems 2026', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The Lighthouse' }] }] } }])
      // iOS's largest text stood in for by a root of 32px, as for Commands (phone.browser.test).
      document.documentElement.style.fontSize = `${root}px`
      await page.viewport(width, height)
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      onTestFinished(() => void cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false }))
      await act(async () => void render(<App />))
      await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
      await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
      await expect.poll(() => library().dataset.open).toBe('false')
      document.getAnimations().forEach((animation) => animation.finish())
      const sent = await within(main()).findByRole('button', { name: /^Sent it\?/ })
      expect(sent.textContent).toBe(active ? 'Sent it?' : 'Sent it?Plus')
      const corner = main().querySelector<HTMLElement>('.absolute.top-3.left-3')!
      // As wide as it's let be: with more beside the way back than there is here.
      corner.style.width = '9999px'
      const plane = sent.getBoundingClientRect().left + parseFloat(getComputedStyle(sent).paddingLeft)
      expect(corner.getBoundingClientRect().right, `Plus ${active}`).toBeLessThanOrEqual(plane + 1)
      cleanup()
    }
  })
})
