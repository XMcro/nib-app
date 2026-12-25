import { useSyncExternalStore } from 'react'
import type { PostLetter } from './post/scene'

/**
 * Nib's letter after an update (lib/post: the parcel or envelope it comes in, and the letter inside), waiting in the
 * mailbox beside the gear (components/Mailbox) till it's opened. Letters are on unless turned off: by the 1.20.0
 * letter's question, the welcome's second page, or Settings → Features (under From Nib: the owner's word on build 76, where
 * it was Help & about's). Kept on this device. Its words are copy
 * draft §43's, and §44's line about Look.
 */

/** Its words (copy draft §43). */
export const LETTERS_SWITCH = 'A letter when Nib updates'
export const LETTERS_LINE = 'What’s new, waiting in your mailbox.'
export const LETTERS_WELCOME_LINE = 'What’s new, waiting in your mailbox.'
export const LETTERS_OFF_LINE = 'Off. You can turn letters back on any time in Settings → Features.'

/**
 * 1.21.0's letter, things Nib has made better: an envelope (copy draft §49). Every improvement is in it, the three
 * largest each with its card, on paper as deep as its envelope takes (the owner's word on build 83; copy draft §59).
 */
export const LETTER_1_21_0: PostLetter = {
  version: '1.21.0',
  tier: 'envelope',
  title: 'Nib 1.21.0',
  front: 'Update 1.21.0',
  third: 148,
  body:
    '<p>Dear writer,</p><p>This time, things you already have, easier to find and calmer to use.</p>' +
    '<div class="bx"><div class="h">Better now</div>' +
    '<div class="r"><span>A menu on every note</span><span class="go" data-show="menu">Show me ›</span></div>' +
    '<div class="r"><span>Keeping track of where it goes</span><span class="go" data-show="tracker">Show me ›</span></div>' +
    '<div class="r"><span>To-dos, a calm list</span><span class="go" data-show="todos">Show me ›</span></div></div>' +
    // A line each, the last writing groups' (copy draft §50): no cards, as there's nothing in them to try or switch on.
    '<div class="bx al"><div class="h">Also</div>' +
    '<div class="r"><span>One free share in a writing group</span></div>' +
    '<div class="r"><span>Writing groups, in the library’s bar</span></div>' +
    '<div class="r"><span>One Features button beside the gear</span></div>' +
    '<div class="r"><span>Colours for your to-do lists</span><span class="pl">Plus</span></div>' +
    '<div class="r"><span>A list to sort by, and longer titles</span></div>' +
    '<div class="r"><span>On a Mac, no title bar</span></div></div>' +
    '<div class="sg">With care,<br>Nib</div>',
}

/** The letters, oldest first: the last is this version's, or the last one sent. A big new feature comes as the parcel. */
export const LETTERS: PostLetter[] = [
  {
    version: '1.20.0',
    tier: 'parcel',
    title: 'Nib 1.20.0',
    body:
      '<p>Dear writer,</p><p>Something new for the first page: a ribbon on a new note. Give it a tug for an idea to begin with.</p>' +
      '<div class="bx"><div class="h">New features</div>' +
      '<div class="r"><span>A ribbon on new notes</span><span class="go" data-show="ribbon">Show me ›</span></div>' +
      '<div class="r"><span>Ideas for how you write</span><span class="go" data-show="kinds">Show me ›</span></div></div>' +
      '<p>Settings → Look is one screen now.</p><p>Nib Plus now says plainly what it gives.</p><div class="sg">With care,<br>Nib</div>',
  },
  LETTER_1_21_0,
]

export const latestLetter = (): PostLetter => LETTERS[LETTERS.length - 1]

/** The keep question is the 1.20.0 letter's: later letters come as it was answered. */
export const asksToKeep = (letter: PostLetter) => letter.version === '1.20.0'

const SWITCH = 'nib-letters'
const READ = 'nib-letters-read'
const listeners = new Set<() => void>()
/** Kept here too, for when storage is off: the choices then last the session. */
const memory: { answer: boolean | null; read: string[] } = { answer: null, read: [] }

/** On or off as it was set; null till it is, when letters are on. */
export function lettersAnswer(): boolean | null {
  try {
    const kept = localStorage.getItem(SWITCH)
    return kept === 'on' ? true : kept === 'off' ? false : null
  } catch {
    return memory.answer
  }
}

export const lettersOn = () => lettersAnswer() !== false

export function setLetters(on: boolean) {
  memory.answer = on
  try {
    localStorage.setItem(SWITCH, on ? 'on' : 'off')
  } catch {
    // Storage off: kept in memory.
  }
  listeners.forEach((listener) => listener())
}

function readList(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(READ) ?? '[]')
    return Array.isArray(list) ? list.filter((version): version is string => typeof version === 'string') : []
  } catch {
    return memory.read // storage off, or what's there damaged
  }
}

export const isRead = (version: string) => readList().includes(version)

/** Opened, and unfolded: it no longer waits. */
export function markRead(version: string) {
  if (isRead(version)) return
  const read = [...readList(), version]
  memory.read = read
  try {
    localStorage.setItem(READ, JSON.stringify(read))
  } catch {
    // Storage off: kept in memory.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Letters on, and whether this version's letter waits unopened. */
function snapshot(): string {
  return `${lettersOn() ? 1 : 0}${isRead(latestLetter().version) ? 0 : 1}`
}

export function useLetters(): { on: boolean; waiting: boolean } {
  const kept = useSyncExternalStore(subscribe, snapshot, () => '10')
  return { on: kept[0] === '1', waiting: kept[0] === '1' && kept[1] === '1' }
}
