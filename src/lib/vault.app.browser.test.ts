import { afterEach, expect, it, vi } from 'vitest'
import Dexie from 'dexie'

/**
 * The key copies are boxed under (lib/vault `box`), in the app. Seen in the
 * audit of 25 November: kept only in the web view's IndexedDB, it went when
 * iOS cleared that storage, and every copy boxed under it could never be
 * opened again, with nothing said. The mirror brings the library back after
 * such a clearing; the key has to come back with it.
 */

const keychain = vi.hoisted(() => new Map<string, string>())
vi.mock('./keychain', () => ({
  keychain: {
    get: async ({ key }: { key: string }) => ({ value: keychain.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void keychain.set(key, value),
    remove: async ({ key }: { key: string }) => void keychain.delete(key),
  },
}))
const app = vi.hoisted(() => ({ native: true }))
vi.mock('./platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./platform')>()), get nativeApp() { return app.native } }))

const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'the losing edit' }] }] }

/** The app started afresh: a copy of the module of its own, as a new launch has, nothing kept in memory. */
let launches = 0
const launched = (): Promise<typeof import('./vault')> => import(/* @vite-ignore */ `./vault.ts?launch=${++launches}`)

/** The web view's storage, cleared as iOS can: the device database gone, and the app started afresh. */
async function clearedAndRelaunched() {
  await Dexie.delete('nib-device')
  return launched()
}

afterEach(async () => {
  keychain.clear()
  app.native = true
  await Dexie.delete('nib-device')
})

it('opens a copy boxed in the app after the web view’s storage is cleared', async () => {
  const { box } = await launched()
  const boxed = await box('copy', body)
  expect(boxed).not.toContain('losing')
  const { unbox } = await clearedAndRelaunched()
  expect(await unbox('copy', boxed)).toEqual(body)
  expect(await unbox('another', boxed)).toBeNull()
})

it('still opens a copy boxed before the key was kept in the Keychain', async () => {
  // As 1.10.16 and before boxed it: under the key in the web view's own database.
  app.native = false
  const { box } = await launched()
  const boxed = await box('copy', body)
  app.native = true
  const { unbox } = await launched()
  expect(await unbox('copy', boxed)).toEqual(body)
})
