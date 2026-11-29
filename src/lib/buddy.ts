import { useSyncExternalStore } from 'react'
import { readJson, writeJson } from './jsonStorage'

/**
 * The writing buddy (components/Buddy): the nib from the icon, with a face, in
 * a corner, to ask about Nib and about writing. Free, and nothing it does
 * leaves this device. Off until it's said yes to: offered once, after the
 * update that brings it (lib/feedback askDue), or turned on in Settings. Kept
 * on this device, as each device's look is.
 */

const KEY = 'nib-buddy'
type Answer = 'on' | 'off'

/** Its answer with storage off, for this session. */
let unstored: Answer | null = null

/** Read each time, so what's stored is always what's shown. */
function read(): Answer | null {
  try {
    const kept = localStorage.getItem(KEY)
    return kept === 'on' || kept === 'off' ? kept : null
  } catch {
    return unstored
  }
}

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether the nib is in its corner. */
export const useBuddy = () => useSyncExternalStore(subscribe, () => read() === 'on')
/** Whether it's in its corner now, read once. */
export const buddyOn = () => read() === 'on'

/** Asked already, whatever the answer, or set in Settings: not offered again. */
export const buddyAsked = () => read() !== null

/** Yes or no, from its offer or Settings. */
export function setBuddy(on: boolean) {
  unstored = on ? 'on' : 'off'
  try {
    localStorage.setItem(KEY, unstored)
  } catch {
    // Storage off: it lasts for this session.
  }
  listeners.forEach((listener) => listener())
}

/** A day kept once, on this device, as a keepsake's is: read, and kept the first time, whether it was then. */
function keptDay(key: string) {
  let unstored: string | null = null
  const read = (): string | null => {
    try {
      const kept = localStorage.getItem(key)
      return kept && /^\d{4}-\d\d-\d\d$/.test(kept) ? kept : null
    } catch {
      return unstored
    }
  }
  const keep = (day: string): boolean => {
    if (read()) return false
    unstored = day
    try {
      localStorage.setItem(key, day)
    } catch {
      // Storage off: it lasts for this session.
    }
    listeners.forEach((listener) => listener())
    return true
  }
  return { read, keep }
}

/** The day Inkwell first told its story, for its keepsake (lib/keepsakes inkwellStamp): on this device, as first steps' day is. */
const story = keptDay('nib-inkwell-story')
const readStory = story.read

/** The day Inkwell's keepsake was kept, or null. */
export const useInkwellStory = () => useSyncExternalStore(subscribe, readStory)

/** Kept on `day`, the first time it tells its story: whether it was this time. */
export const keepInkwell = story.keep

/** Nell's book, and the sentence she stopped in (buddy/answers/inkwell-story, chapter eight): a note of them is the writer's to finish. */
export const HER_TITLE = 'Not Known at This Address'
export const HER_SENTENCE = 'And when she knocked at the last door on the last street, with the last letter in her hand, the door opened, and'

/** The note her sentence was put in, and its words then: written on past them, it's finished (lib/cheers). On this device. */
const FINISHING_KEY = 'nib-inkwell-finishing'
export type Finishing = { id: string; words: number }
export function readFinishing(): Finishing | null {
  const kept = readJson<Finishing | null>(FINISHING_KEY, null)
  return kept && typeof kept.id === 'string' && Number.isFinite(kept.words) ? kept : null
}
export const keepFinishing = (finishing: Finishing) => writeJson(FINISHING_KEY, finishing)

/** The day her sentence was finished, for its keepsake (lib/keepsakes deliveredStamp): on this device, as Inkwell's own is. */
const delivered = keptDay('nib-inkwell-delivered')
export const useDelivered = () => useSyncExternalStore(subscribe, delivered.read)
export const keepDelivered = delivered.keep

/**
 * How far Inkwell's story has gone past the chapter it tells when it's asked
 * who it is (buddy/answers/inkwell-story): the last chapter told, and the day
 * it was. On this device, as its keepsake is.
 */
const CHAPTER_KEY = 'nib-inkwell-chapter'
export type Told = { chapter: number; day: string }
let unstoredChapter: Told | null = null

/** The last chapter told: 0 before any, 1 once it's said who it is. */
export function readChapter(): Told {
  let kept: Told | null = unstoredChapter
  try {
    kept = JSON.parse(localStorage.getItem(CHAPTER_KEY) ?? 'null') as Told | null
  } catch {
    // Storage off or what's there damaged: as far as it's gone this session.
  }
  if (kept && Number.isInteger(kept.chapter) && kept.chapter >= 2 && /^\d{4}-\d\d-\d\d$/.test(kept.day)) return kept
  return { chapter: readStory() ? 1 : 0, day: '' }
}

export function keepChapter(chapter: number, day: string) {
  unstoredChapter = { chapter, day }
  try {
    localStorage.setItem(CHAPTER_KEY, JSON.stringify(unstoredChapter))
  } catch {
    // Storage off: it lasts for this session.
  }
}

/**
 * What Inkwell does asked what happened next: the chapter after `told`, the
 * first if none's been, then one a day and only on a day something's been
 * written; or why not yet: one's been told today, nothing's written yet
 * today, or there's no more. `last`: the number of the last chapter.
 */
export function nextChapter(told: Told, today: string, wrote: boolean, last: number): number | 'tomorrow' | 'write' | 'end' {
  if (told.chapter < 1) return 1
  if (told.chapter >= last) return 'end'
  if (told.day === today) return 'tomorrow'
  if (!wrote) return 'write'
  return told.chapter + 1
}

/**
 * What's been said with Inkwell (components/BuddyAsk), to come back to while
 * Nib is open. Only here, in memory: never stored, and gone as Nib closes,
 * on Start over, or when this is given null.
 */
let talk: unknown = null
export const keptTalk = <Said>() => talk as Said | null
export function keepTalk(said: unknown) {
  talk = said
}
