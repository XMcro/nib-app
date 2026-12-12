// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Where Nib names its keyboard shortcuts, by what it runs in: the owner's
 * decision of 30 November, that on an iPad they work with a keyboard. The
 * flags are read once, as the module loads, so each case loads it afresh.
 */
async function platform({ native, userAgent, touches = 0, mac = false }: { native: boolean; userAgent: string; touches?: number; mac?: boolean }) {
  vi.resetModules()
  vi.doMock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native } }))
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: touches })
  ;(window as { nibPlatform?: string }).nibPlatform = mac ? 'mac' : undefined
  return import('./platform')
}

const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@capacitor/core')
})

describe('naming shortcuts', () => {
  it('does in the iPad app, whose web view calls itself a Mac with touch', async () => {
    const { deviceKind, showsShortcuts, touchApp } = await platform({ native: true, userAgent: IPAD, touches: 5 })
    expect([deviceKind(), touchApp, showsShortcuts]).toEqual(['ipad', true, true])
  })

  it('doesn’t in the iPhone app, even with a keyboard attached', async () => {
    const { deviceKind, showsShortcuts } = await platform({ native: true, userAgent: IPHONE, touches: 5 })
    expect([deviceKind(), showsShortcuts]).toEqual(['iphone', false])
  })

  it('does in the Mac app and in a browser, as before', async () => {
    expect((await platform({ native: true, userAgent: IPAD, mac: true })).showsShortcuts).toBe(true)
    expect((await platform({ native: false, userAgent: IPHONE, touches: 5 })).showsShortcuts).toBe(true)
  })
})

describe('the system’s version, for a bug report that adds it', () => {
  const read = async (os: unknown) => {
    ;(window as { nibOS?: unknown }).nibOS = os
    const { systemVersion } = await platform({ native: true, userAgent: IPHONE, touches: 5 })
    return systemVersion()
  }
  afterEach(() => delete (window as { nibOS?: unknown }).nibOS)

  it('is what the app set, without a last .0, in a form the server takes', async () => {
    const { VERSION } = await import('./reported')
    expect(await read('27.1.0')).toBe('27.1')
    expect(await read('27.1.2')).toBe('27.1.2')
    expect(await read('27.0.0')).toBe('27.0')
    for (const os of ['27.1.0', '27.1.2', '27.0.0', '18.10.0']) expect(VERSION.test((await read(os))!)).toBe(true)
  })

  it('is nothing where the app set none, or anything that isn’t a version', async () => {
    expect(await read(undefined)).toBeNull()
    expect(await read(27)).toBeNull()
    expect(await read('27.1 <b>')).toBeNull()
    expect(await read('iPhone16,2')).toBeNull()
    expect(await read('1.2.3.4')).toBeNull()
  })
})
