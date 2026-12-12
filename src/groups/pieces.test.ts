// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/react'
import { groupsApi, MOST_COMMENTS, MOST_PIECE, MOST_PIECES } from './api'
import { sealIn } from './crypto'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, openGroup, previewInvite } from './index'
import { commentOn, notesFrom, pieceIdFor, pieceOf, placeNote, readPiece, sharePiece, sharedPieces, unsharePiece } from './pieces'

/** Pieces shared in a writing group, comments on their passages, and those comments made notes to self in the writer's document. */

const doc = (...paragraphs: string[]): JSONContent => ({
  type: 'doc',
  content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'The crossing' }] }, ...paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))],
})
const item = (body: JSONContent, id = 'doc-1', kind: 'note' | 'page' = 'page') => ({ id, kind, body })

async function two() {
  const server = fakeGroupServer()
  const api = groupsApi('https://sync.test', server.fetcher)
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  return { api, ada, ben, server }
}

describe('a piece', () => {
  it('is a document’s title and its text, block by block, without notes to self', () => {
    const body = doc('The ferry left at dawn.', 'Nobody waved.')
    ;(body.content![1].content![0] as JSONContent).marks = [{ type: 'noteToSelf', attrs: { id: 'n', text: 'check the tide' } }]
    expect(pieceOf(item(body))).toEqual({ title: 'The crossing', blocks: [{ t: 'h', text: 'The crossing' }, { t: 'p', text: 'The ferry left at dawn.' }, { t: 'p', text: 'Nobody waved.' }], words: 9 })
    expect(JSON.stringify(pieceOf(item(body)))).not.toContain('tide')
    // A note's first line is its title, as a paragraph.
    expect(pieceOf(item(body, 'doc-1', 'note')).title).toBe('The crossing')
  })

  it('has the same id on every one of the writer’s devices, its own in each group, and no one else can say which document it is', async () => {
    const { ada, ben } = await two()
    expect(await pieceIdFor(ada, 'doc-1')).toBe(await pieceIdFor({ ...ada }, 'doc-1'))
    expect(await pieceIdFor(ada, 'doc-1')).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(await pieceIdFor(ada, 'doc-2')).not.toBe(await pieceIdFor(ada, 'doc-1'))
    expect(await pieceIdFor(ben, 'doc-1')).not.toBe(await pieceIdFor(ada, 'doc-1'))
  })
})

describe('sharing a piece', () => {
  it('with Plus, it’s read by the group as it was shared, and shared again in place', async () => {
    const { api, ada, ben, server } = await two()
    await sharePiece(api, ada, item(doc('The ferry left at dawn.')), 'plus')
    const [listed] = await sharedPieces(api, ben)
    expect(listed).toMatchObject({ title: 'The crossing', author: ada.member, comments: 0, mine: false })
    expect((await readPiece(api, ben, listed.id)).blocks.map((block) => block.text)).toEqual(['The crossing', 'The ferry left at dawn.'])

    await sharePiece(api, ada, item(doc('The ferry left at noon.')), 'plus')
    expect((await sharedPieces(api, ben)).length).toBe(1)
    expect((await readPiece(api, ben, listed.id)).blocks[1].text).toBe('The ferry left at noon.')
    expect(server.seen.join('\n')).not.toContain('ferry')
    await expect(sharePiece(api, ada, item(doc('x'), 'doc-2'), 'none')).rejects.toMatchObject({ status: 403 })
  })

  it('stops, by its author, comments and all', async () => {
    const { api, ada, ben } = await two()
    await sharePiece(api, ada, item(doc('The ferry left at dawn.')), 'plus')
    await unsharePiece(api, ada, 'doc-1')
    expect(await sharedPieces(api, ben)).toEqual([])
  })
})

describe('a comment on a passage', () => {
  it('is read by the group with the passage it’s on, and made a note to self there in the writer’s document, once', async () => {
    const { api, ada, ben } = await two()
    const body = doc('The ferry left at dawn.', 'Nobody waved from the pier.')
    await sharePiece(api, ada, item(body), 'plus')
    const [piece] = await sharedPieces(api, ben)
    await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: 'Say why not?' })
    expect((await readPiece(api, ada, piece.id)).comments).toEqual([expect.objectContaining({ author: ben.member, quote: 'Nobody waved', text: 'Say why not?' })])

    const { notes, seen } = await notesFrom(api, ada, ['doc-1'], async () => new Map([[ben.member, 'Ben']]))
    expect(notes).toEqual([{ document: 'doc-1', quote: 'Nobody waved', note: { id: expect.stringMatching(new RegExp(`^${ada.group}-\\d+$`)), text: 'Ben: Say why not?' } }])
    const placed = placeNote(item(body), notes[0].quote, notes[0].note)
    expect(placed).not.toBeNull()
    const marked = JSON.stringify(placed)
    expect(marked).toContain('"text":"Nobody waved"')
    expect(marked).toContain('Ben: Say why not?')
    // Placed already: not again.
    expect(placeNote({ ...item(body), body: placed as JSONContent }, notes[0].quote, notes[0].note)).toBe('there')
    // Told once: the next ask, after `seen`, brings nothing.
    expect((await notesFrom(api, { ...ada, seen }, ['doc-1'], async () => new Map())).notes).toEqual([])
  })

  it('on a passage since rewritten, finds nowhere to go, and is still read in the group', async () => {
    const { api, ada, ben } = await two()
    await sharePiece(api, ada, item(doc('The ferry left at dawn.')), 'plus')
    const [piece] = await sharedPieces(api, ben)
    await commentOn(api, ben, piece.id, { quote: 'left at dawn', text: 'lovely' })
    const { notes } = await notesFrom(api, ada, ['doc-1'], async () => new Map([[ben.member, 'Ben']]))
    expect(placeNote(item(doc('The boat sailed at noon.')), notes[0].quote, notes[0].note)).toBeNull()
  })
})

describe('someone blocked in a group', () => {
  it('has their pieces and comments kept from the writer who blocked them, nor made notes to self, and no one else’s', async () => {
    const { api, ada, ben } = await two()
    const blocking = { ...ada, blocked: [ben.member] }
    await sharePiece(api, ben, item(doc('A rude piece.'), 'doc-b'), 'plus')
    await sharePiece(api, ada, item(doc('The ferry left at dawn.')), 'plus')
    expect((await sharedPieces(api, blocking)).map((one) => one.title)).toEqual(['The crossing'])
    expect((await sharedPieces(api, blocking)).every((one) => one.mine)).toBe(true)
    expect((await sharedPieces(api, ada)).length).toBe(2)

    const mine = (await sharedPieces(api, ada)).find((one) => one.mine)!
    await commentOn(api, ben, mine.id, { quote: 'the ferry', text: 'something unkind' })
    expect((await readPiece(api, blocking, mine.id)).comments).toEqual([])
    expect((await readPiece(api, ada, mine.id)).comments.length).toBe(1)
    const told = await notesFrom(api, blocking, ['doc-1'], async () => new Map([[ben.member, 'Ben']]))
    expect(told.notes).toEqual([])
    // Gone past, so not made a note once unblocked either.
    expect(told.seen).toBeGreaterThan(0)
  })
})

/** The audit of 2026-11-29: answers larger than a first cap of 64,000 bytes, pieces that aren't a piece, and a note already on the passage. */
describe('a piece as large as one may be', () => {
  it('opens with far more comments than a dozen, and each comes back as a note', async () => {
    const { api, ada, ben } = await two()
    await sharePiece(api, ada, item(doc('The ferry left at dawn.', 'Nobody waved.')), 'plus')
    const [piece] = await sharedPieces(api, ben)
    for (let n = 0; n < 30; n++) await commentOn(api, ben, piece.id, { quote: 'Nobody waved', text: `Comment ${n}` })
    expect((await readPiece(api, ben, piece.id)).comments).toHaveLength(30)
    expect((await notesFrom(api, ada, ['doc-1'], async () => new Map())).notes).toHaveLength(30)
  })

  it('opens at 20,000 words', async () => {
    const { api, ada, ben } = await two()
    const words = Array.from({ length: 20_000 }, (_, i) => `word${i % 10}`).join(' ')
    await sharePiece(api, ada, item(doc(words)), 'plus')
    const [piece] = await sharedPieces(api, ben)
    expect((await readPiece(api, ben, piece.id)).words).toBeGreaterThan(20_000)
  })

  /** An answer of `bytes` for whatever is asked, by a server that isn't the real one. */
  const answering = (ada: Parameters<typeof sharePiece>[1], bytes: number, wrap: (filler: string) => unknown) => {
    const shell = JSON.stringify(wrap(''))
    const text = JSON.stringify(wrap('A'.repeat(bytes - shell.length)))
    return { api: groupsApi('https://sync.test', async () => new Response(text, { status: 200, headers: { 'Content-Type': 'application/json' } })), ada, text }
  }

  it('is read up to the most the server may answer, for each of the three', async () => {
    const { ada } = await two()
    const piece = answering(ada, MOST_PIECE, (body) => ({ id: 'p', author: 'a', title: 't', body, updated: 1, comments: [] }))
    expect((await piece.api.piece(ada, 'p')).body.length).toBeGreaterThan(MOST_PIECE - 200)
    const list = answering(ada, MOST_PIECES, (title) => ({ pieces: [{ id: 'p', author: 'a', title, size: 1, updated: 1, comments: 0 }] }))
    expect((await list.api.pieces(ada)).pieces).toHaveLength(1)
    const page = answering(ada, MOST_COMMENTS, (body) => ({ comments: [{ id: 1, piece: 'p', author: 'a', body, at: 1 }], more: false }))
    expect((await page.api.commentsFor(ada, 0)).comments).toHaveLength(1)
  })

  it('past that is an error said, not an answer with nothing in it', async () => {
    const { ada } = await two()
    const piece = answering(ada, MOST_PIECE + 1, (body) => ({ id: 'p', author: 'a', title: 't', body, updated: 1, comments: [] }))
    await expect(piece.api.piece(ada, 'p')).rejects.toThrow('too large')
    const list = answering(ada, MOST_PIECES + 1, (title) => ({ pieces: [{ id: 'p', author: 'a', title, size: 1, updated: 1, comments: 0 }] }))
    await expect(list.api.pieces(ada)).rejects.toThrow('too large')
    const page = answering(ada, MOST_COMMENTS + 1, (body) => ({ comments: [{ id: 1, piece: 'p', author: 'a', body, at: 1 }], more: false }))
    await expect(page.api.commentsFor(ada, 0)).rejects.toThrow('too large')
    // And any other answer is still held to the small size.
    const group = answering(ada, 64_001, (title) => ({ me: 'a', title, prompt: false, members: [], invite: null }))
    await expect(group.api.read(ada)).rejects.toThrow('too large')
  })

  it('whose answer isn’t one at all is read as no pieces and no comments', async () => {
    const { ada } = await two()
    const api = groupsApi('https://sync.test', async () => new Response('{}', { status: 200 }))
    expect(await sharedPieces(api, ada)).toEqual([])
    expect((await readPiece(api, ada, 'p')).comments).toEqual([])
    expect(await notesFrom(api, { ...ada, seen: 4 }, [], async () => new Map())).toEqual({ notes: [], seen: 4 })
  })

  it('whose list gives something else for a number is listed with none', async () => {
    const { ada } = await two()
    const api = groupsApi('https://sync.test', async () => Response.json({ pieces: [{ id: 'p', author: 'a', title: 'x', size: 1, updated: { boom: 1 }, comments: { boom: 1 } }] }))
    expect(await sharedPieces(api, ada)).toMatchObject([{ id: 'p', comments: 0, updated: 0 }])
    const piece = groupsApi('https://sync.test', async () => Response.json({ id: 'p', author: 'a', title: 'x', body: 'x', updated: 'never', comments: [] }))
    expect((await readPiece(piece, ada, 'p')).updated).toBe(0)
  })

  it('has a comment’s quote and words held to their limits, however long they were sealed', async () => {
    const { api, ada, ben } = await two()
    await sharePiece(api, ada, item(doc('The ferry left at dawn.')), 'plus')
    const [piece] = await sharedPieces(api, ben)
    await api.comment(ben, piece.id, await sealIn(ben.key, `comment/${piece.id}/${ben.member}`, { quote: 'q'.repeat(5_000), text: 'w'.repeat(9_000) }))
    const [comment] = (await readPiece(api, ada, piece.id)).comments
    expect([comment.quote.length, comment.text.length]).toEqual([600, 2_000])
    const { notes } = await notesFrom(api, ada, ['doc-1'], async () => new Map([[ben.member, 'Ben']]))
    expect([notes[0].quote.length, notes[0].note.text.length]).toEqual([600, 'Ben: '.length + 2_000])
  })
})

describe('a piece that isn’t one', () => {
  const PIECE = 'AAAAAAAAAAAAAAAAAAAAAA'
  const sealedAs = async (ada: Parameters<typeof sharePiece>[1], title: unknown, text: unknown) => ({
    title: await sealIn(ada.key, `piece-title/${PIECE}/${ada.member}`, title),
    body: await sealIn(ada.key, `piece/${PIECE}/${ada.member}`, text),
    jws: 'plus',
  })

  it('is listed under “?” when its title isn’t words', async () => {
    const { api, ada, ben } = await two()
    for (const title of [{ boom: 1 }, 7, null, ['a'], true]) {
      await api.share(ada, PIECE, await sealedAs(ada, title, { title: 'x', blocks: [], words: 0 }))
      expect((await sharedPieces(api, ben)).map((one) => one.title)).toEqual(['?'])
    }
  })

  it('opens as its title alone, or “?”, when its text isn’t blocks of words', async () => {
    const { api, ada, ben } = await two()
    for (const text of [{ title: 'Mine', blocks: 'nope', words: Number.NaN }, { title: 'Mine', blocks: { 0: 'x' }, words: 'many' }, { title: 'Mine' }]) {
      await api.share(ada, PIECE, await sealedAs(ada, 'Mine', text))
      expect(await readPiece(api, ben, PIECE)).toMatchObject({ title: 'Mine', blocks: [], words: 0 })
    }
    for (const text of ['words', 7, ['a'], { title: { boom: 1 }, blocks: [] }]) {
      await api.share(ada, PIECE, await sealedAs(ada, 'Mine', text))
      expect(await readPiece(api, ben, PIECE)).toMatchObject({ title: '?', blocks: [], words: 0 })
    }
  })

  it('keeps the blocks that are words, and leaves out what isn’t', async () => {
    const { api, ada, ben } = await two()
    const blocks = [{ t: 'h', text: 'A heading' }, null, 'loose', { t: 'x', text: 'no such block' }, { t: 'p', text: { boom: 1 } }, { t: 'p', text: 'A paragraph' }, { t: 'p' }]
    await api.share(ada, PIECE, await sealedAs(ada, 'Mine', { title: 'Mine', blocks, words: Number.POSITIVE_INFINITY }))
    const read = await readPiece(api, ben, PIECE)
    expect(read.blocks).toEqual([{ t: 'h', text: 'A heading' }, { t: 'p', text: 'A paragraph' }])
    expect(read.words).toBe(0)
  })
})

describe('a comment made a note where the writer has a note already', () => {
  const noted = (): JSONContent => ({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'The crossing' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'The ferry ' },
          { type: 'text', text: 'left at dawn', marks: [{ type: 'noteToSelf', attrs: { id: 'mine', text: 'Ask Mum which year this was' } }] },
          { type: 'text', text: '. Nobody waved.' },
        ],
      },
    ],
  })
  /** Each note in a document, with the text it's on. */
  const notesIn = (body: JSONContent) => {
    const out = new Map<string, { text: string; on: string }>()
    const walk = (node: JSONContent) => {
      for (const mark of node.marks ?? []) if (mark.type === 'noteToSelf') out.set(String(mark.attrs?.id), { text: String(mark.attrs?.text), on: (out.get(String(mark.attrs?.id))?.on ?? '') + (node.text ?? '') })
      node.content?.forEach(walk)
    }
    walk(body)
    return Object.fromEntries(out)
  }

  it('goes on the rest of the passage, and the writer’s own note stays', () => {
    const placed = placeNote(item(noted()), 'The ferry left at dawn. Nobody waved.', { id: 'g-1', text: 'Ben: Lovely opening.' }) as JSONContent
    expect(notesIn(placed)).toEqual({ mine: { text: 'Ask Mum which year this was', on: 'left at dawn' }, 'g-1': { text: 'Ben: Lovely opening.', on: 'The ferry . Nobody waved.' } })
  })

  it('isn’t placed on a passage that’s all the writer’s note: it’s still read in the group', () => {
    expect(placeNote(item(noted()), 'left at dawn', { id: 'g-1', text: 'Ben: When?' })).toBeNull()
    expect(placeNote(item(noted()), 'at dawn', { id: 'g-1', text: 'Ben: When?' })).toBeNull()
  })

  it('leaves an earlier comment’s note where it is, too', () => {
    const first = placeNote(item(doc('Nobody waved.')), 'Nobody waved', { id: 'g-1', text: 'Ben: One.' }) as JSONContent
    expect(placeNote(item(first), 'Nobody waved', { id: 'g-2', text: 'Cy: Two.' })).toBeNull()
    expect(notesIn(first)).toEqual({ 'g-1': { text: 'Ben: One.', on: 'Nobody waved' } })
  })
})

describe('after the audit of 29 November', () => {
  // Found on the way: a first line of 100 or more Chinese, Japanese, Korean or Devanagari characters made a title that
  // sealed past what the server takes for one, and the piece couldn't be shared at all.
  it('shares a piece whose first line is long in any script, its title cut to what seals as one', async () => {
    const { api, ada, ben } = await two()
    for (const [id, line] of [['d-cjk', '日'.repeat(120)], ['d-deva', 'नमस्ते'.repeat(20)], ['d-quotes', '"\\'.repeat(60)], ['d-emoji', '🙂'.repeat(120)]]) {
      await sharePiece(api, ada, item({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: line }] }] }, id, 'note'), 'plus')
      const title = pieceOf(item({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: line }] }] }, id, 'note')).title
      expect(line.startsWith(title)).toBe(true)
      expect(new TextEncoder().encode(JSON.stringify(title)).length).toBeLessThanOrEqual(256)
    }
    expect((await sharedPieces(api, ben)).map((one) => one.title).sort()).toEqual([
      '"\\'.repeat(60).slice(0, 120),
      'नमस्ते'.repeat(20).slice(0, 84),
      '日'.repeat(84),
      '🙂'.repeat(60),
    ].sort())
  })

  // Low 12: a server that says there's more, and gives the same page again, or new ones without end, was asked forever.
  it('asks a server that says there’s more only while it gives comments not seen, and only so many pages', async () => {
    const { api, ada, ben } = await two()
    await sharePiece(api, ada, item(doc('The ferry left at dawn.')), 'plus')
    const [piece] = await sharedPieces(api, ben)
    await commentOn(api, ben, piece.id, { quote: 'left at dawn', text: 'lovely' })
    const page = await api.commentsFor(ada, 0)
    let asked = 0
    const faulty = (next: () => typeof page) =>
      ({
        ...api,
        commentsFor: async () => {
          if (++asked > 100) throw new Error('asked forever')
          return next()
        },
      }) as typeof api
    const names = async () => new Map([[ben.member, 'Ben']])
    // The same page again and again.
    const same = await notesFrom(faulty(() => ({ ...page, more: true })), ada, ['doc-1'], names)
    expect(same).toEqual({ notes: [expect.objectContaining({ quote: 'left at dawn' })], seen: page.comments[0].id })
    expect(asked).toBe(2)
    // A new comment on every page, without end.
    asked = 0
    const endless = await notesFrom(faulty(() => ({ comments: [{ ...page.comments[0], id: page.comments[0].id + asked }], more: true })), ada, ['doc-1'], names)
    expect(asked).toBeLessThanOrEqual(31)
    expect(endless.seen).toBe(page.comments[0].id + asked)
  })

  // Low 12: what a member sealed was tied to the group and the piece, not to the member, so the server could say one
  // member's name, piece, comment or count was another's, and it opened as theirs.
  it('opens what a member sealed only as theirs, so the server can’t say it was another’s', async () => {
    const { api, ada, ben, server } = await two()
    const cy = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Cy')
    await sharePiece(api, ben, item(doc('The ferry left at dawn.')), 'plus')
    const [piece] = await sharedPieces(api, ada)
    await commentOn(api, ben, piece.id, { quote: 'left at dawn', text: 'lovely' })
    // A server that says Ben's piece, comment and name are Cy's, and Cy's name Ben's.
    const swap = (text: string) => text.replaceAll(ben.member, 'SWAP').replaceAll(cy.member, ben.member).replaceAll('SWAP', cy.member)
    const lying = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      return new Response(swap(await answer.text()), { status: answer.status, headers: answer.headers })
    }) as typeof fetch)
    const names = new Map((await openGroup(lying, ada)).members.map((one) => [one.id, one.name]))
    expect(names.get(ben.member)).toBe('?')
    expect(names.get(cy.member)).toBe('?')
    const [listed] = await sharedPieces(lying, ada)
    expect(listed).toMatchObject({ author: cy.member, title: '?' })
    const read = await readPiece(lying, ada, piece.id)
    expect(read.blocks).toEqual([])
    expect(read.comments).toEqual([])
    expect((await notesFrom(lying, ben, ['doc-1'], async () => names)).notes).toEqual([])
    // Told honestly, each is its own.
    expect(new Map((await openGroup(api, ada)).members.map((one) => [one.id, one.name])).get(ben.member)).toBe('Ben')
    expect((await readPiece(api, ada, piece.id)).comments).toEqual([expect.objectContaining({ author: ben.member, text: 'lovely' })])
  })
})
