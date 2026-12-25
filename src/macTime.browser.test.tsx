import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { DEFAULT_FEATURES, setFeature, setFeatures } from './lib/features'
import { localDay } from './lib/time'
import { addTodo, readTodos, replaceTodos, todosOf } from './lib/todoStore'

/**
 * A time on the Mac is an hour menu and a minute menu. The Mac app is iPad's
 * UIKit made for the Mac, where a time field's spinning wheel (UIPickerView)
 * isn't allowed: opened, it ended Nib (build 71's crash reports, 13 December
 * 2026). So no time field is drawn there at all: not in a to-do, not in
 * Goals' daily reminder, not in the reminder offered after the first stamp.
 */

vi.mock('./lib/platform', async (importOriginal) => {
  const real = await importOriginal<typeof import('./lib/platform')>()
  return { ...real, nativeApp: true, macApp: true, touchApp: false }
})

const { App } = await import('./App')
const { Goals } = await import('./components/Goals')
const { DailyReminderOffer } = await import('./components/DailyReminderOffer')
const noTimeField = () => expect(document.querySelector('input[type=time]')).toBeNull()
/** The one to-do's time, as kept. */
const kept = () => todosOf(readTodos())[0].time

async function openedAt(text: string) {
  await act(async () => void render(<App />))
  await userEvent.click(await within(document.querySelector<HTMLElement>('.nib-library')!).findByRole('button', { name: /^To-dos/ }))
  const dialog = within(screen.getByRole('dialog', { name: 'To-dos' }))
  await userEvent.click(dialog.getByRole('button', { name: new RegExp(text) }))
  return within(dialog.getByRole('group', { name: 'Time' }))
}

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true')
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true }))
  replaceTodos({})
  await db.items.clear()
  await page.viewport(1280, 800)
})
afterEach(() => {
  cleanup()
  replaceTodos({})
  setFeatures(DEFAULT_FEATURES)
  localStorage.clear()
})

describe('a time in the Mac app', () => {
  it('is set on a to-do by an hour and a minute menu, and the dash in the hour menu takes it off', async () => {
    setFeature('todos', true)
    addTodo('Book hall', { due: localDay(Date.now()) })
    const time = await openedAt('Book hall')
    noTimeField()
    expect(time.getByRole<HTMLSelectElement>('combobox', { name: 'Minute' }).disabled).toBe(true)
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Hour' }), '10')
    expect(kept()).toBe('10:00')
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Minute' }), '47')
    expect(kept()).toBe('10:47')
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Hour' }), '')
    expect(kept()).toBeUndefined()
    noTimeField()
  })

  it('opens a to-do set on another device at its own minute', async () => {
    setFeature('todos', true)
    addTodo('Call the printer', { due: localDay(Date.now()), time: '16:07' })
    const time = await openedAt('Call the printer')
    expect(time.getByRole<HTMLSelectElement>('combobox', { name: 'Hour' }).value).toBe('16')
    expect(time.getByRole<HTMLSelectElement>('combobox', { name: 'Minute' }).value).toBe('07')
  })

  it('is set for the daily reminder in Goals by the menus', async () => {
    const change = vi.fn(async () => {})
    await act(async () => void render(<Goals goal={0} onGoalChange={() => {}} daily={{ time: '20:00', change, invitations: false, changeInvitations: async () => {} }} stamps plus={false} onOpenBilling={() => {}} />))
    noTimeField()
    const time = within(screen.getByRole('group', { name: 'Daily reminder at' }))
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Hour' }), '07')
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Minute' }), '30')
    expect(change).toHaveBeenLastCalledWith('07:30')
  })

  it('is set in the reminder offered after the first stamp by the menus', async () => {
    const onSet = vi.fn(async () => {})
    await act(async () => void render(<DailyReminderOffer onSet={onSet} onDecline={() => {}} onClose={() => {}} />))
    noTimeField()
    // Past its first second, when a tap on it reaches nothing (components/SmallSheet).
    await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
    const time = within(screen.getByRole('group', { name: 'Remind me at' }))
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Hour' }), '21')
    await userEvent.selectOptions(time.getByRole('combobox', { name: 'Minute' }), '05')
    await userEvent.click(screen.getByRole('button', { name: 'Remind me' }))
    expect(onSet).toHaveBeenCalledWith('21:05')
  })
})
