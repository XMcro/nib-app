// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { DecorationSet } from '@tiptap/pm/view'
import type { JSONContent } from '@tiptap/react'
import { getMatchHighlights, search, SearchQuery, setSearchState } from 'prosemirror-search'
import { nibEditor } from './extensions'
import { findMatches } from './findMatches'

/**
 * The find bar's matches as drawn (./findMatches), each block looked through
 * again only once it has changed, held through typing, lines made, joined and
 * taken away, and the caret moved, to what prosemirror-search's own drawing
 * would draw, which looks through the whole document every time: the same
 * matches, the same one marked as where Find is. And the set is the one
 * ProseMirror's `create` would make of them.
 */

const text = (words: string): JSONContent[] => (words ? [{ type: 'text', text: words }] : [])
const line = (words: string): JSONContent => ({ type: 'paragraph', content: text(words) })
const PAGE: JSONContent = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: text('The lamp room') },
    line('The lamp was lit. Lamplight, and the lamp again.'),
    { type: 'bulletList', content: [{ type: 'listItem', content: [line('A lamp in a list'), { type: 'bulletList', content: [{ type: 'listItem', content: [line('and one under it, lamp')] }] }] }] },
    line(''),
    { type: 'blockquote', content: [line('Said of the lamp: “the lamps”.')] },
    { type: 'attachment', attrs: { name: 'lamp.pdf' } },
    { type: 'paragraph', content: [{ type: 'text', text: 'A sum, ' }, { type: 'mathInline', content: [{ type: 'text', text: 'lamp + 1' }] }, { type: 'text', text: ' and a lamp.' }] },
    line('No match here.'),
  ],
}

let editor: Editor
afterEach(() => editor?.destroy())

function open(query: SearchQuery) {
  editor = new Editor({ element: document.createElement('div'), ...nibEditor(true), content: PAGE })
  editor.registerPlugin(findMatches())
  editor.view.dispatch(setSearchState(editor.state.tr, query))
}

const described = (set: DecorationSet) =>
  set
    .find()
    .map((one) => `${one.from}-${one.to}:${(one as unknown as { type: { attrs: { class: string } } }).type.attrs.class}`)
    .sort()
/** What prosemirror-search draws, looking through the document as it is, with the selection as it is. */
const itsOwn = (query: SearchQuery) => getMatchHighlights(EditorState.create({ doc: editor.state.doc, selection: editor.state.selection, plugins: [search({ initialQuery: query })] }))
/** A set's two parts, and what it gives each of the document's children to draw inside it. */
const parts = (set: DecorationSet) => {
  const { local, children } = set as unknown as { local: unknown[]; children: unknown[] }
  const lines: unknown[] = []
  editor.state.doc.forEach((node, offset) => lines.push(set.forChild(offset, node)))
  return { local, children, lines }
}

/** The same numbers every run. */
function dice(seed: number) {
  return (below: number) => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return Math.floor((seed / 4294967296) * below)
  }
}

const QUERIES = [
  new SearchQuery({ search: 'lamp', literal: true }),
  new SearchQuery({ search: 'Lamp', literal: true, caseSensitive: true }),
  new SearchQuery({ search: 'lamp', literal: true, wholeWord: true }),
  new SearchQuery({ search: 'l[a-z]*p|t?he', regexp: true, literal: true }),
  // One that can match nothing at all, which is drawn as nothing.
  new SearchQuery({ search: 'x*', regexp: true, literal: true }),
]

describe('find’s matches, drawn', () => {
  for (const query of QUERIES) {
    it(`are what prosemirror-search would draw, through every kind of change and the caret moved: ${query.search}${query.caseSensitive ? ', capitals' : ''}${query.wholeWord ? ', whole words' : ''}`, () => {
      open(query)
      const roll = dice(query.search.length)
      const WORDS = ['x', ' ', 'lamp', 'Lamp', 'the', 'p']
      for (let step = 0; step < 250; step++) {
        const { state, view } = editor
        const lines: { from: number; size: number }[] = []
        state.doc.descendants((node, pos) => {
          if (node.isTextblock) lines.push({ from: pos, size: node.content.size })
          return !node.isTextblock
        })
        const { from, size } = lines[roll(lines.length)]
        const inside = from + 1 + roll(size + 1)
        const act = roll(12)
        if (act < 4) view.dispatch(state.tr.insertText(WORDS[roll(WORDS.length)], inside))
        else if (act < 5 && size > 0) view.dispatch(state.tr.delete(from + 1, from + 1 + roll(size) + 1))
        else if (act < 6) view.dispatch(state.tr.split(inside))
        else if (act < 7 && state.doc.resolve(from).depth === 0 && from > 0 && state.doc.resolve(from).nodeBefore?.isTextblock) view.dispatch(state.tr.join(from))
        else if (act < 9) {
          // Onto a match, as Find puts it, now and then.
          const matches = itsOwn(query).find()
          const match = matches[roll(matches.length)]
          view.dispatch(state.tr.setSelection(match && roll(2) ? TextSelection.create(state.doc, match.from, match.to) : TextSelection.create(state.doc, inside)))
        } else view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, inside, from + 1 + roll(size + 1))))
        const drawn = getMatchHighlights(editor.state)
        expect(described(drawn), `after step ${step}`).toEqual(described(itsOwn(query)))
        expect(parts(drawn), `after step ${step}`).toEqual(parts(DecorationSet.create(editor.state.doc, drawn.find())))
      }
    })
  }

  it('are none for nothing looked for', () => {
    open(new SearchQuery({ search: '' }))
    expect(getMatchHighlights(editor.state)).toBe(DecorationSet.empty)
  })
})
