// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { db } from '../db/db'
import { sha256 } from '../../worker/http'
import type { Claims } from '../../worker/jws'
import { handleSync, type Deps } from '../../worker/sync'
import { Library, libraryRequests, type Region } from '../../worker/library'
import { Subscriber, subscriberRequests } from '../../worker/subscriber'
import { memoryFiles, sqlite } from '../../worker/testing'
import { httpApi } from './api'
import { deriveKeys, newCode, recordKey, seal, type SyncKeys } from './crypto'

/**
 * Joining a library with its code, in the app, on a device with no subscription of its own (the audit of
 * 2026-12-12, U15): against the sync server itself (worker/sync, its libraries on real SQLite), as a browser joins.
 */

const platform = vi.hoisted(() => ({ native: true }))
vi.mock('../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/platform')>()),
  get nativeApp() {
    return platform.native
  },
}))
// The app keeps the code in the Keychain (sync/codeStore).
const keychain = vi.hoisted(() => new Map<string, string>())
vi.mock('../lib/keychain', () => ({
  keychain: {
    get: async ({ key }: { key: string }) => ({ value: keychain.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void keychain.set(key, value),
    remove: async ({ key }: { key: string }) => void keychain.delete(key),
  },
}))

const { useSync } = await import('./index')
const { expectLibrary, useSwitchOnWhatArrives } = await import('../lib/madeWith')
const { readFeatures, setFeatures, TYPE_FEATURES } = await import('../lib/features')

const DAY = 86_400_000
const NO_PLUS = { active: false }

let libraries: Map<string, Library>
let asked: string[]
let verify: Mock<(jws: string) => Promise<Claims>>
let code: string
let keys: SyncKeys

beforeEach(async () => {
  await Promise.all([db.items.clear(), db.revisions.clear(), db.syncRecords.clear(), db.syncMeta.clear()])
  keychain.clear()
  libraries = new Map()
  asked = []
  const subscribers = new Map<string, Subscriber>()
  verify = vi.fn(async (): Promise<Claims> => ({ productId: 'p', originalTransactionId: 'o', expiresAt: Date.now() + 30 * DAY, purchasedAt: Date.UTC(2026, 0, 1), environment: 'Production' }))
  const deps: Deps = {
    verify,
    library: (id: string, region: Region) => libraryRequests(libraries.get(`${region}:${id}`) ?? libraries.set(`${region}:${id}`, new Library(sqlite())).get(`${region}:${id}`)!),
    subscriber: (key) => subscriberRequests(subscribers.get(key) ?? subscribers.set(key, new Subscriber(sqlite())).get(key)!),
    files: memoryFiles(),
  }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const at = new URL(url, 'https://sync.nib.test')
    asked.push(at.pathname)
    return handleSync(new Request(`https://sync.nib.test${at.pathname}${at.search}`, init), deps)
  })
  code = newCode()
  keys = await deriveKeys(code)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The writer's iPhone, with Nib Plus: its library, made with its receipt, and a note written there. */
async function iphone() {
  await httpApi('', keys).create('the iPhone’s receipt')
  const k = await recordKey(keys, 'item', 'iphone-note')
  const v = { id: 'iphone-note', kind: 'note', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Written on the iPhone' }] }] }, createdAt: Date.now(), updatedAt: Date.now(), vault: null }
  await httpApi('', keys).push([{ k, b: 0, p: await seal(keys, k, { t: 'item', v, n: Date.now() }) }])
  asked.length = 0
  verify.mockClear()
}

describe('joining with a code, in the app, without a subscription of its own', () => {
  it('joins a library another device pays for, and syncs, sending no receipt', async () => {
    await iphone()
    const { result } = renderHook(() => useSync(NO_PLUS, () => {}))
    await waitFor(() => expect(result.current.known).toBe(true))
    await result.current.join(code)
    expect(keychain.get('nib-sync-code')).toBe(code)
    await waitFor(() => expect(result.current.status.state).toBe('synced'))
    expect((await db.items.get('iphone-note'))?.id).toBe('iphone-note')
    // Asked for nothing but the code.
    expect(asked).not.toContain('/v1/entitlement')
    expect(asked).not.toContain('/v1/library')
    expect(verify).not.toHaveBeenCalled()
  })

  // The owner's word, 14 December: a new device, joined, has the switches on for what its library was made with,
  // once all of it is here (lib/madeWith), as the app has it (App).
  it('switches on what the library brought, once it’s all here', async () => {
    await iphone()
    const k = await recordKey(keys, 'item', 'iphone-script')
    const v = { id: 'iphone-script', kind: 'page', screenplay: true, body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'INT. FERRY - NIGHT' }] }] }, createdAt: Date.now(), updatedAt: Date.now(), version: 1 }
    await httpApi('', keys).push([{ k, b: 0, p: await seal(keys, k, { t: 'item', v, n: Date.now() }) }])
    localStorage.clear()
    setFeatures(TYPE_FEATURES.notes)
    const { result } = renderHook(() => {
      const sync = useSync(NO_PLUS, () => {})
      useSwitchOnWhatArrives(sync.status)
      return sync
    })
    await waitFor(() => expect(result.current.known).toBe(true))
    await result.current.join(code)
    expectLibrary()
    await waitFor(() => expect(result.current.status.state).toBe('synced'))
    await waitFor(() => expect(readFeatures().screenplays).toBe(true))
    expect(readFeatures()).toEqual({ ...TYPE_FEATURES.notes, screenplays: true })
    expect(localStorage.getItem('nib-features-arriving')).toBe('false')
  })

  // As a browser's does: the code is taken, and sync says it waits for Nib Plus; nothing is sent.
  it('joins a library no longer paid for, and says sync is paused', async () => {
    await iphone()
    const library = [...libraries.values()].find((held) => held.exists())!
    library.revoke(await sha256('o'), Date.now())
    const { result } = renderHook(() => useSync(NO_PLUS, () => {}))
    await waitFor(() => expect(result.current.known).toBe(true))
    await result.current.join(code)
    expect(keychain.get('nib-sync-code')).toBe(code)
    await waitFor(() => expect(result.current.status).toMatchObject({ state: 'inactive', message: 'Nib Plus is not active for this library.' }))
    expect(await db.items.get('iphone-note')).toBeUndefined()
  })

  // The owner's word, 14 December: a join that lapses keeps its library on its way. Paid for again from this device,
  // with nothing written here meanwhile, the library comes, and what it was made with is switched on as it does.
  it('switches on what the library brought when a lapsed join is paid for again, nothing written here meanwhile', async () => {
    await iphone()
    const k = await recordKey(keys, 'item', 'iphone-script')
    const v = { id: 'iphone-script', kind: 'page', screenplay: true, body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'INT. FERRY - NIGHT' }] }] }, createdAt: Date.now(), updatedAt: Date.now(), version: 1 }
    await httpApi('', keys).push([{ k, b: 0, p: await seal(keys, k, { t: 'item', v, n: Date.now() }) }])
    const library = [...libraries.values()].find((held) => held.exists())!
    library.revoke(await sha256('o'), Date.now())
    localStorage.clear()
    setFeatures(TYPE_FEATURES.notes)
    let plus: { active: boolean; jws?: string } = NO_PLUS
    const { result, rerender } = renderHook(() => {
      const sync = useSync(plus, () => {})
      useSwitchOnWhatArrives(sync.status)
      return sync
    })
    await waitFor(() => expect(result.current.known).toBe(true))
    await result.current.join(code)
    expectLibrary()
    await waitFor(() => expect(result.current.status.state).toBe('inactive'))
    // Subscribed on this device: its own receipt, a transaction of its own.
    verify.mockResolvedValueOnce({ productId: 'p', originalTransactionId: 'this-device', expiresAt: Date.now() + 30 * DAY, purchasedAt: Date.now(), environment: 'Production' })
    plus = { active: true, jws: 'this device’s receipt' }
    rerender()
    await waitFor(() => expect(result.current.status.state).toBe('synced'), { timeout: 5000 })
    await waitFor(() => expect(readFeatures().screenplays).toBe(true))
    expect(localStorage.getItem('nib-features-arriving')).toBe('false')
  })

  it('expects no library once sync is turned off', async () => {
    await iphone()
    const library = [...libraries.values()].find((held) => held.exists())!
    library.revoke(await sha256('o'), Date.now())
    const { result } = renderHook(() => useSync(NO_PLUS, () => {}))
    await waitFor(() => expect(result.current.known).toBe(true))
    await result.current.join(code)
    expectLibrary()
    await waitFor(() => expect(result.current.status.state).toBe('inactive'))
    expect(localStorage.getItem('nib-features-arriving')).toBe('true')
    await result.current.turnOff()
    expect(localStorage.getItem('nib-features-arriving')).toBe('false')
  })

  it('still can’t start a library', async () => {
    const { result } = renderHook(() => useSync(NO_PLUS, () => {}))
    await waitFor(() => expect(result.current.known).toBe(true))
    await expect(result.current.create()).rejects.toThrow('Nib Plus is needed to turn on sync.')
    expect(asked).toEqual([])
    expect(keychain.size).toBe(0)
  })
})
