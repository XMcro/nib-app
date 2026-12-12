// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/react'
import { nibExtensions } from '../editor/extensions'
import { db } from '../db/db'
import * as items from '../db/items'
import { groupsApi } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, previewInvite } from './index'
import { commentOn, sharePiece, sharedPieces } from './pieces'
import { keepMembership, readGroups, replaceGroups } from './store'
import { deliverComments } from './useGroupComments'
import { thisWeek, weekTotal } from './together'
import { localDay } from '../lib/time'

/** Comments on this writer's pieces, made notes to self in their documents (groups/useGroupComments), as Nib does while it's open. */

const body = (...paragraphs: string[]) => ({ type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'The crossing' }] }, ...paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))] })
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
    await deliverComments(api, { activeId: null, editor: null })
    expect(notesIn((await db.items.get(id))!.body)).toEqual(['Ben: Say why not?'])
    await deliverComments(api, { activeId: null, editor: null })
    expect(notesIn((await db.items.get(id))!.body)).toEqual(['Ben: Say why not?'])
    expect(Object.values(readGroups())[0].seen).toBeGreaterThan(0)
  })

  it('aren’t made in a document deleted, or locked', async () => {
    const { api, ben, id, piece } = await shared()
    await db.items.update(id, { deletedAt: Date.now() })
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    await deliverComments(api, { activeId: null, editor: null })
    expect(notesIn((await db.items.get(id))!.body)).toEqual([])
  })
})

describe('this writer’s week', () => {
  it('is sent to each group they’re in as Nib looks, for the group’s total', async () => {
    const { api, ada } = await shared()
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [localDay(Date.now())]: 640 }))
    await deliverComments(api, { activeId: null, editor: null })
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
    await deliverComments(api, { activeId: id, editor })
    expect(notesIn(editor.getJSON()).sort()).toEqual(['Ask Mum which year', 'Ben: Lovely opening.', 'Ben: Lovely opening.'])
    editor.destroy()
  })
})
