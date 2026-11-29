import Dexie from 'dexie'
import type { JSONContent } from '@tiptap/react'
import { db, type Revision } from './db'

/**
 * How far back History reaches without Nib Plus. Older versions are kept, not
 * deleted, and show again with Plus: nothing here is ever trimmed.
 */
export const FREE_DAYS = 30

/** Edits within this window fold into the revision that opened it. */
export const COALESCE_MS = 5 * 60_000

function forItem(itemId: string) {
  return db.revisions
    .where('[itemId+createdAt]')
    .between([itemId, Dexie.minKey], [itemId, Dexie.maxKey])
}

/** Newest first. */
export async function list(itemId: string): Promise<Revision[]> {
  return forItem(itemId).reverse().toArray()
}

/** Newest first and `limit` of them: History's, a page at a time. */
export function latest(itemId: string, limit: number): Promise<Revision[]> {
  return forItem(itemId).reverse().limit(limit).toArray()
}

/** When each version was made, newest first. From the index, reading no text. */
export async function times(itemId: string): Promise<number[]> {
  return ((await forItem(itemId).reverse().keys()) as unknown as [string, number][]).map(([, at]) => at)
}

/** Each version's id and when it was made, oldest first, from the index alone: no text is read (lib/mirror). */
export async function shelf(itemId: string): Promise<{ ids: string[]; times: number[] }> {
  const [keys, ids] = await Promise.all([forItem(itemId).keys(), forItem(itemId).primaryKeys()])
  return { ids: ids as string[], times: (keys as unknown as [string, number][]).map(([, at]) => at) }
}

export async function newest(itemId: string): Promise<Revision | undefined> {
  return forItem(itemId).reverse().first()
}

/**
 * Saves fire every few hundred milliseconds, so a revision per save would be
 * useless noise. Edits made close together update the revision that opened the
 * window — keeping its original timestamp, so the window really does expire.
 *
 * `replaces` and `version`: the document's version this save writes over, and
 * the one it makes. It folds only into the version that saved what it writes
 * over: text that came between (sync takes another device's edit without a
 * version) starts one of its own, or what that edit took out was in none.
 */
export async function record(
  itemId: string,
  body: JSONContent,
  { now = Date.now(), force = false, replaces, version }: { now?: number; force?: boolean; replaces?: number; version?: number } = {},
): Promise<void> {
  // Into the version this device's last save made, nothing between: written as it is, nothing read or compared.
  // Read and compared, the text of a long page cost half of each save. Only if it's still there: a lock, or sync,
  // takes a document's history away, and this would have brought a version back.
  const last = lastSaved.get(itemId)
  if (!force && last && version !== undefined && last.version === replaces && now >= last.createdAt && now - last.createdAt < COALESCE_MS && (await db.revisions.where('id').equals(last.id).count())) {
    await db.revisions.put({ id: last.id, itemId, body, createdAt: last.createdAt, version })
    lastSaved.set(itemId, { ...last, version })
    return
  }
  const latest = await newest(itemId)
  // Never store the same text twice in a row.
  if (latest && JSON.stringify(latest.body) === JSON.stringify(body)) return
  // The one to fold into is the newest stamped no later than now. One stamped
  // later, by a device whose clock runs fast, would otherwise take in every
  // save here until that time came.
  const open = latest && latest.createdAt > now ? await forItem(itemId).and((one) => one.createdAt <= now).last() : latest
  // `force` starts a fresh revision regardless — used before restoring, so the
  // draft being replaced is always recoverable.
  if (!force && open && now - open.createdAt < COALESCE_MS && (replaces === undefined || open.version === replaces)) {
    await db.revisions.update(open.id, { body, version })
    remember(itemId, open.id, open.createdAt, version)
    return
  }
  const id = crypto.randomUUID()
  await db.revisions.add({ id, itemId, body, createdAt: now, ...(version === undefined ? {} : { version }) })
  remember(itemId, id, now, version)
}

/** The version each document's last save here went into, for the next to fold into without reading it (`record`). */
const lastSaved = new Map<string, { id: string; createdAt: number; version: number }>()

function remember(itemId: string, id: string, createdAt: number, version: number | undefined) {
  if (version === undefined) lastSaved.delete(itemId)
  else lastSaved.set(itemId, { id, createdAt, version })
}

/**
 * Both sides of a text replaced, each a version of its own: the `loser`, then
 * the `winner`, if it is to be kept, a millisecond later. `earlier`: how far
 * behind the clock they may be stamped. `write`: how each is stored.
 * `winnerVersion`: the document's version the winner stands as.
 */
export async function recordPair(itemId: string, loser: JSONContent, winner: JSONContent | null, earlier = 0, write = record, winnerVersion?: number): Promise<void> {
  // Stamped strictly after every revision already stored. Records written in
  // the same millisecond tie in the [itemId+createdAt] index and come back in
  // random-uuid order, which lets the history panel label the other tab's
  // text "Current" and offer to restore the text already in the document. Only the forced pair needs this; an ordinary save either
  // coalesces or appends, so it cannot tie.
  const last = await newest(itemId)
  const at = Math.max(Date.now() - earlier, (last?.createdAt ?? 0) + 1)
  await write(itemId, loser, { force: true, now: at })
  // Forced too, or the coalesce window would fold this straight into the
  // snapshot just taken and destroy the very text it preserved.
  // As the document's version it stands at (`winnerVersion`), so the next save folds into it.
  if (winner) await write(itemId, winner, { force: true, now: at + 1, version: winnerVersion })
}

/** Each of a document's versions in turn, none held once seen: a long page's whole history, read at once, can be most of a gigabyte. */
export function eachFor(itemId: string, visit: (revision: Revision) => void): Promise<void> {
  return forItem(itemId).each(visit)
}

export async function removeFor(itemId: string): Promise<void> {
  lastSaved.delete(itemId)
  await db.revisions.bulkDelete(await forItem(itemId).primaryKeys())
}

/** Every revision, across every document. Used by the lossless backup. */
export function listAll(): Promise<Revision[]> {
  return db.revisions.toArray()
}
