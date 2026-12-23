import type { ComponentType, SVGProps } from 'react'
import { Book, Days, Devices, Look, Revise, Share } from './PlusPictures'

/**
 * Billing's FEATURES as Settings → Nib Plus shows them: six tiles, each a
 * picture and a group, every one in it a short name and a line. `of` is the
 * line of FEATURES it stands for, each once (Billing.test), so a line added
 * there has to be placed here too. The Plus sheet (UpgradeDialog) lists the
 * same groups by their names alone, so `only` says where one works, where
 * that's not everywhere: its line says so here.
 */
export const GROUPS: { name: string; line: string; Picture: ComponentType<SVGProps<SVGSVGElement>>; items: { name: string; line: string; of: number; only?: string }[] }[] = [
  {
    name: 'On every device',
    line: 'Sync, encrypted backup and a vault',
    Picture: Devices,
    items: [
      { name: 'Your library everywhere', line: 'iPhone, iPad and Mac, always in step.', of: 0 },
      { name: 'Encrypted backup', line: 'Off this device, and our server can’t read a word.', of: 1 },
      { name: 'Backup to a folder', line: 'Markdown once a day, on iCloud Drive, Dropbox or a drive.', of: 2 },
      { name: 'A private vault', line: 'Chosen notes behind their own passcode.', of: 32 },
      { name: 'Files with your writing', line: 'Attachments, and pictures at full quality.', of: 5 },
      { name: 'From the share sheet', line: 'A web page from Safari, whole or as its article, on iPhone and iPad.', of: 6, only: 'on iPhone and iPad' },
      { name: 'An inbox', line: 'An address other apps can send notes to.', of: 7 },
      { name: 'A picture from a link', line: 'Paste where it is, and keep it.', of: 26 },
    ],
  },
  {
    name: 'Your book',
    line: 'Compile it, plan it, print it',
    Picture: Book,
    items: [
      { name: 'One book from a folder', line: 'Its pages as one Word, PDF or EPUB.', of: 10 },
      { name: 'Ready to send', line: 'A title page, manuscript format and a word goal.', of: 11 },
      { name: 'Chapters on cards', line: 'A summary and a status on each, and progress.', of: 14 },
      { name: 'Characters and places', line: 'Who and where, chapter by chapter.', of: 15 },
      { name: 'Find across a book', line: 'Replace a name in every chapter, with an Undo.', of: 13 },
      { name: 'Ready to print', line: 'For Amazon KDP or IngramSpark.', of: 16 },
      { name: 'Submissions, tracked', line: 'Where it went, and when to follow up.', of: 12 },
      { name: 'Screenplays', line: 'Set out as you type; PDF and Final Draft.', of: 17 },
    ],
  },
  {
    name: 'Sharing and publishing',
    line: 'Word, PDF, your blog, shared drafts',
    Picture: Share,
    items: [
      { name: 'Word, PDF and HTML', line: 'Hand in a page the way it looks.', of: 8 },
      { name: 'To your own blog', line: 'A draft on WordPress, Ghost or Micro.blog.', of: 9 },
      { name: 'Shared drafts, fuller', line: 'Readers’ notes, a password, several at once.', of: 3 },
      { name: 'Read once, then gone', line: 'A draft that deletes itself, and a count of opens.', of: 4 },
      { name: 'A writing group of your own', line: 'Share your pieces, and start sprints.', of: 40 },
    ],
  },
  {
    name: 'Writing and revising',
    line: 'Side by side, comparing versions, read aloud',
    Picture: Revise,
    items: [
      { name: 'Side by side', line: 'A second document beside the one you’re writing, on iPad and Mac.', of: 18, only: 'on iPad and Mac' },
      { name: 'Tabs', line: 'Several documents open, on iPad and Mac.', of: 19, only: 'on iPad and Mac' },
      { name: 'Any version, compared', line: 'Set beside the text as it is now, and a paragraph brought back.', of: 20 },
      { name: 'Style check, underlined', line: 'Each suggestion marked in your text.', of: 31 },
      { name: 'Notes to self', line: 'Every TK and note to self in one list.', of: 25 },
      { name: 'Read aloud', line: 'A sentence at a time.', of: 21 },
      { name: 'Your book as audio', line: 'Proofread by ear, away from the screen.', of: 22 },
      { name: 'Voice notes, any length', line: 'And the recording kept with the note.', of: 41 },
    ],
  },
  {
    name: 'Your writing days',
    line: 'Sounds, sprints, widgets',
    Picture: Days,
    items: [
      { name: 'Sounds to write to', line: 'Rain, a café, a fire, typewriter keys.', of: 23 },
      { name: 'Sprints and deadlines', line: 'A calendar, and your year’s stats.', of: 27 },
      { name: 'Widgets and Shortcuts', line: 'Your goal, streak and book on the Home Screen.', of: 28, only: 'on iPhone and iPad' },
      { name: 'Reminders that come again', line: 'Daily, weekly, monthly or yearly.', of: 24 },
      { name: 'Expiry dates', line: 'A note moves itself to the trash on the day.', of: 29 },
      { name: 'Opening where you choose', line: 'And a folder for what you write next.', of: 30 },
    ],
  },
  {
    name: 'Your look',
    line: '14 themes, 12 styles, app icons',
    Picture: Look,
    items: [
      { name: 'Fourteen more themes', line: 'Gruvbox, Vellum, Tide, Nib Plus and more.', of: 33 },
      { name: 'Twelve styles', line: 'Notebook, Typewriter, Letterpress, Pixel and more.', of: 34 },
      { name: 'Saved looks', line: 'Your fonts and colours, ready on each device.', of: 35 },
      { name: 'Folders without limit', line: 'Past the three that are free, and categories too.', of: 36 },
      { name: 'A colour and icon for each folder', line: 'Picked from Nib’s drawn set.', of: 37 },
      { name: 'Twelve more app icons', line: 'On iPhone and iPad.', of: 38, only: 'on iPhone and iPad' },
      { name: 'Templates without limit', line: 'Past the one that’s free.', of: 39 },
      { name: 'Seven more wallpapers', line: 'Behind your library.', of: 42 },
    ],
  },
]
