import { useEffect } from 'react'
import type { Editor, JSONContent } from '@tiptap/react'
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
 * The document open now, and its editor if that's the one on screen for it: read for each comment as it's placed, as
 * the writer may open another while Nib waits for the server. Read once, before, a comment for a piece opened
 * meanwhile was written under its editor, and lost to its next save (the audit of 2026-12-12, B7).
 */
export type OpenNow = () => { activeId: string | null; editor: Editor | null }

/**
 * A comment made a note to self: in the open document through its editor, so the writing there isn't saved over;
 * in any other, written to it. Not in one deleted, or locked: its text can't be read to find the passage; nor in a
 * read-only one. Says whether it went in, or why not: `later` for the open document while its editor isn't yet the
 * one on screen, to come again.
 */
async function place(coming: ComingNote, open: OpenNow): Promise<'placed' | 'there' | 'nowhere' | 'later'> {
  const { activeId, editor } = open()
  if (coming.document === activeId) {
    if (!editor || editor.isDestroyed) {
      // Waited for only where an editor is coming: a locked note open with the vault shut has none for as long as it's
      // open, and its group's comments were never seen, so a note taken off another piece came back at every look.
      const item = await db.items.get(coming.document)
      return !item || item.deletedAt || isLocked(item) || item.readOnly ? 'nowhere' : 'later'
    }
    // A read-only piece's editor takes a change made for it as any other's does, and saves it.
    if (!editor.isEditable) return 'nowhere'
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
  let went: 'placed' | 'there' | 'nowhere' = 'nowhere'
  // Onto the piece as it is when it's written, not as it was read: an edit sync brought in between was written over,
  // and, with no version said, kept nowhere here (the audit of 2026-12-12, B6).
  await items.amend(item.id, (stored) => {
    const placed = placeNote({ kind: item.kind, body: stored }, coming.quote, coming.note)
    went = placed === null ? 'nowhere' : placed === 'there' ? 'there' : 'placed'
    return went === 'placed' ? (placed as JSONContent) : null
  })
  return went
}

let running: Promise<void> | null = null
/** This device's token for notifications sent again once a launch (groups/push `renewPush`). */
let renewed = false
/** What was last sent of this week's words to each group, so the same isn't sent again. */
const sentWeek = new Map<string, string>()

/**
 * The comments others have left on this writer's pieces since the last made notes (groups/pieces `notesFrom`), in
 * every group they're in, made notes to self at their passages; and this writer's words this week sent to each. One whose passage was rewritten, or whose document
 * is gone, locked or read-only, is still read in the group. Never two at once.
 */
export function deliverComments(api: GroupsApi, open: OpenNow): Promise<void> {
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
          let later = false
          for (const note of notes) if ((await place(note, open)) === 'later') later = true
          // Seen only once each is in: one waiting for its editor comes again next time, with those in already found there.
          if (!later) await keepSeen(membership.group, seen)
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

/** While Nib is open, in the app: comments brought in now, as it comes to the front, and every few minutes. `open`: as of the latest render. */
export function useGroupComments(open: OpenNow) {
  useEffect(() => {
    if (!nativeApp) return
    let last = 0
    const look = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < EVERY_MS) return
      last = Date.now()
      void deliverComments((api ??= groupsApi()), () => openNow.current())
    }
    look()
    const timer = window.setInterval(look, EVERY_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  openNow.current = open
}

/** How the open document is read, as the latest render gave it. */
const openNow: { current: OpenNow } = { current: () => ({ activeId: null, editor: null }) }
