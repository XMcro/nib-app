import { useSyncExternalStore } from 'react'
import { FEATURES_HERE } from './featureList'
import { readFeatures, typeOf, type WriterType } from './features'
import { IDEAS, type IdeaKind } from './ribbonIdeas'

/**
 * The ribbon on a new note (components/Ribbon), and the ideas it offers. It hangs on the note the welcome begins
 * (components/useWelcome), and, with Settings → Features' switch on (under From Nib), on every new note; off till it's turned on. Kept on
 * this device, as the spelling switch is (lib/spelling).
 */

/** Its words (copy draft §42). */
export const RIBBON_LABEL = 'An idea to begin with'
export const ANOTHER_IDEA = 'Another idea'
export const RIBBON_SWITCH = 'A ribbon on new notes'
export const RIBBON_SWITCH_LINE = 'A ribbon at the top of each new note: tap it for an idea to begin with.'

const KEY = 'nib-ribbon'
const listeners = new Set<() => void>()
/** Kept here too, for when storage is off: the choice then lasts the session. */
let memory = false

export function ribbonOn(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return memory
  }
}

export function setRibbonOn(on: boolean) {
  memory = on
  try {
    if (on) localStorage.setItem(KEY, 'on')
    else localStorage.removeItem(KEY)
  } catch {
    // Storage off: kept in memory.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useRibbonOn = () => useSyncExternalStore(subscribe, ribbonOn, () => false)

/**
 * How much more often each kind comes up for each kind of writer (lib/features WRITER_TYPES): a lean, never a filter,
 * so every kind still comes up for everyone. A writer's own mix of switches leans to none.
 */
const LEAN: Record<WriterType, Record<IdeaKind, number>> = {
  notes: { journal: 4, practical: 4, memoir: 2, essay: 2, description: 2, playful: 2, story: 1, dialogue: 1, openings: 1, firstLines: 1, poem: 1, screenplay: 1 },
  books: { story: 4, openings: 4, firstLines: 4, dialogue: 3, memoir: 3, description: 3, poem: 2, playful: 2, essay: 1, journal: 1, practical: 1, screenplay: 1 },
  screenplays: { screenplay: 6, dialogue: 4, story: 3, openings: 2, firstLines: 2, playful: 2, description: 1, memoir: 1, essay: 1, journal: 1, practical: 1, poem: 1 },
  everything: { journal: 1, practical: 1, memoir: 1, essay: 1, description: 1, story: 1, dialogue: 1, openings: 1, firstLines: 1, poem: 1, screenplay: 1, playful: 1 },
}

/** An idea's mark among those seen, by its words, so an update that adds or moves some leaves the rest as seen. */
function keyOf(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(36)
}
export const ALL_IDEAS = (Object.keys(IDEAS) as IdeaKind[]).flatMap((kind) => IDEAS[kind].map((text) => ({ kind, text, key: keyOf(text) })))

const SEEN = 'nib-ribbon-seen'
let unstoredSeen: string[] = []
function readSeen(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(SEEN) ?? '[]')
    return Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string') : []
  } catch {
    // Storage off, or what's kept damaged: what this session has seen.
    return unstoredSeen
  }
}
function keepSeen(seen: string[]) {
  unstoredSeen = seen
  try {
    localStorage.setItem(SEEN, JSON.stringify(seen))
  } catch {
    // Storage off: kept for the session.
  }
}

/**
 * The next idea: one this device hasn't shown yet, at random, leaning to the kinds its writer writes most; so each
 * device has an order of its own, and none comes back till all have been seen. Then round again, the last one not first.
 * Kept as seen only once it's shown (`sawIdea`): one taken away before it could be read comes again.
 */
export function nextIdea(type: WriterType | null = typeOf(readFeatures(), FEATURES_HERE), random: () => number = Math.random): string {
  const seen = readSeen()
  const shown = new Set(seen)
  let left = ALL_IDEAS.filter((idea) => !shown.has(idea.key))
  if (!left.length) left = ALL_IDEAS.filter((idea) => idea.key !== seen.at(-1))
  const lean = LEAN[type ?? 'everything']
  let at = random() * left.reduce((sum, idea) => sum + lean[idea.kind], 0)
  return (left.find((one) => (at -= lean[one.kind]) < 0) ?? left[left.length - 1]).text
}

/** An idea shown, kept as seen; the first of a new round once all have been. */
export function sawIdea(text: string) {
  const key = keyOf(text)
  const seen = readSeen()
  const shown = new Set(seen)
  if (ALL_IDEAS.every((idea) => shown.has(idea.key))) keepSeen([key])
  else if (!shown.has(key)) keepSeen([...seen, key])
}
