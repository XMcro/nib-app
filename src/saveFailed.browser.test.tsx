import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { App } from './App'
import { db } from './db/db'
import * as items from './db/items'
import { SEALED_COPY } from './lib/clipboard'
import * as vault from './lib/vault'

// What each copy is asked to be: for this device alone, and only for a while, or not.
const copies = vi.hoisted(() => ({ privately: [] as unknown[] }))
vi.mock('./lib/clipboard', async (importOriginal) => {
  const real = await importOriginal<typeof import('./lib/clipboard')>()
  return {
    ...real,
    copyText: (...args: Parameters<typeof real.copyText>) => {
      copies.privately.push(args[2])
      return real.copyText(...args)
    },
  }
})

/**
 * A save the device refuses, with the words still on the screen (the audit of 2026-11-29): the warning over the
 * text offers them to copy, from the editor itself, since nothing stored has them.
 */

beforeEach(async () => {
  localStorage.clear()
  await db.items.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vault.closeVault()
  copies.privately = []
})

/** The device refuses every write from now on, as one out of room does. */
function refuseWrites() {
  const where = db.items.where.bind(db.items)
  vi.spyOn(db.items, 'where').mockImplementation(((index: string) => {
    if (index === 'id') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    return where(index)
  }) as typeof db.items.where)
}

it('copies what’s on screen, the words not yet saved among them, when a save has failed', async () => {
  const id = await items.create('note', {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The ferry left at dawn.' }, { type: 'footnote', attrs: { text: 'From the harbour log.' } }] }],
  })
  await act(async () => void render(<App />))
  const card = () => document.querySelector<HTMLElement>(`.nib-library [data-id="${id}"] > button`)
  await expect.poll(card).not.toBeNull()
  await userEvent.click(card()!)
  await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toContain('The ferry left at dawn.')
  // A device out of room: the write refused.
  const where = db.items.where.bind(db.items)
  vi.spyOn(db.items, 'where').mockImplementation(((index: string) => {
    if (index === 'id') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    return where(index)
  }) as typeof db.items.where)
  await userEvent.click(document.querySelector<HTMLElement>('.ProseMirror')!)
  await userEvent.keyboard(' Nobody waved.{Enter}Second line.')
  const main = within(screen.getByRole('main'))
  await expect.poll(() => main.queryByRole('alert')?.textContent, { timeout: 15_000 }).toBe('Can’t save to this device. Keep Nib open: it tries again as you type.')
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  await userEvent.click(main.getByRole('button', { name: 'Copy text' }))
  // As Markdown, so that nothing written is left behind: what was typed since the last save, each paragraph, and a
  // footnote's words, which aren't in the text as the editor reads it out.
  await expect.poll(() => writeText.mock.calls.length).toBe(1)
  const copied = writeText.mock.calls[0][0]
  for (const words of ['The ferry left at d', 'Nobody waved.', '\n\nSecond line.', 'From the harbour log.']) expect(copied).toContain(words)
  // And the caret is back in the text, to go on writing.
  await expect.poll(() => document.activeElement?.closest('.ProseMirror') ?? null).not.toBeNull()
  await expect.poll(() => main.queryByText('Copied.')).not.toBeNull()
})

// The audit of 2026-12-12 (S4): a locked note's words went to the ordinary clipboard, and on to the writer's other
// devices and the clipboard's history, as every other copy from a locked note doesn't.
it('copies a locked note’s words as its own copies go: for this device alone, for a while', async () => {
  await vault.openVault('harbour lights', [])
  const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The ferry left at dawn.' }] }] }
  const id = await items.create('note', body)
  await items.lock(id, body)
  await act(async () => void render(<App />))
  const card = () => document.querySelector<HTMLElement>(`.nib-library [data-id="${id}"] > button`)
  await expect.poll(card).not.toBeNull()
  await userEvent.click(card()!)
  await expect.poll(() => document.querySelector('.ProseMirror')?.textContent).toContain('The ferry left at dawn.')
  refuseWrites()
  await userEvent.click(document.querySelector<HTMLElement>('.ProseMirror')!)
  await userEvent.keyboard(' Nobody waved.')
  const main = within(screen.getByRole('main'))
  await expect.poll(() => main.queryByRole('alert')?.textContent, { timeout: 15_000 }).toBe('Can’t save to this device. Keep Nib open: it tries again as you type.')
  vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  await userEvent.click(main.getByRole('button', { name: 'Copy text' }))
  await expect.poll(() => main.queryByText('Copied.')).not.toBeNull()
  expect(copies.privately.at(-1)).toEqual(SEALED_COPY)
})
