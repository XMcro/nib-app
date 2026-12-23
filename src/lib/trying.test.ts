// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { resetLook, setLook, setLookPlus, tryLook, useChosenLook, useLook } from './look'
import { readTheme } from './theme'
import { AWAY_MS, putBack, readTried, tryOn, triedSaid, useTryingEnds, wentBack } from './trying'
import { tryTheme, useTheme } from './useTheme'

// jsdom has no matchMedia; the theme follows the system's through it.
window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia

const FREE = { active: false, known: true }
const PLUS = { active: true, known: true }
const shown = () => renderHook(() => useLook()).result.current
const chosen = () => renderHook(() => useChosenLook()).result.current
const stored = () => JSON.parse(localStorage.getItem('nib-look') ?? '{}') as Record<string, unknown>
const WHY = 'Fern is one of the Nib Plus wallpapers.'

beforeEach(() => {
  localStorage.clear()
  setLookPlus(FREE)
})

afterEach(() => {
  act(() => putBack())
  resetLook()
  setLookPlus({ active: false, known: false })
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('a look of Nib Plus’s tried on without it', () => {
  it('is drawn, and is not what was chosen nor anything stored with the look', () => {
    setLook({ size: 'large' })
    tryLook('style', 'notebook', 'Notebook', 'why')
    tryLook('wallpaper', 'fern', 'Fern', WHY)
    tryLook('accent', 'teal', 'Teal accent', 'why')
    tryLook('pagesFont', 'serif', 'Pages in Serif', 'why')
    expect(shown()).toMatchObject({ size: 'large', style: 'notebook', wallpaper: 'fern', accent: 'teal', pagesFont: 'serif' })
    expect(chosen()).toMatchObject({ size: 'large', style: 'plain', wallpaper: 'none', accent: 'theme', pagesFont: 'sans' })
    expect(stored()).toMatchObject({ style: 'plain', wallpaper: 'none', accent: 'theme', pagesFont: 'sans' })
  })

  it('is as it was once put back', () => {
    tryLook('style', 'notebook', 'Notebook', 'why')
    tryLook('paragraphs', 'spaced', 'Spaced paragraphs', 'why')
    putBack()
    expect(shown()).toMatchObject({ style: 'plain', paragraphs: 'lines' })
    expect(readTried().trials).toEqual([])
    expect(localStorage.getItem('nib-tried')).toBeNull()
  })

  it('is not drawn while the App Store hasn’t said whether there’s Plus', () => {
    setLookPlus({ active: false, known: false })
    tryLook('style', 'notebook', 'Notebook', 'why')
    expect(shown().style).toBe('plain')
  })

  it('gives way to a choice of one’s own for that part, and to nothing else', () => {
    tryLook('style', 'notebook', 'Notebook', 'why')
    tryLook('wallpaper', 'fern', 'Fern', WHY)
    setLook({ wallpaper: 'ridgeline' })
    expect(shown()).toMatchObject({ style: 'notebook', wallpaper: 'ridgeline' })
    setLook({ size: 'small' })
    expect(shown().style).toBe('notebook')
    expect(readTried().trials.map(({ name }) => name)).toEqual(['Notebook'])
  })

  it('has nothing tried of a part once what’s drawn anyway is tapped: Plain, the theme’s own accent, a style kept with coins', () => {
    tryLook('accent', 'teal', 'Teal accent', 'why')
    tryLook('accent', 'theme', '', 'why')
    expect(readTried().trials).toEqual([])
    setLookPlus(FREE, ['deco'])
    setLook({ style: 'deco' })
    tryLook('style', 'notebook', 'Notebook', 'why')
    tryLook('style', 'deco', 'Deco', 'why')
    expect(readTried().trials).toEqual([])
    expect(shown().style).toBe('deco')
  })

  it('tries one thing of a part at a time, the last tried named first', () => {
    tryLook('style', 'notebook', 'Notebook', 'why')
    tryLook('style', 'deco', 'Deco', 'why')
    expect(triedSaid(readTried())).toBe('Deco')
    tryLook('wallpaper', 'fern', 'Fern', WHY)
    expect(triedSaid(readTried())).toBe('2 looks')
    expect(readTried().trials[0]).toMatchObject({ name: 'Fern', reason: WHY })
  })

  it('goes with Reset to default', () => {
    tryLook('style', 'notebook', 'Notebook', 'why')
    resetLook()
    expect(readTried().trials).toEqual([])
  })
})

describe('a theme of Nib Plus’s tried on', () => {
  const themeOn = () => document.documentElement.dataset.theme

  it('is put on the page and never written as the theme chosen', () => {
    renderHook(() => useTheme(FREE))
    act(() => tryTheme('green-olive', 'Green Olive'))
    expect(themeOn()).toBe('green-olive')
    expect(readTheme()).toBe('system')
    expect(readTried().trials[0]).toMatchObject({ part: 'theme', name: 'Green Olive', reason: 'Green Olive is one of the Nib Plus themes.' })
    act(() => putBack())
    expect(themeOn()).toBeUndefined()
  })

  it('gives way to a theme chosen', () => {
    const { result } = renderHook(() => useTheme(FREE))
    act(() => tryTheme('green-olive', 'Green Olive'))
    act(() => result.current.changeTheme('dark'))
    expect(readTried().trials).toEqual([])
    expect(themeOn()).toBeUndefined()
    expect(readTheme()).toBe('dark')
  })

  it('is kept, with every part tried, once there is Nib Plus: chosen and stored as if picked', () => {
    const { rerender } = renderHook((plus: { active: boolean; known: boolean }) => useTheme(plus), { initialProps: FREE })
    act(() => tryTheme('green-olive', 'Green Olive'))
    act(() => tryLook('style', 'notebook', 'Notebook', 'why'))
    rerender(PLUS)
    expect(readTried().trials).toEqual([])
    expect(readTheme()).toBe('green-olive')
    expect(themeOn()).toBe('green-olive')
    expect(chosen().style).toBe('notebook')
    expect(stored().style).toBe('notebook')
  })
})

describe('a look tried on, going back by itself', () => {
  const ends = (plus = FREE) => {
    const setNotice = vi.fn()
    const askPlus = vi.fn()
    renderHook(() => useTryingEnds(plus, setNotice, askPlus))
    return { setNotice, askPlus }
  }
  /** As the last launch left it: the look itself was never stored, only what to say. */
  const leave = () => {
    tryOn({ part: 'wallpaper', name: 'Fern', reason: WHY }, { wallpaper: 'fern' })
    const left = localStorage.getItem('nib-tried')!
    putBack()
    localStorage.setItem('nib-tried', left)
  }

  it('is said once at the next launch, with the way to Nib Plus saying why', () => {
    leave()
    const { setNotice, askPlus } = ends()
    expect(setNotice).toHaveBeenCalledTimes(1)
    const notice = setNotice.mock.calls[0][0] as { text: string; plain: boolean; action: { label: string; run: () => void } }
    expect(notice).toMatchObject({ text: wentBack('Fern'), plain: true, action: { label: 'Nib Plus' } })
    expect(notice.text).toBe('You tried Fern. Your own look is back.')
    notice.action.run()
    expect(askPlus).toHaveBeenCalledWith(WHY)
    expect(localStorage.getItem('nib-tried')).toBeNull()
    expect(ends().setNotice).not.toHaveBeenCalled()
  })

  it('says nothing with Nib Plus, nor before the App Store has said', () => {
    leave()
    expect(ends({ active: false, known: false }).setNotice).not.toHaveBeenCalled()
    expect(localStorage.getItem('nib-tried')).not.toBeNull()
    expect(ends(PLUS).setNotice).not.toHaveBeenCalled()
    expect(localStorage.getItem('nib-tried')).toBeNull()
  })

  it('says nothing of a look tried on in this launch, before the App Store had said: it is still on (the review of 16 December)', () => {
    tryOn({ part: 'wallpaper', name: 'Fern', reason: WHY }, { wallpaper: 'fern' })
    expect(ends().setNotice).not.toHaveBeenCalled()
    // And what the next launch is to say of it is still kept.
    expect(localStorage.getItem('nib-tried')).toContain('Fern')
    putBack()
  })

  it('says nothing of what isn’t its own in storage', () => {
    localStorage.setItem('nib-tried', '{"said":7}')
    expect(ends().setNotice).not.toHaveBeenCalled()
    localStorage.setItem('nib-tried', 'not json')
    expect(ends().setNotice).not.toHaveBeenCalled()
  })

  const away = (ms: number) => {
    const state = vi.spyOn(document, 'visibilityState', 'get')
    state.mockReturnValue('hidden')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    vi.advanceTimersByTime(ms)
    state.mockReturnValue('visible')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
  }

  it('is put back on coming back to Nib after half an hour away, and said; sooner, it stays on', () => {
    vi.useFakeTimers()
    const { setNotice } = ends()
    tryLook('wallpaper', 'fern', 'Fern', WHY)
    away(AWAY_MS - 1000)
    expect(shown().wallpaper).toBe('fern')
    expect(setNotice).not.toHaveBeenCalled()
    away(AWAY_MS)
    expect(shown().wallpaper).toBe('none')
    expect(setNotice).toHaveBeenCalledWith(expect.objectContaining({ text: 'You tried Fern. Your own look is back.' }))
    away(AWAY_MS)
    expect(setNotice).toHaveBeenCalledTimes(1)
  })
})
