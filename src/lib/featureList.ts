import type { Feature, WriterType } from './features'
import { nativeApp } from './platform'

/**
 * Each switch a writer has (lib/features), and Inkwell with them (lib/buddy,
 * kept on its own): what it's called, what it is in a line, and the group it's
 * shown in, in Settings → Features and where Nib asks what kind of writer
 * someone is (components/WriterType), and what Settings' search finds them by. Invitations to write are a switch too,
 * in Settings → Goals: turning them on asks iOS first, so they aren't here.
 */

export type Switch = Feature | 'inkwell'

export const SWITCH_NAMES: Record<Switch, string> = {
  manuscripts: 'Books',
  screenplays: 'Screenplays',
  todos: 'To-dos',
  voiceNotes: 'Voice notes',
  templates: 'Templates',
  reminders: 'Reminders and expiry dates',
  tabs: 'Tabs and side by side',
  inkwell: 'Inkwell',
  readAloud: 'Read aloud',
  styleCheck: 'Style check',
  notesToSelf: 'Notes to self',
  focusSounds: 'Focus sounds',
  sprints: 'Sprints and goals',
  dailyGoal: 'Daily goal',
  shareDraft: 'Share a draft',
  groups: 'Writing groups',
  submissions: 'Submissions',
  blog: 'Your blog',
  stamps: 'Stamps',
}

/** The names that read as one thing, the rest as several: "Read aloud is off", "Voice notes are off". */
const ONE: readonly Switch[] = ['inkwell', 'readAloud', 'styleCheck', 'dailyGoal', 'shareDraft', 'blog']
/** Said when something of a switch's is asked for while it's off: from the Mac's menus, a Shortcut or a link (App `saidOff`). */
export const offNotice = (one: Switch) =>
  ONE.includes(one) ? `${SWITCH_NAMES[one]} is off. Turn it on in Settings → Features.` : `${SWITCH_NAMES[one]} are off. Turn them on in Settings → Features.`

export const SWITCH_LINES: Record<Switch, string> = {
  manuscripts: 'A folder’s pages as a book, from Manuscript in Pages: chapters in order, cards, characters and places, and the whole as one file.',
  // A browser never shows + Screenplay, with or without the switch (the audit of 2026-12-12, N12).
  screenplays: `A page set out as a script as you type, from + Screenplay in Pages${nativeApp ? '' : ' in the Nib app for iPhone, iPad and Mac'}.`,
  todos: 'Your own to-dos, with days, times and lists of their own, from the ticked circle beside the library’s search.',
  voiceNotes: 'Say it, and Nib writes it down as a note, from New voice note in Commands.',
  templates: 'A note or page kept to start others from, with New from template in Commands.',
  reminders: 'Remind me, on a note or page, and a date for one to move to the trash by itself.',
  tabs: 'More than one note or page open at once, in tabs or two side by side.',
  inkwell: 'A nib in the corner to ask about Nib and about writing.',
  readAloud: 'Your writing read back to you, in a voice you choose.',
  styleCheck: 'Long sentences, passive voice, adverbs and the like, counted as you write.',
  notesToSelf: 'A note in the margin on words you’ve picked, and one list of them all with every TK.',
  focusSounds: 'Rain, a café or a fire, playing while you write.',
  sprints: 'A timed sprint, and a word goal with a deadline for one note or page.',
  dailyGoal: 'A number of words to write each day, your run of days, and your year as a calendar.',
  shareDraft: 'A private link to one note or page for a reader, who can leave notes on it.',
  groups: 'A small group to share drafts with, and to read each other’s.',
  submissions: 'Where each piece has been sent, and what came of it.',
  blog: 'A note or page sent as a draft to WordPress, Ghost or Micro.blog.',
  stamps: 'A pack of stamps each day, coins for coming back and for writing, the Stampbook and its market. Off, none of it comes up or rings, and Nib goes on collecting it for you.',
}

/**
 * In the app alone: what a browser doesn't have, or has only with Nib Plus, which a browser has none of to sell
 * (lib/plus), so has no switch for. What it's set to there is left as it is (`typeOf` and a kind's pick go by the
 * switches shown).
 */
const APP_ONLY: Switch[] = ['voiceNotes', 'reminders', 'tabs', 'readAloud', 'styleCheck', 'focusSounds', 'sprints', 'dailyGoal', 'shareDraft', 'groups', 'submissions', 'blog', 'stamps']

const GROUPS: { title: string; switches: Switch[] }[] = [
  { title: 'What you write', switches: ['manuscripts', 'screenplays', 'todos', 'voiceNotes', 'templates'] },
  { title: 'While you write', switches: ['inkwell', 'readAloud', 'styleCheck', 'notesToSelf', 'focusSounds', 'sprints', 'tabs'] },
  { title: 'Keeping going', switches: ['dailyGoal', 'reminders', 'stamps'] },
  { title: 'Sharing', switches: ['shareDraft', 'groups', 'submissions', 'blog'] },
]

/** The switches the app has, or a browser, in the groups they're shown in. */
export const switchGroups = (app: boolean) => GROUPS.map((group) => ({ ...group, switches: group.switches.filter((one) => app || !APP_ONLY.includes(one)) })).filter((group) => group.switches.length > 0)

/** Those this copy of Nib has. */
export const SWITCH_GROUPS = switchGroups(nativeApp)

/** Every switch here, in order; and those of them that are lib/features'. */
export const SWITCHES: Switch[] = SWITCH_GROUPS.flatMap((group) => group.switches)
export const FEATURES_HERE = SWITCHES.filter((one): one is Feature => one !== 'inkwell')

/**
 * Nib Plus's part in each switch, after its name in Settings → Features, in the app and without Plus (copy draft §40,
 * approved 14 December, each row checked against the code that gates it): Plus, Nib Plus's; Partly Plus, free, with
 * more in Nib Plus. To-dos and Inkwell are free, all of them. Not on the welcome's chips: on the first screen, before
 * anything's written, it read as a paywall (the owner's word, 14 December).
 */
export const PLUS_MARKS: Partial<Record<Switch, 'Plus' | 'Partly Plus'>> = {
  manuscripts: 'Partly Plus',
  screenplays: 'Plus',
  voiceNotes: 'Partly Plus',
  templates: 'Partly Plus',
  reminders: 'Partly Plus',
  tabs: 'Plus',
  readAloud: 'Plus',
  styleCheck: 'Partly Plus',
  notesToSelf: 'Partly Plus',
  focusSounds: 'Plus',
  sprints: 'Plus',
  dailyGoal: 'Partly Plus',
  shareDraft: 'Partly Plus',
  groups: 'Partly Plus',
  submissions: 'Plus',
  blog: 'Plus',
  stamps: 'Partly Plus',
}
/**
 * Settings → Features' last group: the ribbon on new notes (lib/ribbon) and the letter after an update (lib/letters),
 * each a switch kept on its own, as Inkwell is. Not among the welcome's chips, and no kind of writer turns them on or off.
 */
export const FROM_NIB = 'From Nib'
/** Under the last of Settings → Features' groups: where they're kept, and with the marks, what they mean. */
export const ON_THIS_DEVICE = 'These switches are for this device.'
export const MARKS_SAID = 'Plus means it’s part of Nib Plus. Partly Plus means it’s free, with more in Nib Plus.'

// Each writer, named, not what's turned on (the owner's word, 13 December).
export const TYPE_NAMES: Record<WriterType, string> = { notes: 'Note-taker', books: 'Author', screenplays: 'Screenwriter', everything: 'All-rounder' }
export const TYPE_LINES: Record<WriterType, string> = {
  notes: 'Quick notes, to-dos, voice notes and reminders.',
  books: 'Chapters and a manuscript, goals, and a group to read it.',
  screenplays: 'Pages set out as a script, goals, and a group to read them.',
  everything: 'Every feature on. Inkwell and Stamps are their own choice.',
}
