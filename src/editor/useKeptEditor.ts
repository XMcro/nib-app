import { useEffect, useLayoutEffect, useRef } from 'react'
import { Editor, type EditorOptions } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { TextSelection } from '@tiptap/pm/state'
import type { Place } from '../lib/places'
import { keep, taken } from './kept'
import { scrollerOf } from './scroller'

/** What the editor tells the component drawing it. Called on whichever component that is now: a kept editor outlives the one that made it. */
type Told = Pick<EditorOptions, 'onUpdate' | 'onTransaction' | 'onBlur'>
const toldOf = new WeakMap<Editor, { current: Told }>()

/** What a document being left is kept as (lib/useOpenDocument keptAs). */
export type KeptAs = (docKey: string) => { key: string; id: string } | null

/** Where the writer is in the editor: what's selected, and how far down it's scrolled. */
export const placeIn = (editor: Editor): Place => ({ anchor: editor.state.selection.anchor, head: editor.state.selection.head, scroll: scrollerOf(editor)?.scrollTop ?? 0 })

/**
 * The caret `place` names, as near as `doc` has it: it may have changed
 * since, on another device. The caret alone, where words were chosen: chosen
 * again on opening they'd be unseen on touch, with nothing in focus, and what
 * acts on words chosen, Read aloud among them, would act on them.
 */
function selectionAt(doc: Node, { head }: Place) {
  const at = doc.resolve(Math.min(head, doc.content.size))
  return TextSelection.between(at, at)
}

/**
 * The editor for the document opened as `docKey`: the one kept for it
 * (editor/kept), as it was left, or a new one from `make`. In place of
 * Tiptap's useEditor, which destroys its editor with the component: this one
 * is put away instead when `keptAs` says its document is being left for
 * another, and only otherwise destroyed.
 *
 * A new one opens where its document was left on this device, if `place`
 * has it (lib/places): its caret put back as it's made, as a kept one has
 * its own. `onLeave` is told where it's left, as it goes and as Nib does.
 *
 * `scroll` is how far down it was left, and null for a new one with no place.
 */
export function useKeptEditor({ docKey, keptAs, make, editorProps, editable, told, place, onLeave }: {
  docKey?: string
  keptAs?: KeptAs
  /** The rest of a new editor's options: its extensions and what it opens with. */
  make: () => Partial<EditorOptions>
  editorProps: EditorOptions['editorProps']
  editable: boolean
  told: Told
  /** Where its document was left, for a new one to open at: asked once, as it's made. */
  place?: () => Place | null
  onLeave?: (place: Place) => void
}): { editor: Editor; scroll: number | null } {
  const held = useRef<{ editor: Editor; scroll: number | null } | null>(null)
  if (held.current === null) {
    const back = docKey === undefined ? undefined : taken(docKey)
    if (back) {
      // Its props are the last component's, which is gone. Its view was taken down as it was put away.
      back.editor.setOptions({ editorProps, editable })
      back.editor.mount(document.createElement('div'))
      held.current = { editor: back.editor, scroll: back.scroll }
    } else {
      const now = { current: told }
      const editor = new Editor({
        ...make(),
        editorProps,
        editable,
        onUpdate: (props) => now.current.onUpdate(props),
        onTransaction: (props) => now.current.onTransaction(props),
        onBlur: (props) => now.current.onBlur(props),
      })
      toldOf.set(editor, now)
      const at = place?.() ?? null
      if (at) editor.view.dispatch(editor.state.tr.setSelection(selectionAt(editor.state.doc, at)))
      held.current = { editor, scroll: at?.scroll ?? null }
    }
  }
  const { editor, scroll } = held.current
  // The latest render's, as useEditor keeps its callbacks.
  toldOf.get(editor)!.current = told

  // Read while its lines are still on the page: by the time it's put away the next document's are, and a shorter one has scrolled back up.
  // Where it's left, the same, and as Nib goes, which may be for good.
  const scrolled = useRef(0)
  const leave = useRef(onLeave)
  leave.current = onLeave
  useLayoutEffect(() => {
    const away = () => leave.current?.(placeIn(editor))
    const hidden = () => document.visibilityState === 'hidden' && away()
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', away)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', away)
      const at = placeIn(editor)
      scrolled.current = at.scroll
      leave.current?.(at)
    }
  }, [editor])

  const leaving = useRef(keptAs)
  leaving.current = keptAs
  const going = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    clearTimeout(going.current)
    return () => {
      const as = docKey === undefined ? null : leaving.current?.(docKey)
      if (as) keep(as.key, as.id, editor, scrolled.current)
      // A moment later, and not if it's back by then: in development React takes every component down once and puts it straight back.
      else going.current = setTimeout(() => editor.destroy(), 1)
    }
  }, [editor, docKey])

  return { editor, scroll }
}
