import type { Node } from '@tiptap/pm/model'
import { type Decoration, DecorationSet } from '@tiptap/pm/view'

/** A set as ProseMirror makes one inside itself: its constructor isn't in the public types. */
export const Parts = DecorationSet as unknown as new (local: Decoration[], children: (number | DecorationSet)[]) => DecorationSet

/** What ProseMirror's decorations have inside, and its sets: not in the public types either. */
type Inside = Decoration & { inline: boolean; copy: (from: number, to: number) => Decoration }
type Kept = DecorationSet & { local: Decoration[]; children: (number | DecorationSet)[] }

/**
 * A set of decorations made of the two parts ProseMirror keeps one as: those
 * on the document's own children or between them (`local`, in order), and,
 * for each child with any inside it, where the child starts and ends and a
 * set of its own (`children`, in order).
 *
 * Drawing asks `forChild` for every child of the document, on every key, and
 * ProseMirror's own reads `children` from the top to find the child's set,
 * and every `local` for an inline one that reaches into the child: on a long
 * page with decorations all down it, that costs with the square of its
 * length. Here `forChild` is the child's set, looked up. Only with an inline
 * decoration among `local`, which can reach into a child, is it ProseMirror's
 * own.
 *
 * Used for a screenplay's lines (./Screenplay), what folds (./fold), Find's
 * matches (./findMatches) and the style check's underlines (styleCheck/plugin).
 * indexedSet.test.ts holds the sets made here to the ones ProseMirror's
 * `create` makes, and fold.test.ts, findMatches.test.ts and Screenplay.test.ts
 * each of theirs: if it ever keeps a set another way, they say so.
 */
export class IndexedSet extends Parts {
  private readonly inside = new Map<number, DecorationSet>()
  private readonly reaching: boolean
  constructor(local: Decoration[], children: (number | DecorationSet)[]) {
    super(local, children)
    for (let i = 0; i < children.length; i += 3) this.inside.set(children[i] as number, children[i + 2] as DecorationSet)
    this.reaching = local.some((decoration) => (decoration as Inside).inline)
  }
  override forChild(offset: number, node: Node) {
    if (this.reaching) return super.forChild(offset, node)
    return this.inside.get(offset) ?? DecorationSet.empty
  }
}

/**
 * The set `DecorationSet.create(doc, decorations)` makes, put together in one
 * pass: each decoration goes to the child it's inside as the children go by,
 * where `create` reads every decoration for each child. For decorations
 * ProseMirror would keep: a node decoration on a whole node, an inline one
 * over something.
 */
export function indexedSet(doc: Node, decorations: readonly Decoration[]): DecorationSet {
  const sorted = [...decorations].sort((a, b) => a.from - b.from || a.to - b.to)
  const local: Decoration[] = []
  const children: (number | DecorationSet)[] = []
  let next = 0
  doc.forEach((node, offset) => {
    const end = offset + node.nodeSize
    const inside: Decoration[] = []
    for (; next < sorted.length && sorted[next].from < end; next++) {
      const decoration = sorted[next] as Inside
      // Inside the child, by where it is in it; on it, or across it and the next, the document's own.
      if (!node.isLeaf && decoration.from > offset && decoration.to < end) inside.push(decoration.copy(decoration.from - offset - 1, decoration.to - offset - 1))
      else local.push(decoration)
    }
    const set = inside.length ? DecorationSet.create(node, inside) : DecorationSet.empty
    if (set !== DecorationSet.empty) children.push(offset, end, set)
  })
  local.push(...sorted.slice(next))
  return local.length || children.length ? new IndexedSet(local, children) : DecorationSet.empty
}

/** The same set, to be drawn: one made another way (`add`, `map`) looked up by child as well. */
const indexed = new WeakMap<DecorationSet, DecorationSet>()
export function indexedOf(set: DecorationSet): DecorationSet {
  if (set === DecorationSet.empty || set instanceof IndexedSet) return set
  let found = indexed.get(set)
  if (!found) indexed.set(set, (found = new IndexedSet((set as Kept).local, (set as Kept).children)))
  return found
}
