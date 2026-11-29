// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/core'
import { Node, type Node as PMNode } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import { DecorationSet } from '@tiptap/pm/view'
import type { JSONContent } from '@tiptap/react'
import { nibEditor } from './extensions'
import { fold, foldKey } from './fold'

/**
 * How what folds is drawn (./fold), on a long page. The set of decorations is
 * put together in one pass (./indexedSet), as ProseMirror's own `create`,
 * `map` and redraw each cost with the square of the page's length, on every
 * key; and a key in a line that nothing folds or puts away doesn't work the
 * folds out again. So every set made is held here to the one `create` makes
 * of the same decorations, and what folds and is folded to what working it
 * all out again would say, through typing, lines made, joined and taken away,
 * headings made, and folds and unfolds.
 */

const text = (words: string): JSONContent[] => (words ? [{ type: 'text', text: words }] : [])
const line = (words: string): JSONContent => ({ type: 'paragraph', content: text(words) })
const heading = (level: number, words: string): JSONContent => ({ type: 'heading', attrs: { level }, content: text(words) })
const item = (words: string, ...under: JSONContent[]): JSONContent => ({ type: 'listItem', content: [line(words), ...under] })
const list = (...items: JSONContent[]): JSONContent => ({ type: 'bulletList', content: items })

/** A page of chapters and sections, with a list now and then that has lines under its lines. */
function page(chapters: number): JSONContent {
  const content: JSONContent[] = [heading(1, 'The book')]
  for (let c = 1; c <= chapters; c++) {
    content.push(heading(2, `Chapter ${c}`), line(`The tide came in at ${c}.`), line('Nobody was there.'))
    if (c % 3 === 0) content.push(heading(3, `A part of ${c}`), line('Lower down.'))
    if (c % 4 === 0) content.push(list(item('Rope', list(item('Long'), item('Short'))), item('Lamp'), item('Oil', line('Two cans.'))))
  }
  return { type: 'doc', content }
}

let editor: Editor
afterEach(() => {
  vi.restoreAllMocks()
  editor?.destroy()
})
function open(content: JSONContent) {
  editor = new Editor({ element: document.createElement('div'), ...nibEditor(true), content })
  editor.registerPlugin(fold(() => null))
  return editor
}

const folds = (state: EditorState = editor.state) => foldKey.getState(state)!
const toggle = (pos: number) => editor.view.dispatch(editor.state.tr.setMeta(foldKey, { toggle: pos }))

/** A set's two parts, and what it gives each of the document's children to draw inside it. */
const parts = (set: DecorationSet) => {
  const { local, children } = set as unknown as { local: unknown[]; children: unknown[] }
  const lines: unknown[] = []
  editor.state.doc.forEach((node, offset) => lines.push(set.forChild(offset, node)))
  return { local, children, lines }
}
/** As ProseMirror makes a set of the same decorations itself. */
const asItsOwn = (hint: string) => {
  const kept = folds().decorations
  expect(parts(kept), hint).toEqual(parts(DecorationSet.create(editor.state.doc, kept.find())))
}

/** The same numbers every run. */
function dice(seed: number) {
  return (below: number) => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return Math.floor((seed / 4294967296) * below)
  }
}

/** Every line of the page, but the book's own heading at the top, where the caret stays. */
function lines(doc: PMNode) {
  const found: { from: number; size: number; node: PMNode }[] = []
  doc.descendants((node, pos) => {
    if (node.isTextblock && pos > 0) found.push({ from: pos, size: node.content.size, node })
    return !node.isTextblock
  })
  return found
}

describe('what folds, on a long page', () => {
  it('is drawn just as ProseMirror would draw it, and kept just as working it all out again would keep it, through every kind of change', () => {
    open(page(12))
    const roll = dice(11)
    const { schema } = editor
    const WORDS = ['x', ' ', 'tide', 'the lamp']
    for (let step = 0; step < 300; step++) {
      const { state } = editor
      const all = lines(state.doc)
      const { from, size, node } = all[roll(all.length)]
      const inside = from + 1 + roll(size + 1)
      const top = state.doc.resolve(from).index(0)
      const act = roll(20)
      let tr: Transaction | null = state.tr
      if (act < 7) tr.insertText(WORDS[roll(WORDS.length)], inside)
      else if (act < 8 && size > 0) tr.delete(from + 1, from + 1 + roll(size) + 1)
      else if (act < 9 && size > 1) tr.addMark(from + 1, from + 1 + roll(size) + 1, schema.marks.bold.create())
      else if (act < 11) tr.split(inside)
      else if (act < 12 && top > 1 && state.doc.child(top - 1).isTextblock && node === state.doc.child(top)) tr.join(from)
      else if (act < 13 && top > 0 && state.doc.childCount > 4) tr.delete(state.doc.resolve(from).before(1), state.doc.resolve(from).after(1))
      else if (act < 14 && node === state.doc.child(top)) tr.setNodeMarkup(from, node.type.name === 'heading' ? schema.nodes.paragraph : schema.nodes.heading, node.type.name === 'heading' ? {} : { level: 2 + roll(2) })
      else tr = null
      // What working it all out again keeps folded: what can still fold, its lines as they were.
      const was = folds(state)
      let folded: number[]
      if (tr) {
        editor.view.dispatch(tr)
        const fresh = foldKey.get(editor.state)!.spec.state!.init({}, editor.state).can
        expect([...folds().can], `what can fold, after step ${step}`).toEqual([...fresh])
        folded = was.folded.flatMap((pos) => {
          const before = was.can.get(pos)!
          const now = fresh.get(tr!.mapping.map(pos, 1))
          return now && state.doc.slice(before.from, before.to).content.eq(editor.state.doc.slice(now.from, now.to).content) ? [tr!.mapping.map(pos, 1)] : []
        })
      } else {
        const at = [...was.can.keys()][roll(was.can.size)]
        toggle(at)
        folded = was.folded.includes(at) ? was.folded.filter((pos) => pos !== at) : [...was.folded, at]
      }
      expect([...folds().folded].sort((a, b) => a - b), `what's folded, after step ${step}`).toEqual(folded.sort((a, b) => a - b))
      asItsOwn(`after step ${step}`)
    }
  })

  it('isn’t read through for each line as the page is drawn again', () => {
    open(page(40))
    for (const pos of [...folds().can.keys()].reverse()) toggle(pos)
    expect(folds().folded.length).toBeGreaterThan(40)
    // A key in the book's heading, at the top, which nothing puts away.
    const forChild = vi.spyOn(DecorationSet.prototype, 'forChild')
    editor.view.dispatch(editor.state.tr.insertText('x', 1))
    const set = folds().decorations
    expect(forChild.mock.contexts.filter((one) => one === set)).toHaveLength(0)
  })

  it('isn’t worked out again for a key in a line that nothing folds or puts away', () => {
    open(page(40))
    for (const pos of [...folds().can.keys()].filter((_, i) => i % 2)) toggle(pos)
    const { state } = editor
    // In the book's heading, which folds everything under it, and is under nothing.
    const tr = state.tr.insertText('x', 3)
    const after = state.apply(tr)
    const sliced = vi.spyOn(Node.prototype, 'slice')
    const walked = vi.spyOn(Node.prototype, 'descendants')
    foldKey.get(state)!.spec.state!.apply(tr, folds(state), state, after)
    expect(sliced).not.toHaveBeenCalled()
    expect(walked).not.toHaveBeenCalled()
  })
})
