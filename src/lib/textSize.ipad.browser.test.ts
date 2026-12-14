import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { act, renderHook } from '@testing-library/react'

/**
 * iOS's Larger Text on an iPad, whose web view, a desktop one, ignores the text size adjustment an iPhone's follows it
 * by (textSize.browser.test): the whole page is drawn larger instead, by the scale its viewport asks for. Seen on the
 * iPad Air 11 simulator, 12 December: at 1.35 the page is laid out 606 points across and fills the same 820.
 */

const AS_BUILT = 'width=device-width, initial-scale=1.0, viewport-fit=cover'
const ROOT = '-webkit-text-size-adjust'

vi.mock('./platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./platform')>()), touchApp: true, deviceKind: () => 'ipad' }))
const { followLargerText, pageScale } = await import('./textSize')
const { startKeyboard, useKeyboard } = await import('./keyboard')

let meta: HTMLMetaElement
const asked = () => meta.content

function start(bodySize: string) {
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => (element instanceof HTMLElement && element.hidden ? ({ fontSize: bodySize } as CSSStyleDeclaration) : real(element, pseudo)))
  followLargerText()
}

beforeEach(async () => {
  await page.viewport(820, 1180)
  document.querySelector('meta[name="viewport"]')?.remove()
  meta = document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'viewport', content: AS_BUILT }))
})
afterEach(() => {
  vi.restoreAllMocks()
  meta.remove()
})

describe('Larger Text on an iPad', () => {
  it('leaves the page as built at the default size, and below it', () => {
    start('17px')
    expect(asked()).toBe(AS_BUILT)
    start('14px')
    expect(asked()).toBe(AS_BUILT)
  })

  it('draws the whole page larger by as much as iOS has moved, and holds it there', () => {
    start('23px')
    expect(asked()).toBe('initial-scale=1.35, minimum-scale=1.35, maximum-scale=1.35, viewport-fit=cover')
  })

  it('stops at twice the default, as on an iPhone', () => {
    start('53px')
    expect(asked()).toBe('initial-scale=2, minimum-scale=2, maximum-scale=2, viewport-fit=cover')
  })

  it('never leaves the page narrower than the narrowest iPhone’s 320 points: a narrow window grows less, or not at all', async () => {
    await page.viewport(400, 900)
    start('53px')
    expect(asked()).toBe('initial-scale=1.25, minimum-scale=1.25, maximum-scale=1.25, viewport-fit=cover')
    await page.viewport(320, 900)
    window.dispatchEvent(new Event('resize'))
    expect(asked()).toBe(AS_BUILT)
  })

  it('is back as built when iOS is, read each time Nib comes back', () => {
    start('23px')
    vi.mocked(window.getComputedStyle).mockRestore()
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => (element instanceof HTMLElement && element.hidden ? ({ fontSize: '17px' } as CSSStyleDeclaration) : real(element, pseudo)))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(asked()).toBe(AS_BUILT)
  })

  // Found by the check of this: the launch screen's nib, 55 points across as the system's picture of it is, grew with
  // the page while it was still up. It's sized by the scale, which the page says.
  it('says the scale it’s drawn at, for the loading screen’s nib to stay the launch screen’s size', () => {
    start('23px')
    expect(document.documentElement.style.getPropertyValue('--nib-page-scale')).toBe('1.35')
    expect(pageScale()).toBe(1.35)
    vi.mocked(window.getComputedStyle).mockRestore()
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => (element instanceof HTMLElement && element.hidden ? ({ fontSize: '17px' } as CSSStyleDeclaration) : real(element, pseudo)))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(document.documentElement.style.getPropertyValue('--nib-page-scale')).toBe('')
    expect(pageScale()).toBe(1)
  })

  // And the keyboard's height, told in the window's points, was turned into the page's by the scale at the time it
  // moved: a scale changed under a keyboard that stayed left the bar in the wrong place. The page does the sum itself.
  it('has the keyboard measured in the page’s own measure, again when the scale changes under it', async () => {
    const stop = startKeyboard()
    const { result } = renderHook(() => useKeyboard())
    start('23px')
    // As an iPad lays the page out at 1.35: 607 by 874 of its own measure in the same 820 by 1180 points.
    await page.viewport(607, 874)
    act(() => void window.dispatchEvent(Object.assign(new Event('nibkeyboard'), { height: 337, window: 1180 })))
    expect(result.current.over).toBe(250)
    // Larger Text back at the default with the keyboard still up.
    await page.viewport(820, 1180)
    vi.mocked(window.getComputedStyle).mockRestore()
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => (element instanceof HTMLElement && element.hidden ? ({ fontSize: '17px' } as CSSStyleDeclaration) : real(element, pseudo)))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await vi.waitFor(() => expect(result.current.over).toBe(337))
    stop()
  })

  it('sets no text size adjustment, which an iPad would ignore, or double by if it ever didn’t', () => {
    start('23px')
    expect(document.documentElement.style.getPropertyValue(ROOT)).toBe('')
  })
})
