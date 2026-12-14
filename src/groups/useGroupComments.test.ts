// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/react'
import { nibExtensions } from '../editor/extensions'
import { db } from '../db/db'
import * as items from '../db/items'
import { groupsApi, type GroupsApi } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, previewInvite } from './index'
import { commentOn, sharePiece, sharedPieces } from './pieces'
import { keepMembership, readGroups, replaceGroups } from './store'
import { deliverComments } from './useGroupComments'
import { thisWeek, weekTotal } from './together'
import { localDay } from '../lib/time'

/** Comments on this writer's pieces, made notes to self in their documents (groups/useGroupComments), as Nib does while it's open. */

const body = (...paragraphs: string[]) => ({ type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'The crossing' }] }, ...paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))] })
const nothingOpen = () => ({ activeId: null, editor: null })
const notesIn = (json: unknown) => [...JSON.stringify(json).matchAll(/"noteToSelf","attrs":\{"id":"([^"]+)","text":"([^"]+)"\}/g)].map((match) => match[2])

beforeEach(async () => {
  await db.items.clear()
  await replaceGroups({})
})

async function shared() {
  const api = groupsApi('https://sync.test', fakeGroupServer().fetcher)
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  await keepMembership(ada)
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  const id = await items.create('page', body('The ferry left at dawn.', 'Nobody waved from the pier.'))
  await sharePiece(api, ada, { id, kind: 'page', body: (await db.items.get(id))!.body }, 'plus')
  const [piece] = await sharedPieces(api, ben)
  return { api, ada, ben, id, piece }
}

describe('comments on this writer’s pieces', () => {
  it('become notes to self at their passages, by name, in a document not open, once', async () => {
    const { api, ben, id, piece } = await shared()
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    await deliverComments(api, nothingOpen)
    expect(notesIn((await db.items.get(id))!.body)).toEqual(['Ben: Say why not?'])
    await deliverComments(api, nothingOpen)
    expect(notesIn((await db.items.get(id))!.body)).toEqual(['Ben: Say why not?'])
    expect(Object.values(readGroups())[0].seen).toBeGreaterThan(0)
  })

  it('aren’t made in a document deleted, or locked', async () => {
    const { api, ben, id, piece } = await shared()
    await db.items.update(id, { deletedAt: Date.now() })
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    await deliverComments(api, nothingOpen)
    expect(notesIn((await db.items.get(id))!.body)).toEqual([])
  })
})

describe('this writer’s week', () => {
  it('is sent to each group they’re in as Nib looks, for the group’s total', async () => {
    const { api, ada } = await shared()
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [localDay(Date.now())]: 640 }))
    await deliverComments(api, nothingOpen)
    expect(await weekTotal(api, ada, thisWeek().week)).toBe(640)
  })
})

describe('a comment on a passage the writer has a note on, in the document that’s open', () => {
  it('goes on the rest of the passage through the editor, and the writer’s own note stays (the audit of 2026-11-29)', async () => {
    const { api, ben, id, piece } = await shared()
    const noted = body('The ferry left at dawn.', 'Nobody waved from the pier.')
    noted.content[1].content = [{ type: 'text', text: 'The ferry ' }, { type: 'text', text: 'left at dawn', marks: [{ type: 'noteToSelf', attrs: { id: 'mine', text: 'Ask Mum which year' } }] } as never, { type: 'text', text: '.' }]
    const editor = new Editor({ extensions: nibExtensions(true), content: noted })
    await commentOn(api, ben, piece.id, { quote: 'The ferry left at dawn.', text: 'Lovely opening.' })
    await commentOn(api, ben, piece.id, { quote: 'left at dawn', text: 'When?' })
    await deliverComments(api, () => ({ activeId: id, editor }))
    expect(notesIn(editor.getJSON()).sort()).toEqual(['Ask Mum which year', 'Ben: Lovely opening.', 'Ben: Lovely opening.'])
    editor.destroy()
  })
})

// The audit of 12 December (B6): a comment for a piece not open was written into the piece as it was read, over an edit
// sync brought in from another device between, with nothing of that edit kept on this device.
describe('a comment for a piece that isn’t open', () => {
  it('goes into it as it is when it’s written, keeping an edit from another device that came while it was placed', async () => {
    const { api, ben, id, piece } = await shared()
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    const read = db.items.get.bind(db.items)
    let done = false
    const get = vi.spyOn(db.items, 'get').mockImplementation((async (key: string) => {
      const found = await read(key)
      if (key === id && !done) {
        done = true
        // Brought in by sync just after the piece was read.
        await db.items.where('id').equals(id).modify((item) => {
          item.body = body('The ferry left at dawn.', 'Nobody waved from the pier.', 'From the Mac.')
          item.version += 1
        })
      }
      return found
    }) as never)
    await deliverComments(api, nothingOpen)
    get.mockRestore()
    const stored = (await db.items.get(id))!.body
    expect(JSON.stringify(stored)).toContain('From the Mac.')
    expect(notesIn(stored)).toEqual(['Ben: Say why not?'])
  })
})

// The audit of 12 December (B7): which document was open was read once, before the wait for the server. Opened during
// it, the piece had the comment written under its editor, whose next save said "Also edited elsewhere" over the
// writer's own note, and the comment, marked seen, was left only in History.
describe('a comment for the piece opened while Nib waited for the server', () => {
  /** The api, with `then` done once the comments have been asked for: the writer opening something meanwhile. */
  const waiting = (api: GroupsApi, then: () => void): GroupsApi => ({
    ...api,
    commentsFor: async (...args) => {
      const answer = await api.commentsFor(...args)
      then()
      return answer
    },
  })

  it('goes in through its editor, once that’s the one on screen, and the library isn’t written under it', async () => {
    const { api, ben, id, piece } = await shared()
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    const { version } = (await db.items.get(id))!
    const editor = new Editor({ extensions: nibExtensions(true), content: (await db.items.get(id))!.body })
    let open: { activeId: string | null; editor: Editor | null } = { activeId: null, editor: null }
    await deliverComments(waiting(api, () => (open = { activeId: id, editor })), () => open)
    expect(notesIn(editor.getJSON())).toEqual(['Ben: Say why not?'])
    expect((await db.items.get(id))!.version).toBe(version)
    editor.destroy()
  })

  it('waits, unseen, while its editor isn’t yet the one on screen, and goes in through it next time', async () => {
    const { api, ben, id, piece } = await shared()
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    const { version } = (await db.items.get(id))!
    // Opened, but the editor on the page is still the last document's.
    let open: { activeId: string | null; editor: Editor | null } = { activeId: null, editor: null }
    await deliverComments(waiting(api, () => (open = { activeId: id, editor: null })), () => open)
    expect((await db.items.get(id))!.version).toBe(version)
    expect(Object.values(readGroups())[0].seen ?? 0).toBe(0)

    const editor = new Editor({ extensions: nibExtensions(true), content: (await db.items.get(id))!.body })
    await deliverComments(api, () => ({ activeId: id, editor }))
    expect(notesIn(editor.getJSON())).toEqual(['Ben: Say why not?'])
    expect(Object.values(readGroups())[0].seen).toBeGreaterThan(0)
    editor.destroy()
  })

  // A locked note left open with the vault shut has no editor, for as long as it's open: waited for, its group's
  // comments were never seen, and a note the writer took off another piece came back at every look (the check of the 12 December fixes).
  it('doesn’t wait for the editor of a piece that’s locked, or gone: it’s still read in the group', async () => {
    const { api, ben, id, piece } = await shared()
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    await db.items.update(id, { vault: { salt: 's', sealed: 'x', nth: 1 } } as never)
    await deliverComments(api, () => ({ activeId: id, editor: null }))
    expect(Object.values(readGroups())[0].seen).toBeGreaterThan(0)
  })

  it('isn’t made in a read-only piece that’s open, through its editor', async () => {
    const { api, ben, id, piece } = await shared()
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    await items.setReadOnly(id, true)
    const editor = new Editor({ extensions: nibExtensions(true), content: (await db.items.get(id))!.body, editable: false })
    await deliverComments(api, () => ({ activeId: id, editor }))
    expect(notesIn(editor.getJSON())).toEqual([])
    expect(Object.values(readGroups())[0].seen).toBeGreaterThan(0)
    editor.destroy()
  })
})
