import { useSyncExternalStore } from 'react'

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
 * them from before too (the owner's word, 12 December): Nib is for writing, and stamps for whoever asks for them.
 */
export const DEFAULT_FEATURES: Features = all(true, { todos: false, stamps: false })

/**
 * The kinds of writer Nib asks about (components/WriterType), each with what it starts with, as the owner approved
 * them on 12 December: a place to begin, and every switch still the writer's to change. Stamps are in none.
 */
export const WRITER_TYPES = ['notes', 'books', 'screenplays', 'everything'] as const
export type WriterType = (typeof WRITER_TYPES)[number]
export const TYPE_FEATURES: Record<WriterType, Features> = {
  notes: all(false, { todos: true, voiceNotes: true, templates: true, reminders: true, tabs: true, shareDraft: true }),
  books: all(true, { screenplays: false, todos: false, voiceNotes: false, reminders: false, blog: false, stamps: false }),
  screenplays: all(true, { manuscripts: false, todos: false, voiceNotes: false, reminders: false, styleCheck: false, blog: false, stamps: false }),
  everything: all(true, { stamps: false }),
}
/**
 * The switches a kind has a say in: not stamps, which are in none. They're off till a writer turns them on, and a kind
 * picked after that leaves them on: it would have turned them off with nothing said, the day's pack and coins with them.
 */
const inKinds = (feature: Feature) => feature !== 'stamps'
/** And whether Inkwell (lib/buddy) is in its corner. */
export const TYPE_INKWELL: Record<WriterType, boolean> = { notes: false, books: true, screenplays: true, everything: true }

/**
 * The type whose start this is, switch for switch, or null for a writer's own mix: by the switches this copy of Nib
 * has (`among`, lib/featureList), a browser having fewer.
 */
export function typeOf(features: Features, inkwell: boolean, among: readonly Feature[] = FEATURES): WriterType | null {
  return WRITER_TYPES.find((type) => TYPE_INKWELL[type] === inkwell && among.filter(inKinds).every((feature) => TYPE_FEATURES[type][feature] === features[feature])) ?? null
}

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

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Which features are on. */
export const useFeatures = () => useSyncExternalStore(subscribe, read)

/** Whether one is on now, for what isn't drawn (lib/cheers). */
export const featureOn = (feature: Feature) => read()[feature]

/** One feature on or off, from Settings or the welcome (components/Welcome). */
export function setFeature(feature: Feature, on: boolean) {
  setFeatures({ ...read(), [feature]: on })
}

/** All of them at once: a writer type's (`TYPE_FEATURES`). */
export function setFeatures(next: Features) {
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
