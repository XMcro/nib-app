// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

const setCover = vi.fn((_options: Record<string, unknown>) => Promise.resolve())
vi.mock('./platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./platform')>()), nativeApp: true }))
vi.mock('./keyboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./keyboard')>()),
  nibWindow: { setTheme: () => Promise.resolve(), setCover },
}))

// jsdom has no matchMedia; the theme follows the system's through it.
window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia

describe('Lock Nib’s cover', () => {
  it('hears whether Inkwell is in its corner, whether there’s Plus, and the Motion chosen, as they change', async () => {
    localStorage.clear()
    const { useTheme } = await import('./useTheme')
    const { setBuddy } = await import('./buddy')
    const { setLook } = await import('./look')
    const { rerender } = renderHook((active: boolean) => useTheme({ active, known: true }), { initialProps: false })
    expect(setCover).toHaveBeenLastCalledWith(expect.objectContaining({ inkwell: false, plus: false, motion: 'full' }))

    act(() => setBuddy(true))
    expect(setCover).toHaveBeenLastCalledWith(expect.objectContaining({ inkwell: true, plus: false }))

    rerender(true)
    expect(setCover).toHaveBeenLastCalledWith(expect.objectContaining({ inkwell: true, plus: true }))

    act(() => setLook({ motion: 'none' }))
    expect(setCover).toHaveBeenLastCalledWith(expect.objectContaining({ motion: 'none' }))
  })

  it('isn’t told there’s no Plus while the App Store hasn’t said yet, so a launch keeps Inkwell blue from the last', async () => {
    localStorage.clear()
    setCover.mockClear()
    const { useTheme } = await import('./useTheme')
    const { setBuddy } = await import('./buddy')
    act(() => setBuddy(true))
    const { rerender } = renderHook((plus: { active: boolean; known: boolean }) => useTheme(plus), { initialProps: { active: false, known: false } })
    expect(setCover).toHaveBeenCalled()
    for (const [options] of setCover.mock.calls) expect(options.plus).toBeUndefined()

    rerender({ active: true, known: true })
    expect(setCover).toHaveBeenLastCalledWith(expect.objectContaining({ inkwell: true, plus: true }))
  })

  // The cover is kept for the next launch, when a theme only tried on (lib/trying) has gone back.
  it('isn’t told the colours of a theme only tried on, and hears the writer’s own again once it’s put back', async () => {
    localStorage.clear()
    const { useTheme, tryTheme } = await import('./useTheme')
    const { putBack } = await import('./trying')
    renderHook(() => useTheme({ active: false, known: true }))
    setCover.mockClear()
    act(() => tryTheme('green-olive', 'Green Olive'))
    expect(document.documentElement.dataset.theme).toBe('green-olive')
    expect(setCover).not.toHaveBeenCalled()
    act(() => putBack())
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(setCover).toHaveBeenCalled()
  })
})
