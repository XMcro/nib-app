// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

describe('the writing buddy', () => {
  it('is off, and not yet asked, till it’s answered; yes puts it in its corner, kept on this device', async () => {
    localStorage.clear()
    vi.resetModules()
    const buddy = await import('./buddy')
    const { result } = renderHook(() => buddy.useBuddy())
    expect(result.current).toBe(false)
    expect(buddy.buddyAsked()).toBe(false)
    act(() => buddy.setBuddy(true))
    expect(result.current).toBe(true)
    expect(buddy.buddyAsked()).toBe(true)
    expect(localStorage.getItem('nib-buddy')).toBe('on')

    // As Nib opens again.
    vi.resetModules()
    const reopened = await import('./buddy')
    expect(reopened.buddyAsked()).toBe(true)
    expect(renderHook(() => reopened.useBuddy()).result.current).toBe(true)
    act(() => reopened.setBuddy(false))
    expect(localStorage.getItem('nib-buddy')).toBe('off')
    expect(reopened.buddyAsked()).toBe(true)
  })
})

describe('the rest of Inkwell’s story', () => {
  it('tells the first chapter before any, then one a day, on a day written, till the last', async () => {
    const { nextChapter } = await import('./buddy')
    const today = '2026-11-25'
    expect(nextChapter({ chapter: 0, day: '' }, today, false, 8)).toBe(1)
    // The first, told when it's asked who it is, doesn't count as the day's.
    expect(nextChapter({ chapter: 1, day: '' }, today, true, 8)).toBe(2)
    expect(nextChapter({ chapter: 1, day: '' }, today, false, 8)).toBe('write')
    expect(nextChapter({ chapter: 2, day: today }, today, true, 8)).toBe('tomorrow')
    expect(nextChapter({ chapter: 2, day: '2026-11-24' }, today, true, 8)).toBe(3)
    expect(nextChapter({ chapter: 2, day: '2026-11-24' }, today, false, 8)).toBe('write')
    expect(nextChapter({ chapter: 8, day: '2026-11-20' }, today, true, 8)).toBe('end')
    expect(nextChapter({ chapter: 8, day: today }, today, true, 8)).toBe('end')
  })

  it('keeps how far it’s gone on this device, from the first chapter once its story’s been told', async () => {
    localStorage.clear()
    vi.resetModules()
    const buddy = await import('./buddy')
    expect(buddy.readChapter()).toEqual({ chapter: 0, day: '' })
    buddy.keepInkwell('2026-11-24')
    expect(buddy.readChapter()).toEqual({ chapter: 1, day: '' })
    buddy.keepChapter(3, '2026-11-25')
    expect(buddy.readChapter()).toEqual({ chapter: 3, day: '2026-11-25' })
    // What's kept damaged: as far as it went this session, or back to the first after it.
    localStorage.setItem('nib-inkwell-chapter', '{"chapter":"x"')
    expect(buddy.readChapter()).toEqual({ chapter: 3, day: '2026-11-25' })
    vi.resetModules()
    expect((await import('./buddy')).readChapter()).toEqual({ chapter: 1, day: '' })
  })
})

describe('Nell’s sentence, to finish', () => {
  it('keeps the note it was put in, and the day it was finished once', async () => {
    localStorage.clear()
    vi.resetModules()
    const buddy = await import('./buddy')
    expect(buddy.readFinishing()).toBeNull()
    buddy.keepFinishing({ id: 'nell', words: 28 })
    expect(buddy.readFinishing()).toEqual({ id: 'nell', words: 28 })
    localStorage.setItem('nib-inkwell-finishing', '{"id":3}')
    expect(buddy.readFinishing()).toBeNull()
    expect(buddy.keepDelivered('2026-11-25')).toBe(true)
    expect(buddy.keepDelivered('2026-11-26')).toBe(false)
    expect(localStorage.getItem('nib-inkwell-delivered')).toBe('2026-11-25')
    const { result } = renderHook(() => buddy.useDelivered())
    expect(result.current).toBe('2026-11-25')
  })
})
