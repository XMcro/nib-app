import { afterEach, beforeEach, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { App } from './App'
import { db } from './db/db'
import { putBack } from './lib/trying'

/**
 * A look of Nib Plus's tried on without it (lib/trying), in the whole app: put on from a lock in Settings → Look,
 * worn over the library with one line at the foot, put back at a tap, never stored, and said once at the next
 * launch (the owner's word, 16 December 2026).
 */

beforeEach(async () => {
  localStorage.clear()
  await db.items.clear()
})
afterEach(() => {
  cleanup()
  act(() => putBack())
  const root = document.documentElement
  for (const name of Object.keys(root.dataset)) delete root.dataset[name]
})

const LINE = { name: 'A Nib Plus look, tried on' }
const library = () => document.querySelector<HTMLElement>('.nib-library')!
const open = async () => {
  await act(async () => void render(<App />))
  await userEvent.click(within(library()).getByRole('button', { name: 'Settings' }))
  await userEvent.click(await screen.findByRole('button', { name: /^Look,/ }))
}
const paper = () => getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim()

it.each([
  ['an iPhone', 375, 812],
  ['a Mac', 1280, 800],
])('wears a Plus theme, style and wallpaper over the library on %s, with one line at the foot that is wholly in view, and puts them back at a tap', async (_, width, height) => {
  await page.viewport(width, height)
  await open()
  const before = paper()
  // The line's status is there before anything is tried, empty, taking no room: VoiceOver reads a status as its words change, not one that arrives with them.
  const said = within(screen.getByRole('dialog')).getByRole('status')
  expect(said.textContent).toBe('')
  expect(said.parentElement!.parentElement!.getBoundingClientRect().height).toBe(0)
  expect(screen.queryByRole('group', LINE)).toBeNull()
  await userEvent.click(screen.getByRole('radio', { name: /Green Olive/ }))
  await expect.poll(() => document.documentElement.dataset.theme).toBe('green-olive')
  expect(paper()).not.toBe(before)
  expect(said.isConnected).toBe(true)
  expect(said.textContent).toBe('Trying Green Olive')
  // In Look, the line is Look's own, inside the sheet and in view.
  const inLook = screen.getByRole('group', LINE)
  expect(inLook.closest('[role=dialog]')).not.toBeNull()
  expect(inLook.getBoundingClientRect().bottom).toBeLessThanOrEqual(height)
  await userEvent.click(screen.getByRole('tab', { name: 'Style' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Notebook, Nib Plus' }))
  await userEvent.click(screen.getByRole('tab', { name: 'Wallpaper' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Fern, Nib Plus' }))
  expect(document.documentElement.dataset.style).toBe('notebook')
  await userEvent.click(screen.getByRole('button', { name: 'Done' }))

  // Over the library: one line, within the window, its three parts on one row, the look still on.
  await expect.poll(() => screen.getAllByRole('group', LINE).length).toBe(1)
  const line = screen.getByRole('group', LINE)
  expect(line.closest('[role=dialog]')).toBeNull()
  expect(within(line).getByRole('status').textContent).toBe('Trying 3 looks')
  const box = line.getBoundingClientRect()
  expect(box.left).toBeGreaterThanOrEqual(0)
  expect(box.right).toBeLessThanOrEqual(width)
  expect(box.bottom).toBeLessThanOrEqual(height)
  const tops = [within(line).getByRole('status'), ...within(line).getAllByRole('button')].map((part) => Math.round(part.getBoundingClientRect().top + part.getBoundingClientRect().height / 2))
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1)
  expect(document.querySelector('.nib-wallpaper svg')).not.toBeNull()
  // Not over the round New on a phone, nor the library's foot.
  const pen = document.querySelector('.nib-new')?.getBoundingClientRect()
  if (pen && width < 640) expect(box.bottom).toBeLessThanOrEqual(pen.top)

  // Nothing of it is kept anywhere but what to say next time.
  expect(localStorage.getItem('nib-theme')).toBeNull()
  expect(JSON.parse(localStorage.getItem('nib-look') ?? '{"style":"plain","wallpaper":"none"}')).toMatchObject({ style: 'plain', wallpaper: 'none' })

  await userEvent.click(within(line).getByRole('button', { name: 'Put back' }))
  await expect.poll(() => document.documentElement.dataset.theme).toBeUndefined()
  expect(document.documentElement.dataset.style).toBeUndefined()
  expect(paper()).toBe(before)
  expect(screen.queryByRole('group', LINE)).toBeNull()
  expect(localStorage.getItem('nib-tried')).toBeNull()
  // Asked nothing.
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('has gone back at the next launch, and says so once, with the way to Nib Plus saying why', async () => {
  await page.viewport(1280, 800)
  await open()
  await userEvent.click(screen.getByRole('radio', { name: /Green Olive/ }))
  await expect.poll(() => document.documentElement.dataset.theme).toBe('green-olive')
  // Nib closed: the page gone, with what was held in it.
  cleanup()
  const left = localStorage.getItem('nib-tried')
  act(() => putBack())
  localStorage.setItem('nib-tried', left!)

  await act(async () => void render(<App />))
  await expect.poll(() => screen.queryByText('You tried Green Olive. Your own look is back.')).not.toBeNull()
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect(screen.queryByRole('group', LINE)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Nib Plus' }))
  expect(await screen.findByText('Green Olive is one of the Nib Plus themes.')).toBeTruthy()
  cleanup()

  await act(async () => void render(<App />))
  await new Promise((done) => setTimeout(done, 300))
  expect(screen.queryByText('You tried Green Olive. Your own look is back.')).toBeNull()
})
