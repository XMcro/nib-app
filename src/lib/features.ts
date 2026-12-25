import { useSyncExternalStore } from 'react'
import { FEATURES_HERE } from './featureList'
import { forgetLibrary } from './libraryExpected'

/**
 * What a writer picks to have in Nib (Settings → Features): the kinds of
 * writing, books made of a folder's pages (components/ManuscriptPanel),
 * screenplays (lib/fountain) and to-dos (lib/todoStore); and each thing
 * Nib does besides notes and pages, from voice notes to writing groups. Off,
 * a feature's ways in go: its buttons, its rows in Commands, its offers.
 * What's already made with it opens, reads and exports as ever, and a switch
 * never opens what's Nib Plus's. Kept on this device, as each device's look is.
 *
 * And stamps (lib/rewards), in the app, which aren't writing: the day's coins
 * and pack, the Stampbook and its market, the coins for writing, and the
 * pack's reminder. Off, none of it comes up, rings or waits anywhere; what's
 * been collected, and what coins have bought, is kept as it was, and a stamp
 * put on the writing stays on it.
 *
 * Two more are kept on their own, as they were before these: Inkwell
 * (lib/buddy) and invitations to write (lib/invitationSwitch).
 */

export const FEATURES = [
  'manuscripts',
  'screenplays',
  'todos',
  'voiceNotes',
  'templates',
  'reminders',
  'tabs',
  'readAloud',
  'styleCheck',
  'notesToSelf',
  'focusSounds',
  'sprints',
  'dailyGoal',
  'shareDraft',
  'groups',
  'submissions',
  'blog',
  'stamps',
] as const
export type Feature = (typeof FEATURES)[number]
export type Features = Record<Feature, boolean>

const all = (on: boolean, but: Partial<Features> = {}): Features => ({ ...(Object.fromEntries(FEATURES.map((feature) => [feature, on])) as Features), ...but })

/**
 * Nib as it was before these could be turned off, with to-dos, which are new, off; and stamps off, for a writer who has
 * them from before too (the owner's word, 12 December): Nib is for writing, and stamps for whoever asks for them. And
 * from 1.21.0 Submissions, till a writer turns it on (the owner's word, 18 December): see `TRACKER` below.
 */
export const DEFAULT_FEATURES: Features = all(true, { todos: false, stamps: false, submissions: false })

/**
 * The kinds of writer Nib asks about (components/WriterType), each with what it starts with, as the owner approved
 * them on 12 December: a place to begin, and every switch still the writer's to change. Stamps are in none.
 */
export const WRITER_TYPES = ['notes', 'books', 'screenplays', 'everything'] as const
export type WriterType = (typeof WRITER_TYPES)[number]
export const TYPE_FEATURES: Record<WriterType, Features> = {
  // Not tabs, since 14 December: they're Nib Plus's alone, and a plain first set doesn't open on a locked feature (the
  // owner's word). The All-rounder has them.
  notes: all(false, { todos: true, voiceNotes: true, templates: true, reminders: true, shareDraft: true }),
  books: all(true, { screenplays: false, todos: false, voiceNotes: false, reminders: false, blog: false, stamps: false }),
  screenplays: all(true, { manuscripts: false, todos: false, voiceNotes: false, reminders: false, styleCheck: false, blog: false, stamps: false }),
  everything: all(true, { stamps: false }),
}
/**
 * The switches a kind has a say in: not stamps, which are in none. They're off till a writer turns them on, and a kind
 * picked after that leaves them on: it would have turned them off with nothing said, the day's pack and coins with them.
 */
const inKinds = (feature: Feature) => feature !== 'stamps'

/**
 * The type whose start this is, switch for switch, or null for a writer's own mix: by the switches this copy of Nib
 * has (`among`, lib/featureList), a browser having fewer. Inkwell (lib/buddy) is in no kind: only its own question turns
 * it on or off (the owner's word, 14 December).
 */
export function typeOf(features: Features, among: readonly Feature[] = FEATURES): WriterType | null {
  return WRITER_TYPES.find((type) => startOf(TYPE_FEATURES[type], features, among) || (type === 'notes' && earlierNotes() && startOf(EARLIER_NOTES, features, among))) ?? null
}

/** Whether `features` are `start`, among the switches a kind has a say in. */
const startOf = (start: Features, features: Features, among: readonly Feature[]) => among.filter(inKinds).every((feature) => start[feature] === features[feature])

/** A type's start, over what's chosen: the switches this copy has (`among`) set, the rest left as they are. */
export function startAs(type: WriterType, features: Features, among: readonly Feature[] = FEATURES): Features {
  return { ...features, ...Object.fromEntries(among.filter(inKinds).map((feature) => [feature, TYPE_FEATURES[type][feature]])) }
}

const KEY = 'nib-features'

/** Whatever is stored, read as features: anything unknown is its default. */
export function parseFeatures(value: unknown): Features {
  const stored = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return Object.fromEntries(FEATURES.map((feature) => [feature, typeof stored[feature] === 'boolean' ? stored[feature] : DEFAULT_FEATURES[feature]])) as Features
}

/** What's chosen with storage off, for this session. */
let unstored: Features = DEFAULT_FEATURES
/** Whether storage refused the last change, though it can still be read: what's chosen is then `unstored`. */
let refused = false
/** The last read and what it was read from: the same object while nothing changes, as useSyncExternalStore needs. */
let last: { raw: string | null; features: Features } | null = null

function read(): Features {
  if (refused) return unstored
  let raw: string | null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return unstored
  }
  if (last && last.raw === raw) return last.features
  let parsed: unknown = null
  try {
    parsed = raw ? JSON.parse(raw) : null
  } catch {
    // Damaged: the defaults.
  }
  last = { raw, features: parseFeatures(parsed) }
  return last.features
}

/**
 * 1.10.18's Note-taker start had tabs on; since 14 December it hasn't. A device whose switches were that start when this
 * version first opened is still a Note-taker with them, as they were (the owner's word, 14 December); a Note-taker since
 * who turns tabs on has their own mix, as with any switch. Decided once, as Nib opens: 'notes', or '' for no such start.
 */
const EARLIER = 'nib-features-earlier'
const EARLIER_NOTES: Features = { ...TYPE_FEATURES.notes, tabs: true }
try {
  if (localStorage.getItem(EARLIER) === null) localStorage.setItem(EARLIER, startOf(EARLIER_NOTES, read(), FEATURES_HERE) ? 'notes' : '')
} catch {
  // Storage off: no start from before.
}
function earlierNotes(): boolean {
  try {
    return localStorage.getItem(EARLIER) === 'notes'
  } catch {
    return false
  }
}

/**
 * 1.21.0 turns Submissions off once, as it first opens (the owner's word, 18 December, Docs/scope-1.21.0.md): where it
 * was on by the old default, or left on by a switch or a kind. A preference only: no submission changes, and their
 * follow-ups still ring (lib/reminders). Not where the switches are still a kind's start that has it, Books, Screenwriter
 * or All-rounder (the owner's word). Written straight to storage, not with `setFeatures`, so a library on its way is
 * still to come (lib/libraryExpected), and only where it was stored on. Then kept as 'tell', where it was turned off, for
 * its card (components/TrackerOff) where submissions are kept, or 'told'. Killed between the two, it's off, untold.
 */
const TRACKER = 'nib-submissions-off'
try {
  if (localStorage.getItem(TRACKER) === null) {
    let stored: Record<string, unknown> = {}
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) stored = parsed as Record<string, unknown>
    } catch {
      // Damaged: the defaults, as read() has them.
    }
    // As 1.20.0 read them, when Submissions was on by default.
    const before: Features = { ...parseFeatures(stored), submissions: typeof stored.submissions === 'boolean' ? stored.submissions : true }
    const kind = typeOf(before, FEATURES_HERE)
    const off = before.submissions && !(kind && TYPE_FEATURES[kind].submissions)
    if (off && stored.submissions === true) localStorage.setItem(KEY, JSON.stringify({ ...stored, submissions: false }))
    localStorage.setItem(TRACKER, off ? 'tell' : 'told')
  }
} catch {
  // Storage off: read as the defaults, which have it off; looked at again as Nib next opens.
}

/** Submissions was turned off as 1.21.0 first opened, and that's not been said yet. */
export function trackerToTell(): boolean {
  try {
    return localStorage.getItem(TRACKER) === 'tell'
  } catch {
    return false
  }
}

/** Said, or with nothing to say, or the writer has changed it since (setFeatures): not again. */
export function trackerTold() {
  try {
    localStorage.setItem(TRACKER, 'told')
  } catch {
    // Storage off: trackerToTell has it told.
  }
}

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Which features are on. */
export const useFeatures = () => useSyncExternalStore(subscribe, read)

/** Which are on now, for what isn't drawn (lib/madeWith). */
export const readFeatures = () => read()

/** Whether one is on now, for what isn't drawn (lib/cheers). */
export const featureOn = (feature: Feature) => read()[feature]

/** One feature on or off, from Settings or the welcome (components/Welcome). */
export function setFeature(feature: Feature, on: boolean) {
  setFeatures({ ...read(), [feature]: on })
}

/**
 * All of them at once: a writer type's (`TYPE_FEATURES`). Changed, they're the writer's: a library on its way is no longer
 * to switch any on (lib/libraryExpected), as lib/madeWith forgets it before it does.
 */
export function setFeatures(next: Features) {
  forgetLibrary()
  // Changed by the writer, however, Submissions' card would be wrong now (the review of 18 December).
  if (next.submissions !== read().submissions) trackerTold()
  unstored = next
  try {
    localStorage.setItem(KEY, JSON.stringify(unstored))
    refused = false
  } catch {
    // Storage off or full: it lasts for this session.
    refused = true
  }
  listeners.forEach((listener) => listener())
}
