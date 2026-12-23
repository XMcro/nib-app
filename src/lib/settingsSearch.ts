import { RULES } from '../editor/styleCheck/rules'
import { LETTERS_SWITCH } from './letters'
import { RIBBON_SWITCH } from './ribbon'
import { SWITCH_NAMES, switchGroups, type Switch } from './featureList'
import type { Feature } from './features'
import { STYLE_NAMES, STYLES, WALLPAPER_NAMES, WALLPAPERS } from './look'
import { NAMED, WINTER } from './theme'

/** Settings' pages (components/Settings): its home, its places, and the panels some of them open. */
export type SettingsPage = 'home' | 'look' | 'writing' | 'features' | 'goals' | 'billing' | 'backup' | 'data' | 'privacy' | 'help' | 'sync' | 'blog' | 'backupFolder' | 'acknowledgements' | 'voices'

/**
 * One thing Settings has, as search finds it: what it's called, the page it's
 * on and where that is in words, what to point to there (`find`, the words on
 * the page; the name if not given), and other words someone might look for it
 * by. A place itself is `place`.
 */
export type SettingsEntry = { label: string; page: SettingsPage; where: string; find?: string; words?: string; place?: boolean }

/** What this copy of Nib has: some settings are only in the app, or only on a Mac, or on an iPhone and iPad, and some only with sync on, or where voice notes can be made. */
export type SettingsHas = { app: boolean; mac: boolean; touch: boolean; feedback: boolean; share: boolean; rate: boolean; winter: boolean; sync: boolean; voice: boolean; /** Stamps are on (lib/features). */ stamps: boolean; /** The features turned off (lib/features), whose rows are gone. */ off?: readonly Feature[]; /** Goals has something in it (Settings). */ goals?: boolean }

/** What else each switch is looked for by. */
const SWITCH_WORDS: Record<Switch, string> = {
  manuscripts: 'book novel chapters corkboard manuscript manuscripts',
  screenplays: 'screenplay script film fountain final draft',
  todos: 'todo to do tasks checklist checkboxes list',
  voiceNotes: 'voice record recording dictate dictation speech transcribe meeting',
  templates: 'template templates',
  reminders: 'remind reminder notification expire expiry date trash',
  tabs: 'tab tabs side by side split beside two',
  inkwell: 'buddy assistant help ask inkwell',
  readAloud: 'read aloud speak voice listen',
  styleCheck: 'style check grammar adverbs passive',
  notesToSelf: 'note to self notes tk comment margin',
  focusSounds: 'sound sounds rain cafe fire noise ambient',
  sprints: 'sprint sprints timer goal deadline',
  dailyGoal: 'daily goal words streak year calendar stats',
  shareDraft: 'share draft link reader readers beta',
  groups: 'writing group groups writers',
  submissions: 'submission submissions submit agent magazine tracker',
  blog: 'blog wordpress ghost micro.blog publish post',
  stamps: 'stamp stampbook coins pack packs rewards market forge christmas calendar daily',
}

const APPS = 'Simplenote Bear Evernote Notesnook Obsidian Apple Notes Google Keep Joplin UpNote Zoho Notebook FuseBase ColorNote Word Fountain Final Draft'

/** Everything in Settings, for search: each where this copy shows it. */
export function settingsIndex(has: SettingsHas): SettingsEntry[] {
  const at = (page: SettingsPage, where: string) => (label: string, more: Partial<SettingsEntry> = {}): SettingsEntry => ({ label, page, where, ...more })
  const look = at('look', 'Look')
  const theme = at('look', 'Look, theme')
  const writing = at('writing', 'Writing')
  const text = at('look', 'Look, text')
  const features = at('features', 'Features')
  const goals = at('goals', 'Goals')
  const plus = at('billing', 'Nib Plus')
  const sync = at('sync', 'Sync & backup, sync')
  const backup = at('backup', 'Sync & backup')
  const data = at('data', 'Import & export')
  const privacy = at('privacy', 'Privacy')
  const help = at('help', 'Help & about')
  const when = <T,>(on: boolean, ...entries: T[]) => (on ? entries : [])
  const on = (feature: Feature) => !has.off?.includes(feature)

  return [
    look('Look', { where: 'Colours, shape and letters', place: true }),
    writing('Writing', { where: 'What shows around the words while you write', place: true }),
    features('Features', { where: 'What you write, and everything Nib has for it, on or off', place: true, words: 'writer type kind profile features switches defaults' }),
    ...when(has.app && has.goals !== false, goals('Goals', { where: 'Words each day, reminders, your year', place: true })),
    plus('Nib Plus', { where: 'More themes and styles, sync and more', place: true, words: 'subscription plus' }),
    backup('Sync & backup', { where: 'Your library on your other devices, and copies of it', place: true }),
    data('Import & export', { where: 'Bring writing in, take it out', place: true }),
    ...when(has.app, privacy('Privacy', { where: 'Who can open Nib, and what leaves this device', place: true })),
    help('Help & about', { where: 'Feedback, sharing and rating Nib, and the small print', place: true }),

    look('Appearance', { where: 'Look', words: 'light dark system mode night' }),
    ...['Light', 'Dark', 'System'].map((mode) => at('look', 'Look, appearance')(mode, { words: 'mode appearance' })),
    ...NAMED.filter((named) => named.id !== WINTER || has.winter).map((named) => theme(named.label, { words: 'theme colours colors' })),
    theme('Your own theme', { find: 'Your own', words: 'custom colours colors install theme file' }),
    ...STYLES.map((style) => at('look', 'Look, style')(STYLE_NAMES[style], { words: 'style shape corners lettering' })),
    look('Wallpaper', { words: 'background picture art pattern' }),
    ...WALLPAPERS.filter((wallpaper) => wallpaper !== 'none').map((wallpaper) => at('look', 'Look, wallpaper')(WALLPAPER_NAMES[wallpaper], { words: 'wallpaper background picture art' })),
    look('Accent', { words: 'colour color links caret' }),
    look('Highlight', { words: 'colour color highlighter' }),
    ...when(has.touch, look('App icon', { words: 'icon home screen' })),
    look('Saved looks', { words: 'save look preset' }),
    look('Reset to default', { words: 'reset look' }),

    ...when(has.app, at('voices', 'Writing, Read aloud')('Read aloud voice', { find: 'Automatic', words: 'voice speech speak listen premium enhanced audio' })),
    text('Size', { words: 'text size font size bigger smaller' }),
    text('Width', { words: 'measure line length column' }),
    text('Line spacing', { words: 'leading lines' }),
    text('Notes font', { find: 'Notes in', words: 'typeface mono sans serif' }),
    text('Pages font', { find: 'Pages in', words: 'typeface mono sans serif' }),
    text('Paragraphs on pages', { words: 'indent indented spaced lines' }),
    text('Page edges', { words: 'justified justify ragged align' }),
    writing('Motion', { words: 'animation reduce less none' }),
    writing('Keep the line I’m writing mid-screen, always', { words: 'typewriter scrolling' }),
    writing('In focus mode, fade all but the paragraph I’m in', { words: 'dim focus' }),
    writing('Word count', { words: 'words count show' }),
    writing('Outline beside pages', { words: 'headings show' }),
    writing('Linked from', { words: 'backlinks links show' }),
    writing('When Nib opens', { words: 'start open last where' }),
    writing('New notes and pages go in', { words: 'folder new' }),
    writing('Toolbar buttons', { words: 'toolbar keyboard bar format' }),
    writing('Spelling, grammar and autocorrect', { words: 'spell check spellcheck spelling grammar autocorrect autocorrection underline shimmer' }),
    ...when(has.app && on('styleCheck'), at('writing', 'Writing')('Style check', { words: 'grammar check' }), ...RULES.map((rule) => at('writing', 'Writing, style check')(rule.label, { words: 'style check grammar' }))),
    ...when(has.mac, writing('Open Nib at login', { words: 'startup login mac' })),

    // Each switch this copy has (lib/featureList), Inkwell's with them: Help & about no longer has it too.
    ...switchGroups(has.app).flatMap((group) => group.switches).map((one) => features(SWITCH_NAMES[one], { words: `${SWITCH_WORDS[one]} feature switch turn on off hide` })),
    // Features' last group, From Nib: each a switch of its own (lib/featureList).
    features(RIBBON_SWITCH, { words: 'ribbon bookmark idea ideas inspiration prompt prompts start starter begin blank empty new note' }),
    features(LETTERS_SWITCH, { words: 'letter letters mail mailbox post parcel envelope update updates what’s new whats new news changes release notes' }),

    ...when(
      has.app,
      ...when(on('dailyGoal'), goals('Daily goal', { words: 'words target goal' })),
      ...when(has.stamps, goals('Daily reminder', { words: 'notification remind reminder' })),
      // Not on the Mac, which has none (lib/invitationSwitch).
      ...when(!has.mac, goals('Invitations to write', { words: 'prompt invitation' })),
      ...when(on('dailyGoal'), goals('Your year', { words: 'stats calendar year' }), goals('Books and folders', { words: 'stats' })),
      ...when(has.stamps, goals('Today’s coins and pack as Nib opens', { words: 'daily coins pack stamps rewards cards pop up popup' })),
    ),

    plus('Billing', { find: 'Nib Plus', words: 'subscription price plan' }),
    ...when(has.app, plus('Restore purchases', { words: 'subscription restore' }), plus('Manage subscription', { words: 'cancel subscription' })),

    sync('Sync', { find: 'Sync', words: 'devices icloud library' }),
    sync('Sync code', { words: 'code key join' }),
    // Sync shows these only with sync on; with it off, the code is how it's turned on, or joined.
    ...when(
      has.sync,
      sync('Sync now', { words: 'sync' }),
      sync('Sync only when I ask', { words: 'manual sync' }),
      // And the rest of what it has then: "inbox" and "turn off sync" found nothing (the audit of 2026-12-12).
      sync('Inbox', { words: 'email address send notes in' }),
      sync('Require signed sync', { words: 'signed signing sign security' }),
      ...when(has.app, sync('Change the sync code', { words: 'new code key' })),
      sync('Fetch everything again', { words: 'refetch download again' }),
      sync('Turn off sync on this device', { words: 'stop disconnect off' }),
      sync('Delete everything on the server', { words: 'delete wipe erase remove server' }),
    ),
    ...when(has.app, at('backup', 'Sync & backup')('Backup to a folder', { words: 'icloud drive dropbox folder backup' })),
    backup('Download a full backup', { words: 'backup json save' }),
    backup('Restore from a backup', { find: 'Restore from a backup…', words: 'restore backup' }),
    backup('Attachments', { find: 'See attachments', words: 'files pictures originals room' }),

    data('Export everything as Markdown', { words: 'export download markdown' }),
    data('Export this one as Markdown', { words: 'export markdown' }),
    ...when(has.app, ...['Word', 'PDF', 'HTML'].map((format) => data(`Export as ${format}`, { find: format, words: 'export' }))),
    data('Import notes', { find: 'Import notes…', words: `import ${APPS}` }),
    ...when(has.app && on('blog'), data('Your blog', { words: 'wordpress ghost micro.blog publish post blog' })),
    ...when(has.app && on('groups'), data('Writing groups', { words: 'group writers share comments sprint' })),

    ...when(
      has.app,
      privacy('Lock Nib', { words: 'face id touch id passcode password lock' }),
      privacy('Privacy mode', { words: 'app switcher screen recording private' }),
      privacy('Usage counts', { words: 'analytics counts' }),
    ),
    ...when(has.voice, at('privacy', 'Privacy, voice notes')('Before you record', { words: 'voice note recording record meeting permission consent reminder' })),

    ...when(has.feedback, help('Send feedback', { words: 'contact tell idea' }), help('Report a bug', { words: 'bug crash broken problem issue' })),
    ...when(has.share, help('Share Nib with a friend', { words: 'invite recommend tell friend free gift app store' })),
    ...when(has.rate, help('Rate Nib on the App Store', { words: 'review write a review stars rating app store' })),
    help('Acknowledgements', { words: 'licences licenses open source' }),
    help('Version', { words: 'about version' }),
    help('Copyright', { words: 'about maker makes made developer andrew neitsch who nib' }),
  ]
}

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'")

/**
 * What's found for what's typed: each word of it somewhere in a name or its
 * other words. Places first, then names that start with it, then
 * names with a word that does, then the rest; at most `limit`.
 */
export function searchSettings(entries: SettingsEntry[], typed: string, limit = 20): SettingsEntry[] {
  const words = fold(typed).trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const query = words.join(' ')
  const rank = (entry: SettingsEntry) => {
    const name = fold(entry.label)
    if (entry.place && name.includes(query)) return 0
    if (name.startsWith(query)) return 1
    if (name.split(/[\s,]+/).some((word) => word.startsWith(words[0]))) return 2
    return 3
  }
  return entries
    .filter((entry) => {
      // Its own name and words, not its place's: "sync" isn't everything in Sync & backup.
      const hay = fold(`${entry.label} ${entry.words ?? ''}`)
      return words.every((word) => hay.includes(word))
    })
    .map((entry, order) => ({ entry, order, rank: rank(entry) }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map(({ entry }) => entry)
}
