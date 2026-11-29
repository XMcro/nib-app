import { describe, expect, it } from 'vitest'
import { getSchema } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { nibExtensions } from './extensions'
import { indexedOf, indexedSet, IndexedSet } from './indexedSet'

/**
 * The sets of decorations put together in one pass and looked up by child
 * (./indexedSet), held to the ones ProseMirror's own `create` makes of the
 * same decorations, part for part and child for child. Its parts aren't in
 * its public types: if it ever keeps a set another way, this says so.
 */

const schema = getSchema(nibExtensions(true))
const doc = schema.nodeFromJSON({
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'The harbour' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'High at seven, and higher still.' }] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Rope' }] }, { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Long' }] }] }] }] }] },
    { type: 'attachment', attrs: { name: 'tides.pdf' } },
    { type: 'paragraph' },
    { type: 'paragraph', content: [{ type: 'text', text: 'The last line.' }] },
  ],
})

/** A set's two parts, and what it gives each of the document's children to draw inside it. */
const parts = (set: DecorationSet, of: Node = doc) => {
  const { local, children } = set as unknown as { local: unknown[]; children: unknown[] }
  const lines: unknown[] = []
  of.forEach((node, offset) => lines.push(set.forChild(offset, node)))
  return { local, children, lines }
}

/** Where `words` are in the document. */
function at(words: string) {
  let found = -1
  doc.descendants((node, pos) => {
    if (node.isText && node.text!.includes(words)) found = pos + node.text!.indexOf(words)
  })
  return found
}

/** Every kind ProseMirror keeps: on a block, beside one, in a line, in a line in a list, at the end. */
function decorations(): Decoration[] {
  const found: Decoration[] = []
  doc.forEach((node, offset) => {
    found.push(Decoration.node(offset, offset + node.nodeSize, { class: 'block' }), Decoration.widget(offset, () => document.createElement('span'), { key: `before ${offset}` }))
  })
  doc.descendants((node, pos) => {
    if (node.isTextblock && node.content.size > 1) found.push(Decoration.inline(pos + 1, pos + 3, { class: 'word' }), Decoration.widget(pos + 2, () => document.createElement('span'), { key: `in ${pos}` }))
    if (node.type.name === 'listItem') found.push(Decoration.node(pos, pos + node.nodeSize, { class: 'item' }))
  })
  found.push(Decoration.widget(doc.content.size, () => document.createElement('span'), { key: 'end' }))
  // Out of order, as a plugin may give them.
  return found.reverse()
}

describe('a set made in one pass', () => {
  it('is the set ProseMirror would make of the same decorations', () => {
    const all = decorations()
    expect(parts(indexedSet(doc, all))).toEqual(parts(DecorationSet.create(doc, [...all])))
  })

  it('is the empty set for no decorations', () => {
    expect(indexedSet(doc, [])).toBe(DecorationSet.empty)
  })
})

describe('a set made another way, as it’s drawn', () => {
  it('gives each child what ProseMirror’s own reading of it gives, an inline decoration across two lines too', () => {
    const made = DecorationSet.create(doc, decorations())
    for (const set of [made, made.add(doc, [Decoration.inline(at('still'), at('Rope') + 2, { class: 'across' })])]) {
      const drawn = indexedOf(set)
      expect(drawn).toBeInstanceOf(IndexedSet)
      expect(parts(drawn)).toEqual(parts(set))
      expect(indexedOf(set)).toBe(drawn)
    }
  })
})
