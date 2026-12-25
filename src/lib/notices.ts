import { useCallback, useRef, useState } from 'react'

/** What Nib says in more than one place, written once. */
export const CANT_SAVE = 'Can’t save to this device'
/** Over the text, where the unsaved words are: what to do about it. A later save that works takes it away (useOpenDocument). */
export const CANT_SAVE_OPEN = `${CANT_SAVE}. Keep Nib open: it tries again as you type.`
export const CANT_OPEN = 'Nib couldn’t open that. Try again.'
export const CANT_REACH = 'Couldn’t reach Nib. Check your connection and try again.'
export const COPY_KEPT = 'A locked note was edited on two devices. The other edit is kept as a separate locked note.'
export const NOTE_IN_TRASH = 'That note is in the trash.'
export const NOTE_DELETED = 'That note was deleted.'
/** A book with no page under its name: its folder deleted, or emptied. */
export const BOOK_EMPTY = 'That book has no pages now.'

/** A notice's one thing to do, beside Dismiss. `primary`: a button of its own, with Dismiss beside it as the other choice (lib/onlyHere). */
export type NoticeAction = { label: string; run: () => void; primary?: boolean }

/**
 * What's being said to the writer, as words. The editor's notice can have
 * something to do beside Dismiss (Keep the picture). Held with its words and
 * its document, so another notice in its place, or another document, shows
 * without it.
 */
export type Notice = {
  text: string
  action?: NoticeAction
  /** Whose action it is, if it's only for one document. */
  docKey?: string
  /** Coins earned (lib/useWritingCoins): good news, with a coin for its sign rather than a warning's. */
  coins?: boolean
  /** Only said, not a warning: no sign (where notes are kept, lib/onlyHere), and the writing starts below it. */
  plain?: boolean
  /** What was asked for, done or on its way ("Copied.", "Making the audio…"): no warning's sign (the owner's word, 24 December). */
  good?: boolean
}

/** The one notice up, if any. Most of Nib has only words to say, so `setNotice` takes those as they are. It's steady, as a state setter is: effects depend on it (lib/plus). */
export function useNotice() {
  const [notice, set] = useState<Notice | null>(null)
  // How many have been said: one that waits on the writer (a file handed over, fileActions) can tell another came
  // meanwhile. One taken away isn't one said.
  const said = useRef(0)
  const setNotice = useCallback((next: string | Notice | null) => {
    if (next !== null) said.current++
    set(typeof next === 'string' ? { text: next } : next)
  }, [])
  const saidSoFar = useCallback(() => said.current, [])
  return [notice, setNotice, saidSoFar] as const
}

/** Why Nib Plus is offered where a to-do list's colour and icon are picked (components/Todos), as a folder's says it. */
export const LIST_LOOK_PLUS = 'A colour and an icon for each list come with Nib Plus.'
