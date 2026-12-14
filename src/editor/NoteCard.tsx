import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { type Editor, useEditorState } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { NodeSelection, PluginKey, type EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { noteCard, openNote, removeNote, rewriteNote, type NotePiece } from './NoteToSelf'

// Above the caret, as the selection toolbar is: below, the keyboard could cover it.
const OPTIONS = { placement: 'top', offset: 10, flip: true, shift: { padding: 4 } } as const

const shouldShow = ({ state, view, element }: { state: EditorState; view: EditorView; element: HTMLElement }) =>
  openNote(state) !== null && (view.hasFocus() || element.contains(document.activeElement))

/** A note to self, open to read (editor/NoteToSelf): its words, Edit, and Done, which takes it off. */
/** `onDone`: a note taken off with Done, to say so and offer it back. */
export function NoteCard({ editor, readOnly, onDone }: { editor: Editor; readOnly?: boolean; onDone?: (removed: NotePiece[]) => void }) {
  const note = useEditorState({ editor, selector: ({ editor }) => openNote(editor.state) })
  const [draft, setDraft] = useState<string | null>(null)
  // Another note, or none: reading again.
  useEffect(() => setDraft(null), [note?.id])
  // Edit's field, open. Left by Escape or Cancel what's in it goes; left any other way, as by a tap back in the text, it's
  // kept, as a formula's is (Math). Once: the field's going after Return or Escape is no second leaving.
  const writing = useRef(false)

  // Placed again once what it holds is drawn: placed as it showed, it was
  // placed empty, and grew down over the words.
  const editing = draft !== null
  useLayoutEffect(() => {
    if (note) editor.view.dispatch(editor.state.tr.setMeta(noteCard, 'updatePosition'))
  }, [editor, note, editing])

  /** `back`: to the writing, which a tap elsewhere has already chosen for itself. */
  function leave(keep: boolean, back: boolean) {
    if (!writing.current) return
    writing.current = false
    const text = draft?.trim()
    if (keep && note && text && text !== note.text) rewriteNote(editor.view, note.id, text)
    setDraft(null)
    if (back) editor.commands.focus()
  }

  return (
    <>
      <BubbleMenu editor={editor} pluginKey={noteCard} shouldShow={shouldShow} options={OPTIONS}>
        {note && (
          <div role="dialog" aria-label="Note to self" className="nib-float w-[min(280px,calc(100vw-32px))] origin-bottom rounded-lg border border-line bg-paper p-1 text-[13px] pointer-coarse:text-[16px]">
            {draft === null ? (
              <>
                <p className="px-2 pt-1.5 pb-1 break-words whitespace-pre-wrap">{note.text}</p>
                {/* Pressed without taking the focus, so the keyboard stays up. */}
                {!readOnly && (
                  <div className="flex justify-end gap-px" onMouseDown={(event) => event.preventDefault()}>
                    <Action
                      onClick={() => {
                        writing.current = true
                        setDraft(note.text)
                      }}
                    >
                      Edit
                    </Action>
                    <Action
                      label="Done, take the note off"
                      onClick={() => {
                        const removed = removeNote(editor.view, note.id)
                        editor.commands.focus()
                        onDone?.(removed)
                      }}
                    >
                      Done
                    </Action>
                  </div>
                )}
              </>
            ) : (
              <>
                <textarea
                  autoFocus
                  aria-label="The note"
                  rows={3}
                  enterKeyHint="done"
                  value={draft}
                  // At the end of the words, to write on; Chrome starts at the beginning.
                  onFocus={(event) => event.currentTarget.setSelectionRange(draft.length, draft.length)}
                  onChange={(event) => setDraft(event.target.value)}
                  onBlur={() => leave(true, false)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      leave(true, true)
                    } else if (event.key === 'Escape') {
                      leave(false, true)
                    }
                  }}
                  className="block w-full resize-none bg-transparent px-2 py-1.5 outline-none"
                />
                {/* On touch there's no Escape. Pressed without taking the focus, so the field isn't left first, which keeps it. */}
                <div className="flex justify-end" onMouseDown={(event) => event.preventDefault()}>
                  <Action onClick={() => leave(false, true)}>Cancel</Action>
                </div>
              </>
            )}
          </div>
        )}
      </BubbleMenu>
      {/* A card coming up isn't said to VoiceOver, which stays in the text: its words are, from here, which is always there. */}
      <p aria-live="polite" className="sr-only">
        {note ? `Note to self: ${note.text}` : ''}
      </p>
    </>
  )
}

const footnoteCard = new PluginKey('footnoteCard')

/** The footnote chosen, if one is: its words. */
const footnoteOf = ({ selection }: EditorState) => (selection instanceof NodeSelection && selection.node.type.name === 'footnote' ? String(selection.node.attrs.text) : null)

// Not by the focus, which text that's read-only can't take: shown while the footnote is the one chosen.
const footnoteShown = ({ editor, state }: { editor: Editor; state: EditorState }) => !editor.isEditable && footnoteOf(state) !== null

/**
 * A footnote, tapped in a read-only document: its words, to read. Written,
 * they're in the selection toolbar's field, which a read-only document hasn't,
 * and otherwise only in a tooltip, which a touch screen can't show (the audit
 * of 2026-12-12).
 */
export function FootnoteCard({ editor }: { editor: Editor }) {
  const text = useEditorState({ editor, selector: ({ editor }) => footnoteOf(editor.state) })
  return (
    <>
      <BubbleMenu editor={editor} pluginKey={footnoteCard} shouldShow={footnoteShown} options={OPTIONS}>
        {text !== null && (
          <div role="dialog" aria-label="Footnote" className="nib-float w-[min(280px,calc(100vw-32px))] origin-bottom rounded-lg border border-line bg-paper p-1 text-[13px] pointer-coarse:text-[16px]">
            <p className="px-2 py-1.5 break-words whitespace-pre-wrap">{text}</p>
          </div>
        )}
      </BubbleMenu>
      {/* Said, as a note to self is (NoteCard). */}
      <p aria-live="polite" className="sr-only">
        {text !== null ? `Footnote: ${text}` : ''}
      </p>
    </>
  )
}

function Action({ label, onClick, children }: { label?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button aria-label={label} onClick={onClick} className="h-[26px] cursor-pointer rounded-[5px] px-2 text-[12px] hover:bg-item-hover pointer-coarse:h-11 pointer-coarse:px-3 pointer-coarse:text-[15px]">
      {children}
    </button>
  )
}
