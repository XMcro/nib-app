import { bodyHash } from '../../worker/signing'
import { SHARE_HOST } from '../lib/server'
import { GroupHttpError, GroupUnanswered, type Asker, type GroupsApi, type Read } from './api'
import { inviteParts, newGroup, newInviteCode, newMember, openEnvelope, openIn, parseInviteCode, sealEnvelope, sealIn, type InviteParts } from './crypto'

/**
 * Writing groups, as a writer uses them: made, invited to, joined, opened, renamed, left, a member removed, deleted
 * (worker/groups). A membership is what this writer keeps of a group (groups/store): its key, this writer's own
 * signing key for it, and the names it was known by, all of which only the group's members hold.
 */

/** One group this writer is in: its id and key, this writer's member id and key's seed for it, this writer's name in it, and its name. */
export type Membership = Asker & { key: string; name: string; title: string; joined: number }

const encoder = new TextEncoder()
const hashOf = async (text: string) => bodyHash(encoder.encode(text))

/**
 * A group's id and key, and its maker's own key in it, made once for however many tries making it takes: made, and
 * its answer lost on the way back, it was left with no one able to open it, and trying again made another (the audit
 * of 2026-11-29). Sent again, the server makes it again in place (worker/group `create`).
 */
export async function groupToMake() {
  return { group: newGroup(), me: await newMember() }
}

/** A new group, with Nib Plus (`jws`, the App Store's receipt): this writer its owner and first member. */
export async function createGroup(api: GroupsApi, { title, name, jws }: { title: string; name: string; jws: string }, making?: Awaited<ReturnType<typeof groupToMake>>): Promise<Membership> {
  const { group, me } = making ?? (await groupToMake())
  const membership: Membership = { group: group.id, key: group.key, member: me.member, seed: me.seed, name, title, joined: Date.now() }
  await api.create(membership, { publicKey: me.publicKey, name: await sealIn(group.key, `name/${group.id}/${me.member}`, name), title: await sealIn(group.key, `title/${group.id}`, title), jws })
  return membership
}

/** A new invite, by the owner, in place of any before it: its code, to give, and when it runs out. */
export async function makeInvite(api: GroupsApi, membership: Membership): Promise<{ code: string; expiresAt: number }> {
  const code = newInviteCode()
  const parts = await inviteParts(code)
  const envelope = await sealEnvelope(parts, { group: membership.group, key: membership.key, title: membership.title })
  const { expiresAt } = await api.invite(membership, { id: parts.id, proof: await hashOf(parts.proof), envelope })
  return { code, expiresAt }
}

export const endInvite = (api: GroupsApi, membership: Membership) => api.endInvite(membership)

/** The link an invite is given by: its code after the #, which a browser never sends to the server (site/g). */
export const inviteLink = (code: string) => `${SHARE_HOST || 'https://share.nibprivacy.com'}/g#${code}`

/** What an invite's code opens: the group it's to, and its name. Null for a code that isn't one, or an invite that's ended. */
export type Preview = { code: string; parts: InviteParts; group: string; key: string; title: string; expiresAt: number }

export async function previewInvite(api: GroupsApi, typed: string): Promise<Preview | null> {
  const code = parseInviteCode(typed)
  if (!code) return null
  const parts = await inviteParts(code)
  const found = await api.lookup(parts.id)
  if (!found) return null
  const envelope = await openEnvelope(parts, found.envelope)
  // An envelope for another group than the one the server says is no invite at all.
  if (envelope.group !== found.group) return null
  return { code, parts, group: envelope.group, key: envelope.key, title: envelope.title, expiresAt: found.expiresAt }
}

/** Joined, by an invite previewed, as `name`. */
export async function joinGroup(api: GroupsApi, preview: Preview, name: string, as?: Awaited<ReturnType<typeof newMember>>): Promise<Membership> {
  const me = as ?? (await newMember())
  const membership: Membership = { group: preview.group, key: preview.key, member: me.member, seed: me.seed, name, title: preview.title, joined: Date.now() }
  try {
    await api.join(membership, { publicKey: me.publicKey, name: await sealIn(preview.key, `name/${preview.group}/${me.member}`, name), invite: preview.parts.id, proof: preview.parts.proof })
    return membership
  } catch (error) {
    // No answer, or "already a member": by this key, made for this joining alone, that can only be this writer, joined by
    // a try whose answer was lost. In the group, as the group itself says to this key, is joined; tried again with a new
    // key instead, there were two of them in it. Joined by that try, it's by the name given then that the group has them.
    const maybe = error instanceof GroupUnanswered || error instanceof TypeError || (error instanceof GroupHttpError && error.status === 409)
    const read = maybe ? await api.read(membership).catch(() => null) : null
    if (!read) throw error
    const sealed = read.members.find((one) => one.id === me.member)?.name
    const held = sealed === undefined ? null : await openIn(preview.key, `name/${preview.group}/${me.member}`, sealed).catch(() => null)
    return typeof held === 'string' && held ? { ...membership, name: held } : membership
  }
}

/** A member's key for a group being joined, made once for however many tries joining takes (`joinGroup`). */
export const memberToJoin = () => newMember()

/** A member, as the group's members see each other: by name, the owner, and which is this writer. */
export type Seen = { id: string; name: string; owner: boolean; me: boolean; joined: number }

/**
 * The most of a group's name that's kept (groups/store) and shown: its owner's own build of Nib can make it longer, and
 * one past this had every member's device drop the group and its key (the audit of 2026-11-29).
 */
export const MOST_TITLE = 200

/** The group as it is now: its name, its members by name, and when its invite runs out, if there's one live. */
export async function openGroup(api: GroupsApi, membership: Membership): Promise<Opened> {
  return groupFrom(membership, await api.read(membership))
}

export type Opened = { title: string; prompt: boolean; members: Seen[]; invite: number | null }

/** The server's answer about a group (`api.read`, or its page's), opened with the group's key. */
export async function groupFrom(membership: Membership, read: Read): Promise<Opened> {
  const opened = async (what: string, sealed: string) => {
    try {
      const value = await openIn(membership.key, what, sealed)
      return typeof value === 'string' ? value : '?'
    } catch {
      // Sealed with another key, or not sealed at all: a name the group never gave.
      return '?'
    }
  }
  return {
    title: (await opened(`title/${membership.group}`, read.title)).slice(0, MOST_TITLE),
    prompt: read.prompt === true,
    members: told(await Promise.all(read.members.map(async (one) => ({ id: one.id, name: await opened(`name/${membership.group}/${one.id}`, one.name), owner: one.owner, me: one.id === membership.member, joined: one.joined })))),
    invite: read.invite,
  }
}

/** What shows nothing, or turns the text after it around: controls, zero widths, and the marks that set its direction. */
// And the fillers that draw as nothing: the grapheme joiner, the Hangul and Khmer fillers, the blank of Braille.
const UNSEEN = /[\p{Cc}\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\u2800\u3164\ufeff\uffa0]|\u034f|\u17b4|\u17b5/gu
/** What Nib calls writers itself, in a group's page and its notes (components/GroupsPanel, groups/pieces). */
const NIBS_OWN = ['you', 'yours', 'someone', 'someone who left']
/** A name as it reads: the same letters however they're written, in any case, without joiners. */
const folded = (name: string) => name.normalize('NFKC').replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * Members' names as they're shown: without what can't be seen, and one that reads as another's, or as what Nib calls
 * writers itself ("You"), numbered, "Ben (2)". This writer's own is theirs, then each the first to join with it. Names
 * are free text, and one could pass for another member, or for this writer (the audit of 2026-11-29).
 */
function told(members: Seen[]): Seen[] {
  const taken = new Map<string, number>(NIBS_OWN.map((word) => [word, 1]))
  const named = new Map<string, string>()
  for (const one of [...members.filter((member) => member.me), ...members.filter((member) => !member.me)]) {
    const name = one.name.replace(UNSEEN, '').replace(/\s+/g, ' ').trim()
    const key = folded(name)
    // Nothing to see, or a name that couldn't be opened: '?', as many as there are.
    if (!key || name === '?') {
      named.set(one.id, '?')
      continue
    }
    let before = taken.get(key) ?? 0
    taken.set(key, before + 1)
    let shown = before > 0 && !one.me ? `${name} (${before + 1})` : name
    // A number another has typed as their name ("Ben (2)") isn't given again: the next one free.
    while (shown !== name && taken.has(folded(shown))) shown = `${name} (${++before + 1})`
    if (shown !== name) taken.set(folded(shown), 1)
    named.set(one.id, shown)
  }
  return members.map((one) => ({ ...one, name: named.get(one.id) ?? one.name }))
}

export async function renameGroup(api: GroupsApi, membership: Membership, title: string) {
  await api.rename(membership, await sealIn(membership.key, `title/${membership.group}`, title))
}

export const removeMember = (api: GroupsApi, membership: Membership, member: string) => api.leave(membership, member)
export const leaveGroup = (api: GroupsApi, membership: Membership) => api.leave(membership, membership.member)
export const deleteGroup = (api: GroupsApi, membership: Membership) => api.delete(membership)
