import { getSchema } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import type { JSONContent } from '@tiptap/react'
import { base64url } from '../../worker/base64'
import { COMMENTS_PAGE, MAX_COMMENTS_PER_PIECE, MAX_PIECES_PER_MEMBER } from '../../worker/wire.mjs'
import type { Kind } from '../db/db'
import { fitted, nibExtensions } from '../editor/extensions'
import { NOTE_TO_SELF } from '../editor/NoteToSelf'
import { findQuote } from '../share/anchor'
import { countWords } from '../lib/stats'
import { padded } from '../sync/crypto'
import type { GroupsApi, ListedPiece } from './api'
import { NAME_BYTES, openIn, pieceKey, sealIn } from './crypto'
import type { Membership } from './index'
import { endFreeShare } from './store'

/**
 * Pieces shared in a writing group, and comments on their passages (worker/groups). A piece is a document's text,
 * block by block, as it was when shared: no pictures, no notes to self, no links to other notes. Shared again, it's
 * updated in place, its comments kept. A comment is a passage of it, quoted, and what's said of it; the writer's
 * devices make each new one a note to self at that passage in the document (`notesFrom`, `placeNote`), once.
 */

/** A block of a piece: a heading or a paragraph, as its text. */
export type Block = { t: 'h' | 'p'; text: string }
export type PieceText = { title: string; blocks: Block[]; words: number }

/** The most a piece's text may be, as JSON, before it's sealed: about 150,000 words. */
export const MAX_PIECE_BYTES = 1_000_000
/** What a comment quotes, and says. */
export const MAX_QUOTE = 600
export const MAX_COMMENT = 2_000
/** Comments are sealed at this size, whatever their length. */
const COMMENT_BYTES = 4096
/** Pages of comments on a writer's pieces asked for at once: all their pieces can hold, and a page more. */
const MOST_PAGES = Math.ceil((MAX_PIECES_PER_MEMBER * MAX_COMMENTS_PER_PIECE) / COMMENTS_PAGE) + 1

const schemas = new Map<Kind, ReturnType<typeof getSchema>>()
/** A document as its editor holds it, from its JSON: a note's or a page's. */
function docOf(kind: Kind, body: JSONContent): PMNode {
  const page = kind === 'page'
  let schema = schemas.get(kind)
  if (!schema) schemas.set(kind, (schema = getSchema(nibExtensions(page))))
  return schema.nodeFromJSON(fitted(body, page))
}

type Shareable = { id: string; kind: Kind; body: JSONContent }

/** A document's text, block by block, its first block its title. */
export function pieceOf(item: Shareable): PieceText {
  const blocks: Block[] = []
  docOf(item.kind, item.body).descendants((node) => {
    if (!node.isTextblock) return true
    const text = node.textContent.trim()
    if (text) blocks.push({ t: node.type.name === 'heading' ? 'h' : 'p', text })
    return false
  })
  return { title: titleFrom(blocks[0]?.text ?? '') || 'Untitled', blocks, words: countWords(blocks.map((block) => block.text).join(' ')) }
}

/**
 * A piece's title, its first line: 120 characters at most, and no more than seal as a name does, at NAME_BYTES. A
 * hundred Chinese, Japanese, Korean or Devanagari characters sealed past what the server takes for a title, and the
 * piece couldn't be shared (the audit of 2026-11-29).
 */
function titleFrom(line: string): string {
  const chars = Array.from(line.slice(0, 120))
  while (chars.length > 0 && new TextEncoder().encode(JSON.stringify(chars.join(''))).length > NAME_BYTES) chars.pop()
  return chars.join('')
}

/** The piece a document is, in a group, for its writer: the same on all their devices, and nothing anyone else can trace to the document. */
export async function pieceIdFor(membership: Pick<Membership, 'key' | 'member'>, document: string): Promise<string> {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await pieceKey(membership.key), new TextEncoder().encode(`${membership.member}/${document}`)))
  return base64url(mac.slice(0, 16))
}

/**
 * Shared, with Nib Plus (`jws`), or shared again in place. Refused for one too long to share. With no `jws`, as the
 * one piece a member shares without Plus: no receipt is sent at all, which is how the server knows (worker/groups).
 */
export async function sharePiece(api: GroupsApi, membership: Membership, item: Shareable, jws: string | undefined): Promise<string> {
  const piece = await pieceIdFor(membership, item.id)
  const text = pieceOf(item)
  const length = new TextEncoder().encode(JSON.stringify(text)).length
  if (length > MAX_PIECE_BYTES) throw new RangeError('Too long to share in a group: about 150,000 words at most.')
  await api.share(membership, piece, {
    title: await sealIn(membership.key, `piece-title/${piece}/${membership.member}`, text.title),
    body: await sealIn(membership.key, `piece/${piece}/${membership.member}`, text, padded(length)),
    ...(jws === undefined ? {} : { jws }),
  })
  return piece
}

export async function unsharePiece(api: GroupsApi, membership: Membership, document: string) {
  await api.unshare(membership, await pieceIdFor(membership, document))
  // The one shared without Plus, if this was it, is used up (groups/store).
  await endFreeShare(membership, document)
}

/** Whether `document` is this writer's piece in the group now, the group asked. Thrown: it couldn't be. */
export async function isShared(api: GroupsApi, membership: Membership, document: string): Promise<boolean> {
  const piece = await pieceIdFor(membership, document)
  return listOf((await api.pieces(membership)).pieces).some((one) => one.id === piece && one.author === membership.member)
}

/** Asked before a piece of one's own stops being shared: its comments go with it. */
export const STOP_SHARING_PIECE = 'Stop sharing this piece? It goes from the group, and its comments with it. The notes they made in your document stay.'
/** Said with it, to a writer without Nib Plus, of the one piece they shared without it (groups/store `FreeShare`; copy draft §50). */
export const FREE_SHARE_STOPPED = 'This was your free share. Sharing again takes Nib Plus.'

/**
 * Which of `memberships` this writer has `document` shared in as a piece, each group asked: for a note just locked,
 * which a lock doesn't take out of a group (lib/useOpenDocument `lockCurrent`). One that can't be asked just now is
 * passed over.
 */
export async function sharedIn(api: GroupsApi, memberships: Membership[], document: string): Promise<Membership[]> {
  const found: Membership[] = []
  for (const membership of memberships) {
    if (await isShared(api, membership, document).catch(() => false)) found.push(membership)
  }
  return found
}

/** A sealed thing opened, or what's said in its place: one that isn't the group's, or isn't what it says it is. */
async function opened<T>(membership: Membership, what: string, sealed: string, fallback: T): Promise<T> {
  try {
    return (await openIn(membership.key, what, sealed)) as T
  } catch {
    return fallback
  }
}

/**
 * What was sealed as a piece's title, and as its text, held to what a piece is: a member's own build of Nib can
 * seal anything with the group's key, and one that wasn't words took the group's page down for everyone in it
 * (the audit of 2026-11-29). What isn't a title is '?'; a block that isn't a heading or a paragraph of words is left out.
 */
const titleOf = (opened: unknown): string => (typeof opened === 'string' ? opened : '?')
function textOf(opened: unknown): PieceText {
  const text = (typeof opened === 'object' && opened !== null ? opened : {}) as { title?: unknown; blocks?: unknown; words?: unknown }
  const blocks = (Array.isArray(text.blocks) ? text.blocks : []).filter(
    (block): block is Block => typeof block === 'object' && block !== null && ((block as Block).t === 'h' || (block as Block).t === 'p') && typeof (block as Block).text === 'string',
  )
  return { title: titleOf(text.title), blocks: blocks.map(({ t, text }) => ({ t, text })), words: numberOf(text.words) }
}
/** A comment opened, its quote and its words no longer than one may be made (`commentOn`); null for what isn't one. */
function saidOf(opened: unknown): Said | null {
  const said = opened as Partial<Said> | null
  return typeof said?.quote === 'string' && typeof said.text === 'string' ? { quote: said.quote.slice(0, MAX_QUOTE), text: said.text.slice(0, MAX_COMMENT) } : null
}
/** A number in an answer, or none where it's something else: the group's page draws these as they come. */
const numberOf = (given: unknown): number => (typeof given === 'number' && Number.isFinite(given) ? given : 0)
/** A list in an answer, or none where the answer has none: a server that answers something else isn't a crash. */
const listOf = <T>(list: T[] | undefined): T[] => (Array.isArray(list) ? list : [])

/** Whom this writer blocked in the group (groups/store `blockMember`): their pieces and comments aren't shown to them. */
type Blocking = { blocked?: string[] }
const isBlocked = (membership: Blocking, author: string) => membership.blocked?.includes(author) === true

/** Every piece shared in the group, the newest first, but those of anyone blocked: its title, who shared it, and whether it's this writer's. */
export async function sharedPieces(api: GroupsApi, membership: Membership & Blocking) {
  return piecesFrom(membership, (await api.pieces(membership)).pieces)
}

/** The server's list of a group's pieces (`api.pieces`, or the group's page's), their titles opened. */
export function piecesFrom(membership: Membership & Blocking, pieces: ListedPiece[] | undefined) {
  return Promise.all(
    listOf(pieces).filter((one) => !isBlocked(membership, one.author)).map(async (one) => ({
      id: one.id,
      author: one.author,
      mine: one.author === membership.member,
      title: titleOf(await opened<unknown>(membership, `piece-title/${one.id}/${one.author}`, one.title, '?')),
      comments: numberOf(one.comments),
      updated: numberOf(one.updated),
    })),
  )
}

export type Said = { quote: string; text: string }
export type CommentRead = Said & { id: number; author: string; at: number; mine: boolean }

/** A piece whole, and its comments, opened. */
export async function readPiece(api: GroupsApi, membership: Membership & Blocking, piece: string) {
  const read = await api.piece(membership, piece)
  const text = textOf(await opened<unknown>(membership, `piece/${piece}/${read.author}`, read.body, null))
  const comments: CommentRead[] = []
  for (const one of listOf(read.comments)) {
    if (isBlocked(membership, one.author)) continue
    const said = saidOf(await opened<unknown>(membership, `comment/${piece}/${one.author}`, one.body, null))
    if (said) comments.push({ id: one.id, author: one.author, at: one.at, ...said, mine: one.author === membership.member })
  }
  return { id: read.id, author: read.author, mine: read.author === membership.member, updated: numberOf(read.updated), ...text, comments }
}

/** A comment on a passage of a piece. */
export async function commentOn(api: GroupsApi, membership: Membership, piece: string, said: Said) {
  const quote = said.quote.replace(/\s+/g, ' ').trim().slice(0, MAX_QUOTE)
  const text = said.text.trim().slice(0, MAX_COMMENT)
  return api.comment(membership, piece, await sealIn(membership.key, `comment/${piece}/${membership.member}`, { quote, text }, COMMENT_BYTES))
}

export const uncomment = (api: GroupsApi, membership: Membership, piece: string, id: number) => api.uncomment(membership, piece, id)

/** A comment to be made a note to self: the document, the passage, and the note (its id, from the group and the comment, so it's made once). */
export type ComingNote = { document: string; quote: string; note: { id: string; text: string } }

/**
 * The comments left on this writer's pieces since the last it was told of (`membership.seen`), as notes to self for
 * the documents they're of, among `documents` (ids); and how far that's told. One on a piece of none of them (a
 * document deleted since) is passed over. `names`: the group's members, by id, to say who said it, asked for only
 * once there's a comment.
 */
export async function notesFrom(api: GroupsApi, membership: Membership & Blocking & { seen?: number }, documents: string[], names: () => Promise<Map<string, string>>): Promise<{ notes: ComingNote[]; seen: number }> {
  let seen = membership.seen ?? 0
  const notes: ComingNote[] = []
  let pieces: Map<string, string> | null = null
  let who: Map<string, string> | null = null
  // Only so many pages, and only while each brings comments not seen: a server that said there was more and gave the
  // same page again, or new ones without end, was asked forever (the audit of 2026-11-29). The rest come next time.
  for (let page = 0; page < MOST_PAGES; page++) {
    const since = seen
    const answer = await api.commentsFor(membership, since)
    const comments = listOf(answer.comments).filter((one) => one.id > since)
    const more = answer.more === true && comments.length > 0
    if (comments.length > 0 && !pieces) {
      // Which document each piece is, and who's who: made only once there's a comment to place.
      pieces = new Map()
      for (const document of documents) pieces.set(await pieceIdFor(membership, document), document)
      who = await names()
    }
    for (const one of comments) {
      seen = Math.max(seen, one.id)
      const document = pieces!.get(one.piece)
      if (isBlocked(membership, one.author)) continue
      const said = saidOf(await opened<unknown>(membership, `comment/${one.piece}/${one.author}`, one.body, null))
      if (!document || !said) continue
      notes.push({ document, quote: said.quote, note: { id: `${membership.group}-${one.id}`, text: `${who!.get(one.author) ?? 'Someone'}: ${said.text}` } })
    }
    if (!more) return { notes, seen }
  }
  return { notes, seen }
}

/** Whether a note with this id is in the document already. */
export function hasNote(doc: PMNode, id: string): boolean {
  let found = false
  doc.descendants((node) => {
    if (found) return false
    if (node.marks.some((mark) => mark.type.name === NOTE_TO_SELF && mark.attrs.id === id)) found = true
    return !found
  })
  return found
}

/**
 * The parts of a passage that carry no note to self yet. A text can have one note at a time, so a note put on a
 * passage whole took the place of any note already in it, the writer's own among them, which whoever commented
 * couldn't see (the audit of 2026-11-29). A comment's note goes only where there's none.
 */
export function unnoted(doc: PMNode, range: { from: number; to: number }): { from: number; to: number }[] {
  const free: { from: number; to: number }[] = []
  doc.nodesBetween(range.from, range.to, (node, pos) => {
    if (!node.isText || node.marks.some((mark) => mark.type.name === NOTE_TO_SELF)) return
    const from = Math.max(pos, range.from)
    const to = Math.min(pos + node.nodeSize, range.to)
    if (from < to) free.push({ from, to })
  })
  return free
}

/**
 * A document with a note to self on `quote`: its new JSON; 'there' if the note is in it already; or null if the
 * passage isn't in it any more, rewritten since, or all of it carries a note already.
 */
export function placeNote(item: Pick<Shareable, 'kind' | 'body'>, quote: string, note: { id: string; text: string }): JSONContent | 'there' | null {
  const doc = docOf(item.kind, item.body)
  if (hasNote(doc, note.id)) return 'there'
  const range = findQuote(doc, quote)
  if (!range) return null
  const free = unnoted(doc, range)
  if (free.length === 0) return null
  const state = EditorState.create({ doc })
  const mark = doc.type.schema.marks[NOTE_TO_SELF].create(note)
  const tr = state.tr
  for (const part of free) tr.addMark(part.from, part.to, mark)
  return state.apply(tr).doc.toJSON() as JSONContent
}
