import type { Command } from '../components/CommandPalette'
import type { Kind } from '../db/db'

/**
 * A note's or page's ··· menu: all that Commands can do with one, in plain
 * names (the owner's word, 22 December: "a three dot menu with better text and
 * understanding of what each thing does", and 23 December: "people don't
 * really use commands"). What's most often wanted is a press away, the rest in
 * short lists it opens, where each has a line that says what it does. The menu
 * itself is mostly names, the first few as pictures over a word: with a line
 * under every one it read as a wall of text (the owner, 23 December). They're
 * Commands' own rows, by their ids, so what isn't offered there isn't here,
 * and Plus is marked and asked for in the one place (App `buildCommands`). The
 * library's cards have it too (App `cardCommands`).
 */

export type MenuIcon =
  | 'pin'
  | 'folder'
  | 'bell'
  | 'find'
  | 'speaker'
  | 'focus'
  | 'share'
  | 'export'
  | 'history'
  | 'copy'
  | 'lock'
  | 'archive'
  | 'trash'
  | 'pen'
  | 'all'
  | 'add'
  | 'note'
  | 'picture'
  | 'clip'
  | 'table'
  | 'tools'
  | 'goal'
  | 'clock'
  | 'sounds'
  | 'style'
  | 'list'
  | 'readers'
  | 'group'
  | 'blog'
  | 'sent'
  | 'more'
  | 'calendar'
  | 'template'
  | 'device'
  | 'beside'
/**
 * A row: something to run, or a list it opens in the menu's own place. `short`, its name in a word, for those that can
 * stand as pictures at the top; `plain`, one whose name says enough in the menu itself, with no line under it.
 */
export type MenuRow = Pick<Command, 'id' | 'badge' | 'hint'> & { name: string; short?: string; what: string; plain?: boolean; icon?: MenuIcon; run?: () => void; opens?: MenuRow[] }

type Said = (noun: Kind, label: string) => { name: string; short?: string; what: string; icon?: MenuIcon }

/** Those that say one thing or its opposite are told apart by the row's own label. */
const undoes = (label: string) => /^(Unpin|Leave|Stop|Take|Change|Remove|Allow|Sync|Close)\b/.test(label)
/** One that says itself in Commands as it does here, with what it does, and what its opposite does. */
const itself =
  (icon: MenuIcon, what: string, undone = what): Said =>
  (_, label) => ({ name: label, what: undoes(label) ? undone : what, icon })

const ROWS: Record<string, Said> = {
  pin: (noun, label) => (undoes(label) ? { name: 'Unpin', short: 'Unpin', what: `Let it go back to its place in your ${noun}s.`, icon: 'pin' } : { name: 'Pin', short: 'Pin', what: `Keep it at the top of your ${noun}s.`, icon: 'pin' }),
  folder: () => ({ name: 'Move to folder…', short: 'Folder', what: 'File it in a folder, or give it a category.', icon: 'folder' }),
  remind: (noun, label) => ({ ...itself('bell', 'Get a notification about it, when you choose.', 'Pick another time, or take it off.')(noun, label), short: undoes(label) ? 'Reminder' : 'Remind me' }),
  find: (noun, label) => ({ ...itself('find', 'Look for a word, or swap it for another.')(noun, label), short: 'Find' }),
  'read-aloud': itself('speaker', 'Hear it in a voice on this device.'),
  'read-stop': itself('speaker', 'Stop the voice.'),
  history: itself('history', 'See earlier versions, and bring one back.'),
  'vault-lock': itself('lock', 'Keep it shut behind a passcode.'),
  'vault-unlock': itself('lock', 'Let it open without the passcode.'),
  archive: (noun, label) => itself('archive', 'Put it away without deleting it.', `Put it back with your ${noun}s.`)(noun, label),
  'trash-this': () => ({ name: 'Move to trash', what: 'You can put it back from the trash.', icon: 'trash' }),
  // Add to it…
  'note-to-self': itself('note', 'On the words you’ve selected, for you alone.'),
  'picture-link': itself('picture', 'Paste its address, and Nib keeps a copy.'),
  attach: itself('clip', 'Keep a file in it, to open from there.'),
  'csv-insert': itself('table', 'Pick a spreadsheet saved as a CSV file.'),
  // Writing tools…
  focus: itself('focus', 'Hide everything but your words.', 'Bring everything else back.'),
  goal: itself('goal', 'Choose how many words, and by when.', 'Change the words or the day, or take it off.'),
  sprint: itself('clock', 'Write against the clock for a few minutes.'),
  'sprint-end': itself('clock', 'Stop the clock, and count your words.'),
  'focus-sounds': itself('sounds', 'Hear rain, a café or a fire as you write.'),
  'style-check': itself('style', 'Find long sentences, clichés and filler.', 'Take its marks off your words.'),
  'notes-to-self': itself('list', 'See all you’ve left to come back to.'),
  // Share…
  'share-draft': itself('share', 'Make a link for someone to read it.'),
  'reader-notes': itself('readers', 'See what they’ve said about your draft.'),
  'share-group': itself('group', 'Let the group read it, and comment on it.'),
  'send-to-blog': itself('blog', 'Put it there as a draft, for you to publish.'),
  'submissions-here': () => ({ name: 'Submissions…', what: 'Keep track of where you’ve sent it.', icon: 'sent' }),
  // Export…
  'export-one': () => ({ name: 'Markdown', what: 'Plain text that any writing app can open.' }),
  'export-docx': () => ({ name: 'Word', what: 'To edit in Word, Pages or Google Docs.' }),
  'export-pdf': () => ({ name: 'PDF', what: 'To print, or to send as it looks.' }),
  'export-html': () => ({ name: 'HTML', what: 'For a web page.' }),
  'export-fountain': () => ({ name: 'Fountain', what: 'A screenplay as plain text, for other screenwriting apps.' }),
  'export-fdx': () => ({ name: 'Final Draft', what: 'A screenplay for Final Draft.' }),
  'save-as-audio': () => ({ name: 'Audio', what: 'A recording, read in a voice on this device.' }),
  'csv-export': () => ({ name: 'CSV', what: 'The table the cursor is in, for a spreadsheet.' }),
  // More…
  duplicate: () => ({ name: 'Duplicate', what: 'Make a copy, and leave this one as it is.', icon: 'copy' }),
  'read-only': itself('pen', 'Keep it from being changed by mistake.', 'Let it be changed again.'),
  expiry: itself('calendar', 'Move it to the trash on a day you choose.', 'Pick another day, or take it off.'),
  'save-template': itself('template', 'Keep a copy to start new ones from.'),
  'device-only': itself('device', 'Take it off your other devices.', 'Put it on your other devices again.'),
  beside: itself('beside', 'See another note or page next to it.', 'Give this one all the room.'),
}

/** In the menu's order, a line between one group and the next; the first are those with a word of their own (`short`). */
const GROUPS = [
  ['pin', 'folder', 'remind', 'find'],
  ['read-only', 'focus', 'read-aloud', 'read-stop', 'add', 'tools'],
  ['share', 'export', 'history', 'more'],
  ['vault-lock', 'vault-unlock', 'archive', 'trash-this'],
]
/** While one of these is on, the row that ends it is in the menu itself; to begin it, in its list. */
const ENDED_FIRST = ['read-only', 'focus']

/** What each list has, in order, each with the word for it in its row's line; `plain`, as a row's is. */
const LISTS: Record<string, { name: string; plain?: boolean; icon: MenuIcon; has: Record<string, string>; what: (words: string[]) => string }> = {
  add: { name: 'Add to it…', icon: 'add', has: { 'note-to-self': 'a note to self', 'picture-link': 'a picture', attach: 'a file', 'csv-insert': 'a table' }, what: (words) => said(words, 'or') },
  tools: {
    name: 'Writing tools…',
    icon: 'tools',
    has: { focus: 'focus mode', goal: 'goals', sprint: 'sprints', 'sprint-end': 'sprints', 'focus-sounds': 'sounds', 'style-check': 'style check', 'notes-to-self': 'notes to self' },
    what: (words) => said(words, 'and'),
  },
  share: {
    name: 'Share…',
    plain: true,
    icon: 'share',
    has: { 'share-draft': '', 'reader-notes': '', 'share-group': '', 'send-to-blog': '', 'submissions-here': '' },
    what: () => 'Let other people read it.',
  },
  export: {
    name: 'Export…',
    plain: true,
    icon: 'export',
    has: { 'export-one': 'Markdown', 'export-docx': 'Word', 'export-pdf': 'PDF', 'export-html': 'HTML', 'export-fountain': 'Fountain', 'export-fdx': 'Final Draft', 'save-as-audio': 'audio', 'csv-export': 'CSV' },
    // Five of them, as in the apps, ran on to a second line on a phone.
    what: (words) => `Save a copy as ${words.length > 4 ? 'Word, PDF and more' : listed(words, 'or')}.`,
  },
  more: {
    name: 'More…',
    icon: 'more',
    has: { duplicate: 'duplicate', 'read-only': 'read-only', expiry: 'expiry date', 'save-template': 'template', 'device-only': 'this device only', beside: 'side by side' },
    what: (words) => said(words, 'and'),
  },
}

/** "Markdown, Word, PDF or HTML" */
const listed = (words: string[], last: 'and' | 'or') => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`)
/** The same as a line of its own, which has to stay on one: "Focus mode, goals and more." */
function said(words: string[], last: 'and' | 'or') {
  const line = words.length > 3 ? `${words[0]}, ${words[1]} and more` : listed(words, last)
  return `${line[0].toUpperCase()}${line.slice(1)}.`
}

export function noteMenu(commands: Command[], noun: Kind): MenuRow[][] {
  const byId = new Map(commands.map((command) => [command.id, command]))
  const row = (id: string, inList: boolean): MenuRow[] => {
    const command = byId.get(id)
    if (!command || (ENDED_FIRST.includes(id) && undoes(command.label) === inList)) return []
    return [{ id, plain: !inList, badge: command.badge, hint: command.hint, run: command.run, ...ROWS[id](noun, command.label) }]
  }
  const list = (id: string): MenuRow[] => {
    const { name, plain = false, icon, has, what } = LISTS[id]
    const opens = Object.keys(has).flatMap((one) => row(one, true))
    if (!opens.length) return []
    const line = what(opens.map((one) => has[one.id]))
    if (opens.length > 1) return [{ id, name, plain, what: line, icon, badge: opens.every((one) => one.badge) ? opens[0].badge : undefined, opens }]
    // A list of one is that one; Markdown alone says what's done with it.
    return id === 'export' ? opens.map(({ badge, run }) => ({ id, name: 'Export', plain, what: line, icon, badge, run })) : opens.map((one) => ({ ...one, plain }))
  }
  return GROUPS.map((ids) => ids.flatMap((id) => (id in LISTS ? list(id) : row(id, false)))).filter((rows) => rows.length > 0)
}
