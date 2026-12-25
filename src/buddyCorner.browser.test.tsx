// The Playwright provider's types, for cdp()'s send (Reduce Motion, below).
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, expect, it, onTestFinished } from 'vitest'
import { cdp, page } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'
import { App } from './App'

/**
 * Inkwell's corner on a phone (components/Buddy), in the app itself: the
 * library's round New and foot, and the writing's margin, are only there. It
 * was 6 from the edge in both, out of line with all of it (the owner, 21 December).
 */

const library = () => document.querySelector<HTMLElement>('.nib-library')!
const corner = () => screen.getByRole('button', { name: 'Inkwell' })
const face = () => corner().querySelector('svg')!.getBoundingClientRect()
const middle = (element: Element) => {
  const { top, height } = element.getBoundingClientRect()
  return Math.round(top + height / 2)
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-buddy', 'on')
  await db.items.clear()
  for (const text of ['Tides', 'Shoals']) await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
  await page.viewport(390, 844)
})
afterEach(cleanup)

it('is as far in as the library’s round New is on its side, and level with it, with a taller foot too', async () => {
  await act(async () => void render(<App />))
  // There once the notes are read, a moment after the library is.
  const select = await within(library()).findByRole('button', { name: 'Select' })
  const add = within(library()).getByRole('button', { name: 'New note' })
  expect(corner().getBoundingClientRect().left).toBe(390 - add.getBoundingClientRect().right)
  expect(middle(corner())).toBe(middle(add))
  const before = middle(add)
  await act(async () => select.click())
  await expect.poll(() => middle(add)).toBeLessThan(before)
  // In step with it, not after it.
  expect(middle(corner())).toBe(middle(add))
})

it('is smaller over the writing, in its margin, clear of the edge and the words', async () => {
  await act(async () => void render(<App />))
  await act(async () => within(library()).getByRole('button', { name: 'New note' }).click())
  await expect.poll(() => library().dataset.open).toBe('false')
  const words = document.querySelector('.ProseMirror')!.getBoundingClientRect().left
  await expect.poll(() => face().right).toBeLessThan(words - 3)
  expect(face().left).toBeGreaterThan(9)
})

it('glides from one to the other, but not with Reduce Motion', async () => {
  await act(async () => void render(<App />))
  const moves = () => [corner(), corner().querySelector('svg')!].map((one) => getComputedStyle(one).transitionProperty)
  expect(moves()).toEqual(['opacity, left, padding', 'height'])
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  onTestFinished(() => void cdp().send('Emulation.setEmulatedMedia', { features: [] }))
  expect(moves()).toEqual(['opacity', 'none'])
})
