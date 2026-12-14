// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { readTodos, replaceTodos, type Todos } from '../lib/todoStore'
import { deriveKeys, newCode, open, recordKey, type SyncKeys } from './crypto'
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
