import { getSchema } from '@tiptap/core'
import type { Node as PMNode, Schema } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import type { Item, Kind } from '../db/db'
import { foundIn, searchWords } from '../lib/text'
import { OBJECT, queryOf } from './bookFind'
import { fitted, nibExtensions } from './extensions'
import type { FindSeed } from './FindBar'

/**
 * Where a document opened from the library's search lands (App): at the first
 * match after its title, the one its card shows (lib/text passageOf), or its
 * title's if it's found there alone, with its find bar open on it (./FindBar).
 * The bar has what was typed if it finds that there; if not (the words in
 * another order, or with an accent or a curly quote the typing didn't have),
 * the word found there, as the text has it.
 */
export function seedOf(item: Item, query: string): FindSeed {
  const state = EditorState.create({ doc: docOf(item) })
  const seed = (words: string, index: number): FindSeed => ({ words, caseSensitive: false, wholeWord: false, regex: false, index, find: true })
  const at = firstFound(state.doc, searchWords(query))
  if (!at) return seed(query, 0)
  const typed = indexAt(state, query, at.from)
  return typed === null ? seed(at.text, indexAt(state, at.text, at.from) ?? 0) : seed(query, typed)
}

const schemas = new Map<Kind, Schema>()

/** A document as its editor holds it (./Editor): a note's or a page's. */
function docOf(item: Item): PMNode {
  const page = item.kind === 'page'
  let schema = schemas.get(item.kind)
  if (!schema) schemas.set(item.kind, (schema = getSchema(nibExtensions(page))))
  return schema.nodeFromJSON(fitted(item.body, page))
}

/** The first match after the title, or else in it: where it starts, and its words there. */
function firstFound(doc: PMNode, words: string[]): { from: number; text: string } | null {
  const blocks: { text: string; start: number }[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    blocks.push({ text: node.textBetween(0, node.content.size, undefined, OBJECT), start: pos + 1 })
    return false
  })
  const title = blocks.findIndex(({ text }) => text.trim())
  for (const { text, start } of [...blocks.slice(title + 1), ...blocks.slice(0, title + 1)]) {
    const [first] = foundIn(text, words)
    if (first) return { from: start + first[0], text: text.slice(first[0], first[1]) }
  }
  return null
}

/** Which of the bar's matches for `words` starts at `from`, counted as it counts them; null if none does. */
function indexAt(state: EditorState, words: string, from: number): number | null {
  const query = queryOf({ words, caseSensitive: false, wholeWord: false, regex: false })
  let index = 0
  for (let next = query.findNext(state, 0); next && next.from <= from; next = query.findNext(state, next.to), index++) {
    if (next.from === from) return index
  }
  return null
}
