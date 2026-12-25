// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { readTodos, replaceTodos, type Todos } from '../lib/todoStore'
import { deriveKeys, newCode, open, recordKey, seal, type SyncKeys } from './crypto'
import { resetSyncState, syncOnce } from './engine'
import { fakeServer } from './fakeServer'

/**
 * The to-dos between devices (lib/todoStore), through the sync engine: one
 * sealed record, merged one by one, the one changed or deleted last kept. Two
 * devices take turns with the one storage and database, as in
 * sync/submissions.test.
 */

let keys: SyncKeys
let server: ReturnType<typeof fakeServer>

async function device(todos: Todos) {
  replaceTodos(todos)
  await resetSyncState()
}

async function onServer(): Promise<Todos | undefined> {
  const k = await recordKey(keys, 'todos', 'todos')
  const record = server.records.get(k)
  return record?.p ? ((await open(keys, k, record.p)) as { v: Todos }).v : undefined
}

beforeEach(async () => {
  await Promise.all([db.items.clear(), db.revisions.clear(), db.syncRecords.clear(), db.syncMeta.clear()])
  keys = await deriveKeys(newCode())
  server = fakeServer()
})

describe('the to-dos through sync', () => {
  const iphone: Todos = {
    a: { at: 5, made: 1, text: 'Send chapter four to Ana', due: '2026-12-14', time: '09:00' },
    b: { at: 2, made: 2, text: 'Milk', list: 'g' },
    g: { at: 2, list: true, name: 'Groceries', made: 1 },
  }
  const mac: Todos = { a: { at: 3, made: 1, text: 'Send chapter four' }, b: { at: 4, gone: true }, c: { at: 6, made: 3, text: 'Proof the cover', done: 6 } }
  const both: Todos = { a: iphone.a, b: { at: 4, gone: true }, c: mac.c, g: iphone.g }

  it('brings the iPhone’s to the Mac, one by one, a deleted one staying deleted, sealed', async () => {
    await device(iphone)
    await syncOnce(keys, server.api)
    expect([...server.records.values()].map((record) => record.p).join('')).not.toContain('chapter')

    await device(mac)
    await syncOnce(keys, server.api)
    expect(readTodos()).toEqual(both)
    expect(await onServer()).toEqual(both)

    await device(iphone)
    await syncOnce(keys, server.api)
    expect(readTodos()).toEqual(both)
  })

  // A list's colour and icon (1.21.0). A Nib from before reads the list without them, and sends its to-dos whole
  // when one of its own changes: the list goes up plain, changed when it was.
  it('keeps a list’s colour and icon here, and puts them back on the server, after a device on an older Nib has sent its to-dos', async () => {
    const list = { at: 5, list: true as const, name: 'Novel', made: 1 }
    const looked: Todos = { l: { ...list, color: 'purple', icon: 'book-open' } }
    await device(looked)
    await syncOnce(keys, server.api)
    expect(await onServer()).toEqual(looked)

    // The older Nib, as it sends them: the list as it keeps it, and a to-do it has ticked since.
    const ticked = { at: 9, made: 2, text: 'Milk', done: 9 }
    const k = await recordKey(keys, 'todos', 'todos')
    await server.api.push([{ k, b: server.records.get(k)!.s, p: await seal(keys, k, { t: 'todos', v: { l: list, a: ticked } }) }])
    expect(await onServer()).toEqual({ l: list, a: ticked })

    await device(looked)
    await syncOnce(keys, server.api)
    expect(readTodos()).toEqual({ ...looked, a: ticked })
    expect(await onServer()).toEqual({ ...looked, a: ticked })
  })

  // The same on a device that has synced before and stays as it is: it sends them back once, then nothing more,
  // each time the older Nib sends (the review of 19 December: one that sent on every sync would have passed above).
  it('puts a list’s colour and icon back once, then sends nothing more, each time an older Nib has sent its to-dos', async () => {
    const list = { at: 5, list: true as const, name: 'Novel', made: 1 }
    const looked: Todos = { l: { ...list, color: 'purple', icon: 'book-open' }, a: { at: 3, made: 2, text: 'Milk' } }
    await device(looked)
    await syncOnce(keys, server.api)
    const k = await recordKey(keys, 'todos', 'todos')
    const sent = () => server.records.get(k)!.s
    for (const at of [10, 11, 12]) {
      const ticked = { at, made: 2, text: 'Milk', done: at }
      await server.api.push([{ k, b: sent(), p: await seal(keys, k, { t: 'todos', v: { l: list, a: ticked } }) }])
      const theirs = sent()
      await syncOnce(keys, server.api)
      expect(readTodos()).toEqual({ ...looked, a: ticked })
      expect(await onServer()).toEqual({ ...looked, a: ticked })
      const back = sent()
      expect(back).toBeGreaterThan(theirs)
      await syncOnce(keys, server.api)
      await syncOnce(keys, server.api)
      expect(sent()).toBe(back)
    }
  })

  it('sends nothing with none, and nothing again while nothing changes', async () => {
    await device({})
    await syncOnce(keys, server.api)
    expect(await onServer()).toBeUndefined()
    await device(iphone)
    await syncOnce(keys, server.api)
    const before = [...server.records.values()].map((record) => record.s)
    await syncOnce(keys, server.api)
    expect([...server.records.values()].map((record) => record.s)).toEqual(before)
  })
})
