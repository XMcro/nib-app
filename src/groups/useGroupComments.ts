import { useEffect, type RefObject } from 'react'
import type { Editor } from '@tiptap/react'
import { db } from '../db/db'
import * as items from '../db/items'
import { NOTE_TO_SELF } from '../editor/NoteToSelf'
import { nativeApp } from '../lib/platform'
import { isLocked } from '../lib/vault'
import { findQuote } from '../share/anchor'
import { groupsApi, type GroupsApi } from './api'
import { openGroup } from './index'
import { hasNote, notesFrom, placeNote, unnoted, type ComingNote } from './pieces'
import { renewPush } from './push'
import { keepSeen, liveGroups, loadGroups, readGroups } from './store'
import { sendWeek, thisWeek } from './together'

/** How often, at most, Nib asks for new comments while it's open, and comes to the front. */
const EVERY_MS = 5 * 60_000

/**
 * A comment made a note to self: in the open document through its editor, so the writing there isn't saved over;
 * in any other, written to it. Not in one deleted, or locked: its text can't be read to find the passage. Says
 * whether it went in, or why not.
 */
async function place(coming: ComingNote, open: { activeId: string | null; editor: Editor | null }): Promise<'placed' | 'there' | 'nowhere'> {
  const { editor } = open
  if (coming.document === open.activeId && editor && !editor.isDestroyed) {
    const { state } = editor
    if (hasNote(state.doc, coming.note.id)) return 'there'
    const range = findQuote(state.doc, coming.quote)
    // Only where the passage carries no note yet: one on it whole would take the writer's own off (groups/pieces `unnoted`).
    const free = range ? unnoted(state.doc, range) : []
    if (free.length === 0) return 'nowhere'
    const mark = state.schema.marks[NOTE_TO_SELF].create(coming.note)
    const tr = state.tr
    for (const part of free) tr.addMark(part.from, part.to, mark)
    editor.view.dispatch(tr)
    return 'placed'
  }
  const item = await db.items.get(coming.document)
  if (!item || item.deletedAt || isLocked(item)) return 'nowhere'
  const placed = placeNote(item, coming.quote, coming.note)
  if (placed === null || placed === 'there') return placed === 'there' ? 'there' : 'nowhere'
  await items.update(item.id, placed)
  return 'placed'
}

let running: Promise<void> | null = null
/** This device's token for notifications sent again once a launch (groups/push `renewPush`). */
let renewed = false
/** What was last sent of this week's words to each group, so the same isn't sent again. */
const sentWeek = new Map<string, string>()

/**
 * The comments others have left on this writer's pieces since the last made notes (groups/pieces `notesFrom`), in
 * every group they're in, made notes to self at their passages; and this writer's words this week sent to each. One whose passage was rewritten, or whose document
 * is gone or locked, is still read in the group. Never two at once.
 */
export function deliverComments(api: GroupsApi, open: { activeId: string | null; editor: Editor | null }): Promise<void> {
  running ??= (async () => {
    try {
      await loadGroups()
      if (!renewed) {
        renewed = true
        await renewPush(api, liveGroups(readGroups())).catch((error: unknown) => console.warn('Nib: could not renew the writing groups’ notifications', error))
      }
      const documents = (await db.items.toCollection().primaryKeys()) as string[]
      for (const membership of liveGroups(readGroups())) {
        try {
          const names = async () => new Map((await openGroup(api, membership)).members.map((one) => [one.id, one.name]))
          const { notes, seen } = await notesFrom(api, membership, documents, names)
          for (const note of notes) await place(note, open)
          await keepSeen(membership.group, seen)
          // And this writer's words this week, for the group's total (groups/together).
          const { week, words } = thisWeek()
          if (sentWeek.get(membership.group) !== `${week} ${words}`) {
            await sendWeek(api, membership, week, words)
            sentWeek.set(membership.group, `${week} ${words}`)
          }
        } catch (error) {
          // One group out of reach, or left behind this device's back: the others still come.
          console.warn('Nib: could not bring in the comments from a writing group', error)
        }
      }
    } finally {
      running = null
    }
  })()
  return running
}

let api: GroupsApi | undefined

/** While Nib is open, in the app: comments brought in now, as it comes to the front, and every few minutes. */
export function useGroupComments(editorRef: RefObject<Editor | null>, activeId: string | null) {
  useEffect(() => {
    if (!nativeApp) return
    let last = 0
    const look = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < EVERY_MS) return
      last = Date.now()
      void deliverComments((api ??= groupsApi()), { activeId: activeNow.current, editor: editorRef.current })
    }
    look()
    const timer = window.setInterval(look, EVERY_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [editorRef])
  activeNow.current = activeId
}

/** The document open now, read as each look starts. */
const activeNow: { current: string | null } = { current: null }
