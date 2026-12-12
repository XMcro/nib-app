import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import './index.css'
import html from '../index.html?raw'
import { App } from './App'
import { db } from './db/db'
import * as items from './db/items'

/**
 * The loading screen (index.html's #nib-opening, lib/opening): faded once
 * App has its lists and its line of ink is drawn, then taken away.
 */

const cover = (line?: string) => {
  const element = document.createElement('div')
  element.id = 'nib-opening'
  if (line) element.innerHTML = `<svg class="nib-line"><path d="${line}" /></svg>`
  document.body.append(element)
  return element
}

beforeEach(async () => {
  localStorage.clear()
  await db.items.clear()
  await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Already here' }] }] })
})
afterEach(() => {
  cleanup()
  document.getElementById('nib-opening')?.remove()
})

it('fades once the lists are in, then goes', async () => {
  const opening = cover()
  await act(async () => void render(<App />))
  await expect.poll(() => opening.classList.contains('opened')).toBe(true)
  expect(document.querySelector('.nib-library')?.textContent).toContain('Already here')
  await expect.poll(() => document.getElementById('nib-opening')).toBeNull()
})

it('doesn’t wait for a line of ink already drawn', async () => {
  const opening = cover('M4 13H128')
  opening.classList.add('drawing')
  await opening.querySelector('path')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, fill: 'forwards' }).finished
  await act(async () => void render(<App />))
  await expect.poll(() => opening.dataset.ending).toBe('')
  expect(opening.classList.contains('opened')).toBe(true)
})

it('waits for its line of ink, but not past the moment it should have been drawn', async () => {
  const opening = cover('M4 13H128')
  const drawing = opening.querySelector('path')!.animate([{ opacity: 0 }, { opacity: 1 }], 5000)
  // The wait is counted out by hand, however long App takes to get its lists.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => void vi.useRealTimers())
  await act(async () => void render(<App />))
  await expect
    .poll(async () => {
      await act(async () => void vi.advanceTimersByTime(1))
      return opening.dataset.ending
    })
    .toBe('')
  expect(opening.classList.contains('opened')).toBe(false)
  await act(async () => void vi.advanceTimersByTime(1000))
  expect(opening.classList.contains('opened')).toBe(true)
  expect(drawing.playState).toBe('running')
})

// The audit of 2026-11-29: a dark theme on a light system showed the light cover for 400 ms before it.
it('is as dark as the theme index.html’s first script chose, in the browser; in the app, as the launch screen is', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.textContent = html.match(/<style>([\s\S]*?)<\/style>/)![1]
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((found) => found[1]).find((one) => one.includes("getElementById('nib-opening')"))!
  // Before Nib's own scripts, which bring Capacitor's web stand-in: in the app its bridge is there already.
  const app = window as { Capacitor?: object }
  const capacitor = app.Capacitor
  delete app.Capacitor
  onTestFinished(() => {
    style.remove()
    document.documentElement.classList.remove('dark')
    app.Capacitor = capacitor
  })
  const shown = () => {
    document.getElementById('nib-opening')?.remove()
    const opening = cover()
    opening.innerHTML = '<svg class="nib-mark"></svg>'
    new Function(script)()
    return [getComputedStyle(opening).backgroundColor, getComputedStyle(opening.querySelector('.nib-mark')!).fill]
  }
  // As the first script leaves it for a dark theme, on a system that's light.
  expect(matchMedia('(prefers-color-scheme: dark)').matches).toBe(false)
  document.documentElement.classList.add('dark')
  expect(shown()).toEqual(['rgb(14, 15, 17)', 'rgb(230, 230, 230)'])
  document.documentElement.classList.remove('dark')
  expect(shown()).toEqual(['rgb(250, 250, 248)', 'rgb(26, 26, 26)'])
  // In the app the launch screen, which is the system's, comes first: the cover is as that is.
  app.Capacitor = {}
  document.documentElement.classList.add('dark')
  expect(shown()).toEqual(['rgb(250, 250, 248)', 'rgb(26, 26, 26)'])
})
