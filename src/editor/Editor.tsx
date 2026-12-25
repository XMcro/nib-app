import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { EditorContent, type Editor as TiptapEditor, type EditorOptions, type JSONContent } from '@tiptap/react'
import { isHistoryTransaction, redoDepth, undoDepth } from '@tiptap/pm/history'
import { Fragment, Slice, type Node } from '@tiptap/pm/model'
import { NodeSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { withoutDefaultAlignment } from '../lib/alignment'
import type { Typed } from '../lib/typed'
import { asBlock } from '../lib/links'
import { copyText, SEALED_COPY } from '../lib/clipboard'
import { DOC_BUDGET, allowedImageSrc, imageBytes, toDataUrl } from '../lib/image'
import { keepOriginal } from '../lib/originals'
import { ATTACH_PROBLEMS, insertAttached, keepAttached, NAME_ONLY, withoutFiles } from './attach'
import { useLook } from '../lib/look'
import type { NoticeAction } from '../lib/notices'
import { wordsIn } from '../lib/pictureText'
import { keepPlace, placeOf } from '../lib/places'
import { countWords } from '../lib/stats'
import { nodeText } from '../lib/text'
import { cutHere, draftBegun, leftOut, pastedHere, type Pasted } from '../lib/writtenHere'
import { macApp, nativeApp, touchApp } from '../lib/platform'
import { isLocked } from '../lib/vault'
import type { Item, Kind } from '../db/db'
import { OutlineRail } from './OutlineRail'
import { Ribbon } from '../components/Ribbon'
import type { DailyGoal } from '../lib/goal'
import { spellingAttributes, useSpelling } from '../lib/spelling'
import { EditorStatus, type GoalControls } from './EditorStatus'
import { FindBar } from './FindBar'
import { FormatBar } from './FormatBar'
import { fitted, nibEditor, textClass } from './extensions'
import { arrive, arriveKey } from './arrive'
import { linkPicker, linkPickerKey } from './linkPicker'
import { FootnoteCard, NoteCard } from './NoteCard'
import { restoreNote, type NotePiece } from './NoteToSelf'
import { SelectionToolbar } from './SelectionToolbar'
import { dim, dimKey } from './dim'
import { fold, foldKey } from './fold'
import { reading, readingKey } from './reading'
import { styleCheck as styleCheckPlugin, styleCheckKey, withRules } from './styleCheck/plugin'
import { rulesOn, subscribe } from './styleCheck/settings'
import { scrollerOf } from './scroller'
import { useEditorPlugin } from './useEditorPlugin'
import { placeIn, useKeptEditor, type KeptAs } from './useKeptEditor'

/**
 * The editor on the page, and whose document it holds: where the writer is in it is newer than what's kept (lib/places)
 * when the document is opened again in place of itself, changed on another device or a version restored, as the editor
 * that held it goes only once the next is made.
 */
let onPage: { editor: TiptapEditor; id: RefObject<string | null> } | null = null

/** Where the caret sits vertically in focus mode, as a fraction of the pane. */
const TYPEWRITER_ANCHOR = 0.4

/** How long a picture's words can take to read before Nib says it's reading them: a readied Vision is quicker. */
const READING_SAID_MS = 500

function copyOut(view: EditorView, event: ClipboardEvent, sealed: boolean): boolean {
  const { selection } = view.state
  if (selection.empty) return false
  const { dom, text } = view.serializeForClipboard(selection.content())
  event.preventDefault()
  void copyText(text, dom.innerHTML, sealed ? SEALED_COPY : undefined).catch((error) => console.warn('Nib: could not copy', error))
  if (event.type === 'cut' && view.editable) view.dispatch(view.state.tr.deleteSelection().scrollIntoView().setMeta('uiEvent', 'cut'))
  return true
}

/**
 * The words a paste, a drop or a cut gives the page, counted as the day's
 * count counts a document's (lib/writtenHere): read again once ProseMirror
 * has made the change, at the end of the event, so words joined or split at
 * its edges are counted as they are.
 */
function wordsGained(view: EditorView, then: (gained: number) => void) {
  const before = view.state.doc
  queueMicrotask(() => view.dom.isConnected && then(gainedBetween(before, view.state.doc)))
}

/**
 * The words `after` has more than `before`, read only in the blocks that
 * differ between them, not the whole document written out twice. The rest
 * are the same blocks in both, and the day's count reads each block apart
 * (lib/text plainText), so they add the same to both.
 */
function gainedBetween(before: Node, after: Node): number {
  const both = Math.min(before.childCount, after.childCount)
  let start = 0
  while (start < both && before.child(start) === after.child(start)) start++
  let end = 0
  while (end < both - start && before.child(before.childCount - 1 - end) === after.child(after.childCount - 1 - end)) end++
  const words = (doc: Node) => {
    let count = 0
    for (let at = start; at < doc.childCount - end; at++) count += countWords(nodeText(doc.child(at).toJSON()))
    return count
  }
  return words(after) - words(before)
}

/** What a cut or a paste reads, its words alone, to tell a paste of what was cut from one of anything else (lib/writtenHere pastedHere). */
const readOf = (slice: Slice) => slice.content.textBetween(0, slice.content.size, ' ', ' ').replace(/\s+/g, ' ').trim()

/** Nothing here takes what's dropped while it's read-only, and left alone the browser would open a file in Nib's place. */
function refuseDrop(view: EditorView, event: DragEvent): boolean {
  if (view.editable) return false
  event.preventDefault()
  return true
}

/**
 * What a paste, a drop or a picture's words left out of the day's count
 * (lib/writtenHere), and where in the undo history the change that did it is
 * (`at`): undone, its words are back in the count, and out again if it's
 * redone. `out` is false for a change that put them back in it instead: the
 * pictures kept in place of their words.
 */
type LeftOut = { at: number; pasted: Pasted; out: boolean; undone: boolean }

/** A pasted picture that went in as its words, where those words are now, and what they left out of the day's count (`left`). */
type TypedOut = { file: File; words: string[]; from: number; to: number; left?: LeftOut | null }

/**
 * Puts `words` in at the selection, a paragraph each, the way pasted text
 * goes in, and says where they went. With `ownParagraph` they start one of
 * their own: a paste's second picture, so its words don't run on from the
 * first's.
 */
function typeOut(view: EditorView, file: File, words: string[], ownParagraph: boolean): TypedOut {
  const { schema, selection } = view.state
  const paragraphs = (ownParagraph ? ['', ...words] : words).map((text) =>
    schema.nodes.paragraph.create(null, text ? schema.text(text) : null),
  )
  const tr = view.state.tr.replaceSelection(new Slice(Fragment.from(paragraphs), 1, 1))
  view.dispatch(tr.scrollIntoView())
  return { file, words, from: selection.from, to: tr.selection.to }
}

export function Editor({
  kind,
  initialBody,
  item,
  focus,
  onChange,
  onBlur,
  onNotice,
  goal,
  goals,
  onEditor,
  startTyping = false,
  styleCheck = false,
  onOpenLink,
  readOnly = false,
  docKey,
  keptAs,
  placed,
  screenplay = false,
  ribbon = false,
}: {
  kind: Kind
  initialBody?: JSONContent
  item?: Item
  focus: boolean
  /** With the key this editor was made under (`docKey`), so a change can be told from one by the editor of a document just left. */
  onChange: (body: Typed, key?: string) => void
  onBlur?: () => void
  onNotice?: (message: string, action?: NoticeAction, good?: boolean) => void
  goal?: DailyGoal | null
  goals?: GoalControls
  /** The live editor, for what acts on it from outside: the palette and the Mac's Format menu. */
  onEditor?: (editor: TiptapEditor | null) => void
  /** Bring the keyboard up at once, even on iPhone and iPad: a note opened from a widget is opened to be typed in. */
  startTyping?: boolean
  /** The style check (styleCheck/): Nib Plus underlines what might read better; without it, a count, and this many of them underlined, the first. */
  styleCheck?: false | 'underline' | number
  /** A link to another note was tapped or clicked: open that note, at the line the link is to if it's to one (`block`, lib/links Part). */
  onOpenLink?: (id: string, block: string | null) => void
  /** To be read and copied, and not changed. */
  readOnly?: boolean
  /** What its document is opened as (lib/useOpenDocument), and, as it's left for another, what its editor is kept as for the tab it stays in (editor/kept). */
  docKey?: string
  keptAs?: KeptAs
  /** Opened at a place of its own (App's openingAtPlace), and not where it was left on this device (lib/places). Asked once, as it opens. */
  placed?: () => boolean
  /** The ribbon on a new note (components/Ribbon), as it opens: kept for it after, as the note it begins is saved. */
  ribbon?: boolean
  /** A page written as a screenplay (lib/fountain, editor/Screenplay). Read as it's made: a page that becomes one, or stops being one, is opened again. */
  screenplay?: boolean
}) {
  const page = kind === 'page'
  const [ribbonHere] = useState(ribbon)

  /**
   * Shared by paste and drop. Returns true when the event carried files, so
   * ProseMirror stops and the browser does not handle it — for a drop that
   * matters even when we refuse the file, because otherwise the browser
   * navigates the window to it and unloads the app with an edit possibly still
   * sitting in the save debounce.
   */
  function handleFiles(view: EditorView, files: FileList | null | undefined): boolean {
    const list = [...(files ?? [])]
    if (list.length === 0) return false

    void (async () => {
      let budget = DOC_BUDGET - imageBytes(view.state.doc)
      const typed: TypedOut[] = []
      for (const file of list) {
        // A picture with words in it goes in as its words, to be written
        // with; the notice offers the picture back. A read that takes a
        // while (Vision not readied yet, lib/pictureText warmUp) says so,
        // and says so if it found none, so the page doesn't look stuck.
        let said = false
        const slow = setTimeout(() => {
          said = true
          onNotice?.('Reading the words in the picture…', undefined, true)
        }, READING_SAID_MS)
        const words = await wordsIn(file)
        clearTimeout(slow)
        if (said && !words) onNotice?.('Found no words in the picture, so it went in as a picture.', undefined, true)
        // TipTap defers destroy() by a tick (StrictMode), so `isDestroyed`
        // is still false after unmount. The editable is already out of the
        // document, and dispatching into it would either throw or call
        // onChange on a component that is gone.
        if (!view.dom.isConnected) return
        if (words) {
          const before = view.state.doc
          const one = typeOut(view, file, words, typed.length > 0)
          // Read off a picture, not typed: left out of the day's count as a paste's words are.
          one.left = leftOutAt(view, pastedHere(itemId.current, gainedBetween(before, view.state.doc), { dropped: true }), true)
          typed.push(one)
          continue
        }
        const src = await toDataUrl(file)
        if (!view.dom.isConnected) return
        if (!src || !allowedImageSrc(src)) {
          // Not a picture Nib can hold in a document: with Nib Plus it goes in as an attachment (editor/attach).
          const attached = await keepAttached(file, sealed.current)
          if (!view.dom.isConnected) return
          if (typeof attached === 'string') {
            onNotice?.(attached === 'plus' ? `Can’t add ${file.name || 'that file'}` : ATTACH_PROBLEMS[attached])
            continue
          }
          insertAttached(view, attached)
          continue
        }
        if (src.length > budget) {
          onNotice?.('This document is full — no more images fit')
          break
        }
        budget -= src.length
        // With Nib Plus, the picture as it came is kept beside the library (lib/originals).
        const full = await keepOriginal(file, sealed.current)
        if (!view.dom.isConnected) return
        const node = view.state.schema.nodes.image.create({ src, alt: '', full })
        view.dispatch(view.state.tr.replaceSelectionWith(node))
      }
      if (typed.length === 0) return
      typedOut.current = typed
      const count = countWords(typed.flatMap((one) => one.words).join(' '))
      const many = typed.length > 1
      onNotice?.(`Typed out ${count === 1 ? 'one word' : `${count} words`} from the ${many ? 'pictures' : 'picture'}.`, {
        label: many ? 'Keep the pictures' : 'Keep the picture',
        run: () => void keepPictures(view, typed),
      }, true)
    })()
    return true
  }

  /**
   * The last paste's pictures that went in as their words, followed through
   * every change since (onTransaction), so the notice can still put them back
   * after more writing.
   */
  const typedOut = useRef<TypedOut[]>([])

  /** The note last taken off with Done, followed the same way, so the notice's Undo puts that back and nothing else. */
  const takenOff = useRef<NotePiece[]>([])

  /** What pastes, drops and pictures' words left out of the day's count, or put back in it, followed through the undo history (`followHistory`). */
  const leftOuts = useRef<LeftOut[]>([])
  /** How many changes the undo history held after the last one: one fewer after an undo, one more after a redo. */
  const historyDepth = useRef<number | null>(null)

  /** What the change just made left out of the day's count (`out`), or put back in it, kept with its place in the undo history. */
  function leftOutAt(view: EditorView, pasted: Pasted | null, out: boolean): LeftOut | null {
    if (!pasted) return null
    const one = { at: undoDepth(view.state), pasted, out, undone: false }
    leftOuts.current.push(one)
    return one
  }

  /**
   * A paste undone has its words out of the page again, so back in the day's
   * count, and redone, out of it again; the pictures kept in place of their
   * words, the other way round. An undo takes the change at the top of the
   * history off, and a redo puts one back on top. Full, the history lets go
   * of its earliest changes, which can't be undone after; and once nothing
   * can be redone, nothing undone comes back.
   */
  function followHistory(state: EditorState, transaction: Transaction) {
    const depth = undoDepth(state)
    const was = historyDepth.current ?? depth
    historyDepth.current = depth
    if (isHistoryTransaction(transaction)) {
      const at = depth < was ? was : depth > was ? depth : -1
      for (const one of leftOuts.current) {
        if (one.at !== at || one.undone !== depth > was) continue
        one.undone = !one.undone
        leftOut(itemId.current, one.pasted, one.undone ? !one.out : one.out)
      }
    } else if (depth < was) {
      const gone = was + 1 - depth
      for (const one of leftOuts.current) one.at -= gone
      leftOuts.current = leftOuts.current.filter((one) => one.at > 0)
    }
    // Asked at every key, so only made again when there's something to let go.
    if (leftOuts.current.some((one) => one.undone) && redoDepth(state) === 0) leftOuts.current = leftOuts.current.filter((one) => !one.undone)
  }

  /** The notice's Keep the picture: each picture back in place of its words. */
  async function keepPictures(view: EditorView, typed: TypedOut[]) {
    const srcs = await Promise.all(typed.map(({ file }) => toDataUrl(file)))
    // Each one's original too, with Nib Plus (lib/originals).
    const fulls = await Promise.all(typed.map(({ file }, index) => (srcs[index] ? keepOriginal(file, sealed.current) : null)))
    // Gone, or a later paste's notice is the one that counts now.
    if (!view.dom.isConnected || typedOut.current !== typed) return
    typedOut.current = []
    let budget = DOC_BUDGET - imageBytes(view.state.doc)
    const tr = view.state.tr
    // The last first, so each one's place is still where it was for the next.
    const order = [...typed.keys()].sort((a, b) => typed[b].from - typed[a].from)
    // The words of those put back, out of the page, and so back in the day's count if they're still left out of it.
    let back = 0
    for (const index of order) {
      const { file, from, to, left } = typed[index]
      const src = srcs[index]
      if (!src || !allowedImageSrc(src)) {
        onNotice?.(`Can’t add ${file.name || 'that file'}`)
        continue
      }
      if (src.length > budget) {
        onNotice?.('This document is full — no more images fit')
        continue
      }
      budget -= src.length
      tr.replaceRangeWith(from, Math.max(from, to), view.state.schema.nodes.image.create({ src, alt: '', full: fulls[index] }))
      if (left && !left.undone) back += left.pasted.left
    }
    if (!tr.docChanged) return
    view.dispatch(tr)
    if (back === 0) return
    const pasted = { left: back, from: null }
    leftOut(itemId.current, pasted, false)
    leftOutAt(view, pasted, false)
  }

  const look = useLook()

  // Read when copying: the note can be locked while it's open.
  const sealed = useRef(false)
  sealed.current = item ? isLocked(item) : false

  // The same objects from one render to the next, the extensions and the props:
  // Tiptap compares them, and new ones have it reconfigure the view each time
  // App draws. So the props reach the rest through refs (`files`, `openLink`).
  const made = useMemo(() => nibEditor(page, screenplay), [page, screenplay])
  const files = useRef(handleFiles)
  files.current = handleFiles
  const notice = useRef(onNotice)
  notice.current = onNotice
  // Whose day's count a paste is left out of (lib/writtenHere): none yet for a new document, till its first save.
  const itemId = useRef(item?.id ?? null)
  itemId.current = item?.id ?? null
  // A new document's count starts from its own pastes, not one left unsaved before it.
  useEffect(() => {
    if (!itemId.current) draftBegun()
  }, [])
  const editorProps = useMemo<EditorOptions['editorProps']>(
    () => ({
      // Asked for each time the view is drawn, so the spelling switch (lib/spelling) reaches an open document.
      attributes: () => ({
        class: textClass(page, screenplay),
        // A name for the text box a screen reader meets: what it is (the audit of 2026-11-29).
        'aria-label': page ? 'Page' : 'Note',
        // On the Mac, macOS's inline predictions put provisional text into the
        // page that the editor doesn't know about: typing came out garbled, and
        // text deleted with ⌘A and Delete came back. MainViewController turns
        // them off for the web view too.
        ...(macApp && { writingsuggestions: 'false' }),
        ...spellingAttributes(),
      }),
      // A card from another note, into a locked one: its name, and not its file (editor/attach).
      transformPasted: (slice) => {
        const kept = sealed.current ? withoutFiles(slice) : slice
        if (kept !== slice) notice.current?.(NAME_ONLY)
        return kept
      },
      // Words pasted or dropped in aren't today's writing (lib/writtenHere, Docs/audit-2026-11-25.md M4):
      // they were written somewhere else, or moved here from where they were cut. Dragged within the page, they're only moved.
      handlePaste: (view, event, slice) => {
        if (files.current(view, event.clipboardData?.files)) return true
        const id = itemId.current
        const text = readOf(slice)
        wordsGained(view, (gained) => leftOutAt(view, pastedHere(id, gained, { text }), true))
        return false
      },
      handleDrop: (view, event, _slice, moved) => {
        if (files.current(view, (event as DragEvent).dataTransfer?.files)) return true
        const id = itemId.current
        if (!moved) wordsGained(view, (gained) => leftOutAt(view, pastedHere(id, gained, { dropped: true }), true))
        return false
      },
      handleDOMEvents: {
        dragover: refuseDrop,
        drop: refuseDrop,
        // What's cut may be pasted back: moved, not unwritten (lib/writtenHere). In the app, through the native pasteboard, as copy is.
        cut: (view, event) => {
          const id = itemId.current
          if (view.editable) {
            const text = readOf(view.state.selection.content())
            wordsGained(view, (gained) => cutHere(id, -gained, text))
          }
          return nativeApp && copyOut(view, event, sealed.current)
        },
        // In the app, copy through the native pasteboard (lib/clipboard), with
        // the same HTML and text ProseMirror would have written itself.
        ...(nativeApp && {
          copy: (view, event) => copyOut(view, event, sealed.current),
        }),
      },
      handleClickOn: (_view, _pos, node) => {
        if (node.type.name !== 'noteLink') return false
        openLink.current?.(String(node.attrs.id), asBlock(node.attrs.block))
        return true
      },
      // From the keyboard too: chosen with an arrow key, as a formula is (Math), Return opens it, where it took it out for a new line.
      handleKeyDown: (view, event) => {
        const { selection } = view.state
        if (event.key !== 'Enter' || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return false
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'noteLink' || !openLink.current) return false
        openLink.current(String(selection.node.attrs.id), asBlock(selection.node.attrs.block))
        return true
      },
    }),
    [page, screenplay],
  )

  // Made once: the editor is remounted (keyed) whenever its document changes. Or not made, but the one kept for its tab, as it was left.
  const { editor, scroll: leftAt } = useKeptEditor({
    docKey,
    keptAs,
    // Its body is read once, here.
    make: () => ({ ...made, content: initialBody ? fitted(initialBody, page) : undefined }),
    editable: !readOnly,
    editorProps,
    told: {
      // The document as it stands, which never changes once made, so it is free to hold: written out once, when the save wants it (lib/typed).
      onUpdate: ({ editor }) => {
        const doc = editor.state.doc
        onChange(() => withoutDefaultAlignment(doc.toJSON() as JSONContent), docKey)
      },
      // A paste undone or redone, for the day's count; and words that stand in
      // for a picture: text typed against either end stays outside them, so
      // it stays when the picture goes back.
      onTransaction: ({ editor, transaction }) => {
        followHistory(editor.state, transaction)
        if (!transaction.docChanged) return
        for (const one of [...typedOut.current, ...takenOff.current]) {
          one.from = transaction.mapping.map(one.from, 1)
          one.to = transaction.mapping.map(one.to, -1)
        }
      },
      // Leaving the editor is a natural save point, and narrows the window in
      // which a debounced write could still be pending.
      onBlur: () => onBlur?.(),
    },
    // Where it was left on this device (lib/places), unless it's opened at a place of its own. Not a locked one's, whose place isn't kept:
    // one kept from before it was locked goes as it's left. Nor a draft's, which has no id to keep it by.
    place: () => (item && !isLocked(item) && !placed?.() ? (onPage?.id.current === item.id ? placeIn(onPage.editor) : placeOf(item.id)) : null),
    onLeave: (place) => itemId.current !== null && keepPlace(itemId.current, sealed.current ? null : place),
  })
  useLayoutEffect(() => {
    const mine = { editor, id: itemId }
    onPage = mine
    return () => void (onPage === mine && (onPage = null))
  }, [editor])

  // "Cursor ready" is the whole point of Notes. The `autofocus` option and
  // `commands.focus()` both defer the DOM focus to requestAnimationFrame, which
  // never fires while the tab is hidden — so focus the node directly too.
  // Not in the app on iPhone or iPad: there focus raises the keyboard over the
  // note you just opened. It comes up when the writer taps into the text, and
  // not before. The Mac app has a keyboard, so the cursor is ready there too.
  // Nor in something that's only to be read, which opens at its start, or where it was left.
  // One kept for its tab, or opened where it was left (lib/places), has its cursor where it was, and isn't scrolled to it:
  // it's put back where it was scrolled to, below. Focused through ProseMirror, which puts the browser's caret where its own
  // is at once: focused bare, the browser put its caret at the start, and ProseMirror, taking that for a slip, scrolled to its own.
  const readingOnly = useRef(readOnly)
  readingOnly.current = readOnly
  // For what puts a picture in from outside (addPicture): the note can be locked while it's open.
  if (editor) editor.storage.image.locked = sealed.current

  useEffect(() => {
    if (!editor || (touchApp && !startTyping) || readingOnly.current) return
    if (leftAt === null) {
      editor.commands.focus('end')
      editor.view.dom.focus()
    } else {
      editor.commands.focus(null, { scrollIntoView: false })
      editor.view.focus()
    }
  }, [editor, startTyping, leftAt])

  // Turned on or off with the document open. No update, as the text didn't change.
  useEffect(() => {
    if (editor && editor.isEditable === readOnly) editor.setEditable(!readOnly, false)
  }, [editor, readOnly])

  // The spelling switch (Settings → Writing), changed with the document open: its attributes drawn again.
  const spelling = useSpelling()
  useEffect(() => {
    if (!editor.isDestroyed) editor.view.setProps({})
  }, [editor, spelling])

  // Refs, so the editor (made once) always reaches the current ones.
  const openLink = useRef(onOpenLink)
  openLink.current = onOpenLink
  const self = useRef(item?.id ?? null)
  self.current = item?.id ?? null

  // `[[` lists notes to link to. On the live editor only, like the style check.
  // First, so its Return and arrow keys come before the editor's own.
  // Not in a screenplay, where [[ starts one of Fountain's notes.
  useEditorPlugin(editor, (live) => linkPicker(live, () => self.current), linkPickerKey, { first: true, when: !screenplay })

  // A page's headings fold their sections away, and a list's lines what is under them, on this device (fold.ts).
  useEditorPlugin(editor, () => fold(() => self.current), foldKey)
  useEditorPlugin(editor, arrive, arriveKey)

  // The sentence being read aloud, highlighted (lib/readAloud, through lib/useReadAloud).
  useEditorPlugin(editor, reading, readingKey)

  // One kept for its tab, or opened where it was left, back as far down as it was. After what was folded is folded again, which moves every line below it,
  // and before the editor is announced, so a link followed to one of its lines still ends at that line.
  useEffect(() => {
    const scroller = leftAt === null ? null : scrollerOf(editor)
    if (scroller) scroller.scrollTop = leftAt!
  }, [editor, leftAt])

  // Held in a ref so a new callback each render does not re-announce the editor.
  const announce = useRef(onEditor)
  announce.current = onEditor
  useEffect(() => {
    if (!editor) return
    announce.current?.(editor)
    return () => announce.current?.(null)
  }, [editor])

  // The style check draws on the live editor and is never part of its
  // schema, so turning it on or off leaves the document exactly as it was.
  useEditorPlugin(editor, () => styleCheckPlugin(rulesOn(), { underline: styleCheck === 'underline' || styleCheck }), styleCheckKey, { when: styleCheck })
  useEffect(() => {
    if (!editor || !styleCheck) return
    let rules = rulesOn()
    // The same signal covers which documents are checked; only the rules matter here.
    return subscribe(() => {
      const next = rulesOn()
      if (editor.isDestroyed || [...next].join() === [...rules].join()) return
      rules = next
      editor.view.dispatch(editor.state.tr.setMeta(styleCheckKey, withRules(rules)))
    })
  }, [editor, styleCheck])

  // Typewriter scrolling: hold the caret at a fixed height so the line you are
  // writing never drifts to the bottom of the screen. In focus mode, or all
  // the time if Customize says so (Nib Plus).
  const typewriter = focus || look.typewriter
  useEffect(() => {
    if (!editor || !typewriter) return
    const scroller = scrollerOf(editor)
    if (!scroller) return

    function recentre() {
      const { from } = editor!.state.selection
      const caret = editor!.view.coordsAtPos(from)
      const pane = scroller!.getBoundingClientRect()
      const anchor = pane.top + pane.height * TYPEWRITER_ANCHOR
      const drift = caret.top - anchor
      // Set outright, not scrolled by: iOS 26.5's web view took a scrollBy from anywhere but typing twice over,
      // so going into focus mode, or folding a section above the caret, left the line as far off the other way.
      if (Math.abs(drift) > 1) scroller!.scrollTop += drift
    }

    // Lines folded away or brought back above the caret move it, with no change to the text or to where it is in it.
    const refolded = ({ transaction }: { transaction: Transaction }) => transaction.getMeta(foldKey) !== undefined && recentre()
    editor.on('selectionUpdate', recentre)
    editor.on('update', recentre)
    editor.on('transaction', refolded)
    recentre()
    return () => {
      editor.off('selectionUpdate', recentre)
      editor.off('update', recentre)
      editor.off('transaction', refolded)
    }
  }, [editor, typewriter])

  // In focus mode, everything but the paragraph being written fades back, if
  // Customize says so (Nib Plus).
  useEditorPlugin(editor, dim, dimKey, { when: focus && look.dim })

  return (
    <>
      {editor && <FindBar editor={editor} readOnly={readOnly} />}
      {/* `relative`: the selection toolbar is placed inside this box, so it
          scrolls with the text. Placed against the window instead, it stayed
          put while the text slid under it, over the lines it then covered. */}
      <EditorContent editor={editor} className="relative" />
      {editor && <SelectionToolbar editor={editor} showHeading={page} sealed={item ? isLocked(item) : false} />}
      {editor && (
        <NoteCard
          editor={editor}
          readOnly={readOnly}
          onDone={(removed) => {
            takenOff.current = removed
            onNotice?.('Note to self taken off.', { label: 'Undo', run: () => restoreNote(editor.view, takenOff.current) }, true)
          }}
        />
      )}
      {editor && readOnly && <FootnoteCard editor={editor} />}
      {editor && page && !focus && look.outline && <OutlineRail editor={editor} />}
      {editor && <EditorStatus editor={editor} item={item} goal={goal} goals={goals} readOnly={readOnly} screenplay={screenplay} />}
      {editor && ribbonHere && !readOnly && <Ribbon editor={editor} away={focus} />}
      {editor && touchApp && <FormatBar editor={editor} page={page} screenplay={screenplay} />}
    </>
  )
}
