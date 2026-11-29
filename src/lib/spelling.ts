import { useSyncExternalStore } from 'react'

/**
 * Whether the device's own checks run in the writing: its spelling and
 * grammar underlines, and autocorrect (Settings → Writing). On unless turned
 * off, and kept on this device: it's how this device's keyboard behaves, so
 * it neither syncs nor travels in a saved look.
 *
 * Off is there for iOS 27's grammar check. It shimmers a slip it finds by
 * hiding the words and drawing a copy over the app, and the copy stays where
 * the words were as the writing scrolls on under it. Nothing turns that off
 * in a web view but the page's `spellcheck`, which takes spelling and
 * autocorrect with it, so the three go together here (editor/Editor).
 */

const KEY = 'nib-spelling'
const listeners = new Set<() => void>()

/** Kept here too, for when storage is off: the choice then lasts the session. */
let memory = true

export function spellingOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return memory
  }
}

export function setSpelling(on: boolean) {
  memory = on
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, 'off')
  } catch {
    // Storage off: kept in memory.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useSpelling = () => useSyncExternalStore(subscribe, spellingOn, () => true)

/** The editor's attributes for it: none while it's on, as before there was a choice. */
export const spellingAttributes = (): Record<string, string> => (spellingOn() ? {} : { spellcheck: 'false', autocorrect: 'off' })
