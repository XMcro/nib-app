import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'

/**
 * Sharing the open note with a writing group without Nib Plus, from Commands (1.21.0; Docs/nib-copy-draft.md §50): one
 * piece, once. The row has no Plus mark while that one isn't shared yet, or is the note open; after that it's marked,
 * and asks for Plus. The sheet itself and the server are tested where they are (components/GroupsPanel.test, worker).
 */

const state = vi.hoisted(() => ({ active: false, known: true }))
vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: state.active, ...(state.active ? { jws: 'plus' } : {}) }, () => {}, state.known],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))

const { App } = await import('./App')
const { replaceGroups, keepFreeShare } = await import('./groups/store')

const asked: string[] = []
const GROUP = 'G'.repeat(22)
const MEMBER = 'a'.repeat(32)
const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const menu = (id: string) => act(async () => void window.dispatchEvent(Object.assign(new Event('nibmenu'), { id })))
const body = (title: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: title }] }] })
/** Commands' row for sharing with a group, Commands open. */
async function row() {
  await menu('palette')
  return within(screen.getByRole('dialog', { name: 'Commands' })).getByRole('option', { name: /^Share with a writing group…/ })
}
async function opened() {
  await act(async () => void render(<App />))
  fireEvent.click(await library().findByText('A note to work on'))
  await expect.poll(() => document.querySelector('main .ProseMirror')?.textContent).toContain('A note to work on')
}

beforeEach(async () => {
  state.active = false
  state.known = true
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away
  await db.items.clear()
  await db.items.add({ id: 'a', kind: 'note', body: body('A note to work on'), version: 1, createdAt: Date.now() - 172_800_000, updatedAt: Date.now() - 172_800_000 })
  await replaceGroups({ [GROUP]: { group: GROUP, key: 'a-key', member: MEMBER, seed: 'a-seed', name: 'Ben', title: 'Thursday writers', joined: 1, at: 1 } })
  await keepFreeShare(null)
  // Nothing here is to reach a server: the group is no real one, and nothing is shared.
  asked.length = 0
  vi.stubGlobal('fetch', async (url: unknown) => {
    asked.push(String(url))
    return new Response('{}', { status: 503 })
  })
})
afterEach(async () => {
  expect(asked.filter((url) => url.includes('/pieces/'))).toEqual([])
  vi.unstubAllGlobals()
  cleanup()
  await replaceGroups({})
  await keepFreeShare(null)
  localStorage.clear()
})

describe('Commands’ row for sharing with a writing group, without Nib Plus', () => {
  it('has no Plus mark before the free piece is shared, and opens the sheet, which says it’s the one', async () => {
    await opened()
    const share = await row()
    expect(share.textContent).not.toContain('Plus')
    await userEvent.click(share)
    const sheet = within(await screen.findByRole('dialog', { name: 'Share with a writing group' }))
    expect(sheet.getByText(/^Your one free share\. Its text goes, as it is now/)).toBeTruthy()
    expect(sheet.getByRole('button', { name: /^Thursday writers/ }).textContent).not.toContain('Plus')
  })

  it('has none while the note open is the one shared, and the sheet doesn’t call it the free share again', async () => {
    await keepFreeShare({ group: GROUP, member: MEMBER, document: 'a' })
    await opened()
    const share = await row()
    expect(share.textContent).not.toContain('Plus')
    await userEvent.click(share)
    const sheet = within(await screen.findByRole('dialog', { name: 'Share with a writing group' }))
    expect(sheet.queryByText(/Your one free share/)).toBeNull()
    expect(sheet.getByRole('button', { name: /^Thursday writers/ }).textContent).not.toContain('Plus')
  })

  it('is marked once another piece was the one, or that one was taken down, and asks for Plus in the words for it', async () => {
    await keepFreeShare({ group: GROUP, member: MEMBER, document: 'another' })
    await opened()
    expect((await row()).textContent).toContain('Plus')
    await userEvent.keyboard('{Escape}')
    await act(async () => void (await keepFreeShare({ group: GROUP, member: MEMBER, document: 'a', over: true })))
    const share = await row()
    expect(share.textContent).toContain('Plus')
    await userEvent.click(share)
    expect(await screen.findByText('You’ve shared your free piece. Sharing more with a writing group is part of Nib Plus.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Share with a writing group' })).toBeNull()
  })

  it('holds the sheet’s groups until the App Store has said whether there’s Plus', async () => {
    state.known = false
    await opened()
    await userEvent.click(await row())
    const sheet = within(await screen.findByRole('dialog', { name: 'Share with a writing group' }))
    expect(sheet.getByRole('button', { name: /^Thursday writers/ }).hasAttribute('disabled')).toBe(true)
    expect(sheet.queryByText(/Your one free share/)).toBeNull()
  })

  it('has no mark with Nib Plus, whatever was shared without it before', async () => {
    state.active = true
    await keepFreeShare({ group: GROUP, member: MEMBER, document: 'another', over: true })
    await opened()
    const share = await row()
    expect(share.textContent).not.toContain('Plus')
    await userEvent.click(share)
    const sheet = within(await screen.findByRole('dialog', { name: 'Share with a writing group' }))
    expect(sheet.getByRole('button', { name: /^Thursday writers/ }).textContent).not.toContain('Plus')
  })
})
