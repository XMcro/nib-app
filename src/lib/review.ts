import { useSyncExternalStore } from 'react'
import type { Item } from '../db/db'
import { readJson, writeJson } from './jsonStorage'
import { macApp } from './platform'
import { countWords } from './stats'
import { plainText } from './text'
import { isLocked } from './vault'

/**
 * Asking for a rating on the App Store, with Apple's own prompt (NibStore
 * `review`): after a good moment, at a pause, while Nib stays open. The
 * moments are the ones the buddy cheers (lib/cheers), the daily goal met, a
 * sprint ended with words in it, and a piece past a milestone, each seen
 * happen as the writer writes here, the buddy on or not; and a document made
 * here getting its first words, with three or more in the library written: a
 * new writer's third, or an older writer's next. Never in the first week of
 * this device's use, and at most once in APART_DAYS, which keeps within
 * Apple's own three a year. The moment is kept for this session, closing Nib
 * lets it go; the rest on this device, with the app.
 */

const MOMENT_KEY = 'nib-review-moment'
const ASKED_KEY = 'nib-review-asked'
const SINCE_KEY = 'nib-review-since'
/** Days from the first use on this device before Nib asks. */
export const FIRST_DAYS = 7
/** Days at least from one ask to the next. */
export const APART_DAYS = 120
const DAY_MS = 86_400_000

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** A good moment: Nib may ask, at a pause, while it stays open. */
export function goodMoment() {
  try {
    sessionStorage.setItem(MOMENT_KEY, '1')
  } catch {
    // Storage off: no moment kept, and none asked about.
  }
  listeners.forEach((listener) => listener())
}

function momentNow(): boolean {
  try {
    return sessionStorage.getItem(MOMENT_KEY) !== null
  } catch {
    return false
  }
}

/** Whether there's been a good moment, for what asks to look again as one comes (lib/useUnprompted). */
export const useGoodMoment = () => useSyncExternalStore(subscribe, momentNow)

/** Documents made here from a draft (lib/useOpenDocument) whose first words are still to come, this launch. */
const made = new Set<string>()
export function madeHere(id: string) {
  made.add(id)
}
/** Whether `id` was made here and has yet to have its first words: true once. */
export const firstWords = (id: string) => made.delete(id)

/** Three documents with words in them, or locked, whose words are sealed. Counted only as far as three. */
export function threeWritten(documents: readonly Item[]): boolean {
  let written = 0
  for (const item of documents) if ((isLocked(item) || countWords(plainText(item.body)) > 0) && ++written === 3) return true
  return false
}

/** As Nib starts (main.tsx): the first time, the week is counted from now. Not from the documents, which an import or a synced library brings in years old. */
export function firstUse(now = Date.now()) {
  if (!(readJson(SINCE_KEY, 0) > 0)) writeJson(SINCE_KEY, now)
}

/** A good moment this session, a week since the first use here, and no ask in APART_DAYS, the clock set back or not. */
export function reviewDue(now: number): boolean {
  const since = readJson(SINCE_KEY, 0)
  if (!momentNow() || !(since > 0) || now - since < FIRST_DAYS * DAY_MS) return false
  return !(readJson(ASKED_KEY, 0) > now - APART_DAYS * DAY_MS)
}

/** Put to Apple, whether Apple showed it or not. */
export function reviewAsked(now = Date.now()) {
  writeJson(ASKED_KEY, now)
}

/**
 * The App Store's own sheet for writing a review of Nib, for the row in Help & about and Commands: only when
 * asked for, never offered. On a Mac, the Mac App Store's, by its own address.
 */
export const writeReviewLink = (mac = macApp) => `${mac ? 'macappstore' : 'https'}://apps.apple.com/app/id6815422995?action=write-review`

/**
 * Out of Nib to that sheet: Capacitor hands a new window's address to the system. Nothing given for it. Counted as
 * an ask, so Apple's prompt doesn't follow a review just written by hand, at the next pause after a good moment.
 */
export function rateNib() {
  reviewAsked()
  window.open(writeReviewLink(), '_blank')
}
