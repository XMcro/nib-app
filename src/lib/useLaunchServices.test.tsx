// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'

/** The link a widget that's with Plus opens (nib://plus), at a launch: it comes before the App Store has said whether Plus is on. */

vi.mock('./platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./platform')>()), nativeApp: true, touchApp: false }))
const links = vi.hoisted(() => [] as ((event: { url: string }) => void)[])
vi.mock('./inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./inbox')>()),
  drainInbox: async () => {},
  inbox: { targets: async () => {}, plus: async () => {}, addListener: async (_: string, listener: (event: { url: string }) => void) => (links.push(listener), { remove: async () => {} }) },
}))
vi.mock('../db/items', () => ({ boxCopiesOnce: async () => {}, get: async () => undefined }))

const { useLaunchServices } = await import('./useLaunchServices')
const { WIDGETS_PLUS } = await import('./widgets')

type Services = Parameters<typeof useLaunchServices>[0]
afterEach(() => {
  cleanup()
  links.length = 0
})

function launched() {
  const askPlus = vi.fn()
  const services = (known: boolean, plus: boolean) => ({ session: {}, libraryRead: false, documents: [], plus, plusKnown: known, askPlus }) as unknown as Services
  const { rerender } = renderHook((props: Services) => useLaunchServices(props), { initialProps: services(false, false) })
  return { askPlus, known: (plus: boolean) => rerender(services(true, plus)) }
}

describe('a widget’s link to the Plus screen, at a launch', () => {
  it('waits for Plus to be known, then asks once, if it’s off', async () => {
    const { askPlus, known } = launched()
    await act(async () => links.at(-1)!({ url: 'nib://plus' }))
    expect(askPlus).not.toHaveBeenCalled()
    await act(async () => known(false))
    expect(askPlus.mock.calls).toEqual([[WIDGETS_PLUS]])
  })

  it('asks nothing of someone with Plus', async () => {
    const { askPlus, known } = launched()
    await act(async () => links.at(-1)!({ url: 'nib://plus' }))
    await act(async () => known(true))
    expect(askPlus).not.toHaveBeenCalled()
  })
})
