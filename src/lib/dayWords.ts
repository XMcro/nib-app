import { DEVICE_ID, keepStamps, readDayWords, WORDS_KEPT, type DayWords } from './collection'
import { addDays } from './earning'
import { readJson, writeJson } from './jsonStorage'

/**
 * A day's words on every device, for coins for writing (lib/earning): one day
 * however many devices it was written on. Counted on one device, 400 words on
 * the iPhone and 400 on the Mac were two days of too few, paid nothing, and a
 * streak broken (Docs/audit-2026-11-25.md M6). And for the daily goal, its
 * streak, the calendar, the stats and the year's card, the invitations and
 * Inkwell's welcome back: 300 on the iPhone and 400 on the Mac meet a goal of
 * 500. Each device keeps its own words of each of the last WORDS_KEPT days in
 * the stamps (lib/collection DayWords), which iCloud and sync carry, under an
 * id of its own: never a name, only letters made up for it on its first look.
 */

const DEVICE_KEY = 'nib-words-device'
/** A device's words are kept to the 50 below, so iCloud and sync aren't sent a count at every pause in the writing. */
const BY = 50

/** This device's id among the day words, made up the first time it's asked for. */
function thisDevice(): string {
  const kept = readJson<string>(DEVICE_KEY, '')
  if (DEVICE_ID.test(kept)) return kept
  const made = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
  writeJson(DEVICE_KEY, made)
  return made
}

/**
 * This device's words on `today`, `written` so far, and on each of the last
 * days before it, by its calendar (lib/goal), kept for the other devices to
 * count; said for iCloud and sync to carry when they've changed. All the
 * days its calendar keeps, from the first look, so the days written before
 * this update count on the others too. Never less of a day than it's shared:
 * every device keeps the more of a day (lib/collection), so less would only
 * come back, as before the library is in, when nothing's written yet.
 */
export function shareWords(today: string, written: number, calendar: Record<string, number>) {
  const device = thisDevice()
  const all = readDayWords()
  const had = all[device] ?? {}
  const mine: Record<string, number> = {}
  for (let back = WORDS_KEPT - 1; back >= 0; back--) {
    const day = addDays(today, -back)
    const words = Math.max(Math.floor((back ? (calendar[day] ?? 0) : written) / BY) * BY, had[day] ?? 0)
    if (words > 0) mine[day] = words
  }
  if (JSON.stringify(mine) === JSON.stringify(had)) return
  keepStamps({ words: { ...all, [device]: mine } })
}

/**
 * Each day's words on every device: this one's, `written` today and by its
 * calendar before, with every other device's kept words added.
 */
export function wordsEverywhere(today: string, written: number, calendar: Record<string, number>): (day: string) => number {
  const device = thisDevice()
  const others = Object.entries(readDayWords()).filter(([id]) => id !== device)
  return (day) => (day === today ? written : (calendar[day] ?? 0)) + others.reduce((sum, [, days]) => sum + (days[day] ?? 0), 0)
}

/**
 * Each day's words on every device, by `YYYY-MM-DD`: this one's `calendar`
 * (lib/goal), exactly, with every other device's kept words added, each to
 * the 50 below. Only a day's total: the hours and the books and folders the
 * words went into (lib/writingStats) are this device's alone.
 */
export function calendarEverywhere(calendar: Record<string, number>): Record<string, number> {
  const all = { ...calendar }
  for (const [day, words] of Object.entries(othersByDay())) all[day] = (all[day] ?? 0) + words
  return all
}

/** The other devices' words of each day, added up, as last worked out: the goal asks at every render (lib/goal), and they change only as theirs come. */
let others: { device: string; words: DayWords; days: Record<string, number> } | null = null
function othersByDay(): Record<string, number> {
  const device = thisDevice()
  const words = readDayWords()
  if (others?.device !== device || others.words !== words) {
    const days: Record<string, number> = {}
    for (const [id, kept] of Object.entries(words)) if (id !== device) for (const [day, n] of Object.entries(kept)) days[day] = (days[day] ?? 0) + n
    others = { device, words, days }
  }
  return others.days
}
