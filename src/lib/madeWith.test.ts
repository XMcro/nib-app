// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Item } from '../db/db'
import * as items from '../db/items'
import type { Groups } from '../groups/store'
import { readFeatures, setFeature, setFeatures, TYPE_FEATURES } from './features'
import { libraryExpected } from './libraryExpected'
import { expectLibrary, madeWith, switchOnWhatArrived, type Library } from './madeWith'
import { replaceSubmissions } from './submissions'

const para = (text: string, marks?: { type: string; attrs?: Record<string, unknown> }[]) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] }] })
const item = (overrides: Partial<Item> & Pick<Item, 'id'>): Item => ({ kind: 'note', body: para('x'), version: 1, createdAt: 1, updatedAt: 2, ...overrides })
const nothing: Library = { documents: [], folders: {}, todos: {}, submissions: {}, groups: {}, collection: { trades: [], christmas: [], birthday: [] } }
// Coins for coming back, as Nib collects them with Stamps off (lib/keptOff).
const loginCoins = { id: 'login:2026-12-14', day: '2026-12-14', sold: [], kind: 'login' as const, earned: 20, step: 1 }
const NOW = Date.parse('2026-12-14T12:00:00Z')

describe('madeWith', () => {
  it('finds nothing in a library of plain notes and pages', () => {
    expect(madeWith(nothing)).toEqual([])
    expect(madeWith({ ...nothing, documents: [item({ id: 'a' }), item({ id: 'b', kind: 'page' })] })).toEqual([])
  })

  it('finds each switch by what it leaves in the library', () => {
    const one = (library: Partial<Library>) => madeWith({ ...nothing, ...library })
    expect(one({ folders: { novel: { at: 1, title: 'The Ferry' } } })).toEqual(['manuscripts'])
    expect(one({ folders: { novel: { at: 1, cast: [{ id: 'c', kind: 'character', name: 'Ada', at: 1 }] } } as unknown as Library['folders'] })).toEqual(['manuscripts'])
    expect(one({ documents: [item({ id: 'a', kind: 'page', summary: 'She leaves.' })] })).toEqual(['manuscripts'])
    expect(one({ documents: [item({ id: 'a', kind: 'page', status: 'done' })] })).toEqual(['manuscripts'])
    expect(one({ documents: [item({ id: 'a', kind: 'page', screenplay: true })] })).toEqual(['screenplays'])
    expect(one({ todos: { t: { at: 1, made: 1, text: 'Call the printer' } } })).toEqual(['todos'])
    expect(one({ documents: [item({ id: 'a', template: true })] })).toEqual(['templates'])
    expect(one({ documents: [item({ id: 'a', expires: '2027-01-01' })] })).toEqual(['reminders'])
    expect(one({ documents: [item({ id: 'a', body: para('the ferry', [{ type: 'noteToSelf', attrs: { id: 'n', text: 'check the times' } }]) })] })).toEqual(['notesToSelf'])
    expect(one({ documents: [item({ id: 'a', goal: { words: 1000 } as Item['goal'] })] })).toEqual(['sprints'])
    expect(one({ documents: [item({ id: 'a', shares: [{ slug: 's', owner: 'o' }] as Item['shares'] })] })).toEqual(['shareDraft'])
    expect(one({ groups: { g: { at: 1, joined: 1 } } as unknown as Groups })).toEqual(['groups'])
    expect(one({ submissions: { s: { at: 1, piece: { document: 'a' }, where: 'The Review' } } })).toEqual(['submissions'])
    expect(one({ documents: [item({ id: 'a', posted: [{ site: 'x', id: 'p', at: 1 }] as unknown as Item['posted'] })] })).toEqual(['blog'])
    expect(one({ documents: [item({ id: 'a', stamps: [{ day: '2026-12-01', no: 4 }] })] })).toEqual(['stamps'])
    expect(one({ collection: { ...nothing.collection, trades: [{ id: 't', day: '2026-12-01', sold: [4] }] } })).toEqual(['stamps'])
    expect(one({ collection: { ...nothing.collection, christmas: [2025] } })).toEqual(['stamps'])
    // A code given in the Market, its coins not yet spent: the Market is Stamps'.
    expect(one({ collection: { ...nothing.collection, trades: [{ id: 'code:1', day: '2026-12-01', sold: [], kind: 'code', earned: 50 }] } })).toEqual(['stamps'])
  })

  it('takes no stamps for Stamps used: Nib collects the day’s pack and coins quietly with it off, on every device', () => {
    expect(madeWith({ ...nothing, collection: { ...nothing.collection, trades: [loginCoins, { ...loginCoins, id: 'write:2026-12-13', kind: 'write' as const, earned: 40 }] } })).toEqual([])
    // In December the quiet pack fills a missed calendar door too (lib/useStamps catchUp): a late door is no sign of Stamps.
    const december = { ...nothing.collection, late: { '2026-12-03': '2026-12-05' } }
    expect(madeWith({ ...nothing, collection: december })).toEqual([])
  })

  it('counts a reminder still to come, and not one that has gone off', () => {
    const one = (reminder: Item['reminder']) => madeWith({ ...nothing, documents: [item({ id: 'a', reminder })] }, NOW)
    expect(one({ at: NOW + 3_600_000 })).toEqual(['reminders'])
    expect(one({ at: NOW - 365 * 86_400_000 })).toEqual([])
    expect(one({ at: NOW - 365 * 86_400_000, repeat: 'week' })).toEqual(['reminders'])
    // An expiry date still to come, as a reminder is; one gone by is as none.
    expect(madeWith({ ...nothing, documents: [item({ id: 'a', expires: '2026-12-20' })] }, NOW)).toEqual(['reminders'])
    expect(madeWith({ ...nothing, documents: [item({ id: 'a', expires: '2026-12-01' })] }, NOW)).toEqual([])
  })

  it('passes over what was deleted or let go of', () => {
    expect(madeWith({ ...nothing, documents: [item({ id: 'a', kind: 'page', screenplay: true, deletedAt: 5 })] })).toEqual([])
    expect(madeWith({ ...nothing, folders: { novel: { at: 1, gone: true } } as Library['folders'] })).toEqual([])
    expect(madeWith({ ...nothing, todos: { t: { at: 1, gone: true } } })).toEqual([])
    expect(madeWith({ ...nothing, submissions: { s: { at: 1, gone: true } } })).toEqual([])
    expect(madeWith({ ...nothing, groups: { g: { at: 1, joined: 1, left: 2 } } as unknown as Groups })).toEqual([])
  })
})

describe('switchOnWhatArrived', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.items.clear()
    replaceSubmissions({})
  })

  it('turns on what a new device’s library was made with, once, and leaves the rest as they are', async () => {
    setFeatures(TYPE_FEATURES.notes)
    await db.items.bulkPut([item({ id: 'a', kind: 'page', screenplay: true }), item({ id: 'b', template: true })])
    replaceSubmissions({ s: { at: 1, piece: { document: 'a' }, where: 'The Review' } })
    expectLibrary()
    await switchOnWhatArrived()
    expect(readFeatures()).toEqual({ ...TYPE_FEATURES.notes, screenplays: true, submissions: true })

    // Turned off again here, and more arriving later: the writer's to say now.
    setFeatures({ ...readFeatures(), screenplays: false })
    await switchOnWhatArrived()
    expect(readFeatures().screenplays).toBe(false)
  })

  it('leaves Stamps off for a library whose stamps were all collected quietly', async () => {
    setFeatures(TYPE_FEATURES.notes)
    localStorage.setItem('nib-book', JSON.stringify([['2026-12-14', 12], ['2026-12-14', 40], ['2026-12-14', 77]]))
    localStorage.setItem('nib-stamps', JSON.stringify(['2026-12-14']))
    localStorage.setItem('nib-trades', JSON.stringify([loginCoins]))
    await db.items.put(item({ id: 'a' }))
    expectLibrary()
    await switchOnWhatArrived()
    expect(readFeatures().stamps).toBe(false)
  })

  it('turns nothing on once the device has writing of its own', async () => {
    setFeatures(TYPE_FEATURES.notes)
    expectLibrary()
    await items.create('note', para('Mine, written here'))
    await db.items.put(item({ id: 'arrived', kind: 'page', screenplay: true }))
    await switchOnWhatArrived()
    expect(readFeatures()).toEqual(TYPE_FEATURES.notes)
  })

  it('takes a note from the library’s inbox, fetched as it syncs, for the library’s, not writing here', async () => {
    setFeatures(TYPE_FEATURES.notes)
    expectLibrary()
    await items.create('note', para('Posted to the inbox'), { arrived: true })
    await db.items.put(item({ id: 'arrived', kind: 'page', screenplay: true }))
    await switchOnWhatArrived()
    expect(readFeatures().screenplays).toBe(true)
  })

  // A backup put back is the writer's own, as what they write is (lib/backup putBack).
  it('turns nothing on once a backup was put back here', async () => {
    setFeatures(TYPE_FEATURES.notes)
    expectLibrary()
    await items.replaceAll([item({ id: 'restored', kind: 'page', screenplay: true })], [])
    await switchOnWhatArrived()
    expect(readFeatures()).toEqual(TYPE_FEATURES.notes)
  })

  // A switch the writer changes while the library comes is theirs: not turned back on for what arrives.
  it('turns nothing on once a switch was changed here', async () => {
    setFeatures(TYPE_FEATURES.notes)
    expectLibrary()
    setFeature('screenplays', false)
    expect(libraryExpected()).toBe(false)
    await db.items.put(item({ id: 'arrived', kind: 'page', screenplay: true }))
    await switchOnWhatArrived()
    expect(readFeatures().screenplays).toBe(false)
  })

  it('turns nothing on when no library was expected', async () => {
    setFeatures(TYPE_FEATURES.notes)
    replaceSubmissions({ s: { at: 1, piece: { document: 'a' }, where: 'The Review' } })
    await db.items.put(item({ id: 'a', kind: 'page', screenplay: true }))
    await switchOnWhatArrived()
    expect(readFeatures()).toEqual(TYPE_FEATURES.notes)
  })
})
