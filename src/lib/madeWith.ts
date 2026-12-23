import { useEffect } from 'react'
import type { Item } from '../db/db'
import * as items from '../db/items'
import { NOTE_TO_SELF } from '../editor/NoteToSelf'
import { liveGroups, readGroups, type Groups } from '../groups/store'
import { readCollection, type Collection } from './collection'
import { FEATURES, readFeatures, setFeatures, type Feature } from './features'
import { readFolderSettings, type FolderSettings } from './folderSettings'
import { forgetLibrary, libraryExpected } from './libraryExpected'
import { nextAt } from './reminders'
import { submissionsOf, readSubmissions, type Submissions } from './submissions'
import { localDay } from './time'
import type { SyncStatus } from '../sync/status'
import { listsOf, readTodos, todosOf, type Todos } from './todoStore'

/**
 * A new device's library, brought by its first sync (components/SyncPanel): each switch with something of the writer's
 * made with it is turned on then, so nothing they made looks switched off (the owner's word, 14 December). The switches
 * themselves are each device's own, and don't travel. Only what's kept with the writing counts: tabs, read aloud,
 * style check, focus sounds, the daily goal and voice notes (a voice note is a note) leave nothing of their own.
 */
export type Library = {
  documents: Pick<Item, 'kind' | 'body' | 'deletedAt' | 'screenplay' | 'template' | 'reminder' | 'expires' | 'goal' | 'shares' | 'posted' | 'summary' | 'status' | 'stamps'>[]
  folders: FolderSettings
  todos: Todos
  submissions: Submissions
  groups: Groups
  /**
   * What only Stamps in use leaves (lib/collection): trades at the market, Christmas's and the birthday's presents, each
   * opened only with Stamps on (components/useRewardSheets). Not the stampbook's stamps, coins for coming back or writing,
   * nor December's calendar doors caught up: with Stamps off Nib collects the day's pack, a missed door with it, and coins
   * all the same, quietly, on every device (lib/keptOff, lib/useStamps), so a library never used with Stamps has them.
   */
  collection: Pick<Collection, 'trades' | 'christmas' | 'birthday'>
}

/** A trade the writer made at the market, or a code given there: not coins Nib collected for them. */
const traded = (trade: Collection['trades'][number]) => trade.sold.length > 0 || trade.kind === 'code' || Boolean(trade.bought?.length || trade.gave?.length || trade.spent)

/** Whether a document's text has a note to self in it (editor/NoteToSelf), read from its JSON as stored. */
function hasNoteToSelf(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false
  const { marks, content } = node as { marks?: unknown; content?: unknown }
  if (Array.isArray(marks) && marks.some((mark) => (mark as { type?: unknown } | null)?.type === NOTE_TO_SELF)) return true
  return Array.isArray(content) && content.some(hasNoteToSelf)
}

/** The switches the library has something made with, `now`. */
export function madeWith({ documents, folders, todos, submissions, groups, collection }: Library, now = Date.now()): Feature[] {
  const live = documents.filter((document) => !document.deletedAt)
  const any = (test: (document: Library['documents'][number]) => unknown) => live.some((document) => Boolean(test(document)))
  const found: Record<Feature, boolean> = {
    // A book: its title page, its goal, its characters and places (lib/folderSettings), or a chapter's card: its summary or its status.
    manuscripts: Object.values(folders).some((folder) => !folder.gone && (folder.title || folder.author || folder.goal || folder.cast?.length)) || any((document) => document.summary || document.status),
    screenplays: any((document) => document.kind === 'page' && document.screenplay === true),
    todos: todosOf(todos).length > 0 || listsOf(todos).length > 0,
    voiceNotes: false,
    templates: any((document) => document.template === true),
    // A reminder or an expiry date still to come: one gone by is as none (db/db, lib/expiry).
    reminders: any((document) => (document.reminder && nextAt(document.reminder, now) !== undefined) || (document.expires && document.expires > localDay(now))),
    tabs: false,
    readAloud: false,
    styleCheck: false,
    notesToSelf: any((document) => hasNoteToSelf(document.body)),
    focusSounds: false,
    sprints: any((document) => document.goal),
    dailyGoal: false,
    shareDraft: any((document) => document.shares?.length),
    groups: liveGroups(groups).length > 0,
    submissions: submissionsOf(submissions).length > 0,
    blog: any((document) => document.posted?.length),
    stamps: any((document) => document.stamps?.length) || collection.trades.some(traded) || collection.christmas.length > 0 || collection.birthday.length > 0,
  }
  return FEATURES.filter((feature) => found[feature])
}

export { expectLibrary } from './libraryExpected'

/**
 * After a sync (`synced`): if a library was expected, the switches it has something made with turned on, the rest left
 * as they are, and nothing expected any more. Later changes from other devices turn nothing on: by then the switches
 * here are the writer's.
 */
export async function switchOnWhatArrived() {
  if (!libraryExpected()) return
  forgetLibrary()
  const made = madeWith({
    documents: await items.listAll(),
    folders: readFolderSettings(),
    todos: readTodos(),
    submissions: readSubmissions(),
    groups: readGroups(),
    collection: readCollection(),
  })
  if (made.length) setFeatures({ ...readFeatures(), ...Object.fromEntries(made.map((feature) => [feature, true])) })
}

/**
 * After each sync, in the app (App): a new device's library, all here once it says synced, switched on for. A join whose
 * Nib Plus has lapsed keeps it on its way: paid for again, with nothing of the device's own meanwhile, it comes and is
 * switched on for then (the owner's word, 14 December).
 */
export function useSwitchOnWhatArrives(status: SyncStatus) {
  useEffect(() => {
    if (status.state === 'synced') void switchOnWhatArrived()
  }, [status])
}
