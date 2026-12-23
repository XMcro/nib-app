// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

describe('the features a writer picks', () => {
  it('has manuscripts and screenplays on, and to-dos and stamps off, till changed, and keeps a change on this device', async () => {
    localStorage.clear()
    vi.resetModules()
    const features = await import('./features')
    const { result } = renderHook(() => features.useFeatures())
    expect(result.current).toMatchObject({ manuscripts: true, screenplays: true, todos: false, stamps: false })

    act(() => features.setFeature('screenplays', false))
    expect(result.current).toMatchObject({ manuscripts: true, screenplays: false, todos: false, stamps: false })
    act(() => features.setFeature('todos', true))
    expect(result.current).toMatchObject({ manuscripts: true, screenplays: false, todos: true, stamps: false })

    // As Nib opens again.
    vi.resetModules()
    const reopened = await import('./features')
    expect(renderHook(() => reopened.useFeatures()).result.current).toMatchObject({ manuscripts: true, screenplays: false, todos: true, stamps: false })
  })

  it('reads anything damaged or unknown as its default', async () => {
    const { parseFeatures } = await import('./features')
    expect(parseFeatures(null)).toMatchObject({ manuscripts: true, screenplays: true, todos: false, stamps: false })
    expect(parseFeatures('on')).toMatchObject({ manuscripts: true, screenplays: true, todos: false, stamps: false })
    expect(parseFeatures({ manuscripts: 'no', screenplays: false, todos: 1, other: true })).toMatchObject({ manuscripts: true, screenplays: false, todos: false, stamps: false })
  })

  it('has stamps off for a writer whose choices were kept before stamps were one of them', async () => {
    localStorage.clear()
    localStorage.setItem('nib-features', JSON.stringify({ manuscripts: true, screenplays: true, todos: true }))
    vi.resetModules()
    const features = await import('./features')
    const { result } = renderHook(() => features.useFeatures())
    expect(result.current.stamps).toBe(false)
    act(() => features.setFeature('stamps', true))
    expect(result.current).toMatchObject({ manuscripts: true, screenplays: true, todos: true, stamps: true })
  })

  it('has everything Nib did before on for a writer from before, but to-dos and stamps; and nothing unknown kept', async () => {
    const { parseFeatures, FEATURES, DEFAULT_FEATURES } = await import('./features')
    expect(FEATURES.filter((feature) => !DEFAULT_FEATURES[feature])).toEqual(['todos', 'stamps'])
    expect(Object.keys(parseFeatures({ other: true, blog: false })).sort()).toEqual([...FEATURES].sort())
    expect(parseFeatures({ blog: false }).blog).toBe(false)
  })

  // The owner's table of 12 December: what each kind of writer starts with.
  it('starts each kind of writer with what was approved for it, stamps in none', async () => {
    const { FEATURES, TYPE_FEATURES, WRITER_TYPES } = await import('./features')
    const on = (type: (typeof WRITER_TYPES)[number]) => FEATURES.filter((feature) => TYPE_FEATURES[type][feature])
    expect(on('notes')).toEqual(['todos', 'voiceNotes', 'templates', 'reminders', 'shareDraft'])
    expect(on('books')).toEqual(['manuscripts', 'templates', 'tabs', 'readAloud', 'styleCheck', 'notesToSelf', 'focusSounds', 'sprints', 'dailyGoal', 'shareDraft', 'groups', 'submissions'])
    expect(on('screenplays')).toEqual(['screenplays', 'templates', 'tabs', 'readAloud', 'notesToSelf', 'focusSounds', 'sprints', 'dailyGoal', 'shareDraft', 'groups', 'submissions'])
    expect(on('everything')).toEqual(FEATURES.filter((feature) => feature !== 'stamps'))
  })

  it('names the kind of writer a set of switches is the start of, and none once one is changed', async () => {
    localStorage.clear()
    vi.resetModules()
    const features = await import('./features')
    const { result } = renderHook(() => features.useFeatures())
    // A writer from before these: their own mix.
    expect(features.typeOf(result.current)).toBeNull()
    act(() => features.setFeatures(features.TYPE_FEATURES.books))
    expect(features.typeOf(result.current)).toBe('books')
    act(() => features.setFeature('todos', true))
    expect(features.typeOf(result.current)).toBeNull()
    act(() => features.setFeature('todos', false))
    expect(features.typeOf(result.current)).toBe('books')
    // Kept, as Nib opens again.
    vi.resetModules()
    const reopened = await import('./features')
    expect(reopened.typeOf(renderHook(() => reopened.useFeatures()).result.current)).toBe('books')
  })

  // 1.10.18's Note-taker had tabs on: a writer who picked it then is still a Note-taker, their switches as they were.
  it('still names a Note-taker from 1.10.18, whose start had tabs, and changes none of their switches', async () => {
    const { TYPE_FEATURES } = await import('./features')
    const then = { ...TYPE_FEATURES.notes, tabs: true, stamps: true }
    localStorage.clear()
    localStorage.setItem('nib-features', JSON.stringify(then))
    vi.resetModules()
    const features = await import('./features')
    const { result } = renderHook(() => features.useFeatures())
    expect(features.typeOf(result.current)).toBe('notes')
    expect(result.current).toEqual(then)
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toEqual(then)
    // Tabs turned off since: today's Note-taker. On again: as they had it.
    act(() => features.setFeature('tabs', false))
    expect(features.typeOf(result.current)).toBe('notes')
    act(() => features.setFeature('tabs', true))
    expect(features.typeOf(result.current)).toBe('notes')
    // Any other switch changed: their own mix.
    act(() => features.setFeature('todos', false))
    expect(features.typeOf(result.current)).toBeNull()
  })

  it('calls a Note-taker since 1.10.19 who turns tabs on their own mix, as with any switch', async () => {
    localStorage.clear()
    vi.resetModules()
    const features = await import('./features')
    const { result } = renderHook(() => features.useFeatures())
    act(() => features.setFeatures(features.TYPE_FEATURES.notes))
    expect(features.typeOf(result.current)).toBe('notes')
    act(() => features.setFeature('tabs', true))
    expect(features.typeOf(result.current)).toBeNull()
    // Opened again later, still: what's decided is decided as Nib first opens this version.
    vi.resetModules()
    const reopened = await import('./features')
    expect(reopened.typeOf(renderHook(() => reopened.useFeatures()).result.current)).toBeNull()
  })

  it('gives the same answer each time while nothing changes, as React asks of a store', async () => {
    localStorage.clear()
    vi.resetModules()
    const features = await import('./features')
    const { result, rerender } = renderHook(() => features.useFeatures())
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
  })

  // Found by an independent attempt to break it, 12 December: storage full, still readable.
  it('keeps a change for the session when it can’t be stored', async () => {
    localStorage.clear()
    vi.resetModules()
    const features = await import('./features')
    const { result } = renderHook(() => features.useFeatures())
    const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError')
    })
    try {
      act(() => features.setFeature('todos', true))
      expect(result.current.todos).toBe(true)
    } finally {
      refuse.mockRestore()
    }
  })
})
