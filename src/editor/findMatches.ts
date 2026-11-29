import type { Node } from '@tiptap/pm/model'
import { type EditorState, Plugin, type PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { search, SearchQuery } from 'prosemirror-search'
import { IndexedSet } from './indexedSet'

/**
 * The find bar's matches, drawn (./FindBar), in place of prosemirror-search's
 * own drawing, which looks through the whole document again and makes every
 * match anew on each key and each move of the caret: 70 ms a key for "the" in
 * a long page. Here each of the document's blocks is looked through once for
 * a query, and again only once it's changed; a caret moved only marks the
 * match it's on, if that's another; and the set is put together in one pass
 * (./indexedSet).
 *
 * Kept under prosemirror-search's own key, as it keeps its query, so its
 * commands (`findNext`, `replaceNext`, `replaceAll`) and `setSearchState` and
 * `getMatchHighlights` work with it as they do with its own.
 * findMatches.test.ts holds what's drawn here to what it draws.
 */

/** Where a block's matches are in it, from and to, and how they're drawn when the caret is on none of them. */
type Block = { matches: [number, number][]; drawn: DecorationSet }
/** The match the selection is on: where its block is, and which of the block's it is. */
type On = { at: number; index: number } | null
/** What prosemirror-search keeps (a range is never searched here), each block looked through for the query, and the match the selection is on. */
type Found = { query: SearchQuery; range: null; deco: DecorationSet; blocks: WeakMap<Node, Block | null>; on: On }

const searchKey = search().spec.key as PluginKey<Found>

const MATCH = 'ProseMirror-search-match'
const ON = 'ProseMirror-active-search-match'

const drawn = (block: Node, matches: [number, number][], on: number) => DecorationSet.create(block, matches.map(([from, to], index) => Decoration.inline(from, to, { class: index === on ? ON : MATCH })))

/** A block's matches, as prosemirror-search finds them in the document, but by where they are in the block. */
function blockOf(block: Node, query: SearchQuery, blocks: Found['blocks']): Block | null {
  const kept = blocks.get(block)
  if (kept !== undefined) return kept
  // The query reads only the state's document, which here is the block.
  const within = { doc: block } as EditorState
  const matches: [number, number][] = []
  for (let pos = 0; ; ) {
    const next = query.findNext(within, pos, block.content.size)
    if (!next) break
    // One of no length is drawn as nothing.
    if (next.to > next.from) matches.push([next.from, next.to])
    pos = Math.max(next.to, pos + 1)
  }
  const made = matches.length ? { matches, drawn: drawn(block, matches, -1) } : null
  blocks.set(block, made)
  return made
}

/** The match the selection is on, if it's on one. */
function onMatch(state: EditorState, query: SearchQuery, blocks: Found['blocks']): On {
  const { from, to } = state.selection
  const $from = state.doc.resolve(from)
  if ($from.depth === 0) return null
  const at = $from.before(1)
  const index = blockOf($from.node(1), query, blocks)?.matches.findIndex(([start, end]) => start === from - at - 1 && end === to - at - 1) ?? -1
  return index < 0 ? null : { at, index }
}

function found(state: EditorState, query: SearchQuery, blocks: Found['blocks']): Found {
  if (!query.valid) return { query, range: null, deco: DecorationSet.empty, blocks, on: null }
  const on = onMatch(state, query, blocks)
  const children: (number | DecorationSet)[] = []
  state.doc.forEach((node, offset) => {
    const block = blockOf(node, query, blocks)
    if (block) children.push(offset, offset + node.nodeSize, on?.at === offset ? drawn(node, block.matches, on.index) : block.drawn)
  })
  return { query, range: null, deco: children.length ? new IndexedSet([], children) : DecorationSet.empty, blocks, on }
}

export function findMatches() {
  return new Plugin<Found>({
    key: searchKey,
    state: {
      init: (_, state) => found(state, new SearchQuery({ search: '' }), new WeakMap()),
      apply(tr, last, _old, state) {
        const asked = tr.getMeta(searchKey) as { query: SearchQuery } | undefined
        if (asked) return found(state, asked.query, new WeakMap())
        if (tr.docChanged) return found(state, last.query, last.blocks)
        if (!tr.selectionSet || !last.query.valid) return last
        // The caret moved: drawn again only if it's onto a match, or off the one it was on.
        const on = onMatch(state, last.query, last.blocks)
        return on?.at === last.on?.at && on?.index === last.on?.index ? last : found(state, last.query, last.blocks)
      },
    },
    props: {
      decorations: (state) => searchKey.getState(state)?.deco,
    },
  })
}
