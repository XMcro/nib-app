import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import badge from '../assets/plus-badge.png'
import { IMPORT_ACCEPT } from '../lib/importApps'
import { RULES } from '../editor/styleCheck/rules'
import { rulesOn, setRule, useStyleSettings } from '../editor/styleCheck/settings'
import type { DailyReminder } from '../lib/dailyReminder'
import { FORMAT_NAMES, RICH_EXPORT_PLUS, RICH_FORMATS, type RichFormat } from '../lib/documentExport'
import { sizeText } from '../lib/attachment'
import { setBuddy, useBuddy } from '../lib/buddy'
import { setDailyCards, useDailyCards } from '../lib/dailyCards'
import { keptSaid, somethingKept, useKeptOff } from '../lib/keptOff'
import { FEATURES_HERE, FROM_NIB, MARKS_SAID, ON_THIS_DEVICE, PLUS_MARKS, SWITCH_GROUPS, SWITCH_LINES, SWITCH_NAMES, SWITCHES, TYPE_NAMES } from '../lib/featureList'
import { WriterTypes } from './WriterType'
import { FEATURES, setFeature, typeOf, useFeatures } from '../lib/features'
import { invitationsHere } from '../lib/invitationSwitch'
import { countsAnswer, setCountsAnswer, useCounted } from '../lib/counts'
import { listFiles } from '../lib/files'
import { LOCK_AFTER, describeUnlock, lock, unavailableReason, type LockStatus } from '../lib/lock'
import { STYLE_NAMES, useChosenLook, useLook } from '../lib/look'
import { nibWindow, type LoginItem } from '../lib/keyboard'
import { press } from '../lib/emptyLists'
import { motion } from '../lib/motion'
import type { Notice } from '../lib/notices'
import { macApp, nativeApp, touchApp } from '../lib/platform'
import { searchSettings, settingsIndex, type SettingsPage } from '../lib/settingsSearch'
import { CONSENT, ON_DEVICE } from '../lib/voiceNotes'
import { setSpelling, useSpelling } from '../lib/spelling'
import { RIBBON_SWITCH, RIBBON_SWITCH_LINE, setRibbonOn, useRibbonOn } from '../lib/ribbon'
import type { StampMarket } from '../lib/marketActions'
import type { Entitlement } from '../lib/plus'
import { NAMED, THEMES, THEME_LABEL, WINTER, type Mode, type Theme } from '../lib/theme'
import { tryTheme } from '../lib/useTheme'
import { useChosenVoiceName } from '../lib/voices'
import type { Sync } from '../sync'
import { describeSync } from '../sync/status'
import { Billing } from './Billing'
import { BackupFolderPanel } from './BackupFolderPanel'
import { BlogPanel } from './BlogPanel'
import { BLOG_PLUS, blogPlugin } from '../lib/blog'
import { BACKUP_FOLDER_PLUS } from '../lib/backupFolder'
import { LETTERS_LINE, LETTERS_SWITCH, setLetters, useLetters } from '../lib/letters'
import { BACK_UP_WITH_PLUS, onlyHereLine, onlyHerePlus, onlyHereTile } from '../lib/onlyHere'
import { Customize, OWN_THEME_PLUS } from './Customize'
import { CALENDAR_PLUS, Goals } from './Goals'
import { Sheet } from './Sheet'
import { ActionRow, FileRow, Group, LinkRow, LookStage, PagePreview, PlaceIcon, PlaceIntro, Ring, Status, SwitchRow, type Place } from './SettingsParts'
import { StyleTiles, SWIPE, WallpaperTiles } from './StyleTiles'
import { TryingLine } from './TryingLine'
import { useTried } from '../lib/trying'
import { SYNC_PLUS, SyncPanel } from './SyncPanel'
import { VoicesPanel } from './VoicesPanel'
import { db } from '../db/db'
import { markFrames } from './settingsMark'

/** Settings' pages: its home of tiles, the places of its own, and the panels some of them open. */
type View = SettingsPage
/** The pages a place opens, and the place each goes back to. */
const PARENT: Partial<Record<View, View>> = { sync: 'backup', backupFolder: 'backup', blog: 'data', acknowledgements: 'help', voices: 'writing' }
/** The places drawn here, with their names and what they're for. */
const PLACES: Partial<Record<View, { name: string; intro: string }>> = {
  look: { name: 'Look', intro: 'Colours, shape and letters, each shown on the page as you choose it. Nothing here changes your writing, only how it looks.' },
  writing: { name: 'Writing', intro: 'What moves and what shows around the words while you write, where Nib opens, and the toolbars.' },
  features: { name: 'Features', intro: 'Choose how you write, then turn features on or off. Turning one off only hides it: everything you made with it stays, and opens as usual.' },
  backup: { name: 'Sync & backup', intro: 'Your library on your other devices, and copies of it kept somewhere safe.' },
  data: { name: 'Import & export', intro: 'Bring writing in from other apps, and take it out in the format you need.' },
  privacy: { name: 'Privacy', intro: 'Who can open Nib on this device, and what leaves it.' },
  help: { name: 'Help & about', intro: 'A way to tell us something, share Nib or rate it, and the small print.' },
  acknowledgements: { name: 'Acknowledgements', intro: 'The open-source software Nib is built with, and their notices.' },
  billing: { name: 'Nib Plus', intro: 'More themes and styles, sync between your devices, your blog, backups to a folder, and more.' },
  goals: { name: 'Goals', intro: 'A number of words a day, a reminder to write them, and the year they add up to.' },
  sync: { name: 'Sync', intro: 'Your library, the same on your other devices.' },
  blog: { name: 'Your blog', intro: 'WordPress, Ghost or Micro.blog: a note or page sent as a draft, to publish there.' },
  backupFolder: { name: 'Backup to a folder', intro: 'A copy of everything, kept up to date in a folder you choose.' },
  voices: { name: 'Read aloud', intro: 'The voice your writing is read in, and Listen to your book’s audio made in. Chosen on this device.' },
}
/** The panels of their own (components/Billing, SyncPanel, Goals, BlogPanel, BackupFolderPanel): at a reading width, in a place's frame. */
// Billing lays itself out across the sheet (its plan beside its tiles).
/** Places held to a reading width, for their lines of text. Not Goals: its rows, calendar and year fill the sheet as the other places' tiles do, where 620 points left a band of nothing beside them on the Mac. */
const PANELS = new Set<View>(['sync', 'blog', 'backupFolder'])
/** Why Nib Plus opened, from Read aloud's Voice without it (copy draft §40). */
const VOICE_CHOICE_PLUS = 'Read aloud, in the voice you choose, is part of Nib Plus.'
const MOTION = { full: 'Full motion', less: 'Less motion', none: 'No motion' } as const

/** A choice tapped in Look's tray answers under the finger: pressed in, and sprung back, as much as Motion lets. */
function picked(event: MouseEvent<HTMLElement>) {
  const tile = (event.target as HTMLElement).closest<HTMLElement>('[role="radio"]')
  const scale = motion()
  if (tile && scale && typeof tile.animate === 'function') tile.animate([{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 320 * scale, easing: 'cubic-bezier(.2,.9,.25,1.3)' })
}
const TITLE = 'mb-2 ml-1 text-[13px] font-semibold text-muted'
/** Look's tray, a part at a time under the page they all show on. */
const LOOK_TABS = ['theme', 'style', 'wallpaper', 'colour', 'text'] as const
type LookTab = (typeof LOOK_TABS)[number]
const LOOK_TAB_NAMES: Record<LookTab, string> = { theme: 'Theme', style: 'Style', wallpaper: 'Wallpaper', colour: 'Colour', text: 'Text' }
/** The rows whose work ends in a word from Nib (fileActions), and what each says while it works. */
const WORKING = { exportAll: 'Exporting…', exportCurrent: 'Exporting…', exportAs: 'Exporting…', backup: 'Backing up…', restore: 'Restoring…', import: 'Importing…' } as const
type Working = keyof typeof WORKING

export function Settings({
  theme,
  onThemeChange,
  folders = [],
  onExport,
  onExportCurrent,
  onExportCurrentAs,
  goal,
  written = 0,
  onGoalChange,
  daily,
  winter = false,
  canExportCurrent,
  onImport,
  onBackup,
  onRestore,
  onAttachments,
  subscription,
  plus,
  pointsPlus = null,
  market,
  onPlusChange,
  sync,
  openTo = null,
  onFeedback,
  onReportBug,
  onShareNib,
  onRateNib,
  onGroups,
  voiceNotes = false,
  notice = null,
  onOpenChange,
}: {
  theme: Theme
  onThemeChange: (theme: Theme) => void
  /** Every folder, by its whole name: for Writing's choice of where Nib opens. */
  folders?: string[]
  /** These four as promises where they're async: each row is held, and says it's working, till its promise is done. */
  onExport: () => Promise<void> | void
  onExportCurrent: () => Promise<void> | void
  onExportCurrentAs: (format: RichFormat) => void
  goal: number
  /** Today's words so far (lib/goal), for Goals' tile. */
  written?: number
  onGoalChange: (goal: number) => void
  /** The daily reminder (lib/dailyReminder), where it can ring. */
  daily?: Pick<DailyReminder, 'time' | 'change' | 'invitations' | 'changeInvitations'>
  /** Winter is among the themes once Christmas Day's present has given it (lib/rewards). */
  winter?: boolean
  canExportCurrent: boolean
  onImport: (files: File[]) => Promise<void> | void
  onBackup: () => Promise<void> | void
  /** Says whether it was restored: Settings then makes way for the library and its notice. */
  onRestore: (file: File) => Promise<boolean> | void
  /** The list of every attached file (components/AttachmentsPanel), in the library. */
  onAttachments?: () => void
  /** Nib Plus as the App Store has it. */
  subscription: Entitlement
  /** Plus's features: with the subscription, or days from the stamp market's points. */
  plus: boolean
  /** Plus's features open until then by the stamp market's points (lib/market), without the subscription: not sync. Billing says until when. */
  pointsPlus?: number | null
  /** The stamp market (lib/marketActions), in the app: a style kept for good with coins. */
  market?: StampMarket
  onPlusChange: (entitlement: Entitlement) => void
  sync: Sync
  /**
   * Opens Settings at a view: the gear at its home, a "Plus" label at
   * Billing, and a new device's "Sync from another device" at Sync, ready for
   * a code, or the palette's "Change sync code…" at Sync, asking. `at` makes
   * a repeat a new request.
   */
  /** `reason`: what sent the writer to Nib Plus, said there (copy draft §40). */
  openTo?: { view: 'main' | 'billing' | 'sync' | 'blog' | 'backupFolder' | 'features'; at: number; changeCode?: boolean; reason?: string } | null
  /** Send feedback, in the app (components/TellUs). */
  onFeedback?: () => void
  /** Report a bug, the same form for a bug (components/TellUs). */
  onReportBug?: () => void
  /** Share Nib with a friend, in the app (components/TellUs). */
  onShareNib?: () => void
  /** Rate Nib on the App Store, in the app (lib/review `rateNib`). */
  onRateNib?: () => void
  /** Writing groups (components/GroupsPanel), in the app, in the library. */
  onGroups?: () => void
  /** Voice notes can be made on this device (lib/useVoiceNote): the reminder before one, on Privacy. */
  voiceNotes?: boolean
  /** What Nib last said (lib/notices): what came of an import, export, backup or restore is said again by its row, as the banner is under the sheet. */
  notice?: Notice | null
  /** Told as Settings opens and closes. */
  onOpenChange?: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  useEffect(() => onOpenChange?.(open), [open, onOpenChange])
  // Billing gets the whole panel rather than a section of it: it is the one
  // place in Nib that takes money, and should read that way.
  const [view, setView] = useState<View>('home')
  // Read aloud's voice, for its row in Writing (lib/voices).
  const voiceName = useChosenVoiceName()
  // Through Billing too: subscribing there must not lead a new device to
  // "Turn on sync", which would start a second library instead of joining.
  const [joinFirst, setJoinFirst] = useState(false)
  const [changeFirst, setChangeFirst] = useState(false)
  // What sent the writer to Nib Plus, said there till Settings goes anywhere else (copy draft §40).
  const [plusReason, setPlusReason] = useState<string | null>(null)
  // The row working, and the last pressed with what Nib had said by then: what it says after is that row's (the audit of 2026-12-12, U7).
  const [working, setWorking] = useState<Working | null>(null)
  const [asked, setAsked] = useState<{ row: Working; view: View; since: Notice | null } | null>(null)
  useEffect(() => {
    if (!openTo) return
    setOpen(true)
    setView(openTo.view === 'main' ? 'home' : openTo.view)
    setJoinFirst(openTo.view === 'sync')
    setChangeFirst(openTo.changeCode === true)
    setPlusReason(openTo.reason ?? null)
    setAsked(null)
  }, [openTo])
  const [lookTab, setLookTab] = useState<LookTab>('theme')
  // Look's tray, the pane that scrolls: another part starts from its top, where one opened with the tray scrolled
  // down showed nothing till it was scrolled back.
  const tray = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (tray.current) tray.current.scrollTop = 0
  }, [lookTab])
  // The theme drawn: one of Nib Plus's tried on without it (lib/trying), or the one chosen.
  const triedTheme = useTried().theme
  const wearing = (!plus && triedTheme) || theme
  // A theme of one's own: its tile is drawn in its colours (Customize).
  const own = useChosenLook().ownTheme
  const look = useLook()
  const buddy = useBuddy()
  const features = useFeatures()
  const keptOff = useKeptOff()
  // Goals has something in it: the goal and the year, the pack's reminder, or invitations (iPhone and iPad). With none, it isn't a place.
  const goalsShown = nativeApp && (features.dailyGoal || features.stamps || (daily !== undefined && invitationsHere))
  // Your blog turned off (lib/features): its row stays only with a blog connected, to disconnect it.
  const [blogConnected, setBlogConnected] = useState(false)
  useEffect(() => {
    if (!open || !nativeApp || features.blog) return
    let live = true
    void blogPlugin.blog().then(({ site }) => live && setBlogConnected(Boolean(site)), () => undefined)
    return () => {
      live = false
    }
  }, [open, features.blog])
  const blogShown = features.blog || blogConnected
  const lockStatus = useLockStatus(open && nativeApp && view === 'home')
  // What's typed in the home's search, and what a result points to once its page is open.
  const [query, setQuery] = useState('')
  const seek = useRef<string | null>(null)
  const syncOn = !!sync.code
  const index = useMemo(() => settingsIndex({ app: nativeApp, mac: macApp, touch: touchApp, feedback: !!onFeedback, share: !!onShareNib, rate: !!onRateNib, winter, sync: syncOn, voice: voiceNotes, stamps: features.stamps, // Off, but for what's kept all the same: a connected blog's row and a joined group's.
    off: FEATURES.filter((feature) => !features[feature] && !(feature === 'blog' && blogConnected) && !(feature === 'groups' && onGroups)), goals: goalsShown }), [onFeedback, onShareNib, onRateNib, winter, syncOn, voiceNotes, features, goalsShown, blogConnected, onGroups])
  const found = searchSettings(index, query)
  useStyleSettings()
  useCounted(open, 'settings_opened')
  useCounted(open && (view === 'look' || view === 'writing'), 'customize_opened')

  // Back on the home's tile a place was opened from; a place's heading takes the focus as it opens.
  const from = useRef<View | null>(null)
  const home = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!open) return
    if (view === 'home') {
      const tile = home.current?.querySelector<HTMLElement>(`[data-view="${from.current}"]`)
      tile?.focus({ preventScroll: true })
      const scale = motion()
      if (tile && scale && typeof tile.animate === 'function') tile.animate([{ transform: 'scale(.94)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 260 * scale, easing: 'cubic-bezier(.2,.9,.25,1.2)' })
    } else if (seek.current) {
      const text = seek.current
      seek.current = null
      // Once the page is drawn, and the panels that read first have read.
      const timer = window.setTimeout(() => (page.current && reveal(page.current, text)) || heading.current?.focus({ preventScroll: true }), 80)
      return () => window.clearTimeout(timer)
    } else heading.current?.focus({ preventScroll: true })
  }, [open, view])
  const go = (next: View) => {
    if (view === 'home') from.current = next
    setPlusReason(null)
    setView(next)
  }
  // Something of Plus's, without it: Nib Plus, saying what it was.
  const toPlus = (reason: string) => {
    go('billing')
    setPlusReason(reason)
  }
  // Each held while one works, so none is started twice or over another.
  const work = (row: Working, action: () => unknown) => {
    setAsked({ row, view, since: notice })
    setWorking(row)
    void Promise.resolve(action()).finally(() => setWorking(null))
  }
  const status = (row: Working) => (working === row ? WORKING[row] : asked?.row === row && asked.view === view && notice && notice !== asked.since ? notice.text : '')
  // A tile opens out into its page, from where the tile was; the page folds away back to the home.
  const opening = useRef<DOMRect | null>(null)
  const page = useRef<HTMLDivElement>(null)
  const folding = useRef(false)
  useLayoutEffect(() => {
    const tile = opening.current
    opening.current = null
    const box = page.current
    const scale = motion()
    if (!tile || !box || !scale || typeof box.animate !== 'function') return
    const to = box.getBoundingClientRect()
    if (!to.width) return
    const origin = `${tile.left + tile.width / 2 - to.left}px ${tile.top + tile.height / 2 - to.top}px`
    box.animate(
      [
        { transformOrigin: origin, transform: `scale(${Math.min(1, tile.width / to.width)})`, opacity: 0 },
        { transformOrigin: origin, transform: 'none', opacity: 1 },
      ],
      { duration: 380 * scale, easing: 'cubic-bezier(.2,.9,.25,1)' },
    )
  }, [view])
  const back = () => {
    const to = PARENT[view] ?? 'home'
    const box = page.current
    const scale = motion()
    if (folding.current) return
    // The reason Nib Plus was opened for goes with it, once it's gone from view.
    const leave = (next: View) => {
      setPlusReason(null)
      setView(next)
    }
    if (to !== 'home' || !box || !scale || typeof box.animate !== 'function') return leave(to)
    folding.current = true
    box.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.96)', opacity: 0 }], { duration: 170 * scale, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).onfinish = () => {
      folding.current = false
      leave('home')
    }
  }

  // In the app, without a Nib Plus subscription and with sync off, the library is on this device and in its backups alone (lib/onlyHere).
  const onlyHere = nativeApp && !subscription.active && sync.known && !sync.code
  // Of the theme that is on, tried or chosen, as the style beside it is and the tile's picture shows.
  const themeName = wearing === 'custom' ? 'Your own' : (NAMED.find((named) => named.id === wearing)?.label ?? THEME_LABEL[wearing as Mode])
  // The kind of writer its switches are the start of (lib/features), or the writer's own mix, with how many are on.
  const writerType = typeOf(features, FEATURES_HERE)
  const switchesOn = SWITCHES.filter((one) => (one === 'inkwell' ? buddy : features[one])).length
  // Features is wide, beside Look's second row where there are four to a row (after Writing, it left Writing's row a cell short),
  // and so are two more there, so that no cell is left empty: in the app, Privacy and Help; in a browser, which has neither Goals
  // nor Privacy, Sync & backup and Import & export.
  const tiles: { view: View; place: Place; name: string; state: string; note: string; wide?: boolean; wideInFour?: boolean }[] = [
    { view: 'look', place: 'look', name: 'Look', state: `${themeName}, ${STYLE_NAMES[look.style]}`, note: 'Themes, styles, wallpapers, colours, text', wide: true },
    { view: 'features', place: 'features', name: 'Features', state: writerType ? TYPE_NAMES[writerType] : switchesOn ? `Custom, ${switchesOn} on` : 'None on', note: 'Pick what Nib has', wide: true },
    // In the browser, without Goals and Privacy, Writing and Help are two wide: six tiles left two cells empty (the audit of 2026-11-29).
    { view: 'writing', place: 'writing', name: 'Writing', state: MOTION[look.motion], note: 'Motion, what shows, toolbars', wide: !goalsShown },
    ...(goalsShown
      ? [
          features.dailyGoal
            ? { view: 'goals' as View, place: 'goals' as Place, name: 'Goals', state: goal > 0 ? `${goal.toLocaleString()} a day` : 'No daily goal', note: 'Words each day, reminders, your year' }
            : { view: 'goals' as View, place: 'goals' as Place, name: 'Goals', state: 'Daily goal off', note: 'Reminders to write' },
        ]
      : []),
    {
      view: 'billing',
      place: 'plus',
      name: 'Nib Plus',
      state: subscription.active ? 'Active' : pointsPlus ? `Until ${new Date(pointsPlus).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Not on',
      note: 'More themes and styles, sync and more',
      wide: true,
    },
    { view: 'backup', place: 'backup', name: 'Sync & backup', state: sync.code ? describeSync(sync.status) : onlyHere ? onlyHereTile() : 'Sync off', note: 'Sync, backups, restoring', wideInFour: !nativeApp },
    { view: 'data', place: 'data', name: 'Import & export', state: 'Markdown, free', note: nativeApp ? 'Export, import, your blog, writing groups' : 'Export and import', wideInFour: !nativeApp },
    // Lock Nib by its name: "Locked" is what a locked note says, the vault's (the audit of 2026-11-29).
    ...(nativeApp ? [{ view: 'privacy' as View, place: 'privacy' as Place, name: 'Privacy', state: lockStatus?.enabled ? 'Lock Nib on' : 'Lock Nib off', note: 'Lock Nib, privacy mode, usage counts', wideInFour: true }] : []),
    // Nib's version where it said Inkwell on or off: Inkwell's switch is Features' alone (the owner's word on build 77).
    { view: 'help', place: 'help', name: 'Help & about', state: `Nib ${__APP_VERSION__}`, note: 'Feedback and acknowledgements', wide: !nativeApp, wideInFour: true },
  ]

  const place = PLACES[view]
  const pages: Partial<Record<View, ReactNode>> = {
    home: (
      // Keyed, each page its own: the one folding away takes its animation with it.
      <div key="home" ref={home} className="px-5 pt-4 pb-6">
        <label className="mb-4 flex h-11 items-center gap-2 rounded-xl bg-item-active px-3 text-muted">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="11" cy="11" r="6" />
            <path d="M20 20l-4.5-4.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event: KeyboardEvent) => {
              // Escape clears what's typed first, and only then closes Settings.
              if (event.key === 'Escape' && query) {
                event.preventDefault()
                event.stopPropagation()
                setQuery('')
              }
            }}
            placeholder="Search settings"
            aria-label="Search settings"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted pointer-coarse:text-[16px]"
          />
        </label>
        {/* What's found, said: there before anything's typed, so a screen reader hears it change (the audit of 2026-12-12). */}
        <p role="status" className="sr-only">
          {query.trim() ? (found.length ? `${found.length} ${found.length === 1 ? 'setting' : 'settings'} found` : 'No settings found') : ''}
        </p>
        {query.trim() ? (
          found.length ? (
            <div role="group" aria-label="Found in Settings" className="overflow-hidden rounded-xl border border-line [&>*+*]:border-t [&>*+*]:border-line">
              {found.map((entry) => (
                <button
                  key={`${entry.page}:${entry.label}`}
                  data-view={entry.page}
                  onClick={(event) => {
                    opening.current = event.currentTarget.getBoundingClientRect()
                    if (!entry.place) seek.current = entry.find ?? entry.label
                    from.current = PARENT[entry.page] ?? entry.page
                    setQuery('')
                    setPlusReason(null)
                    setView(entry.page)
                  }}
                  className="nib-tap flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-item-hover"
                >
                  <span className="min-w-0 flex-1 leading-[1.35]">
                    <span className="block text-[14.5px]">{entry.label}</span>
                    <span className="mt-0.5 block text-[12.5px] text-muted">{entry.where}</span>
                  </span>
                  <span aria-hidden className="text-[18px] leading-none text-faint">
                    ›
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mx-1 py-6 text-[14px] text-muted">Nothing in Settings called “{query.trim()}”. Try a word like theme, sync or export.</p>
          )
        ) : (
        <>
        {/* Two to a row, four where there's room: Look the size of four, Nib Plus of two. */}
        <div className="@container">
          <div className="grid grid-cols-2 gap-2.5 @2xl:auto-rows-fr @2xl:grid-cols-4">
            {tiles.map((tile) => (
              <button
                key={tile.view}
                data-view={tile.view}
                aria-label={`${tile.name}, ${tile.state}`}
                onClick={(event) => {
                  opening.current = event.currentTarget.getBoundingClientRect()
                  go(tile.view)
                }}
                className={`nib-tap flex min-h-[124px] cursor-pointer flex-col items-start gap-1 rounded-2xl border border-line p-4 text-left wrap-anywhere transition-colors hover:bg-item-hover ${tile.wide ? 'col-span-2' : tile.wideInFour ? '@2xl:col-span-2' : ''} ${tile.place === 'look' ? '@2xl:row-span-2' : ''} ${tile.place === 'plus' ? 'bg-plus-wash' : 'bg-paper'}`}
              >
                <span className="flex items-center gap-2 text-[13.5px] font-semibold text-muted">
                  {tile.place === 'plus' ? (
                    <img src={badge} alt="" className="size-[18px]" />
                  ) : (
                    <span className="text-accent">
                      <PlaceIcon place={tile.place} className="size-[18px]" />
                    </span>
                  )}
                  {tile.name}
                </span>
                <span className="mt-1 text-[17px] leading-tight font-semibold tracking-[-0.01em] text-ink">{tile.state}</span>
                {tile.place === 'look' ? (
                  <>
                    <span className="mt-3 block w-full">
                      <PagePreview compact />
                    </span>
                    <span className="mt-auto pt-2 text-[12.5px] leading-[1.45] text-muted">{tile.note}</span>
                  </>
                ) : tile.place === 'goals' && features.dailyGoal && goal > 0 ? (
                  <span className="mt-auto flex w-full items-end justify-between gap-2 pt-2">
                    <span className="text-[12.5px] leading-[1.45] text-muted">{written.toLocaleString()} written today</span>
                    <Ring part={written / goal} />
                  </span>
                ) : (
                  <span className="mt-auto pt-2 text-[12.5px] leading-[1.45] text-muted">{tile.note}</span>
                )}
              </button>
            ))}
          </div>
        </div>
        {/* The export promise never changes, and Settings.test.tsx treats it as a contract. */}
        <p className="mx-1 mt-5 max-w-[62ch] text-[12.5px] leading-[1.55] text-muted">
          Your writing never leaves this device unless you share a draft, turn
          on sync, post it to a writing group, send it to your blog or back it
          up to a folder elsewhere, and Markdown export is free forever.
        </p>
        </>
        )}
      </div>
    ),

    look: (
      // Two panes. The page stays where it is, with the place's name over it and the tabs, so each choice shows on
      // it as it's made; the tray of choices is what scrolls (the owner's word on build 76, 16 December: the whole
      // place used to scroll, the page moving up to where it stuck). On a wider screen (an iPad, a Mac, a phone on
      // its side) the page stands beside the tray; on an upright phone, over it. A screen without the height for
      // both, as a phone on its side, scrolls the whole place as before.
      <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-start md:gap-x-6 tall:min-h-0 tall:flex-1 tall:max-md:flex tall:max-md:flex-col tall:md:grid-rows-[auto_auto_minmax(0,1fr)]">
        {!plus && <p className="-mt-2 mb-3 ml-1 text-[12.5px] leading-[1.5] text-muted md:col-span-2 md:row-start-1">The ones with a lock are Nib Plus. {press()} one to try it on.</p>}
          {/* A style and a wallpaper are seen on the library, the rest on the page. */}
          <LookStage
            library={lookTab === 'style' || lookTab === 'wallpaper'}
            set={[wearing, look.style, look.wallpaper, look.accent, look.highlight, look.notesFont, look.pagesFont, look.size, look.width, look.spacing, look.paragraphs, look.align, look.wordCount].join()}
            className="shrink-0 md:sticky md:top-1 md:col-start-1 md:row-span-2 md:row-start-2 md:self-start"
          />
          {/* A tab's corner follows the row's, which a style may round more (Soft, Glass): at 7 px whatever the style, the
              first and last stood out past the row's curve (the owner's screenshots of build 77). */}
          <div
            role="tablist"
            aria-label="Look"
            className="mt-3 flex shrink-0 gap-px overflow-x-auto rounded-lg border border-line bg-paper p-px [scrollbar-width:none] md:sticky md:top-0 md:z-10 md:col-start-2 md:row-start-2 md:mt-0"
            onKeyDown={(event) => {
              const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
              if (!step) return
              event.preventDefault()
              const next = LOOK_TABS[(LOOK_TABS.indexOf(lookTab) + step + LOOK_TABS.length) % LOOK_TABS.length]
              setLookTab(next)
              event.currentTarget.querySelector<HTMLElement>(`#look-tab-${next}`)?.focus()
            }}
          >
            {LOOK_TABS.map((tab) => (
              <button
                key={tab}
                role="tab"
                id={`look-tab-${tab}`}
                aria-selected={tab === lookTab}
                aria-controls={`look-panel-${tab}`}
                tabIndex={tab === lookTab ? 0 : -1}
                onClick={() => setLookTab(tab)}
                className={`nib-tap flex-auto cursor-pointer rounded-[max(7px,calc(var(--radius-lg)-1px))] px-1.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11 ${
                  tab === lookTab ? 'bg-item-active text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {LOOK_TAB_NAMES[tab]}
              </button>
            ))}
          </div>

        {/* The tray: the one pane that scrolls, out to the sheet's edges so its rows swipe along from edge to edge.
            Never so short as to be no use: where the rest leaves it less (the largest text), the place scrolls too. */}
        <div ref={tray} data-look-tray className="md:col-start-2 md:row-start-3 tall:-mx-5 tall:min-h-44 tall:flex-1 tall:self-stretch tall:overflow-y-auto tall:px-5">
        {/* As tall as the tallest is likely to need on a phone, so the page doesn't jump as a shorter part takes a longer one's place. */}
        <div className="mt-3 min-h-80" onClick={picked}>
        <div role="tabpanel" id="look-panel-theme" aria-labelledby="look-tab-theme" hidden={lookTab !== 'theme'}>
          <h3 className={TITLE}>Appearance</h3>
          {/* Neutral by design: the accent is reserved for caret, tab and links. */}
          <div className="relative flex gap-px rounded-lg border border-line p-px">
            {/* The selected background travels between the three, rather than
                switching off one and on another. Its width matches a segment:
                the row is 1px padded and 1px gapped, so three segments share
                what is left. */}
            <span
              aria-hidden
              data-k={THEMES.indexOf(wearing as Mode)}
              // With a named theme chosen, none of the three is.
              className={`nib-segknob absolute top-px bottom-px left-px rounded-[max(7px,calc(var(--radius-lg)-1px))] bg-item-active ${THEMES.includes(wearing as Mode) ? '' : 'opacity-0'}`}
              style={{ width: 'calc((100% - 4px) / 3)' }}
            />
            {THEMES.map((option) => (
              <button
                key={option}
                aria-pressed={option === wearing}
                onClick={() => onThemeChange(option)}
                className={`relative flex-1 cursor-pointer rounded-[7px] py-2 text-[13.5px] transition-colors pointer-coarse:min-h-11 ${
                  option === wearing ? 'font-semibold text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {THEME_LABEL[option]}
              </button>
            ))}
          </div>

          {/* The named themes, each a swatch in its own colours: its paper, its
              ink, and its accent. Fourteen are Nib Plus, and tried on
              without it (lib/trying). Every row as tall as the tallest; on a phone, two rows to swipe along. */}
          <h3 className={`${TITLE} mt-5`}>Theme</h3>
          <div role="radiogroup" aria-label="Themes" className={`grid auto-rows-fr grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))] gap-2 ${SWIPE} phone:auto-cols-[min(100%,6.75rem)] phone:grid-rows-2`}>
            {NAMED.filter((option) => option.id !== WINTER || winter).map((option) => {
              const locked = option.plus && !plus
              return (
                <button
                  key={option.id}
                  role="radio"
                  aria-checked={option.id === wearing}
                  onClick={() => (locked ? tryTheme(option.id, option.label) : onThemeChange(option.id))}
                  data-theme={option.id}
                  className={`nib-tap flex cursor-pointer flex-col justify-between gap-2 rounded-xl border bg-paper p-2.5 text-left ${option.id === wearing ? 'border-accent' : 'border-line'}`}
                >
                  <span aria-hidden className="flex w-full items-center justify-between">
                    {/* Drawn, not written: the tile's words are its theme's name alone. */}
                    <span className="text-[19px] leading-none font-semibold tracking-[-0.02em] text-ink before:content-['Aa']" />
                    <span className="size-2.5 shrink-0 rounded-full bg-accent" />
                  </span>
                  <span className="flex w-full items-center gap-1.5">
                    <span className="flex-1 text-[12.5px] leading-tight text-ink">{option.label}</span>
                    {/* A small lock, not a word: "Plus" beside the name cut the name short. */}
                    {locked && <Lock />}
                  </span>
                </button>
              )
            })}
            <button
              role="radio"
              aria-checked={wearing === 'custom'}
              onClick={() => (plus ? onThemeChange('custom') : toPlus(OWN_THEME_PLUS))}
              style={{ background: own.paper, color: own.ink }}
              className={`nib-tap flex cursor-pointer flex-col justify-between gap-2 rounded-xl border p-2.5 text-left ${wearing === 'custom' ? 'border-accent' : 'border-line'}`}
            >
              <span aria-hidden className="flex w-full items-center justify-between">
                <span className="text-[19px] leading-none font-semibold tracking-[-0.02em] before:content-['Aa']" />
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: own.accent }} />
              </span>
              <span className="flex w-full items-center gap-1.5">
                <span className="flex-1 text-[12.5px] leading-tight">Your own</span>
                {!plus && <Lock dim />}
              </span>
            </button>
          </div>
        </div>

        <div role="tabpanel" id="look-panel-style" aria-labelledby="look-tab-style" hidden={lookTab !== 'style'}>
          <StyleTiles plus={plus} market={market} buying={features.stamps} onPlus={toPlus} />
        </div>
        <div role="tabpanel" id="look-panel-wallpaper" aria-labelledby="look-tab-wallpaper" hidden={lookTab !== 'wallpaper'}>
          <WallpaperTiles plus={plus} />
        </div>
        <div role="tabpanel" id="look-panel-colour" aria-labelledby="look-tab-colour" hidden={lookTab !== 'colour'} className="-mt-5">
          <Customize part="colour" plus={plus} theme={theme} onThemeChange={onThemeChange} folders={folders} onOpenBilling={toPlus} />
        </div>
        <div role="tabpanel" id="look-panel-text" aria-labelledby="look-tab-text" hidden={lookTab !== 'text'} className="-mt-3">
          <Customize part="text" plus={plus} theme={theme} onThemeChange={onThemeChange} folders={folders} onOpenBilling={toPlus} />
        </div>
        </div>
        {/* Whatever the tray shows: the whole look kept, the app icon, and all of it put back. */}
        <div className="tall:pb-8">
          <Customize part="kept" plus={plus} theme={theme} onThemeChange={onThemeChange} folders={folders} onOpenBilling={toPlus} />
        </div>
        {/* What's tried on of Nib Plus, the way back and the way to keep it: in view at the foot, whatever the tray shows. */}
        <div className="pointer-events-none sticky bottom-0 z-10 flex justify-center pt-3 pb-1 has-[>.sr-only]:p-0">
          <TryingLine waits onKeep={toPlus} />
        </div>
        </div>
      </div>
    ),

    features: (
      <>
        <div className="mb-5">
          <WriterTypes />
        </div>
        {SWITCH_GROUPS.map((group) => (
          // Each switch's part of Nib Plus after its name, in the app and only without it (lib/featureList PLUS_MARKS).
          <Group key={group.title} title={group.title}>
            {group.switches.map((one) => (
              <SwitchRow
                key={one}
                label={SWITCH_NAMES[one]}
                mark={nativeApp && !plus ? PLUS_MARKS[one] : undefined}
                // Off, what Nib has kept for them quietly meanwhile (lib/keptOff).
                sub={one === 'stamps' && !features.stamps && somethingKept(keptOff) ? `Waiting for you: ${keptSaid(keptOff)}. Turn on Stamps to see them.` : SWITCH_LINES[one]}
                on={one === 'inkwell' ? buddy : features[one]}
                onChange={(on) => (one === 'inkwell' ? setBuddy(on) : setFeature(one, on))}
              />
            ))}
          </Group>
        ))}
        {/* The ribbon and the letters, each kept on its own as Inkwell is: no kind of writer starts with them or
            without. Here with every other switch (the owner's word on build 76, 16 December): the ribbon's was in
            Writing and the letters' in Help & about. */}
        <Group title={FROM_NIB} foot={nativeApp && !plus ? `${ON_THIS_DEVICE} ${MARKS_SAID}` : ON_THIS_DEVICE}>
          <RibbonRow />
          <LettersRow />
        </Group>
      </>
    ),

    writing: (
      <>
        <Customize part="writing" plus={plus} theme={theme} onThemeChange={onThemeChange} folders={folders} onOpenBilling={toPlus} />
        {/* On the Mac: macOS keeps the list, so it's asked each time. */}
        {macApp && <LoginRow />}
        <SpellingRow />
        {/* Only in the app, whose voices they are (lib/voices). Read aloud is Nib Plus, and its voice with it. */}
        {nativeApp && (
          <Group title="Read aloud">
            <LinkRow label="Voice" sub="The voice Nib reads in, and makes audio in" value={voiceName ?? 'Automatic'} locked={!plus} onClick={() => (plus ? go('voices') : toPlus(VOICE_CHOICE_PLUS))} />
          </Group>
        )}
        {/* Only in the app. Which documents are checked is chosen in the
            palette; which rules run is chosen here. Without Plus it counts. */}
        {nativeApp && features.styleCheck && (
          <Group title="Style check" foot={`Checked on this device. To turn it on, open a note or page and choose Writing tools… → Check style in its ••• menu.${plus ? '' : ' It counts what it finds; Nib Plus underlines each one.'}`}>
            {RULES.map((rule) => (
              <label key={rule.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 text-[14.5px]">
                <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={rulesOn().has(rule.id)} onChange={(event) => setRule(rule.id, event.target.checked)} />
                {rule.label}
              </label>
            ))}
          </Group>
        )}
      </>
    ),

    backup: (
      <>
        {/* Where the library is, said plainly, and the way to Nib Plus's backup (lib/onlyHere). */}
        {onlyHere && (
          <section className="mt-4 rounded-xl border border-line bg-paper px-4 py-3">
            <p className="text-[14px] leading-[1.5]">{onlyHereLine()}</p>
            <button onClick={() => toPlus(onlyHerePlus())} className="nib-tap mt-2.5 w-full cursor-pointer rounded-md border border-line py-2 text-[14px] hover:bg-item-hover">
              {BACK_UP_WITH_PLUS}
            </button>
          </section>
        )}
        <Group title="Sync">
          <LinkRow
            label="Sync"
            sub="Keeps your library the same on your other devices"
            value={sync.code ? describeSync(sync.status) : 'Off'}
            onClick={() => {
              setJoinFirst(false)
              go('sync')
            }}
          />
        </Group>
        <Group
          title="Backups"
          foot="A backup keeps ids, pins, trash, and history, and each picture as its note has it. Full-quality originals and attached files, kept with Nib Plus, aren’t in it: they stay on this device, and are in the device’s own backups."
        >
          {/* Nib Plus, and only in the app, which writes there (lib/backupFolder). */}
          {nativeApp && <LinkRow label="Backup to a folder" sub="A copy of everything, kept up to date in a folder you choose" locked={!plus} value={plus ? undefined : ''} onClick={() => (plus ? go('backupFolder') : toPlus(BACKUP_FOLDER_PLUS))} />}
          <ActionRow label="Download a full backup" disabled={working !== null} status={status('backup')} onClick={() => work('backup', onBackup)} />
          <FileRow
            label="Restore from a backup…"
            accept=".json,application/json"
            disabled={working !== null}
            status={status('restore')}
            onFiles={([file]) => {
              // With sync on, the next sync merges it with the server's copy, the newer kept (db/items `replaceAll`): nothing seemed to change (the audit of 2026-12-12, U3).
              const question = syncOn
                ? 'Sync is on, so the backup is merged with your library rather than put in its place: wherever a note or page is newer on Nib’s server, that stays and the backup’s goes into its History, and what you’ve written since the backup comes back. To have only the backup on this device, cancel and turn off sync first. Restore and merge?'
                : 'This replaces every note, page, and version stored on this device. This cannot be undone.'
              if (!confirm(question)) return
              work('restore', () => Promise.resolve(onRestore(file)).then((restored) => restored && setOpen(false)))
            }}
          />
        </Group>
        <FilesLine
          sync={sync}
          onAttachments={
            onAttachments &&
            (() => {
              setOpen(false)
              onAttachments()
            })
          }
        />
      </>
    ),

    data: (
      <>
        <Group title="Export">
          <ActionRow label="Export everything as Markdown" disabled={working !== null} status={status('exportAll')} onClick={() => work('exportAll', onExport)} />
          <ActionRow label="Export this one as Markdown" disabled={!canExportCurrent || working !== null} status={status('exportCurrent')} onClick={() => work('exportCurrent', onExportCurrent)} />
          {/* Nib Plus, and only in the app, where Plus is sold. Without it
              the formats are still shown, and lead to Billing. */}
          {nativeApp && (
            <div className={`px-4 py-3 text-[14.5px] ${canExportCurrent ? '' : 'text-faint'}`}>
              <div className="flex items-center justify-between gap-2">
                <span>Export this one as</span>
                {!plus && <span className="text-[12.5px] text-muted">Plus</span>}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {RICH_FORMATS.map((format) => (
                  <button
                    key={format}
                    onClick={() => (plus ? work('exportAs', () => onExportCurrentAs(format)) : toPlus(RICH_EXPORT_PLUS))}
                    disabled={!canExportCurrent || working !== null}
                    className="nib-tap cursor-pointer rounded-lg border border-line px-3 py-1.5 text-[13.5px] hover:bg-item-hover disabled:cursor-default disabled:hover:bg-transparent pointer-coarse:min-h-11"
                  >
                    {FORMAT_NAMES[format]}
                  </button>
                ))}
              </div>
              <Status text={status('exportAs')} />
            </div>
          )}
        </Group>
        <Group title="Import" foot="Each Markdown file becomes one document, and each Word document one page, its comments notes to self. A Nib export is unpacked back into the notes and pages it came from.">
          <FileRow
            label="Import notes…"
            sub="Markdown, a Word document, a Fountain or Final Draft screenplay, or an export from Simplenote, Bear, Evernote, Notesnook, Obsidian, Apple Notes, Google Keep, Joplin, UpNote, Zoho Notebook, FuseBase or ColorNote"
            accept={IMPORT_ACCEPT}
            multiple
            disabled={working !== null}
            status={status('import')}
            onFiles={(files) => work('import', () => onImport(files))}
          />
        </Group>
        {/* Nib Plus, and only in the app, which sends to it (lib/blog). */}
        {nativeApp && (blogShown || onGroups) && (
          <Group title="Publish">
            {blogShown && <LinkRow
              label="Your blog"
              sub="WordPress, Ghost or Micro.blog"
              locked={!plus}
              value={plus ? undefined : ''}
              // Without Plus, still the way to disconnect a blog connected with it; with none connected, to Nib Plus.
              onClick={() => (plus ? go('blog') : void blogPlugin.blog().then(({ site }) => (site ? go('blog') : toPlus(BLOG_PLUS)), () => toPlus(BLOG_PLUS)))}
            />}
            {/* Beside the blog, the other way writing goes to readers: they were reached only from Commands, which an iPhone's library doesn't have (the audit of 2026-11-29). */}
            {onGroups && (
              <LinkRow
                label="Writing groups"
                sub="Share pieces with a few writers you know"
                onClick={() => {
                  setOpen(false)
                  onGroups()
                }}
              />
            )}
          </Group>
        )}
      </>
    ),

    privacy: (
      <>
        {/* Free, and only in the app: the lock is native. */}
        <LockRows />
        <CountsRow />
        {voiceNotes && (
          <Group title="Voice notes" foot={ON_DEVICE}>
            <div className="px-4 py-2.5 text-[14.5px] leading-[1.35]">
              Before you record
              <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-muted">{CONSENT}</span>
            </div>
          </Group>
        )}
      </>
    ),

    help: (
      <>
        <Group>
          {onFeedback && <LinkRow label="Send feedback" onClick={onFeedback} />}
          {onReportBug && <LinkRow label="Report a bug" onClick={onReportBug} />}
          {onShareNib && <LinkRow label="Share Nib with a friend" onClick={onShareNib} />}
          {onRateNib && <LinkRow label="Rate Nib on the App Store" onClick={onRateNib} />}
        </Group>
        <Group>
          <LinkRow label="Acknowledgements" onClick={() => go('acknowledgements')} />
          <div className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-[14.5px]">
            <span className="flex-1">Version</span>
            <span className="text-[13.5px] text-muted">Nib {__APP_VERSION__}</span>
          </div>
          {/* The name goes under "Copyright" where the text is too large for both, whole if the row is wide enough for it. */}
          <div className="flex min-h-12 flex-wrap items-center gap-x-3 px-4 py-2.5 text-[14.5px]">
            <span className="flex-1 whitespace-nowrap">Copyright</span>
            <span className="text-[13.5px] text-muted">© 2027 Andrew Neitsch</span>
          </div>
        </Group>
      </>
    ),

    acknowledgements: <Acknowledgements />,

    billing: (
      <Billing
        entitlement={subscription}
        pointsUntil={pointsPlus}
        reason={plusReason ?? undefined}
        onEntitlement={(next) => {
          // Plus turned on: Settings makes way for its welcome, whose
          // badge lands in the library or on the gear (PlusWelcome).
          if (next.active && !subscription.active) setOpen(false)
          onPlusChange(next)
        }}
        onBack={back}
        onOpenSync={() => go('sync')}
      />
    ),
    sync: <SyncPanel sync={sync} subscribed={subscription.active} startJoining={joinFirst} startChanging={changeFirst} onBack={back} onOpenBilling={() => toPlus(SYNC_PLUS)} countHere={() => db.items.count()} />,
    blog: <BlogPanel plus={plus} onBack={back} />,
    backupFolder: <BackupFolderPanel folders={folders} onBack={back} />,
    voices: <VoicesPanel />,
    goals: (
      <>
        <Goals goal={goal} onGoalChange={onGoalChange} daily={daily} stamps={features.stamps} counted={features.dailyGoal} plus={plus} onOpenBilling={() => toPlus(CALENDAR_PLUS)} onBack={back} />
        {features.stamps && <DailyCardsRow />}
      </>
    ),
  }

  if (!open) return null
  return (
    <Screen page={view} still={view === 'look'} onClose={() => setOpen(false)} onBack={view !== 'home' && place ? back : undefined} backTo={PARENT[view] ? PLACES[PARENT[view]!]?.name : undefined}>
      {view === 'home' ? (
        pages.home
      ) : place ? (
        // Look is as tall as the sheet and no taller: its tray scrolls inside it (see pages.look).
        <div key={view} ref={page} className={`px-5 pt-3 pb-8 ${view === 'look' ? 'tall:flex tall:min-h-0 tall:flex-1 tall:flex-col tall:pb-0' : ''}`}>
          {/* Nib Plus says its own name, in its tile of Plus's colours: the heading is there to be read out and focused. */}
          <h2 ref={heading} tabIndex={-1} className={view === 'billing' ? 'sr-only' : 'flex items-center gap-2.5 text-[24px] leading-tight font-semibold tracking-[-0.02em] wrap-anywhere outline-none'}>
            {place.name}
          </h2>
          {view !== 'billing' && <PlaceIntro>{place.intro}</PlaceIntro>}
          <div className={`mt-4 ${PANELS.has(view) ? 'max-w-[620px]' : ''} ${view === 'look' ? 'tall:flex tall:min-h-0 tall:flex-1 tall:flex-col' : ''}`}>{pages[view]}</div>
        </div>
      ) : null}
    </Screen>
  )
}

/**
 * The setting a search result names, in its page: the element whose own words
 * (or switch's name) are `text`, the deepest such. Brought into view, marked a
 * moment, and focused where it can be, or its row. Says whether it was found.
 */
function reveal(root: HTMLElement, text: string): boolean {
  const want = text.toLowerCase()
  let best: HTMLElement | null = null
  for (const element of root.querySelectorAll<HTMLElement>('h3, button, label, span, p, div, [role]')) {
    // Not a picture's name: a Plus theme's lock is called Nib Plus, and so is a theme.
    if (element.matches('[role="img"]')) continue
    // Its name, all its words, or only its own (a label round its list of choices).
    const own = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join('')
    const names = [element.getAttribute('aria-label'), element.textContent, own].map((words) => words?.trim().toLowerCase())
    if (names.includes(want) && (!best || best.contains(element))) best = element
  }
  if (!best) return false
  // In Look's tray, under a tab that isn't the one open: that tab first, then again once its part is drawn.
  const tab = best.closest<HTMLElement>('[role="tabpanel"][hidden]')?.getAttribute('aria-labelledby')
  if (tab) {
    root.querySelector<HTMLElement>(`#${tab}`)?.click()
    window.setTimeout(() => reveal(root, text), 0)
    return true
  }
  // A part of the tray itself, as Wallpaper: its tab is what's called that.
  if (best.matches('[role="tab"]')) best.click()
  const row = best.closest<HTMLElement>('button, label, [role="radio"], [role="switch"], [data-row], section, .px-4') ?? best
  row.scrollIntoView?.({ block: 'center' })
  const focusable = best.closest<HTMLElement>('button, [role="radio"], [role="switch"], input, select') ?? row.querySelector<HTMLElement>('input, select, button, [role="switch"]')
  if (focusable && !focusable.matches(':disabled')) focusable.focus({ preventScroll: true })
  else {
    // Nothing to press in it, as Version, or nothing that can be pressed now, as an export with nothing open: the row
    // itself, so the focus isn't lost with the result pressed. A disabled button takes none, so where the row is one, what holds it.
    const holder = row.matches(':disabled') ? (row.parentElement?.closest<HTMLElement>('section, .px-4') ?? root) : row
    if (!holder.hasAttribute('tabindex')) holder.tabIndex = -1
    holder.focus({ preventScroll: true })
  }
  const scale = motion()
  if (scale && typeof row.animate === 'function') row.animate(markFrames(row), { duration: 1600 * scale, easing: 'ease-out' })
  return true
}

function Lock({ dim }: { dim?: boolean }) {
  return (
    <svg role="img" aria-label="Nib Plus" width="9" height="11" viewBox="0 0 9 11" fill="none" className={`shrink-0 ${dim ? 'opacity-60' : 'text-muted'}`}>
      <path d="M2 4.6V3a2.5 2.5 0 0 1 5 0v1.6" stroke="currentColor" strokeWidth="1" />
      <rect x=".5" y="4.6" width="8" height="5.9" rx="1.5" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

/** The lock as the device has it, read as the home shows (for Privacy's tile). */
function useLockStatus(asked: boolean) {
  const [status, setStatus] = useState<LockStatus | null>(null)
  useEffect(() => {
    if (!asked) return
    let live = true
    lock
      .status()
      .then((next) => live && setStatus(next))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [asked])
  return status
}

/**
 * The room full-quality pictures and attachments take: on this device
 * (lib/files), and, with sync on and the server in reach, of what they may
 * take there. Asked when Sync & backup is opened, and nothing said where
 * there are none. With it, the way to the list of what's attached.
 */
function FilesLine({ sync, onAttachments }: { sync: Sync; onAttachments?: () => void }) {
  const [here, setHere] = useState(0)
  const [there, setThere] = useState<{ bytes: number; limit: number } | null>(null)
  const { filesRoom } = sync
  useEffect(() => {
    let live = true
    void listFiles()
      .then((files) => live && setHere(files.reduce((sum, file) => sum + file.size, 0)))
      // Not counted: nothing is said of it.
      .catch(() => {})
    void filesRoom().then((room) => live && setThere(room))
    return () => {
      live = false
    }
  }, [filesRoom])
  if (!here && !there?.bytes) return null
  return (
    <p className="mx-1 mt-4 text-[12.5px] leading-[1.55] text-muted">
      Full-quality pictures and attachments take {here ? sizeText(here) : 'no room'} on this device{there ? `, and ${sizeText(there.bytes)} of the ${sizeText(there.limit)} they may on Nib’s server` : ''}.
      {onAttachments && (
        <>
          {' '}
          <button type="button" onClick={onAttachments} className="cursor-pointer text-accent underline">
            See attachments
          </button>
        </>
      )}
    </p>
  )
}

/** The device's own spelling, grammar and autocorrect in the writing (lib/spelling), on or off, on this device. */
function SpellingRow() {
  const on = useSpelling()
  return (
    <Group
      title="Spelling and grammar"
      foot={touchApp ? 'On iOS 27 the grammar check shimmers a slip it finds, and the shimmer can come away from its line as your writing scrolls. Off stops it, and the spelling underlines and autocorrect with it.' : undefined}
    >
      <SwitchRow label="Spelling, grammar and autocorrect" sub="Your device’s own underlines and corrections as you type. On this device." on={on} onChange={setSpelling} />
    </Group>
  )
}

/** The ribbon on new notes (lib/ribbon), on or off, on this device: off till it's turned on. */
function RibbonRow() {
  const on = useRibbonOn()
  return <SwitchRow label={RIBBON_SWITCH} sub={RIBBON_SWITCH_LINE} on={on} onChange={setRibbonOn} />
}

/** Nib's letter after an update, waiting in the mailbox beside the gear (lib/letters), on or off, on this device. */
function LettersRow() {
  const { on } = useLetters()
  return <SwitchRow label={LETTERS_SWITCH} sub={LETTERS_LINE} on={on} onChange={setLetters} />
}

/**
 * Today's coins and pack coming up by themselves (lib/dailyCards), on or off, on this device: in Goals, beside the
 * daily reminder that rings while the pack waits, as the coins and the pack are the app's too (the audit of 12 December).
 */
function DailyCardsRow() {
  const on = useDailyCards()
  return (
    <Group>
      <SwitchRow label="Today’s coins and pack as Nib opens" sub="Off, they wait beside the way back to the library till you open them, and a day you don’t collect still starts the week over. On this device." on={on} onChange={setDailyCards} />
    </Group>
  )
}

function CountsRow() {
  const [on, setOn] = useState(() => countsAnswer() === 'yes')
  return (
    <Group title="What Nib sends">
      <SwitchRow
        label="Usage counts"
        sub="Daily totals of which features get used. Never your writing, and nothing that says who you are or which device it came from."
        on={on}
        onChange={(next) => {
          setCountsAnswer(next)
          setOn(next)
        }}
      />
    </Group>
  )
}

/**
 * "Lock Nib". Read each time the place opens rather than once: the passcode
 * can be removed in iOS Settings while Nib sits in the background. Under it
 * on an iPhone or iPad, Privacy mode: Nib covered in the app switcher, with
 * the lock or without, and while the screen is recorded, mirrored or shared.
 */
function LockRows() {
  const [status, setStatus] = useState<LockStatus | null>(null)

  useEffect(() => {
    let live = true
    lock
      .status()
      .then((next) => live && setStatus(next))
      .catch((error: unknown) => console.warn('Nib: could not read the lock setting', error))
    return () => {
      live = false
    }
  }, [])

  if (!status) return null
  const change = (enabled: boolean, after = status.after) =>
    lock
      .set({ enabled, after })
      .then(setStatus)
      // Cancelled at the Face ID or passcode sheet: the setting stays as it was.
      .catch(() => {})

  const offersPrivacy = status.device !== 'Mac' && status.privacy !== undefined
  return (
    <Group title="On this device">
      <SwitchRow
        label="Lock Nib"
        sub={status.available ? describeUnlock(status) : unavailableReason(status)}
        on={status.enabled}
        disabled={!status.available}
        onChange={(enabled) => void change(enabled)}
      >
        {status.enabled && (
          <label className="mt-2 flex items-center justify-between gap-2 text-[13.5px] text-muted">
            <span>Locks</span>
            <select
              value={status.after}
              onChange={(event) => void change(true, Number(event.target.value))}
              aria-label="When Nib locks"
              className="cursor-pointer bg-transparent text-right text-[13.5px] text-ink outline-none pointer-coarse:text-[16px]"
            >
              {LOCK_AFTER.map(([seconds, label]) => (
                <option key={seconds} value={seconds}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </SwitchRow>
      {offersPrivacy && (
        <SwitchRow
          label="Privacy mode"
          sub="Covers Nib in the app switcher, and while the screen is being recorded or shared. iOS doesn’t let an app stop a screenshot."
          on={!!status.privacy}
          onChange={(on) =>
            void lock
              .privacy({ on })
              .then(setStatus)
              .catch((error: unknown) => console.warn('Nib: could not change privacy mode', error))
          }
        />
      )}
    </Group>
  )
}

/**
 * "Open Nib at login", on the Mac. macOS keeps its own list of what opens at
 * login and the writer can change it there, so it's read each time the place
 * opens, and what macOS answers to a change is what's shown.
 */
function LoginRow() {
  const [item, setItem] = useState<LoginItem | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    nibWindow
      .login()
      .then((next) => live && setItem(next))
      .catch((error: unknown) => console.warn('Nib: could not read the login item', error))
    return () => {
      live = false
    }
  }, [])

  if (!item?.available) return null
  const wanted = item.on || item.approval
  return (
    <Group title="On this Mac">
      <SwitchRow
        label="Open Nib at login"
        sub={
          failed
            ? 'macOS didn’t take the change. Try it under Login Items in System Settings.'
            : item.approval
              ? 'Turned off in System Settings. Allow Nib under General → Login Items there.'
              : 'When you log in to this Mac.'
        }
        on={wanted}
        onChange={(on) => {
          setFailed(false)
          nibWindow
            .setLogin({ on })
            .then(setItem)
            .catch(() => setFailed(true))
        }}
      />
    </Group>
  )
}

/** The notices of the open-source software Nib is built with: the file the build writes beside the app (scripts/licences). */
function Acknowledgements() {
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    fetch('/licences.txt')
      .then((response) => (response.ok && response.headers.get('content-type')?.startsWith('text/plain') ? response.text() : Promise.reject(new Error(`${response.status}`))))
      .then((next) => live && setText(next))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [])

  return (
    <pre className="rounded-xl border border-line p-4 font-mono text-[11.5px] leading-[1.55] break-words whitespace-pre-wrap text-muted">
      {failed ? 'This copy of Nib was built without its notices.' : (text ?? 'Loading…')}
    </pre>
  )
}

/**
 * Settings is a screen of its own: a sheet over the window, the whole screen
 * on a phone. Its bar says where it is: Settings at its home, and the way
 * back from a place. Each page starts at its top.
 */
function Screen({ page, still, onClose, onBack, backTo = 'Settings', children }: { page: View; /** The page lays itself out in the sheet's height, a pane of its own scrolling (Look). */ still?: boolean; onClose: () => void; onBack?: () => void; backTo?: string; children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [page])
  return (
    <Sheet
      label="Settings"
      onClose={onClose}
      // A page back where there is one: it closed all of Settings from any depth (the audit of 2026-12-12).
      onEscape={onBack}
      overlay="z-50 flex items-center justify-center bg-black/30 phone:items-stretch"
      focusOnTouch
      className="nib-pop flex h-[min(720px,calc(100dvh-4rem))] max-h-[min(780px,calc(100dvh-4rem))] w-[min(760px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_rgba(10,20,40,0.25)] phone:h-auto phone:max-h-none phone:w-full phone:rounded-none phone:border-0 phone:pt-[env(safe-area-inset-top)] phone:pr-[env(safe-area-inset-right)] phone:pb-[env(safe-area-inset-bottom)] phone:pl-[env(safe-area-inset-left)]"
    >
      <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2">
        {onBack ? (
          <button onClick={onBack} className="nib-tap -ml-1 flex cursor-pointer items-center gap-1 rounded-md px-1 py-1 text-[15px] text-accent pointer-coarse:min-h-11">
            <span aria-hidden className="text-[22px] leading-none">
              ‹
            </span>
            {backTo}
          </button>
        ) : (
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Settings</h2>
        )}
        <button onClick={onClose} className="nib-tap cursor-pointer text-[15px] font-semibold text-accent pointer-coarse:min-h-11">
          Done
        </button>
      </div>
      {/* As tall as the sheet, however short the page: a Nib Plus tile opened out over it reaches the foot. */}
      <div ref={scroller} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${still ? 'tall:flex tall:flex-col' : ''}`}>
        {children}
      </div>
    </Sheet>
  )
}
