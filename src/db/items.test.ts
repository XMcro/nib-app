import 'fake-indexeddb/auto'
import { liveQuery } from 'dexie'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { JSONContent } from '@tiptap/react'
import { db, type Item } from './db'
import * as items from './items'
import { forBackup } from '../lib/documentFields'
import * as revisions from './revisions'
import { titleOf } from '../lib/text'
import * as vault from '../lib/vault'

const body = (value: string): JSONContent => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }],
})

beforeEach(async () => {
  await db.items.clear()
  await db.revisions.clear()
})

describe('amending a document that isn’t being written', () => {
  it('saves the new body as an edit, which syncs, with no version of its own in the history', async () => {
    const id = await items.create('note', body('Old'))
    const before = (await db.items.get(id))!
    const kept = await db.revisions.count()
    await items.amend(id, () => body('New'))
    const after = (await db.items.get(id))!
    expect(after.body).toEqual(body('New'))
    expect(after.version).toBe(before.version + 1)
    expect(after.rev).toBe(items.nextRev(before))
    expect(await db.revisions.count()).toBe(kept)
  })

  it.each([['locked', { vault: 'sealed' }], ['read-only', { readOnly: true }], ['in the trash', { deletedAt: 1 }]])('leaves one %s as it was', async (_kind, state) => {
    const id = await items.create('note', body('Old'))
    await db.items.update(id, state as Partial<Item>)
    const before = await db.items.get(id)
    await items.amend(id, () => body('New'))
    expect(await db.items.get(id)).toEqual(before)
  })

  it('leaves it as it was when there is nothing to change', async () => {
    const id = await items.create('note', body('Old'))
    const before = await db.items.get(id)
    await items.amend(id, () => null)
    expect(await db.items.get(id)).toEqual(before)
  })
})

describe('changing several at once', () => {
  const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] }

  it('does each with one write, moving `rev` and leaving when it was edited alone', async () => {
    const ids = [await items.create('note', body), await items.create('note', body), await items.create('note', body)]
    const inOrder = async () => (await db.items.bulkGet(ids)) as Item[]
    const before = await inOrder()
    const each = vi.spyOn(db.items, 'where')
    await items.setPinned(ids.slice(0, 2), true)
    expect(each).toHaveBeenCalledTimes(1)
    each.mockRestore()
    const after = await inOrder()
    expect(after.map((item) => typeof item.pinnedAt)).toEqual(['number', 'number', 'undefined'])
    expect(after[0].rev).not.toBe(before[0].rev)
    expect(after[2].rev).toBe(before[2].rev)
    expect(after.map((item) => [item.version, item.updatedAt])).toEqual(before.map((item) => [item.version, item.updatedAt]))
  })

  it('files, archives and trashes them all', async () => {
    const ids = [await items.create('note', body), await items.create('page', body)]
    await items.setFolder(ids, 'Novel')
    await items.setArchived(ids, true)
    await items.remove(ids)
    for (const item of await db.items.toArray()) {
      expect(item.folder).toBe('Novel')
      expect(typeof item.archivedAt).toBe('number')
      expect(typeof item.deletedAt).toBe('number')
    }
  })

  it('still takes one id, and nothing is an empty write', async () => {
    const id = await items.create('note', body)
    await items.setPinned(id, true)
    await items.setPinned([], false)
    expect(typeof (await db.items.get(id))!.pinnedAt).toBe('number')
  })

  it('puts them in a category once, by any case of its name, and takes them out by any case', async () => {
    const draft = { name: 'Draft', color: 'blue' as const }
    const other = { name: 'Other', color: 'pink' as const }
    const ids = [await items.create('note', body, { categories: [other, { name: 'DRAFT', color: 'green' }] }), await items.create('note', body)]
    await items.fileInCategory(ids, draft, true)
    expect((await db.items.bulkGet(ids)).map((item) => item!.categories)).toEqual([[other, draft], [draft]])
    await items.fileInCategory(ids, { name: 'draft', color: 'blue' }, false)
    expect((await db.items.bulkGet(ids)).map((item) => item!.categories)).toEqual([[other], []])
  })
})

describe('items', () => {
  it('sorts one read of everything: newest first, of two at once the later id, and the trash as listTrash has it', async () => {
    // Ties on purpose: two written at once, two trashed at once.
    for (const [id, kind, updatedAt] of [['b', 'note', 5], ['a', 'note', 5], ['c', 'note', 9], ['p', 'page', 5], ['q', 'page', 7]] as const) {
      await items.create(kind, body(id), { id, updatedAt, createdAt: 1 })
    }
    await db.items.bulkPut([
      { id: 't2', kind: 'note', body: body('t2'), version: 1, createdAt: 1, updatedAt: 1, deletedAt: 3 },
      { id: 't1', kind: 'page', body: body('t1'), version: 1, createdAt: 1, updatedAt: 1, deletedAt: 3 },
      { id: 't3', kind: 'note', body: body('t3'), version: 1, createdAt: 1, updatedAt: 1, deletedAt: 8 },
    ])
    const { notes, trash } = items.sortOut(await items.listAll())
    expect(trash).toEqual(await items.listTrash())
    expect(notes.map((item) => item.id)).toEqual(['c', 'b', 'a'])
  })

  it('starts a document in a folder and a category when it’s written there', async () => {
    const id = await items.create('note', body('Notes on chapter one'), { folder: 'Novel', categories: [{ name: 'Draft', color: 'blue' }] })
    expect(await items.get(id)).toMatchObject({ folder: 'Novel', categories: [{ name: 'Draft', color: 'blue' }] })
    // Written with nothing shown: neither field at all.
    const plain = (await items.get(await items.create('note', body('Plain'), { folder: undefined, categories: [] })))!
    expect(plain).not.toHaveProperty('folder')
    expect(plain).not.toHaveProperty('categories')
  })

  it('puts a document in a folder and gives it categories without it looking edited, and takes them away', async () => {
    const id = await items.create('page', body('Chapter one'))
    const before = (await items.get(id))!
    await items.setFolder(id, 'Novel')
    await items.setCategories(id, [{ name: 'Draft', color: 'blue' }])
    let after = (await items.get(id))!
    expect(after.folder).toBe('Novel')
    expect(after.categories).toEqual([{ name: 'Draft', color: 'blue' }])
    // Sync sends it; the list doesn't move it up as if it were written in.
    expect(after.rev).toBe((before.rev ?? 0) + 2)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])

    // Taken out: stored, so an older Nib leaving the fields out can't undo it.
    await items.setFolder(id, null)
    await items.setCategories(id, [])
    after = (await items.get(id))!
    expect(after.folder).toBeNull()
    expect(after.categories).toEqual([])
  })

  it('keeps a document on this device only without it looking edited, and a copy of it likewise', async () => {
    const id = await items.create('note', body('Not for the other devices'))
    const before = (await items.get(id))!
    await items.setDeviceOnly(id, true)
    let after = (await items.get(id))!
    expect(after.deviceOnly).toBe(true)
    // `rev` moves: that's how sync comes to take it off the server.
    expect(after.rev).toBe((before.rev ?? 0) + 1)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])
    // A copy that synced would send its words where the original was kept from.
    expect((await items.get((await items.duplicate(id))!))!.deviceOnly).toBe(true)

    await items.setDeviceOnly(id, false)
    after = (await items.get(id))!
    expect(after.deviceOnly).toBeNull()
    expect((await items.get((await items.duplicate(id))!))!.deviceOnly).toBeUndefined()
  })

  it('gives a document a reminder without it looking edited, and takes it off; a copy has none', async () => {
    const id = await items.create('note', body('Ferry at 07:40'))
    const before = (await items.get(id))!
    await items.setReminder(id, { at: 1794000000000 })
    let after = (await items.get(id))!
    expect(after.reminder).toEqual({ at: 1794000000000 })
    // Sync sends it, for the other devices to ring.
    expect(after.rev).toBe((before.rev ?? 0) + 1)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])
    expect((await items.get((await items.duplicate(id))!))!.reminder).toBeUndefined()

    await items.setReminder(id, null)
    after = (await items.get(id))!
    expect(after.reminder).toBeNull()
  })

  it('gives a document an expiry date without it looking edited, and takes it off; a copy has none', async () => {
    const id = await items.create('note', body('Gone by the new year'))
    const before = (await items.get(id))!
    await items.setExpiry(id, '2026-12-31')
    let after = (await items.get(id))!
    expect(after.expires).toBe('2026-12-31')
    expect(after.rev).toBe((before.rev ?? 0) + 1)
    expect([after.version, after.updatedAt, after.deletedAt]).toEqual([before.version, before.updatedAt, undefined])
    // A copy is a new document: it stays until it's given a date of its own.
    const copy = (await items.get((await items.duplicate(id))!))!
    expect(copy.expires).toBeUndefined()

    await items.setExpiry(id, null)
    after = (await items.get(id))!
    expect(after.expires).toBeNull()
    expect(after.rev).toBe((before.rev ?? 0) + 2)
  })

  it('puts a document back from the trash without the date that sent it there, and with one still to come', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    const due = await items.create('note', body('Went today'))
    const gone = await items.create('note', body('Went last week'))
    const later = await items.create('note', body('Thrown out by hand'))
    await items.setExpiry(due, '2026-11-10')
    await items.setExpiry(gone, '2026-11-03')
    await items.setExpiry(later, '2026-11-11')
    await items.remove([due, gone, later])
    for (const id of [due, gone, later]) await items.restore(id)
    // Or it would go straight back.
    expect((await items.get(due))!.expires).toBeNull()
    expect((await items.get(gone))!.expires).toBeNull()
    expect((await items.get(later))!.expires).toBe('2026-11-11')
    for (const id of [due, gone, later]) expect((await items.get(id))!.deletedAt).toBeUndefined()
  })

  it('files a document in the archive without it looking edited, apart from the lists, and back', async () => {
    const id = await items.create('note', body('Put this away'))
    const before = (await items.get(id))!
    await items.setArchived(id, true)
    let after = (await items.get(id))!
    expect(typeof after.archivedAt).toBe('number')
    expect(after.rev).toBe((before.rev ?? 0) + 1)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])
    let sorted = items.sortOut(await items.listAll())
    expect(sorted.archived.map((item) => item.id)).toEqual([id])
    expect(sorted.notes.map((item) => item.id)).not.toContain(id)

    await items.setArchived(id, false)
    after = (await items.get(id))!
    expect(after.archivedAt).toBeNull()
    sorted = items.sortOut(await items.listAll())
    expect(sorted.archived).toEqual([])
    expect(sorted.notes.map((item) => item.id)).toContain(id)
  })

  it('counts an archived document as trash once it’s trashed', async () => {
    const id = await items.create('note', body('Put this away'))
    await items.setArchived(id, true)
    await items.remove(id)
    const sorted = items.sortOut(await items.listAll())
    expect(sorted.archived).toEqual([])
    expect(sorted.trash.map((item) => item.id)).toEqual([id])
  })

  it('makes a document read-only without it looking edited, and a copy of it isn’t', async () => {
    const id = await items.create('note', body('Keep this as it is'))
    const before = (await items.get(id))!
    await items.setReadOnly(id, true)
    let after = (await items.get(id))!
    expect(after.readOnly).toBe(true)
    expect(after.rev).toBe((before.rev ?? 0) + 1)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])

    const copy = (await items.get((await items.duplicate(id))!))!
    expect(copy.readOnly).toBeUndefined()

    // Stored as null, so a document arriving without the field says nothing about it.
    await items.setReadOnly(id, false)
    after = (await items.get(id))!
    expect(after.readOnly).toBeNull()
  })

  it('gives pages their places in a manuscript without them looking edited', async () => {
    const one = await items.create('page', body('Chapter one'), { folder: 'Novel' })
    const two = await items.create('page', body('Chapter two'), { folder: 'Novel' })
    const before = (await items.get(one))!
    await items.setPositions([
      { id: one, position: 2 },
      { id: two, position: 1 },
    ])
    const after = (await items.get(one))!
    expect(after.position).toBe(2)
    expect((await items.get(two))?.position).toBe(1)
    expect(after.rev).toBe((before.rev ?? 0) + 1)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])
  })

  it('takes a page’s place away when it moves to another folder, and keeps it when it doesn’t', async () => {
    const id = await items.create('page', body('Chapter one'), { folder: 'Novel' })
    await items.setPositions([{ id, position: 3 }])
    await items.setFolder(id, 'novel')
    expect((await items.get(id))?.position).toBe(3)
    // In another folder it goes in at the end, not at its old place there.
    await items.setFolder(id, 'Poems')
    expect((await items.get(id))?.position).toBeNull()

    const never = await items.create('page', body('Never placed'), { folder: 'Novel' })
    await items.setFolder(never, 'Poems')
    expect(await items.get(never)).not.toHaveProperty('position')
  })

  it('keeps where a document went on each blog, one for each, without it looking edited', async () => {
    const id = await items.create('note', body('Salt and weed'))
    const before = (await items.get(id))!
    const post = (site: string, id: string) => ({ site, id, url: `${site}/?p=${id}`, edit: `${site}/edit/${id}`, pictures: {} })
    await items.setPosted(id, post('https://blog.example', '42'))
    await items.setPosted(id, post('https://other.example', '7'))
    await items.setPosted(id, post('https://blog.example', '43'))
    const after = (await items.get(id))!
    expect(after.posted).toEqual([post('https://other.example', '7'), post('https://blog.example', '43')])
    expect(after.rev).toBe((before.rev ?? 0) + 3)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])
    // A copy is a new document, with no post of its own yet.
    expect((await items.get((await items.duplicate(id))!))!.posted).toBeUndefined()
  })

  it('makes a page a screenplay, never a note, and keeps one a screenplay in a copy, a template and a page from it', async () => {
    const id = await items.create('page', body('INT. HOUSE - DAY'), { screenplay: true })
    expect((await items.get(id))?.screenplay).toBe(true)
    expect(await items.get(await items.create('note', body('INT.'), { screenplay: true }))).not.toHaveProperty('screenplay')
    expect(await items.get(await items.create('page', body('A page')))).not.toHaveProperty('screenplay')
    expect((await items.get((await items.duplicate(id))!))?.screenplay).toBe(true)
    const template = (await items.saveAsTemplate(id))!
    expect((await items.get(template))?.screenplay).toBe(true)
    expect((await items.get((await items.fromTemplate(template))!))?.screenplay).toBe(true)
    await items.createMany([{ kind: 'page', body: body('EXT. BEACH'), id: 'imported', screenplay: true }])
    expect((await items.get('imported'))?.screenplay).toBe(true)
  })

  it('gives a chapter its summary and status on the corkboard without it looking edited', async () => {
    const id = await items.create('page', body('Chapter one'), { folder: 'Novel' })
    const before = (await items.get(id))!
    await items.setSummary(id, '  Mara finds\nthe logbook. ')
    await items.setStatus(id, 'revised')
    let after = (await items.get(id))!
    expect(after).toMatchObject({ summary: 'Mara finds the logbook.', status: 'revised' })
    expect(after.rev).toBe((before.rev ?? 0) + 2)
    expect([after.version, after.updatedAt]).toEqual([before.version, before.updatedAt])
    // Back to a draft, and the summary emptied: both taken off, as null.
    await items.setStatus(id, 'draft')
    await items.setSummary(id, ' ')
    after = (await items.get(id))!
    expect(after).toMatchObject({ summary: null, status: null })
  })

  it('creates a record with a client-generated id and version 1', async () => {
    const id = await items.create('note', body('one'))
    const saved = await items.get(id)
    expect(saved?.id).toBe(id)
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(saved?.kind).toBe('note')
    expect(saved?.version).toBe(1)
    expect(saved?.createdAt).toBe(saved?.updatedAt)
  })

  it('lists newest first', async () => {
    // Times of their own: created and edited now, all three can land on one millisecond.
    const first = await items.create('note', body('first'), { updatedAt: 1 })
    const second = await items.create('note', body('second'), { updatedAt: 2 })
    await items.update(first, body('first, edited'))

    const listed = await items.list('note')
    expect(listed.map((item) => item.id)).toEqual([first, second])
  })

  it('separates the two kinds', async () => {
    await items.create('note', body('a note'))
    const pageId = await items.create('page', body('a page'))

    expect(await items.list('note')).toHaveLength(1)
    const pages = await items.list('page')
    expect(pages.map((item) => item.id)).toEqual([pageId])
  })

  it('bumps the revision counter on every update', async () => {
    const id = await items.create('note', body('one'))
    await items.update(id, body('two'))
    await items.update(id, body('three'))

    const saved = await items.get(id)
    expect(saved?.version).toBe(3)
    expect(saved?.body).toEqual(body('three'))
  })

  it('moves updatedAt forward but leaves createdAt alone', async () => {
    const id = await items.create('note', body('one'))
    const before = await items.get(id)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await items.update(id, body('two'))

    const after = await items.get(id)
    expect(after!.createdAt).toBe(before!.createdAt)
    expect(after!.updatedAt).toBeGreaterThan(before!.updatedAt)
  })

  it('trashes rather than destroys', async () => {
    const id = await items.create('note', body('one'))
    await items.remove(id)

    expect(await items.list('note')).toHaveLength(0)
    const trashed = await items.get(id)
    expect(trashed).toBeDefined()
    expect(trashed?.deletedAt).toBeTypeOf('number')
    expect(trashed?.body).toEqual(body('one'))
  })

  it('lists the trash newest-trashed first, across both kinds', async () => {
    const note = await items.create('note', body('a note'))
    const page = await items.create('page', body('a page'))
    await items.remove(note)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await items.remove(page)

    const trash = await items.listTrash()
    expect(trash.map((item) => item.id)).toEqual([page, note])
  })

  it('restores a trashed record back into its list', async () => {
    const id = await items.create('note', body('one'))
    await items.remove(id)
    await items.restore(id)

    expect(await items.list('note')).toHaveLength(1)
    expect((await items.get(id))?.deletedAt).toBeUndefined()
    expect(await items.listTrash()).toHaveLength(0)
  })

  it('purges for real', async () => {
    const id = await items.create('note', body('one'))
    await items.remove(id)
    await items.purge(id)
    expect(await items.get(id)).toBeUndefined()
  })

  it('purgeAll empties the trash but spares live records', async () => {
    const kept = await items.create('note', body('kept'))
    const gone = await items.create('note', body('gone'))
    await items.remove(gone)
    await items.purgeAll()

    expect(await items.get(gone)).toBeUndefined()
    expect(await items.get(kept)).toBeDefined()
  })

  it('files a copy where its original is', async () => {
    const id = await items.create('page', body('Chapter one'), { folder: 'Novel', categories: [{ name: 'Draft', color: 'blue' }] })
    const copy = (await items.get((await items.duplicate(id))!))!
    expect(copy).toMatchObject({ folder: 'Novel', categories: [{ name: 'Draft', color: 'blue' }] })
  })

  it('duplicates a record as a new independent copy', async () => {
    const id = await items.create('note', body('original'))
    const copy = await items.duplicate(id)

    expect(copy).not.toBe(id)
    expect((await items.get(copy!))?.body).toEqual(body('original'))
    await items.update(copy!, body('changed'))
    expect((await items.get(id))?.body).toEqual(body('original'))
  })

  it('records a revision on create and on update', async () => {
    const id = await items.create('note', body('one'))
    expect(await revisions.list(id)).toHaveLength(1)

    // Same coalescing window, so this replaces rather than appends.
    await items.update(id, body('two'))
    const all = await revisions.list(id)
    expect(all).toHaveLength(1)
    expect(all[0].body).toEqual(body('two'))
  })

  it('can skip recording, so a restore cannot clobber its own snapshot', async () => {
    const id = await items.create('note', body('draft'))
    // What restore does: snapshot the draft, then write without recording.
    await revisions.record(id, body('draft'), { force: true })
    await items.update(id, body('restored'), { record: false })

    const all = await revisions.list(id)
    expect(all.some((entry) => entry.body.content?.[0].content?.[0].text === 'draft')).toBe(true)
    expect((await items.get(id))?.body).toEqual(body('restored'))
  })

  it('purging a record takes its history with it', async () => {
    const id = await items.create('note', body('one'))
    await items.remove(id)
    await items.purge(id)
    expect(await revisions.list(id)).toHaveLength(0)
  })

  // Two tabs on one document still overwrite each other — which text the user
  // wants is not the database's call. What must not happen is the losing text
  // disappearing: the coalesce window would otherwise fold this save into the
  // other tab's revision and destroy the last copy of it.
  it('keeps the text it overwrites when another writer got there first', async () => {
    const id = await items.create('note', body('mine, first draft'))
    // The other tab saves while this editor is still holding version 1.
    await items.update(id, body('theirs'))

    const version = await items.update(id, body('mine, second draft'), { expectedVersion: 1 })

    expect((await items.get(id))?.body).toEqual(body('mine, second draft'))
    expect(version).toBe(3)
    const history = (await revisions.list(id)).map(
      (entry) => entry.body.content?.[0].content?.[0].text,
    )
    expect(history).toContain('theirs')
    expect(history[0]).toBe('mine, second draft')
  })

  // The history panel calls row 0 "Current" and withholds "Restore this
  // version" from it. When both forced records land in the same millisecond
  // they tie in the index, and the panel offers to restore the text already on
  // screen while presenting the other tab's as current.
  it('puts the surviving text ahead of the text it overwrote, every time', async () => {
    const orderings = new Set<string>()
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await db.items.clear()
      await db.revisions.clear()
      const id = await items.create('note', body('mine'))
      // `record: false` so the dedupe cannot absorb the first forced record.
      await items.update(id, body('theirs'), { record: false })
      await items.update(id, body('mine again'), { expectedVersion: 1 })

      const history = await revisions.list(id)
      orderings.add(history.map((entry) => entry.body.content?.[0].content?.[0].text).join(','))
    }
    expect([...orderings]).toEqual(['mine again,theirs,mine'])
  })

  // The tripwire under the conflict notice: detection is `next !== expected + 1`,
  // so an update that ever stopped incrementing by exactly one would silently
  // switch it off, and only this assertion would notice.
  it('increments the version by exactly one when nobody raced', async () => {
    const id = await items.create('note', body('one'))
    expect(await items.update(id, body('two'), { expectedVersion: 1 })).toBe(2)
    expect(await items.update(id, body('three'), { expectedVersion: 2 })).toBe(3)
  })

  it('does not snapshot anything when no one else has written', async () => {
    const id = await items.create('note', body('one'))
    await items.update(id, body('two'), { expectedVersion: 1 })
    // Coalesced into the single revision the create opened, as before.
    expect(await revisions.list(id)).toHaveLength(1)
  })

  // Resolving quietly here would tell the editor the save succeeded, so it
  // would go on reporting "Stored on this device" with nothing being written.
  // Another tab can trash a document this editor still holds. The write has
  // to land — otherwise the keystrokes after the trash exist only in memory
  // and vanish if the tab closes before anyone restores. The item stays in
  // the trash; App is what tells the writer.
  it('still writes a record that has been moved to the trash', async () => {
    const id = await items.create('note', body('live'))
    await items.remove(id)
    const version = await items.update(id, body('written after trash'))

    const saved = await items.get(id)
    expect(saved?.deletedAt).toBeTypeOf('number')
    expect(saved?.body).toEqual(body('written after trash'))
    expect(version).toBe(2)
    expect(await items.list('note')).toHaveLength(0)
    expect(await items.listTrash()).toHaveLength(1)
  })

  it('reports an update to a record that was purged', async () => {
    const id = await items.create('note', body('one'))
    await items.purge(id)
    await expect(items.update(id, body('two'))).rejects.toThrow(/no longer exists/)
    expect(await items.get(id)).toBeUndefined()
    // ...and records no revision against the record that is gone.
    expect(await revisions.list(id)).toHaveLength(0)
  })

  it('lists every record, including trash, for a lossless dump', async () => {
    const live = await items.create('note', body('live'))
    const trashed = await items.create('page', body('trashed'))
    await items.remove(trashed)

    const all = await items.listAll()
    expect(all.map((record) => record.id).sort()).toEqual([live, trashed].sort())
    expect(all.find((record) => record.id === trashed)?.deletedAt).toBeTypeOf('number')
  })

  it('replaces the database in one shot, keeping ids', async () => {
    await items.create('note', body('old'))
    await items.replaceAll(
      [
        {
          id: 'kept-id',
          kind: 'note',
          body: body('from backup'),
          version: 7,
          createdAt: 1,
          updatedAt: 2,
          pinnedAt: 3,
        },
      ],
      [{ id: 'rev-1', itemId: 'kept-id', body: body('older'), createdAt: 1 }],
    )

    expect(await items.list('note')).toHaveLength(1)
    const saved = await items.get('kept-id')
    expect(saved?.version).toBe(7)
    expect(saved?.pinnedAt).toBe(3)
    expect(await revisions.list('kept-id')).toHaveLength(1)
  })
})

describe('the vault', () => {
  const shut = () => vault.closeVault()

  it('locks: seals the text, empties the body, and deletes every past version', async () => {
    const id = await items.create('note', body('first'), { createdAt: 1 })
    await items.update(id, body('the secret'))
    expect((await revisions.list(id)).length).toBeGreaterThan(0)

    await vault.openVault('harbour lights', [])
    await items.lock(id, body('the secret'))
    const locked = (await items.get(id))!
    expect(locked.body).toEqual(vault.LOCKED_BODY)
    expect(JSON.stringify(locked)).not.toContain('secret')
    expect(await revisions.list(id)).toEqual([])
    expect(await vault.unseal(id, locked.vault!)).toEqual(body('the secret'))
    shut()
  })

  it('takes a chapter’s summary off as it locks it, and gives a locked one none, as only the text is sealed', async () => {
    const id = await items.create('page', body('Chapter one'), { folder: 'Novel' })
    await items.setSummary(id, 'The secret is in the logbook.')
    await items.setStatus(id, 'done')
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('Chapter one'))
    let locked = (await items.get(id))!
    expect(locked.summary).toBeNull()
    expect(JSON.stringify(locked)).not.toContain('logbook')
    // Its status says nothing of what's in it, and stays.
    expect(locked.status).toBe('done')
    await items.setSummary(id, 'Written while locked')
    locked = (await items.get(id))!
    expect(locked.summary).toBeNull()
    shut()
  })

  it('seals each save of a locked document, and keeps no history of it', async () => {
    const id = await items.create('page', body('draft'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('draft'))
    await items.update(id, body('rewritten in private'))
    const saved = (await items.get(id))!
    expect(saved.body).toEqual(vault.LOCKED_BODY)
    expect(await vault.unseal(id, saved.vault!)).toEqual(body('rewritten in private'))
    expect(await revisions.list(id)).toEqual([])

    // With the vault shut there is no key to seal with, so nothing is written in the clear.
    shut()
    await expect(items.update(id, body('typed after it shut'))).rejects.toThrow('The vault is locked.')
    expect((await items.get(id))!.body).toEqual(vault.LOCKED_BODY)
  })

  it('unlocks: the text is stored in the clear again, and the vault field says so', async () => {
    const id = await items.create('note', body('soon public'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('soon public'))
    await items.unlock(id, body('soon public'))
    const open = (await items.get(id))!
    expect(open.vault).toBeNull()
    expect(open.body).toEqual(body('soon public'))
    shut()
  })

  // An unlocked document keeps the text a stale save writes over in its
  // history. A locked one keeps no history, so that edit was simply gone.
  it('keeps the edit a stale save of a locked document writes over, as a locked copy', async () => {
    const id = await items.create('note', body('draft'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('draft'))
    const seeded = (await items.get(id))!.version
    await items.update(id, body('edited on the iPhone')) // synced in, or another tab
    await items.update(id, body('typed on the Mac'), { expectedVersion: seeded, wasLocked: true })

    expect(await vault.unseal(id, (await items.get(id))!.vault!)).toEqual(body('typed on the Mac'))
    const [copy] = (await db.items.toArray()).filter((item) => item.id !== id)
    expect(copy?.unsealed).toMatchObject({ from: id })
    await items.sealCopies()
    expect(await vault.unseal(copy.id, (await items.get(copy.id))!.vault!)).toEqual(body('edited on the iPhone'))
    shut()
  })

  it('won’t duplicate a locked document', async () => {
    const id = await items.create('note', body('one of a kind'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('one of a kind'))
    expect(await items.duplicate(id)).toBeUndefined()
    shut()
  })

  // So a passcode changed on one device counts as a change against an edit on another.
  it('reseals with a newer edit time', async () => {
    const id = await items.create('note', body('kept close'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('kept close'))
    const before = (await items.get(id))!
    await new Promise((resolve) => setTimeout(resolve, 2))
    const { sealed, adopt } = await vault.changePasscode('new harbour', [{ id, vault: before.vault! }])
    await items.reseal(sealed)
    adopt()
    expect((await items.get(id))!.updatedAt).toBeGreaterThan(before.updatedAt)
    shut()
  })

  // Sealing and opening take a moment, in which sync can land another
  // device's edit. Written from the text read before it, that edit was lost.
  it('won’t lock or unlock over a version newer than the one read', async () => {
    const id = await items.create('note', body('read here'))
    await vault.openVault('harbour lights', [])
    const read = (await items.get(id))!.version
    await items.update(id, body('synced in meanwhile'))
    await expect(items.lock(id, body('read here'), read)).rejects.toBeInstanceOf(items.ChangedSince)
    expect((await items.get(id))!.body).toEqual(body('synced in meanwhile'))
    expect((await revisions.list(id)).length).toBeGreaterThan(0)

    await items.lock(id, body('synced in meanwhile'), read + 1)
    const locked = (await items.get(id))!.version
    await items.update(id, body('a locked edit synced in'))
    await expect(items.unlock(id, body('synced in meanwhile'), locked)).rejects.toBeInstanceOf(items.ChangedSince)
    expect(await vault.unseal(id, (await items.get(id))!.vault!)).toEqual(body('a locked edit synced in'))
    shut()
  })

  // A save reads the document, then writes it. Locked in between, by sync or another window, the text was
  // written into the locked document in the clear, where search and sync read it, and into its history.
  it('refuses a save of unlocked text into a document locked between its read and its write', async () => {
    const id = await items.create('note', body('draft'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('draft'))
    const locked = (await items.get(id))!.vault
    await items.unlock(id, body('draft'))
    const seeded = (await items.get(id))!.version
    const kept = await db.revisions.where('itemId').equals(id).count()
    const saving = items.update(id, body('typed as it locked'), { expectedVersion: seeded, wasLocked: false })
    // As sync puts another device's lock: asked for after the save's read, so written before its write.
    await db.items.update(id, { vault: locked, body: vault.LOCKED_BODY, version: seeded + 1 })
    await expect(saving).rejects.toBeInstanceOf(items.LockedElsewhere)
    const stored = (await items.get(id))!
    expect(stored.body).toEqual(vault.LOCKED_BODY)
    expect(await vault.unseal(id, stored.vault!)).toEqual(body('draft'))
    expect(await db.revisions.where('itemId').equals(id).count()).toBe(kept)
    shut()
  })

  // The other way: sealing takes a moment, and a document unlocked in it was shut again over the other device's words.
  it('saves into a document unlocked between its read and its write as the unlocked one it is', async () => {
    const id = await items.create('note', body('draft'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('draft'))
    const seeded = (await items.get(id))!.version
    const saving = items.update(id, body('typed as it opened'), { expectedVersion: seeded, wasLocked: true })
    await db.items.update(id, { vault: null, body: body('opened on the iPhone'), version: seeded + 1 })
    await saving
    const stored = (await items.get(id))!
    expect(stored.vault).toBeNull()
    expect(stored.body).toEqual(body('typed as it opened'))
    expect((await revisions.list(id)).map((kept) => kept.body)).toContainEqual(body('opened on the iPhone'))
    shut()
  })

  // A new passcode takes a second to make. A locked edit synced in meanwhile
  // was resealed from the text before it; one newly locked was left under the
  // old passcode, which the vault then no longer opened.
  it('won’t reseal a document changed, or miss one locked, since the seals were made', async () => {
    const id = await items.create('note', body('kept close'))
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('kept close'))
    const from = [{ id, vault: (await items.get(id))!.vault! }]
    const { sealed } = await vault.changePasscode('new harbour', from)
    await items.update(id, body('a locked edit synced in'))
    await expect(items.reseal(sealed, from)).rejects.toBeInstanceOf(items.ChangedSince)
    expect(await vault.unseal(id, (await items.get(id))!.vault!)).toEqual(body('a locked edit synced in'))

    const again = [{ id, vault: (await items.get(id))!.vault! }]
    const next = await vault.changePasscode('new harbour', again)
    const other = await items.create('note', body('locked elsewhere'))
    await items.lock(other, body('locked elsewhere'))
    await expect(items.reseal(next.sealed, again)).rejects.toBeInstanceOf(items.ChangedSince)
    expect((await items.get(id))!.vault).toEqual(again[0].vault)
    shut()
  })
})

// The audit of 12 December (S2): a locked note's shares and blog posts went into every backup in the clear. They're
// sealed beside its text for files (Item `sealedLinks`), and stay in the clear here, for sync and for stopping a share.
describe('a locked note’s shares and blog posts', () => {
  const share = { slug: 'S'.repeat(22), key: 'K'.repeat(43), owner: 'O'.repeat(43), password: 'tide-and-lantern', createdAt: 1, expiresAt: Date.now() + 86_400_000 }
  const post = { site: 'https://blog.example', id: '42', url: 'https://blog.example/?p=42', edit: 'https://blog.example/wp-admin/post.php?post=42&action=edit', pictures: {} }
  const opened = async (id: string) => {
    const item = (await items.get(id))!
    return item.sealedLinks ? vault.unsealLinks(id, item.sealedLinks) : undefined
  }
  const forget = (id: string) =>
    db.items.where('id').equals(id).modify((item) => {
      delete item.shares
      delete item.posted
    })
  afterEach(() => vault.closeVault())

  async function sharedAndPosted() {
    const id = await items.create('note', body('The ferry leaves at 07:40'))
    await items.setShares(id, [share])
    await items.setPosted(id, post)
    return id
  }

  it('are sealed with its text as it locks, stay in the clear in the library, and the seal goes as it unlocks', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    const locked = (await items.get(id))!
    expect(locked.sealedLinks?.salt).toBe(locked.vault!.salt)
    expect(JSON.stringify(locked.sealedLinks)).not.toContain(share.owner)
    expect(await opened(id)).toEqual({ shares: [share], posted: [post] })
    // What sync sends, and what stopping the share reads (share/index revokeShare), as ever.
    expect(locked).toMatchObject({ shares: [share], posted: [post] })

    await items.unlock(id, body('The ferry leaves at 07:40'))
    const open = (await items.get(id))!
    expect(open).not.toHaveProperty('sealedLinks')
    expect(open).toMatchObject({ shares: [share], posted: [post] })
  })

  it('are sealed again as they change with the vault open, and only if they did', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    // Its share stopped (share/useSharing stopLocked), and it sent to the blog again (fileActions sendToBlog).
    await items.setShares(id, [])
    await items.setPosted(id, { ...post, id: '43' })
    expect(await opened(id)).toEqual({ shares: [], posted: [{ ...post, id: '43' }] })
    // Each time the vault opens (`sealCopies`), not again: sync would send it, and the app's copy write it, for nothing.
    // Its share as the share dialog stores it, in another order than a seal's is read back in.
    await items.setShares(id, [{ expiresAt: share.expiresAt, createdAt: 1, password: share.password, owner: share.owner, key: share.key, slug: share.slug }])
    const rev = (await items.get(id))!.rev
    await items.sealCopies()
    expect((await items.get(id))!.rev).toBe(rev)
  })

  // Found by the check of this fix: a seal left as it was while the shares changed went into every backup in their
  // place, and a restore brought a stopped share back, or lost one made since. A seal is only ever of what's here.
  it('changed with the vault shut, when they can’t be sealed again, lose their seal: a backup holds them as they are', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    vault.closeVault()
    // Stop sharing, from the trash or the share dialog, once the vault has shut behind the note.
    await items.setShares(id, [])
    const stopped = (await items.get(id))!
    expect(stopped).not.toHaveProperty('sealedLinks')
    expect(forBackup(stopped)).toMatchObject({ shares: [], posted: [post] })
    // Sealed again, as they are now, the next time the vault opens.
    await vault.openVault('harbour lights', [{ id, vault: stopped.vault! }])
    await items.sealCopies()
    expect(await opened(id)).toEqual({ shares: [], posted: [post] })
    vault.closeVault()
    await items.setPosted(id, { ...post, id: '43' })
    expect(await items.get(id)).not.toHaveProperty('sealedLinks')
  })

  it('missing in the clear, as after a restore, come back from their seal when the vault opens, or as it unlocks', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    const { vault: sealed } = (await items.get(id))!
    vault.closeVault()
    await forget(id)
    await items.sealCopies()
    expect(await items.get(id)).not.toHaveProperty('shares')
    await vault.openVault('harbour lights', [{ id, vault: sealed! }])
    // As opening the vault does (useOpenDocument answerVault).
    await items.sealCopies()
    expect(await items.get(id)).toMatchObject({ shares: [share], posted: [post] })

    await forget(id)
    await items.unlock(id, body('The ferry leaves at 07:40'))
    const open = (await items.get(id))!
    expect(open).toMatchObject({ shares: [share], posted: [post] })
    expect(open).not.toHaveProperty('sealedLinks')
  })

  it('locked by a Nib before the seal, are sealed the next time the vault opens here', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    await db.items.where('id').equals(id).modify((item) => void delete item.sealedLinks)
    await items.sealCopies()
    expect(await opened(id)).toEqual({ shares: [share], posted: [post] })
  })

  it('are sealed again under a new passcode with its text, from the library, or from their seal where they’re missing', async () => {
    const id = await sharedAndPosted()
    const other = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    await items.lock(other, body('The ferry leaves at 07:40'))
    await forget(other)
    const locked = (await items.listAll()).map((item) => ({ id: item.id, vault: item.vault! }))
    const { sealed, adopt } = await vault.changePasscode('new harbour lights', locked)
    await items.reseal(sealed, locked)
    adopt()
    for (const each of [id, other]) {
      const item = (await items.get(each))!
      expect(item.sealedLinks?.salt).toBe(item.vault!.salt)
      expect(await opened(each)).toEqual({ shares: [share], posted: [post] })
    }
    // Only the new passcode opens them.
    vault.closeVault()
    await vault.openVault('new harbour lights', [{ id, vault: (await items.get(id))!.vault! }])
    expect(await opened(other)).toEqual({ shares: [share], posted: [post] })
  })

  it('are sealed again with Argon2id with its text, a vault from before it opened', async () => {
    // Sealed by Nib 1.10.02, with PBKDF2, under the passcode "tide" (lib/vault.test); its shares in the clear, as it locked them.
    const before = {
      salt: 'gJZGG155czZXOC69NCe8wg',
      sealed: 'd_au8mQrHpBkfMIoKrlYjwA4RJ_wfi_GJlhi05S86_hte5NawbLCck0Ep0ffa1R0RnuEg0pUEstCsK-lIT-_4YoIo33uk5IUP6EZCSa7DeECp39i-CxJ1sQs-C2K1HGSghVIyJ-QVso0KQG1frQnKk0bDPZ3wrkxdCPEdlrqTUhQtFR3',
    }
    await db.items.add({ id: 'doc-1', kind: 'note', body: vault.LOCKED_BODY, version: 1, rev: 1, createdAt: 1, updatedAt: 2, vault: before, shares: [share] })
    const locked = [{ id: 'doc-1', vault: before }]
    expect((await vault.openVault('tide', locked)).old).toBe(true)
    const moved = (await vault.toArgon2id('tide', locked))!
    await items.reseal(moved.sealed, locked, { moved: false })
    moved.adopt()
    const item = (await items.get('doc-1'))!
    expect(item.vault!.salt).not.toBe(before.salt)
    expect(item.sealedLinks?.salt).toBe(item.vault!.salt)
    expect(await opened('doc-1')).toEqual({ shares: [share] })
  })

  it('sealed under a passcode the vault isn’t open to, and not in the library, are left as they are by a change, and said', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('an older passcode', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    const stranded = (await items.get(id))!.sealedLinks
    vault.closeVault()
    await vault.openVault('harbour lights', [])
    // Its text under this passcode, as a change made on a Nib before the seal leaves it, and its shares not here.
    await db.items.where('id').equals(id).modify((item) => {
      item.vault = undefined
    })
    await items.lock(id, body('The ferry leaves at 07:40'))
    await db.items.where('id').equals(id).modify((item) => {
      item.sealedLinks = stranded
      delete item.shares
      delete item.posted
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    onTestFinished(() => warn.mockRestore())
    const locked = [{ id, vault: (await items.get(id))!.vault! }]
    const { sealed, adopt } = await vault.changePasscode('new harbour lights', locked)
    await items.reseal(sealed, locked)
    adopt()
    expect((await items.get(id))!.sealedLinks).toEqual(stranded)
    expect(warn).toHaveBeenCalled()
  })

  // Deleting it for good stops its shares (share/index stopSharing, from the Trash), from what the library holds: with
  // the vault shut, as before, they're still there to stop.
  it('are still in the library to stop with the vault shut, for a note deleted for good', async () => {
    const id = await sharedAndPosted()
    await vault.openVault('harbour lights', [])
    await items.lock(id, body('The ferry leaves at 07:40'))
    vault.closeVault()
    await items.remove(id)
    expect((await items.listTrash()).find((item) => item.id === id)?.shares).toEqual([share])
  })
})

/** A copy from sync, as sync/engine makes one: locked, empty, waiting for the vault. */
async function copyOf(unsealed: NonNullable<Item['unsealed']>) {
  await db.items.add({ id: 'copy', kind: 'note', body: vault.LOCKED_BODY, version: 1, rev: 1, createdAt: 1, updatedAt: 1, unsealed })
  return 'copy'
}

describe('boxing at launch', () => {
  const kept = new Map<string, string>()
  beforeEach(() => {
    kept.clear()
    vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('looks through the library once, and not at every launch after', async () => {
    const early = await copyOf({ body: body('the first') })
    await items.boxCopiesOnce()
    expect(JSON.stringify(await items.get(early))).not.toContain('the first')
    // Nothing would put one here now: this one only says whether it looked.
    await db.items.add({ id: 'later', kind: 'note', body: vault.LOCKED_BODY, version: 1, rev: 1, createdAt: 2, updatedAt: 2, unsealed: { body: body('the second') } })
    await items.boxCopiesOnce()
    expect(JSON.stringify(await items.get('later'))).toContain('the second')
  })

  it('looks again next launch if a copy couldn’t be boxed', async () => {
    const copy = await copyOf({ body: body('the third') })
    const refused = vi.spyOn(vault, 'box').mockRejectedValueOnce(new Error('no key'))
    await items.boxCopiesOnce()
    refused.mockRestore()
    expect(JSON.stringify(await items.get(copy))).toContain('the third')
    await items.boxCopiesOnce()
    expect(JSON.stringify(await items.get(copy))).not.toContain('the third')
  })
})

describe('copies from sync', () => {
  afterEach(() => vault.closeVault())

  it('seals a copy’s text under its own id once the vault is open', async () => {
    const id = await copyOf({ body: body('the other edit') })
    await vault.openVault('harbour lights', [])
    await items.sealCopies()
    const sealed = (await items.get(id))!
    expect(sealed.unsealed).toBeUndefined()
    expect(sealed.body).toEqual(vault.LOCKED_BODY)
    expect(await vault.unseal(id, sealed.vault!)).toEqual(body('the other edit'))
    expect(sealed.rev).toBe(2)
  })

  it('reseals a copy of another note’s seal under its own id', async () => {
    const original = await items.create('note', body('the losing edit'))
    await vault.openVault('harbour lights', [])
    await items.lock(original, body('the losing edit'))
    const id = await copyOf({ vault: (await items.get(original))!.vault!, from: original })
    await items.sealCopies()
    expect(await vault.unseal(id, (await items.get(id))!.vault!)).toEqual(body('the losing edit'))
  })

  it('leaves a copy whose seal this vault can’t open', async () => {
    await vault.openVault('another passcode', [])
    const elsewhere = await vault.seal('original', body('not ours'))
    vault.closeVault()
    const id = await copyOf({ vault: elsewhere, from: 'original' })
    await vault.openVault('harbour lights', [])
    await items.sealCopies()
    expect((await items.get(id))!.unsealed).toEqual({ vault: elsewhere, from: 'original' })
  })

  // Kept in the clear until the vault next opened here: in the library,
  // every backup and the app's file.
  it('keeps an edit a lock beat boxed, not in the clear, until the vault seals it', async () => {
    const id = await items.addCopy('note', { body: body('the losing edit') })
    const kept = (await items.get(id))!
    expect(JSON.stringify(kept)).not.toContain('losing')
    expect(kept.unsealed).toHaveProperty('box')
    await vault.openVault('harbour lights', [])
    await items.sealCopies()
    expect(await vault.unseal(id, (await items.get(id))!.vault!)).toEqual(body('the losing edit'))
  })

  it('keeps what a beaten edit had attached in an unlocked note of its own, since the locked copy can’t hold it', async () => {
    const file = { id: '7b0f6f0e-3c1d-4c0a-9d43-0a4f5a3b2c1d', type: 'application/pdf', size: 2000 }
    const edit: JSONContent = { type: 'doc', content: [...body('the losing edit').content!, { type: 'attachment', attrs: { file, name: 'report.pdf' } }, { type: 'attachment', attrs: { file: null, name: 'gone.pdf' } }] }
    const id = await items.addCopy('page', { body: edit })
    const [files, ...others] = (await db.items.toArray()).filter((item) => item.id !== id)
    expect(others).toEqual([])
    expect(files).toMatchObject({ kind: 'note', version: 1, rev: 1 })
    expect(files.vault ?? files.unsealed ?? files.deviceOnly).toBeUndefined()
    expect(files.body.content!.filter((block) => block.type === 'attachment')).toEqual([{ type: 'attachment', attrs: { file, name: 'report.pdf' } }])
    expect(titleOf(files.body)).toBe('Files from a locked note')
    // The copy itself is sealed with their names alone, as any locked note would be.
    await vault.openVault('harbour lights', [])
    await items.sealCopies()
    const sealed = (await vault.unseal(id, (await items.get(id))!.vault!))!
    expect(sealed.content!.slice(-2)).toEqual([{ type: 'attachment', attrs: { file: null, name: 'report.pdf' } }, { type: 'attachment', attrs: { file: null, name: 'gone.pdf' } }])
  })

  it('makes no such note for an edit with nothing attached, or with names alone, or for a copy of a seal; and one that’s this device’s only with its copy', async () => {
    await items.addCopy('note', { body: body('the losing edit') })
    await items.addCopy('note', { body: { type: 'doc', content: [{ type: 'attachment', attrs: { file: null, name: 'gone.pdf' } }] } })
    await items.addCopy('note', { vault: { salt: 'S'.repeat(22), sealed: 'A'.repeat(40) }, from: 'original' })
    expect((await db.items.toArray()).filter((item) => !item.unsealed)).toEqual([])
    expect((await db.items.toArray()).some((item) => item.deviceOnly)).toBe(false)

    await db.items.clear()
    const file = { id: '7b0f6f0e-3c1d-4c0a-9d43-0a4f5a3b2c1d', type: 'application/pdf', size: 2000 }
    await items.addCopy('note', { body: { type: 'doc', content: [{ type: 'attachment', attrs: { file, name: 'report.pdf' } }] } }, true)
    expect((await db.items.toArray()).map((item) => [Boolean(item.unsealed), item.deviceOnly])).toEqual(expect.arrayContaining([[true, true], [false, true]]))
    expect(await db.items.count()).toBe(2)
  })

  it('boxes a copy an earlier Nib left in the clear', async () => {
    const id = await copyOf({ body: body('left in the clear') })
    await items.boxCopies()
    expect(JSON.stringify(await items.get(id))).not.toContain('left in the clear')
    await vault.openVault('harbour lights', [])
    await items.sealCopies()
    expect(await vault.unseal(id, (await items.get(id))!.vault!)).toEqual(body('left in the clear'))
  })

  it('leaves a box this device can’t open', async () => {
    const id = await copyOf({ box: 'C'.repeat(40) })
    await vault.openVault('harbour lights', [])
    await items.sealCopies()
    expect((await items.get(id))!.unsealed).toEqual({ box: 'C'.repeat(40) })
  })

  it('won’t duplicate a copy', async () => {
    const id = await copyOf({ body: body('the other edit') })
    expect(await items.duplicate(id)).toBeUndefined()
  })
})

describe('a live query', () => {
  it('hands a live query the same objects for the rows a save left alone', async () => {
    await items.create('note', body('Left alone'), { id: 'left', updatedAt: 1, createdAt: 1 })
    await items.create('note', body('Edited'), { id: 'edited', updatedAt: 2, createdAt: 2 })
    const seen: Item[][] = []
    const watching = liveQuery(() => items.listAll()).subscribe((rows) => seen.push(rows))
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))
    await items.update('edited', body('Edited again'))
    await vi.waitFor(() => expect(seen.at(-1)!.find((row) => row.id === 'edited')!.version).toBe(2))
    watching.unsubscribe()

    const [before, after] = [seen[0], seen.at(-1)!].map((rows) => rows.find((row) => row.id === 'left')!)
    expect(after).toBe(before)
    expect(after.body).toBe(before.body)
  })
})

describe('items.createMany', () => {
  it('makes each document as create would, with its first version', async () => {
    await items.createMany([
      { kind: 'note', body: body('one'), id: 'one', createdAt: 5, updatedAt: 9, pinnedAt: 7 },
      { kind: 'page', body: body('two'), id: 'two', createdAt: 6 },
    ])
    const made = (await items.listAll()).sort((a, b) => a.id.localeCompare(b.id))
    expect(made.map(({ id, kind, version, rev, createdAt, updatedAt, pinnedAt }) => ({ id, kind, version, rev, createdAt, updatedAt, pinnedAt }))).toEqual([
      { id: 'one', kind: 'note', version: 1, rev: 1, createdAt: 5, updatedAt: 9, pinnedAt: 7 },
      { id: 'two', kind: 'page', version: 1, rev: 1, createdAt: 6, updatedAt: 6, pinnedAt: undefined },
    ])
    expect((await revisions.list('one')).map((version) => version.createdAt)).toEqual([9])
    expect((await revisions.list('two')).map((version) => version.createdAt)).toEqual([6])
  })

  it('tells a live query once', async () => {
    let emitted = 0
    const watching = liveQuery(() => items.listAll()).subscribe(() => emitted++)
    await vi.waitFor(() => expect(emitted).toBe(1))
    await items.createMany(Array.from({ length: 40 }, (_, i) => ({ kind: 'note' as const, body: body(`n${i}`), id: `n${i}`, createdAt: i })))
    await vi.waitFor(() => expect(emitted).toBeGreaterThan(1))
    await new Promise((resolve) => setTimeout(resolve, 80))
    watching.unsubscribe()
    expect(emitted).toBe(2)
  })
})

// Sync applies what it pulls in a transaction of its own, and when one of those ends Dexie reads every row afresh:
// each a new object, so every cache kept by a body (lib/text, lib/writtenHere, lib/links) missed and every card redrew.
describe('rows a write left alone, across a fresh read of them all', () => {
  const of = (rows: Item[], id: string) => rows.find((row) => row.id === id)!
  const row = (id: string, more: Partial<Item> = {}): Item => ({ id, kind: 'note', body: body(id), version: 1, rev: 1, createdAt: 1, updatedAt: 1, ...more })

  it('are the objects they were, and the rest as read: changed, new, or gone', () => {
    const before = [row('same'), row('edited'), row('filed'), row('gone')]
    const read = [row('new'), row('same'), row('edited', { version: 2, rev: 2, updatedAt: 2 }), row('filed', { rev: 2, folder: 'Drafts' })]
    const kept = items.keepSame(before, read)
    expect(kept.map((item) => item.id)).toEqual(['new', 'same', 'edited', 'filed'])
    expect(of(kept, 'same')).toBe(of(before, 'same'))
    expect(of(kept, 'edited')).toBe(of(read, 'edited'))
    expect(of(kept, 'filed')).toBe(of(read, 'filed'))
    expect(of(kept, 'new')).toBe(of(read, 'new'))
  })

  it('are the list it was, when nothing in it has changed', () => {
    const before = [row('one'), row('two')]
    expect(items.keepSame(before, [row('one'), row('two')])).toBe(before)
    expect(items.keepSame(before, [row('two'), row('one')])).not.toBe(before)
    expect(items.keepSame(undefined, before)).toBe(before)
  })

  it('are told by all three of `rev`, `version` and `updatedAt`: a backup restored can bring an older text under the same two', () => {
    const before = [row('restored', { version: 3, rev: 3, updatedAt: 30 })]
    const read = [row('restored', { version: 3, rev: 3, updatedAt: 20 })]
    expect(items.keepSame(before, read)[0]).toBe(read[0])
  })

  it('are kept through a write made in a transaction of its own, which has every row read afresh', async () => {
    const untouched = await items.create('note', body('Untouched'))
    const changed = await items.create('note', body('As it was'))
    const reads: Item[][] = []
    const kept: Item[][] = []
    const live = liveQuery(() => items.listAll()).subscribe((rows) => {
      reads.push(rows)
      kept.push(items.keepSame(kept.at(-1), rows))
    })
    try {
      await vi.waitFor(() => expect(reads).toHaveLength(1))
      await db.transaction('rw', db.items, () => db.items.update(changed, { body: body('Changed there'), version: 2, rev: 2, updatedAt: Date.now() + 1 }))
      await vi.waitFor(() => expect(reads).toHaveLength(2))
      // Dexie's doing, and the reason for this.
      expect(of(reads[1], untouched)).not.toBe(of(reads[0], untouched))
      expect(of(kept[1], untouched)).toBe(of(kept[0], untouched))
      expect(of(kept[1], changed).body).toEqual(body('Changed there'))
    } finally {
      live.unsubscribe()
    }
  })
})
