// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { readGroups, replaceGroups, type Groups } from '../groups/store'
import { deriveKeys, newCode, open, recordKey, type SyncKeys } from './crypto'
import { resetSyncState, syncOnce } from './engine'
import { fakeServer } from './fakeServer'

/**
 * The writing groups this writer is in (groups/store), between their devices through the sync engine: one sealed
 * record, merged group by group, the latest change kept. Two devices take turns with the one storage, as in
 * sync/submissions.test. (Not in the app here: kept in this page's storage.)
 */

let keys: SyncKeys
let server: ReturnType<typeof fakeServer>

async function device(groups: Groups) {
  await replaceGroups(groups)
  await resetSyncState()
}

async function onServer(): Promise<Groups | undefined> {
  const k = await recordKey(keys, 'groups', 'groups')
  const record = server.records.get(k)
  return record?.p ? ((await open(keys, k, record.p)) as { v: Groups }).v : undefined
}

const G1 = 'A'.repeat(22)
const G2 = 'B'.repeat(22)
const one = (group: string, at: number, extra = {}) => ({ group, key: `key of ${group}`, member: 'a'.repeat(32), seed: `seed for ${group}`, name: 'Ada', title: `Group ${group[0]}`, joined: 1, at, ...extra })

beforeEach(async () => {
  await Promise.all([db.items.clear(), db.revisions.clear(), db.syncRecords.clear(), db.syncMeta.clear()])
  keys = await deriveKeys(newCode())
  server = fakeServer()
})

describe('writing groups through sync', () => {
  it('brings the iPhone’s groups to the Mac, a group left on one left on both, sealed', async () => {
    const t = Date.now()
    const iphone: Groups = { [G1]: one(G1, t + 5), [G2]: one(G2, t + 2) }
    const mac: Groups = { [G2]: one(G2, t + 4, { key: '', seed: '', left: t + 4 }) }
    await device(iphone)
    await syncOnce(keys, server.api)
    expect([...server.records.values()].map((record) => record.p).join('')).not.toContain('key of')

    await device(mac)
    await syncOnce(keys, server.api)
    expect(Object.values(readGroups()).filter((group) => !group.left).map((group) => group.group)).toEqual([G1])
    expect((await onServer())?.[G2].left).toBe(t + 4)
  })

  // The audit of 2026-11-29 (Low 10): the server's copy of the groups was kept in this device's database as it came,
  // each group's key and this writer's own key in it unsealed, and so in the device's backups.
  it('keeps no group’s key or seed unsealed in this device’s database, sent or taken in, and still sends none with less', async () => {
    const t = Date.now()
    const kept = async () => JSON.stringify(await db.syncRecords.toArray())
    await device({ [G1]: one(G1, t + 5) })
    await syncOnce(keys, server.api)
    expect(await kept()).not.toMatch(/key of|seed for/)
    // Another device's, taken in.
    await device({ [G2]: one(G2, t + 6) })
    await syncOnce(keys, server.api)
    expect(await kept()).not.toMatch(/key of|seed for/)
    expect(Object.keys(readGroups()).sort()).toEqual([G1, G2])
    // Nothing changed: nothing sent again.
    const before = server.records.get(await recordKey(keys, 'groups', 'groups'))!.s
    await syncOnce(keys, server.api)
    expect(server.records.get(await recordKey(keys, 'groups', 'groups'))!.s).toBe(before)
    // One of them lost from this device's own storage, its database kept: the server's copy isn't sent over with less.
    await replaceGroups({ [G2]: one(G2, t + 6) })
    await syncOnce(keys, server.api)
    expect(Object.keys((await onServer())!).sort()).toEqual([G1, G2])
  })

  it('sends nothing with none', async () => {
    await device({})
    await syncOnce(keys, server.api)
    expect(await onServer()).toBeUndefined()
  })

  // The check of the 30 November fixes. A device that kept the server's copy as plain JSON, as every Nib before
  // them did, couldn't read it as sealed, took the server to have nothing, and sent less than the server had.
  it('still reads the copy an earlier Nib kept unsealed, so a group lost here isn’t taken off the server', async () => {
    const t = Date.now()
    await device({ [G1]: one(G1, t + 1), [G2]: one(G2, t + 2) })
    await syncOnce(keys, server.api)
    const k = await recordKey(keys, 'groups', 'groups')
    await db.syncRecords.put({ ...(await db.syncRecords.get(k))!, sum: JSON.stringify({ [G1]: one(G1, t + 1), [G2]: one(G2, t + 2) }) })
    await replaceGroups({ [G2]: one(G2, t + 2) })
    await syncOnce(keys, server.api)
    expect(Object.keys((await onServer()) ?? {}).sort()).toEqual([G1, G2])
  })

  it('sends nothing again for the same groups kept in another order', async () => {
    const t = Date.now()
    await device({ [G1]: one(G1, t + 1), [G2]: one(G2, t + 2) })
    await syncOnce(keys, server.api)
    let sent = 0
    const push = server.api.push
    server.api.push = async (batch) => ((sent += batch.length), push(batch))
    await replaceGroups({ [G2]: one(G2, t + 2), [G1]: one(G1, t + 1) })
    await syncOnce(keys, server.api)
    expect(sent).toBe(0)
  })
})
