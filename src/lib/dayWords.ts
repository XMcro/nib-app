import { DEVICE_ID, keepStamps, readDayWords } from './collection'
import { addDays, LOOKS_BACK } from './earning'
import { readJson, writeJson } from './jsonStorage'

/**
 * A day's words on every device, for coins for writing (lib/earning): one day
 * however many devices it was written on. Counted on one device, 400 words on
 * the iPhone and 400 on the Mac were two days of too few, paid nothing, and a
 * streak broken (Docs/audit-2026-11-25.md M6). Each device keeps its own
 * words of each of the last days in the stamps (lib/collection DayWords),
 * which iCloud and sync carry, under an id of its own: never a name, only
 * letters made up for it on its first look.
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
 * count; said for iCloud and sync to carry when they've changed.
 */
export function shareWords(today: string, written: number, calendar: Record<string, number>) {
  const device = thisDevice()
  const all = readDayWords()
  const mine: Record<string, number> = {}
  for (let back = LOOKS_BACK - 1; back >= 0; back--) {
    const day = addDays(today, -back)
    const words = Math.floor((back ? (calendar[day] ?? 0) : written) / BY) * BY
    if (words > 0) mine[day] = words
  }
  if (JSON.stringify(mine) === JSON.stringify(all[device] ?? {})) return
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
