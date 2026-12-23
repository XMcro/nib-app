import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { type EditorState, Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { indexedOf } from '../indexedSet'
import { check, type Rule } from './rules'

/**
 * The style check, as a ProseMirror plugin that only draws: it adds
 * decorations and never touches the document. It's registered on the live
 * editor (Editor.tsx), never in `nibExtensions`, which is the schema that
 * export, copying and every conversion are built from, so the underlines
 * can't leak into any of them.
 *
 * Only paragraphs that changed are checked again, a moment after typing
 * stops, and never mid-composition (IME, Scribble). A whole document is
 * checked in slices, so a long one never holds up typing.
 *
 * With Nib Plus the flags are underlined. Without it they're counted
 * (`suggestions`), and only the first few are drawn (`underline` as a
 * number, App's STYLE_TASTE): a taste of it (the owner's word, 16 December
 * 2026). With `underline` false, none.
 */

type Range = { from: number; to: number }
type Meta = { recheck: true } | { rules: ReadonlySet<Rule> }
type State = { decorations: DecorationSet; dirty: Range[]; rules: ReadonlySet<Rule>; underline: boolean | number }

export const styleCheckKey = new PluginKey<State>('styleCheck')

/** How long typing must pause before the changed paragraphs are checked. */
export const DEBOUNCE_MS = 300
/** The most one slice of checking takes, so typing is never kept waiting. */
const SLICE_MS = 10

// Code isn't prose, nor is a formula on its own lines (both are `code`), and headings are short labels.
const checked = (node: ProseMirrorNode) => node.isTextblock && !node.type.spec.code && node.type.name !== 'heading'

/** Paragraphs checked so far, for tests to see that only changed ones are. */
export const checks = { count: 0 }

/** A flag over a piece: how far back from the piece it begins, and how far it runs from there. */
type Over = { back: number; width: number; rule: Rule; reason: string }
/**
 * What a piece carries: its reason, how many suggestions begin in it (each is counted once, there), and every flag over it.
 * Flags over the very same stretch are one suggestion: "really" is filler and an adverb both, with one underline and
 * one reason to read, so it's one of the count and one of a taste's three (the owner's word, 17 December 2026).
 */
type Spec = { reason: string; starts: number; over: Over[] }

/** One piece of the drawing: every rule over it, and the reason of the narrowest, so "quickly" inside a passive says it's an adverb. */
function piece(from: number, to: number, over: Over[]): Decoration {
  const narrowest = over.reduce((best, flag) => (flag.width < best.width ? flag : best))
  const classes = ['nib-style', ...new Set(over.map((flag) => `nib-style-${flag.rule}`))].join(' ')
  return Decoration.inline(from, to, { class: classes, title: narrowest.reason }, { reason: narrowest.reason, starts: new Set(over.filter((flag) => flag.back === 0).map((flag) => flag.width)).size, over } satisfies Spec)
}

function decorate(node: ProseMirrorNode, pos: number, rules: ReadonlySet<Rule>): Decoration[] {
  checks.count++
  // Each place in the paragraph is one character here, so a flag's place in the text is its place in the document:
  // a picture, footnote or line break is one, and a formula is as many as it takes up, its two ends with its letters
  // (read as its letters alone, every underline after it sat two to the left: the break check of 17 December 2026).
  // What's written in a formula is LaTeX, not prose, and is never flagged. It reads as one word, a letter by itself
  // among those places, so "is k squared" is no passive and a long sentence counts it once.
  let text = ''
  node.forEach((child) => (text += child.isText ? child.text : child.nodeSize > 2 ? `\ufffcx${'\ufffc'.repeat(child.nodeSize - 2)}` : '\ufffc'.repeat(child.nodeSize)))
  const flags = check(text, rules)
  // ProseMirror merges overlapping decorations into one span with one title,
  // and which title wins isn't up to us. So overlaps are cut into pieces
  // here: each carries every rule that covers it, and the reason of the
  // narrowest, so "quickly" inside a passive says it's an adverb.
  const points = [...new Set(flags.flatMap((flag) => [flag.from, flag.to]))].sort((a, b) => a - b)
  const decorations: Decoration[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const [from, to] = [points[i], points[i + 1]]
    const covering = flags.filter((flag) => flag.from <= from && flag.to >= to)
    if (!covering.length) continue
    decorations.push(
      piece(
        pos + 1 + from,
        pos + 1 + to,
        covering.map((flag) => ({ back: from - flag.from, width: flag.to - flag.from, rule: flag.rule, reason: flag.reason })),
      ),
    )
  }
  return decorations
}

/** Overlapping and touching ranges as one, in order, within the document. */
function merged(ranges: Range[], size: number): Range[] {
  const sorted = ranges
    .map(({ from, to }) => ({ from: Math.max(0, Math.min(from, size)), to: Math.max(0, Math.min(to, size)) }))
    .sort((a, b) => a.from - b.from)
  const out: Range[] = []
  for (const range of sorted) {
    const last = out.at(-1)
    if (last && range.from <= last.to) last.to = Math.max(last.to, range.to)
    else out.push({ ...range })
  }
  return out
}

/** Checks the paragraphs in `dirty` until the slice's time is up. Returns what's left. */
function recheck(doc: ProseMirrorNode, state: State): State {
  const started = performance.now()
  const ranges = merged(state.dirty, doc.content.size)
  const remove: Decoration[] = []
  const add: Decoration[] = []
  const left: Range[] = []
  for (const range of ranges) {
    if (left.length) {
      left.push(range)
      continue
    }
    doc.nodesBetween(range.from, range.to, (node, pos) => {
      if (left.length) return false
      if (!node.isTextblock) return true
      if (performance.now() - started > SLICE_MS) {
        left.push({ from: pos, to: range.to })
        return false
      }
      remove.push(...state.decorations.find(pos, pos + node.nodeSize))
      if (checked(node)) add.push(...decorate(node, pos, state.rules))
      return false
    })
  }
  return { ...state, decorations: state.decorations.remove(remove).add(doc, add), dirty: left }
}

/**
 * The first `few` suggestions of a set, by where they begin, each drawn whole
 * (every flag over its stretch, so a word two rules flag is drawn as both), and
 * nothing of the ones after them: a later flag inside one of them (the adverb
 * in a long sentence) has neither its underline nor its reason, or a sentence
 * of six adverbs showed them all (the review of 16 December). Kept for the
 * set, which a state has again and again as it's drawn.
 */
const firsts = new WeakMap<DecorationSet, DecorationSet>()
function firstFew(all: DecorationSet, doc: ProseMirrorNode, few: number): DecorationSet {
  let found = firsts.get(all)
  if (found) return found
  // Looked for from the top, a stretch at a time: a long page's thousands aren't all read for its first three.
  for (let to = 2000; ; to *= 4) {
    const drawn: Decoration[] = []
    const first = new Set<string>()
    const taken = new Set<string>()
    let left = few
    let reach = -1
    let done = false
    for (const each of all.find(0, to).sort((a, b) => a.from - b.from)) {
      const { over } = each.spec as Spec
      const name = (flag: Over) => `${each.from - flag.back} ${flag.width} ${flag.rule}`
      for (const flag of over) {
        if (flag.back !== 0) continue
        const stretch = `${each.from} ${flag.width}`
        if (!taken.has(stretch)) {
          if (left === 0) continue
          left--
          taken.add(stretch)
        }
        first.add(name(flag))
        reach = Math.max(reach, each.from + flag.width)
      }
      if (left === 0 && each.from >= reach) {
        done = true
        break
      }
      const theirs = over.filter((flag) => first.has(name(flag)))
      if (theirs.length === over.length) drawn.push(each)
      else if (theirs.length) drawn.push(piece(each.from, each.to, theirs))
    }
    if (!done && to < doc.content.size) continue
    found = DecorationSet.create(doc, drawn)
    firsts.set(all, found)
    return found
  }
}

/** What is drawn: every flag with Nib Plus, the first few as a taste of it, or none. */
function drawn(value: State, doc: ProseMirrorNode): DecorationSet | undefined {
  if (value.underline === true) return value.decorations
  return value.underline === false ? undefined : firstFew(value.decorations, doc, value.underline)
}

export function styleCheck(rules: ReadonlySet<Rule>, { underline = true }: { underline?: boolean | number } = {}): Plugin<State> {
  return new Plugin<State>({
    key: styleCheckKey,
    state: {
      init: (_, { doc }) => ({ decorations: DecorationSet.empty, dirty: [{ from: 0, to: doc.content.size }], rules, underline }),
      apply(tr, value, _old, next) {
        let state = value
        if (tr.docChanged) {
          // Underlines move with the text; what changed is marked for checking.
          const dirty = state.dirty.map(({ from, to }) => ({ from: tr.mapping.map(from, -1), to: tr.mapping.map(to, 1) }))
          tr.mapping.maps.forEach((map, index) => {
            const after = tr.mapping.slice(index + 1)
            map.forEach((_oldFrom, _oldTo, from, to) => dirty.push({ from: after.map(from, -1), to: after.map(to, 1) }))
          })
          state = { ...state, decorations: state.decorations.map(tr.mapping, tr.doc), dirty }
        }
        const meta = tr.getMeta(styleCheckKey) as Meta | undefined
        if (meta && 'rules' in meta) state = { ...state, decorations: DecorationSet.empty, dirty: [{ from: 0, to: next.doc.content.size }], rules: meta.rules }
        if (meta && 'recheck' in meta) state = recheck(next.doc, state)
        return state
      },
    },
    props: {
      decorations: (state) => {
        const value = styleCheckKey.getState(state)
        // Looked up by paragraph as it's drawn, not read through for each (../indexedSet).
        const shown = value && drawn(value, state.doc)
        return shown && indexedOf(shown)
      },
    },
    view(view) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const later = (delay: number) => {
        clearTimeout(timer)
        timer = setTimeout(run, delay)
      }
      function run() {
        if (view.isDestroyed) return
        // Decorations mid-composition can break what's being composed.
        if (view.composing) return later(DEBOUNCE_MS)
        if (!styleCheckKey.getState(view.state)?.dirty.length) return
        view.dispatch(view.state.tr.setMeta(styleCheckKey, { recheck: true } satisfies Meta).setMeta('addToHistory', false))
        // A whole document goes in slices, one after another.
        if (styleCheckKey.getState(view.state)?.dirty.length) later(0)
      }
      later(0)
      return {
        update(view, previous) {
          const rules = styleCheckKey.getState(view.state)?.rules
          if (rules !== styleCheckKey.getState(previous)?.rules) later(0)
          else if (view.state.doc !== previous.doc) later(DEBOUNCE_MS)
        },
        destroy: () => clearTimeout(timer),
      }
    },
  })
}

/** Runs the check again with these rules, for when a rule is switched on or off. */
export const withRules = (rules: ReadonlySet<Rule>) => ({ rules }) satisfies Meta

/** The reason for an underline at `pos`, if any: for the status line, where there's no hover. */
export function reasonAt(state: EditorState, pos: number): string | null {
  const value = styleCheckKey.getState(state)
  const found = (value && drawn(value, state.doc))?.find(pos, pos)
  return (found?.[0]?.spec as { reason?: string } | undefined)?.reason ?? null
}

export const styleChecking = (state: EditorState) => styleCheckKey.getState(state) !== undefined

/** How many suggestions the check has found so far, underlined or not: flags over the same stretch are one. */
export function suggestions(state: EditorState): number {
  const found = styleCheckKey.getState(state)?.decorations.find() ?? []
  return found.reduce((total, decoration) => total + ((decoration.spec as { starts?: number }).starts ?? 0), 0)
}

/** How many of the suggestions are underlined as a taste, the first: 0 with Nib Plus, which underlines them all, and when none are. */
export function styleTaste(state: EditorState): number {
  const underline = styleCheckKey.getState(state)?.underline
  return typeof underline === 'number' ? underline : 0
}

/** Whether every flag is underlined (Nib Plus): not when they're only counted, or only the first few are drawn. */
export const styleUnderlined = (state: EditorState) => styleCheckKey.getState(state)?.underline === true
