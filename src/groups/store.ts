import { useSyncExternalStore } from 'react'
import { GROUP_ID_SHAPE, MEMBER_ID_SHAPE } from '../../worker/wire.mjs'
import { readJson, writeJson } from '../lib/jsonStorage'
import { keychain } from '../lib/keychain'
import { nativeApp } from '../lib/platform'
import { groupToMake, memberToJoin, MOST_TITLE, type Membership } from './index'

/**
 * The writing groups this writer is in, by group: each group's key and this writer's own key for it (groups/index
 * `Membership`), which nothing but its members holds. In the app, kept in the Keychain, as the sync code is: the
 * web view's storage can be cleared by iOS, and losing them would be losing the groups. Where the Keychain refuses
 * (a build without its entitlement), in the page's storage instead, and read from both. With sync on, they go to
 * the writer's other devices in one sealed record (sync/engine), merged group by group, the latest change kept. A
 * group left is kept as only that, its keys gone, so that every device lets go of it. Not in backups, which aren't
 * encrypted.
 */

/**
 * A membership as kept: when it last changed, and when it was left, if it was. `invite`: the owner's invite, its code
 * and when it runs out, which the server can't say again: it keeps only what the code makes (groups/crypto). `seen`:
 * the last comment on this writer's pieces made a note to self (groups/pieces `notesFrom`), on whichever device.
 * `blocked`: members this writer blocked in the group, whose pieces and comments aren't shown to them or made notes
 * (groups/pieces); told to no one.
 */
export type Kept = Membership & { at: number; left?: number; invite?: { code: string; expiresAt: number }; seen?: number; blocked?: string[] }
export type Groups = Record<string, Kept>

const KEY = 'nib-groups'
/** Sent on the window when they're changed here, for sync to send them soon (sync/session). */
export const GROUPS_CHANGED = 'nib-groups-changed'
/** A group left this long ago is forgotten altogether: every device has long since let go of it. */
const LEFT_KEPT_MS = 180 * 86_400_000

const GROUP = new RegExp(`^${GROUP_ID_SHAPE}$`)
const MEMBER = new RegExp(`^${MEMBER_ID_SHAPE}$`)
const isText = (value: unknown, most = 4000): value is string => typeof value === 'string' && value.length <= most
const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

/** What was kept, or synced, read as memberships: any that isn't one is left out. */
export function asGroups(raw: unknown): Groups | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Groups = {}
  for (const [id, one] of Object.entries(raw as Record<string, Partial<Kept>>)) {
    if (!one || typeof one !== 'object' || one.group !== id || !GROUP.test(id) || typeof one.member !== 'string' || !MEMBER.test(one.member)) continue
    // Never left out for its name, which the group's owner gives it: cut (the audit of 2026-11-29).
    if (!isText(one.key) || !isText(one.seed) || !isText(one.name, 200) || !isTime(one.joined) || !isTime(one.at)) continue
    const title = typeof one.title === 'string' ? one.title.slice(0, MOST_TITLE) : '?'
    if (one.left !== undefined && !isTime(one.left)) continue
    const invite = one.invite && isText(one.invite.code, 20) && isTime(one.invite.expiresAt) ? { invite: { code: one.invite.code, expiresAt: one.invite.expiresAt } } : {}
    const seen = isTime(one.seen) ? { seen: one.seen } : {}
    const blocked = Array.isArray(one.blocked) && one.blocked.length > 0 && one.blocked.length <= 100 && one.blocked.every((who) => typeof who === 'string' && MEMBER.test(who)) ? { blocked: one.blocked } : {}
    out[id] = { group: id, key: one.key, member: one.member, seed: one.seed, name: one.name, title, joined: one.joined, at: one.at, ...(one.left === undefined ? {} : { left: one.left }), ...invite, ...seen, ...blocked }
  }
  return out
}

/** Group by group, whichever changed last; this device's, on a tie. A group left long ago is forgotten. */
export function mergeGroups(here: Groups, there: Groups, now = Date.now()): Groups {
  const out: Groups = {}
  for (const id of new Set([...Object.keys(here), ...Object.keys(there)])) {
    const [mine, theirs] = [here[id], there[id]]
    const kept = !theirs || (mine && mine.at >= theirs.at) ? mine : theirs
    if (kept.left !== undefined && kept.left < now - LEFT_KEPT_MS) continue
    // Comments made notes on either device aren't made again on the other.
    const seen = Math.max(mine?.seen ?? 0, theirs?.seen ?? 0)
    out[id] = seen > 0 ? { ...kept, seen } : kept
  }
  return out
}

let groups: Groups = {}
let loading: Promise<void> | null = null
/** They've been read from where they're kept: none before that isn't none. */
let loaded = false
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Read from where they're kept, once; anything kept before that, merged in, so nothing is lost either way. */
export function loadGroups(): Promise<void> {
  loading ??= (async () => {
    let stored: unknown = null
    if (nativeApp) {
      try {
        stored = JSON.parse((await keychain.get({ key: KEY })).value ?? 'null')
      } catch (error) {
        console.warn('Nib: could not read the writing groups from the Keychain', error)
      }
    }
    // Where the Keychain refused them, or outside the app.
    const inPage = asGroups(readJson<unknown>(KEY, null)) ?? {}
    groups = mergeGroups(mergeGroups(groups, asGroups(stored) ?? {}), inPage)
    loaded = true
    listeners.forEach((listener) => listener())
  })()
  return loading
}

export const useGroups = () => useSyncExternalStore(subscribe, () => groups)
export const readGroups = () => groups

/** The groups this writer is in now, the earliest joined first. */
export const liveGroups = (all: Groups): Kept[] =>
  Object.values(all)
    .filter((one) => one.left === undefined)
    .sort((a, b) => a.joined - b.joined)

/** How many this writer is in now; null till they've been read, as Nib opens. */
export const useGroupCount = () => useSyncExternalStore(subscribe, () => (loaded ? liveGroups(groups).length : null))

/** Kept, where they're kept. `here`: changed on this device, so said for sync. */
async function keep(next: Groups, here: boolean) {
  groups = next
  listeners.forEach((listener) => listener())
  if (here) window.dispatchEvent(new Event(GROUPS_CHANGED))
  if (nativeApp) {
    try {
      await keychain.set({ key: KEY, value: JSON.stringify(groups) })
      return
    } catch (error) {
      console.warn('Nib: the Keychain refused the writing groups; they are kept in the page’s storage', error)
    }
  }
  writeJson(KEY, groups)
}

/** A group made or joined here, or changed (a new name, a new invite). */
export async function keepMembership(membership: Membership & Pick<Kept, 'invite' | 'blocked'>) {
  await loadGroups()
  await keep({ ...groups, [membership.group]: { ...membership, title: membership.title.slice(0, MOST_TITLE), at: Date.now() } }, true)
}

/** How far comments on this writer's pieces in a group have been made notes to self: not changed in when it last changed, so it never wins over a real change. */
export async function keepSeen(group: string, seen: number) {
  await loadGroups()
  const was = groups[group]
  if (!was || was.left !== undefined || (was.seen ?? 0) >= seen) return
  await keep({ ...groups, [group]: { ...was, seen } }, true)
}

/** A group left here, or deleted, or one this writer was removed from: only that is kept, its keys gone. */
export async function forgetMembership(group: string) {
  await loadGroups()
  const was = groups[group]
  if (!was || was.left !== undefined) return
  const now = Date.now()
  const { invite: _gone, blocked: _blocked, ...rest } = was
  await keep({ ...groups, [group]: { ...rest, key: '', seed: '', at: now, left: now } }, true)
}

/** Someone in a group blocked by this writer, or unblocked: on every device of theirs, and told to no one. */
export async function blockMember(group: string, member: string, blocked: boolean) {
  await loadGroups()
  const was = groups[group]
  if (!was || was.left !== undefined) return
  const others = (was.blocked ?? []).filter((one) => one !== member)
  const list = blocked ? [...others, member] : others
  const { blocked: _was, ...rest } = was
  await keep({ ...groups, [group]: { ...rest, ...(list.length > 0 ? { blocked: list } : {}), at: Date.now() } }, true)
}

/** Another device's, merged with this one's, as sync brings them. */
export async function takeInGroups(there: Groups) {
  await loadGroups()
  const both = mergeGroups(groups, there)
  if (JSON.stringify(both) !== JSON.stringify(groups)) await keep(both, false)
}

/** In place of this device's: a test's devices, taking turns. */
export async function replaceGroups(next: Groups) {
  await loadGroups()
  await keep(next, false)
}

/**
 * The group this device is making: its id and key, and its maker's key in it (groups/index `groupToMake`), kept from
 * before it's first sent until it's among the groups kept. Made, and its answer lost on the way back, the server has
 * a group no one can open unless it's made again with these, and it's made again in place (worker/group `create`):
 * on the owner's iPhone the answer didn't come, the screen was left and begun again, and two such groups were left
 * holding two of the subscription's five (build 64, 12 December). Kept where the groups are, on this device alone.
 */
const MAKING = 'nib-group-making'
export type Making = Awaited<ReturnType<typeof groupToMake>>

function asMaking(raw: unknown): Making | null {
  const one = raw as Partial<Making> | null
  if (!one || typeof one !== 'object' || !one.group || !one.me) return null
  const { group, me } = one
  if (typeof group.id !== 'string' || !GROUP.test(group.id) || !isText(group.key)) return null
  if (typeof me.member !== 'string' || !MEMBER.test(me.member) || !isText(me.seed) || !isText(me.publicKey)) return null
  return { group: { id: group.id, key: group.key }, me: { seed: me.seed, publicKey: me.publicKey, member: me.member } }
}

/**
 * What's kept under `key`, on this device alone, where the groups are: in the Keychain, or the page's storage without
 * one. The page's copy first: it's there only when the Keychain refused the latest write, so it's the later of the two.
 */
async function keptAt(key: string, lasting = false): Promise<unknown> {
  const paged = readJson<unknown>(key, null)
  if (paged || !nativeApp) return paged
  try {
    return JSON.parse((await keychain.get({ key, ...(lasting ? { lasting } : {}) })).value ?? 'null')
  } catch (error) {
    console.warn(`Nib: could not read ${key} from the Keychain`, error)
    return null
  }
}

async function keepAt(key: string, value: unknown, lasting = false) {
  if (nativeApp) {
    try {
      await keychain.set({ key, value: JSON.stringify(value), ...(lasting ? { lasting } : {}) })
      unpage(key)
      return
    } catch (error) {
      console.warn(`Nib: the Keychain refused ${key}; it is kept in the page’s storage`, error)
    }
  }
  writeJson(key, value)
}

/** The page's own copy, let go of. */
function unpage(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // Nothing kept.
  }
}

async function forgetAt(key: string, lasting = false) {
  if (nativeApp) await keychain.remove({ key, ...(lasting ? { lasting } : {}) }).catch((error: unknown) => console.warn(`Nib: could not let go of ${key}`, error))
  unpage(key)
}

/**
 * The one piece this writer has shared in a writing group without Nib Plus, which they may once (the owner's, 19
 * December): which document, in which group, as which member of it. On this device alone, among the Keychain's
 * lasting entries, which stay through Nib being deleted and downloaded again (lib/keychain; the others don't, and a
 * mark kept with them was a new free share with every reinstall: the review of 19 December); never synced, and not
 * among the groups, which are. The server holds the same for as long as the member is in the group (worker/group
 * `share`), and forgets it when they leave: joining again is with another key (`forgetJoining`), so that it stays
 * used then is this mark's to say.
 *
 * `unsure`: this device doesn't know that `document` is the piece the server has. Kept so before a first share is
 * sent, so one that arrived and was never heard back from is still the one; and, with no `document`, where the server
 * said the share was used and this device had never known of it (the writer's other device shared it). Unsure, the
 * server is asked, and says. `over`: the piece was taken down.
 */
const FREE_SHARE = 'nib-group-free-share'
export type FreeShare = { group: string; member: string; document: string | null; unsure?: true; over?: true }

const asFreeShare = (kept: unknown): FreeShare | null => {
  const one = kept as Partial<FreeShare> | null
  if (!one || typeof one !== 'object' || typeof one.group !== 'string' || !GROUP.test(one.group) || typeof one.member !== 'string' || !MEMBER.test(one.member)) return null
  if (one.document !== null && typeof one.document !== 'string') return null
  return { group: one.group, member: one.member, document: one.document, ...(one.unsure === true ? { unsure: true } : {}), ...(one.over === true ? { over: true } : {}) }
}

let freeShare: FreeShare | null = null
let freeLoading: Promise<void> | null = null

/**
 * Read from where it's kept, once. A Keychain that can't be read, or holds something else, reads as none: the server
 * still holds the rule in the group, and reading it as used would refuse a writer who has shared nothing.
 */
export function loadFreeShare(): Promise<void> {
  freeLoading ??= (async () => {
    freeShare = asFreeShare(await keptAt(FREE_SHARE, true))
    listeners.forEach((listener) => listener())
  })()
  return freeLoading
}

export const useFreeShare = () => useSyncExternalStore(subscribe, () => freeShare)
export const readFreeShare = () => freeShare

/** Kept, or none kept any more: a first share that the server refused outright, and a test's. */
export async function keepFreeShare(next: FreeShare | null) {
  await loadFreeShare()
  freeShare = next
  listeners.forEach((listener) => listener())
  if (next) await keepAt(FREE_SHARE, next, true)
  else await forgetAt(FREE_SHARE, true)
}

/** Whether `document`, in the group `membership` is of, is the piece the mark is of, and not taken down. */
export const isFreePiece = (mark: FreeShare | null, membership: Pick<Membership, 'group' | 'member'>, document: string): boolean =>
  mark !== null && !mark.over && mark.group === membership.group && mark.member === membership.member && mark.document === document

/**
 * Where the free share stands for `document`. `here`: where it's shared without a receipt: true, in any group; a
 * group's id, there alone; null, nowhere, and sharing asks for Plus. `first`: none is known to be shared yet, so the
 * next is said to be the one.
 *
 * With no mark, the first, anywhere. With one whose writer isn't the member of its group they were (left, removed,
 * joined again), or taken down: nowhere. Unsure of a first that was begun: still the first, anywhere, and the group
 * it was begun in is asked before another is shared in its place (components/GroupsPanel `ShareToGroup`). Unsure
 * with no document: anything, in that group, for the server to say. Otherwise that document, in that group.
 */
export function freeShareOf(mark: FreeShare | null, all: Groups, document: string): { first: boolean; here: string | true | null } {
  if (!mark) return { first: true, here: true }
  const still = all[mark.group]
  if (mark.over || still === undefined || still.left !== undefined || still.member !== mark.member) return { first: false, here: null }
  if (mark.unsure) return mark.document === null ? { first: false, here: mark.group } : { first: true, here: true }
  return { first: false, here: mark.document === document ? mark.group : null }
}

/** The free piece taken down (`document`, in the group `membership` is of): used up for good. */
export async function endFreeShare(membership: Pick<Membership, 'group' | 'member'>, document: string) {
  await loadFreeShare()
  if (isFreePiece(freeShare, membership, document)) await keepFreeShare({ group: membership.group, member: membership.member, document, over: true })
}

/** The group being made, if one was begun and isn't kept yet; or a new one, kept before it's sent. */
export async function groupBeingMade(): Promise<Making> {
  await loadGroups()
  const begun = asMaking(await keptAt(MAKING))
  // One that's kept is made: sent again as a new group, it would be made over, its name with it.
  if (begun && !groups[begun.group.id]) return begun
  const fresh = await groupToMake()
  await keepAt(MAKING, fresh)
  return fresh
}

/** Made and kept, or never to be: the next group made is another. */
export const forgetMaking = () => forgetAt(MAKING)

/**
 * This writer's key for the group being joined, kept the same way and for the same reason: joined, the answer lost,
 * and the Join screen left and begun again with a new key, there were two of this writer in the group, the second
 * one's to no one, taking one of its eight places until its owner removed it (the review of 12 December).
 */
const JOINING = 'nib-group-joining'
export type Joining = Awaited<ReturnType<typeof memberToJoin>>

/** As many groups' joinings as are kept at once, the oldest let go of first: each is one that was begun and never heard back from. */
const MOST_JOINING = 8

async function joinings(): Promise<Record<string, Joining>> {
  const kept = await keptAt(JOINING)
  const all: Record<string, Joining> = {}
  if (!kept || typeof kept !== 'object') return all
  for (const [group, one] of Object.entries(kept as Record<string, Partial<Joining> | null>)) {
    if (GROUP.test(group) && one && typeof one.member === 'string' && MEMBER.test(one.member) && isText(one.seed) && isText(one.publicKey)) all[group] = { seed: one.seed, publicKey: one.publicKey, member: one.member }
  }
  return all
}

/**
 * The key `group` is being joined with, if joining it was begun; or a new one, kept before it's sent. By group: one
 * group's joining left unanswered isn't let go of by another group being joined after it.
 */
export async function memberBeingJoined(group: string): Promise<Joining> {
  const all = await joinings()
  if (all[group]) return all[group]
  const fresh = await memberToJoin()
  await keepAt(JOINING, Object.fromEntries([...Object.entries(all), [group, fresh]].slice(-MOST_JOINING)))
  return fresh
}

/** Joined and kept: joining `group` again, having left it, is with another key. */
export async function forgetJoining(group: string) {
  const { [group]: _, ...rest } = await joinings()
  if (Object.keys(rest).length > 0) await keepAt(JOINING, rest)
  else await forgetAt(JOINING)
}
