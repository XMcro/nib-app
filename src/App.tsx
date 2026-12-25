import { type CSSProperties, type ReactNode, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { GROUPS_SHARE_PLUS, ShareToGroup } from './components/GroupsPanel'
import { freeShareOf, liveGroups, loadFreeShare, readFreeShare, readGroups, useGroupCount } from './groups/store'
import { useGroupComments } from './groups/useGroupComments'
import { joinedSprint, joinSprint, useGroupSprint } from './groups/useGroupSprint'
import type { GroupSprint } from './groups/api'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Editor as TiptapEditor, JSONContent } from '@tiptap/react'
import { CommandPalette, type Command } from './components/CommandPalette'
import { under, type DropAt } from './components/DropList'
import { Dots, NoteMenu } from './components/NoteMenu'
import { WritingStamps } from './components/StampPage'
import { ImportReport } from './components/ImportReport'
import { VaultDialog } from './components/VaultDialog'
import { LinkedFrom } from './components/LinkedFrom'
import { UpgradeDialog } from './components/UpgradeDialog'
import { FilingDialog } from './components/FilingDialog'
import { PlusWelcome } from './components/PlusWelcome'
import { CountsAsk, FeedbackDialog, FeedbackOffer, ShareNibDialog } from './components/TellUs'
import { YearCardOffer } from './components/Goals'
import { BuddyCorner, BuddyOffer, BuddyPanel } from './components/Buddy'
import { InvitationsOffer } from './components/InvitationsOffer'
import { TrackerOff } from './components/TrackerOff'
import { afterMoment } from './components/SmallMoments'
import { HER_SENTENCE, HER_TITLE, keepFinishing, setBuddy, useBuddy } from './lib/buddy'
import { useCheers } from './lib/cheers'
import { Banner } from './components/Banner'
import { Coin } from './components/Coin'
import { Gear } from './components/Gear'
import { Library, type CardMenu } from './components/Library'
import { expiryRow, useDocumentExpiry } from './components/useDocumentExpiry'
import { useFocusSounds } from './components/useFocusSounds'
import { SOUNDS_PLUS } from './lib/focusSounds'
import { reminderRow, useDocumentReminder } from './components/useDocumentReminder'
import { dueOn } from './lib/expiry'
import { localDay } from './lib/time'
import { useExpiring } from './lib/useExpiring'
import { useLibraryPanels } from './components/useLibraryPanels'
import { useRewardSheets } from './components/useRewardSheets'
import { useSideBySide } from './components/useSideBySide'
import { useTabs } from './components/useTabs'
import { useBack } from './components/useBack'
import { PasswordDialog } from './components/PasswordDialog'
import { PictureLinkDialog } from './components/PictureLinkDialog'
import { ATTACH_PROBLEMS, attachFile, keepAttached } from './editor/attach'
import { useWelcome } from './components/useWelcome'
import { WriterTypeSheet } from './components/WriterTypeSheet'
import { Settings } from './components/Settings'
import { FolderMark } from './components/Places'
import { goToBlock } from './editor/arrive'
import { Editor } from './editor/Editor'
import type { GoalControls } from './editor/EditorStatus'
import { type FindSeed, openFind } from './editor/FindBar'
import { seedOf } from './editor/searchSeed'
import { formatById, formatsAt } from './editor/formats'
import { askForNote, notesAndTks } from './editor/NoteToSelf'
import { ReadingBar } from './components/ReadingBar'
import { PlaneIcon } from './components/SubmissionsButton'
import { place as atFoot, RecordingBar, TranscribingBar, useWriting, VoiceConsent, VoiceLeft } from './components/RecordingBar'
import { TryingLine } from './components/TryingLine'
import { VoiceReady, type Keep } from './components/VoiceReady'
import { checking, setChecking, useStyleSettings } from './editor/styleCheck/settings'
import type { Item, Kind, Placed } from './db/db'
import type { Kind as MessageKind } from './lib/reported'
import * as items from './db/items'
import { FORMAT_NAMES, RICH_EXPORT_PLUS, RICH_FORMATS } from './lib/documentExport'
import { setLinkable } from './lib/links'
import { remindersAvailable, useKeptReminders } from './lib/reminders'
import { rateNib } from './lib/review'
import { useDailyGoal } from './lib/goal'
import { useWritingCoins } from './lib/useWritingCoins'
import { SPRINT_LENGTHS, SPRINTS_PLUS, useSprint } from './lib/sprint'
import { useFirsts } from './lib/firsts'
import { rememberOffered } from './lib/feedback'
import { rememberCardOffered } from './lib/yearCard'
import { useStamps } from './lib/useStamps'
import { FEEDBACK_GIFT, SHARE_GIFT } from './lib/market'
import { useEndOpening } from './lib/opening'
import * as vault from './lib/vault'
import { shownTitle } from './lib/vault'
import { liveShare } from './share'
import { store, useEntitled, usePlus, type Entitlement } from './lib/plus'
import { aboutToType, cardCame, leftAlone, quiet, sheetUp } from './lib/quiet'
import { DAYS_ENDED, watchUpsell } from './lib/upsell'
import { BACK_UP_WITH_PLUS, ONLY_HERE_AFTER, onlyHereNotice, onlyHerePlus, onlyHereSaid, sayOnlyHereOnce } from './lib/onlyHere'
import { useLaunchServices } from './lib/useLaunchServices'
import { plusEnds, useWidgets } from './lib/widgets'
import { tellInvitations } from './lib/invitations'
import { featureOfCommand, withFeatures } from './lib/featureCommands'
import { useLaunch } from './lib/launch'
import { askedAboutDevices } from './lib/newDevice'
import { useRibbonOn } from './lib/ribbon'
import { markWriterTypeAsked, putOffWriterType, writerTypeDue } from './lib/writerTypeAsked'
import { offNotice } from './lib/featureList'
import { trackerTold, trackerToTell, useFeatures, type Feature } from './lib/features'
import { useTodos } from './lib/todoStore'
import { dayOf } from './lib/todoViews'
import { Todos } from './components/Todos'
import { isScreenplay, nameOf, SCREENPLAY_PLUS } from './lib/fountain'
import { useLibraryView } from './lib/useLibraryView'
import { keepOriginals } from './lib/originals'
import { isDefaultStart, useStart } from './lib/startAt'
import { useStartAt } from './lib/useStartAt'
import { useOpenDocument } from './lib/useOpenDocument'
import { ALOUD_TASTED, SOUNDS_TASTED, tasted } from './lib/tastes'
import { useReadAloud } from './lib/useReadAloud'
import { useVoiceNote, voiceLimit } from './lib/useVoiceNote'
import { recorder, voiceNoteBody, type Transcript } from './lib/voiceNotes'
import { handOverFile, takeExport } from './lib/exportFile'
import { share } from './lib/download'
import { useShortcuts } from './lib/useShortcuts'
import { useTheme } from './lib/useTheme'
import { useTryingEnds } from './lib/trying'
import { useUnprompted } from './lib/useUnprompted'
import { canSaveTemplate, TEMPLATES_PLUS } from './lib/templates'
import { filing, filingHidden, filingOf, FREE_CATEGORIES, FREE_FOLDERS, lookOf, saidAs, sameName, type Look } from './lib/folders'
import { readFolderSettings, settingOf } from './lib/folderSettings'
import { partsOf } from './lib/manuscript'
import { useSync } from './sync'
import { fileActions } from './fileActions'
import { useSharing } from './share/useSharing'
import { copyText, SEALED_COPY } from './lib/clipboard'
import { toMarkdown } from './lib/markdown'
import { CANT_SAVE_OPEN, COPY_KEPT, LIST_LOOK_PLUS, NOTE_DELETED, NOTE_IN_TRASH, type Notice, useNotice } from './lib/notices'
import { count, setCountsAnswer, useCounted } from './lib/counts'
import { NEW_NOTE_SHORTCUT, LIBRARY_SHORTCUT, macApp, nativeApp, shortcut, touchApp } from './lib/platform'
import { countWords } from './lib/stats'
import { plainText } from './lib/text'
import { BLOG_PLUS } from './lib/blog'
import { AUDIO_PLUS } from './lib/readAloud'
import { readSubmissions, standing, submissionsOf, SUBMISSIONS_PLUS, useSubmissions, type Piece } from './lib/submissions'
import { backupsStopped, dueBackupFailed } from './lib/backupFolder'
import { Stars } from './lib/stars'
import { useSwitchOnWhatArrives } from './lib/madeWith'

/** Why the Plus sheet opened, when a table's CSV was asked for without it. */
const CSV_PLUS = 'Bringing a CSV into a table, and taking a table out to one, are part of Nib Plus.'
// Moved to Plus 2026-11-20, for everyone (Docs/nib-roadmap-plan.md, Phase 10).
const READ_ALOUD_PLUS = 'Hearing your writing read aloud is part of Nib Plus.'
/** A taste of the style check without Nib Plus: this many of its suggestions underlined, the first; the rest counted (the owner's word, 16 December 2026). */
const STYLE_TASTE = 3
/** Seconds a voice note may run without Nib Plus. */
const VOICE_LIMIT = 15 * 60
const VOICE_PLUS = { attach: 'Keeping a voice note’s recording with its note is part of Nib Plus.', lock: 'Locking a note behind the vault’s own passcode is part of Nib Plus.' }
/** The recording's audio as a file: "Voice note 2026-11-27 16.53.m4a". */
const voiceFileName = (startedAt: number) => {
  const at = new Date(startedAt)
  const two = (n: number) => String(n).padStart(2, '0')
  return `Voice note ${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}.${two(at.getMinutes())}.m4a`
}
const NOTES_LIST_PLUS = 'The list of every note to self and TK in a document is part of Nib Plus. Adding them is free.'
const PICTURE_LINK_PLUS = 'Adding a picture from a link is part of Nib Plus.'

/** One empty list while the database answers, so effects keyed on the lists don't run every render. */
const NONE: Item[] = []

export function App() {
  const [libraryOpen, setLibraryOpen] = useState(true)
  // A refused paste or drop. Transient, and shown whether or not the library is
  // up: the writer just tried to do something and nothing happened.
  const [notice, setNotice, noticesSaid] = useNotice()
  // A coin's for coins earned, none for what's only said or gone well, or the warning's own (components/Banner).
  const noticeSign = notice?.coins ? <Coin size={13} /> : notice?.plain || notice?.good ? null : undefined
  const [focusMode, setFocusMode] = useState(false)
  const [subscription, setSubscription, plusKnown] = usePlus()
  // Stamps, free: a pack a day, the first time Nib opens that day, in the app, and coins for coming back.
  const rewards = useStamps(subscription.active)
  const entitled = useEntitled(subscription, plusKnown, rewards.market.plusUntil, setNotice)
  const { theme, look, changeTheme, rereadTheme, themeCommands } = useTheme({ active: entitled.features, known: entitled.known }, rewards.market.styles)
  // Where a draft goes when it's first saved: what the list shows then.
  const filingRef = useRef<ReturnType<typeof filing>>({})
  const session = useOpenDocument({ setNotice, filingRef, onDraft: () => panels.closeHistory(), onId: (id) => tabs.follow(id) })
  const { kind, activeId, doc, saveFailed, conflict, setConflict, sharedLocked, setSharedLocked, sealedOpen, vaultAsk, setVaultAsk, currentId, currentKind, startTyping, typeInDraft, seatDraft } = session
  const { flush, whenSaved, guarded, handleChange, select, resetToDraft, refreshFromSync, changeKind: changeOpenKind, restoreTrashed, leaveTrashed, lockCurrent, unlockCurrent, closeVault, answerVault } = session
  // The folder for what's new (lib/startAt), for a note made of a post to the inbox (sync/inbox): known further down, asked as each is made.
  const postsFolder = useRef<string | undefined>(undefined)
  const sync = useSync(
    subscription,
    (ids, copies) => {
      void refreshFromSync(ids)
      if (copies) keptCopies()
    },
    () => postsFolder.current,
  )
  // A new device's library, all here after its first sync: what it was made with, switched on (lib/madeWith).
  useSwitchOnWhatArrives(sync.status)
  // How the palette was opened decides whether it takes the keyboard: from ⌘K
  // the writer is typing already, from a tap iOS would raise one over it.
  const [palette, setPalette] = useState<'keyboard' | 'touch' | null>(null)

  // The open document's editor, for the formats in the palette and the Mac's Format menu.
  const editorRef = useRef<TiptapEditor | null>(null)
  // The key the editor in editorRef was made under (useOpenDocument currentKey).
  const shownKey = useRef<string | null>(null)
  // Focus mode hides the library without forgetting that it was up, so
  // leaving focus mode puts it back exactly as it was.
  const showLibrary = libraryOpen && !focusMode
  const aloud = useReadAloud(editorRef, doc.key, setNotice, showLibrary)
  // A voice note (lib/voiceNotes): recorded, without Nib Plus for 15 minutes at most, and turned into text on the device.
  const voice = useVoiceNote(setNotice, voiceLimit(entitled, VOICE_LIMIT))
  /** The words on screen copied, for when they can't be saved (CANT_SAVE_OPEN): a locked note's as its own copies go. */
  const copyUnsaved = () => {
    const editor = editorRef.current
    if (!editor) return
    // As Markdown: the editor's own reading-out leaves a footnote's words behind, and a list's and a table's shape. Private
    // by the note open being locked, as the editor's own copy is: `sealedOpen` is only while its words aren't on screen.
    const locked = activeItem !== undefined && vault.isLocked(activeItem)
    void copyText(toMarkdown(editor.getJSON()), undefined, locked ? SEALED_COPY : undefined).then(() => setNotice({ text: 'Copied.', good: true }), () => setNotice('Couldn’t copy. Select the text and copy it yourself.'))
    // And back to the writing: left on the button, what's typed next would go nowhere.
    editor.commands.focus()
  }

  /** The recording compressed and handed to the Save dialog or share sheet; nothing deleted, as a cancelled one looks saved. */
  async function saveVoiceCopy(transcript: Transcript) {
    setNotice({ text: 'Making a copy of the recording…', good: true })
    try {
      const { path } = await recorder.compress({ id: transcript.id, name: voiceFileName(transcript.startedAt) })
      setNotice(null)
      await handOverFile(path, share)
    } catch (error) {
      console.warn('Nib: could not save a copy of the recording', error)
      setNotice('Couldn’t make a copy of the recording. It’s still kept here.')
    }
  }

  /**
   * The voice note made into a note, opened: with its recording attached
   * (Nib Plus) or not, and locked behind the vault if asked (the vault's own
   * passcode asked for if it's shut). Its recording let go of once the note
   * is saved; kept, and the sheet left up, if anything fails first.
   */
  async function makeVoiceNote(transcript: Transcript, { lock, keep }: { lock: boolean; keep: Keep }) {
    const body = voiceNoteBody(transcript)
    try {
      if (keep === 'attach') {
        setNotice({ text: 'Attaching the recording…', good: true })
        const name = voiceFileName(transcript.startedAt)
        const { path } = await recorder.compress({ id: transcript.id, name })
        const attached = await keepAttached(new File([new Uint8Array(await takeExport(path))], name, { type: 'audio/mp4' }), false)
        if (typeof attached === 'string') return setNotice(ATTACH_PROBLEMS[attached])
        setNotice(null)
        // After the lines saying when and how long, before what was said.
        body.content!.splice(2, 0, { type: 'attachment', attrs: attached })
      }
      const made = await items.create('note', body, filingRef.current)
      await voice.settle()
      hideListOverText()
      await select(made)
      if (lock) await lockCurrent()
    } catch (error) {
      console.warn('Nib: could not make the voice note', error)
      setNotice('Couldn’t make the note. The recording is kept, to try again.')
    }
  }

  // Every document in one read, sorted out here (items.sortOut). Each save
  // reads it again, so it's once, not once a list. Those no write has touched
  // stay the objects they were, whatever had them read afresh (items.keepSame).
  const lastListed = useRef<Item[] | undefined>(undefined)
  const listed = useLiveQuery(async () => (lastListed.current = items.keepSame(lastListed.current, await items.listAll())))
  const lists = useMemo(() => (listed ? items.sortOut(listed) : null), [listed])
  const notes = lists?.notes ?? NONE
  const pages = lists?.pages ?? NONE
  const trash = lists?.trash ?? NONE
  const archived = lists?.archived ?? NONE
  const templates = lists?.templates ?? NONE
  // The archive and the templates (lib/templates): apart from the lists, but documents to open, keep in tabs and find all the same.
  const setAside = useMemo(() => [...archived, ...templates], [archived, templates])

  // Backup to a folder (lib/backupFolder): with Plus, in the app, once a day, the first time Nib is open with the library read.
  // One that didn't happen is told of, once, with the way to see why; and that they've stopped, once, when Plus ends
  // with a folder chosen. Both went unsaid (the audit of 2026-11-29).
  const libraryRead = listed !== undefined
  useEffect(() => {
    if (!nativeApp || !libraryRead) return
    if (!entitled.features) {
      if (entitled.known) void backupsStopped().then((stopped) => stopped && setNotice('Nib Plus has ended, so backups to your folder have stopped. What’s in the folder stays.'))
      return
    }
    // Settings at Backup to a folder, over the library, as showInLibrary opens a place.
    const seeWhy = () => {
      setFocusMode(false)
      setLibraryOpen(true)
      setSettingsTo({ view: 'backupFolder', at: Date.now() })
    }
    const due = () => {
      if (document.visibilityState === 'visible') void dueBackupFailed().then((failed) => failed && setNotice({ text: 'Today’s backup to your folder didn’t happen.', action: { label: 'See why', run: seeWhy } }))
    }
    due()
    document.addEventListener('visibilitychange', due)
    return () => document.removeEventListener('visibilitychange', due)
  }, [entitled.features, entitled.known, libraryRead, setNotice])
  // The daily goal and its streak are free, in the app. The calendar is counted for everyone and shown with Plus.
  // Today's words here, for its coins and stamp, and on every device (lib/dayWords), for the goal.
  const [dailyGoal, goalTarget, setGoalTarget, writtenToday, writtenEverywhere] = useDailyGoal(notes, [...pages, ...archived], nativeApp)
  // The kinds of writing picked in Settings → Features: off, a way to start one goes. And stamps: off, none of them comes up, rings or waits.
  const features = useFeatures()
  // The tracker's ways in from a piece sent (keepTrack): none while it's off. Nor in a browser, which has no switch for
  // it (lib/featureList), where 1.20.0's default left it on (the audit of 19 December).
  const tracker = nativeApp && features.submissions
  const tracking = tracker ? keepTrack : undefined
  const groupCount = useGroupCount()
  // Marked Nib Plus's, without it: once the App Store has said, or a subscriber's is marked so as Nib opens (the audit of 19 December).
  const trackerPlus = entitled.known && !entitled.features
  useWritingCoins({ enabled: nativeApp, saying: features.stamps, written: writtenToday, today: rewards.today, market: rewards.market, say: setNotice })
  // A new writer's first steps (lib/firsts), each ticked as the app sees it done.
  // The ··· menu (components/NoteMenu): the open document's, or a card's, which says how it goes from the list.
  const [menuFor, setMenuFor] = useState<{ at: DropAt; card?: CardMenu } | null>(null)
  if (menuFor && Boolean(menuFor.card) !== showLibrary) setMenuFor(null)
  const firsts = useFirsts({ write: writtenToday > 0, page: pages.length > 0, focus: focusMode, commands: palette !== null || (menuFor !== null && !menuFor.card) })
  const sprints = useSprint([...notes, ...pages], flush)
  // Requests from elsewhere for the settings panel (a "Plus" label leads to
  // Billing) and for the status line's forms (from the palette).
  // To-dos (components/Todos), open, at a to-do if one was found by search, grown from the bar's circle if from there.
  const [todosOpen, setTodosOpen] = useState<{ at?: string; from?: { x: number; y: number } } | null>(null)
  const todoList = useTodos()
  // How far the day's to-dos have come, for the ring of To-dos' button in the bar.
  // Worked out only with To-dos on, and again only when the to-dos or the day change (the review of 19 December).
  const theDay = useMemo(() => (features.todos ? dayOf(todoList, rewards.today) : null), [features.todos, todoList, rewards.today])
  // Whether Settings is open, as it tells (components/Settings): what was kept while stamps were off waits for it to close.
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTo, setSettingsTo] = useState<{ view: 'main' | 'billing' | 'sync' | 'blog' | 'backupFolder' | 'features'; at: number; changeCode?: boolean; reason?: string } | null>(null)
  const [statusRequest, setStatusRequest] = useState<GoalControls['request']>(null)
  useStyleSettings()
  const [importReport, setImportReport] = useState<{ imported: Kind[]; skipped: string[] } | null>(null)
  // An import that needs a password waits here for it (lib/importApps, a ColorNote backup): what's asked, and where the answer goes.
  const [passwordAsked, setPasswordAsked] = useState<{ name: string; again: boolean; answer: (password: string | null) => void } | null>(null)
  // Plus offered when something asked for it, with why, or of its own accord
  // once free days of it have ended (lib/upsell); and the welcome once it's
  // on, then whatever was waiting on it.
  // `offered`: come up of its own accord, and called as its own buttons answer it.
  const [upselling, setUpselling] = useState<{ reason?: string; then?: () => void; offered?: () => void } | null>(null)
  // The feedback form, and sharing Nib with a friend.
  const [feedbackOpen, setFeedbackOpen] = useState<MessageKind | null>(null)
  const [sharingNib, setSharingNib] = useState(false)
  // The writing buddy (lib/buddy), in its corner once it's been said yes to, and opened from there.
  const buddy = useBuddy()
  const [buddyOpen, setBuddyOpen] = useState(false)
  // The open document's folder and categories (FilingDialog).
  // Being filed: the open document, or one from its card's ··· menu.
  const [toFile, setToFile] = useState<string | null>(null)
  // A row of Commands asked for from a card, run once its document is the one open (runOn).
  const [asked, setAsked] = useState<{ id: string; row: string } | null>(null)
  // Add a picture from a link (lib/pictureLink), into the document open.
  const [pictureLink, setPictureLink] = useState(false)
  const attachInput = useRef<HTMLInputElement>(null)
  const [welcoming, setWelcoming] = useState<{ then?: () => void } | null>(null)
  vault.useVault()

  // A picture's original is kept with Plus (lib/originals): told here, as the places pictures come in by don't know.
  useEffect(() => keepOriginals(entitled.features), [entitled.features])
  // Where Nib opens and where what's new goes (lib/startAt), with Plus.
  const start = useStart()
  const libraryView = useLibraryView({ notes, pages, archived, templates, kind, open: showLibrary, filingRef, newIn: entitled.features ? start.newIn : null })
  const { query, setQuery, searching, searched, visible, sort, shownSort, changeSort, rereadSort, setViewingTrash, place, setPlace, library } = libraryView
  useEffect(() => {
    postsFolder.current = filing(null, library, entitled.features ? start.newIn : null).folder
  })

  const everything = useMemo(() => [...notes, ...pages], [notes, pages])
  const byId = (id: string | null) => everything.find((item) => item.id === id) ?? setAside.find((item) => item.id === id)
  const activeItem = byId(activeId)
  const filed = byId(toFile)
  const menuItem = menuFor?.card ? byId(menuFor.card.id) : activeItem
  // Gone meanwhile, trashed on another device say, its menu goes with it.
  if (menuFor?.card && !menuItem) setMenuFor(null)
  // The note or page open, to put stamps on from the Stampbook (lib/placed).
  const stampsOnto =
    activeItem && !showLibrary
      ? {
          label: activeItem.kind === 'note' ? 'this note' : 'this page',
          stamps: activeItem.stamps ?? [],
          set: (stamps: Placed[]) => void guarded(() => items.setStamps(activeItem.id, stamps)),
        }
      : null
  const beside = useSideBySide({ session, everything, activeItem, features: entitled.features, focusMode })
  const reminder = useDocumentReminder(activeItem, focusMode, { features: entitled.features, askPlus })
  useKeptReminders(everything, archived, listed !== undefined)
  const expiry = useDocumentExpiry(activeItem, focusMode, entitled.features)
  // Turned off (lib/features), as without Plus: nothing plays, and focus mode has no button for them.
  const sounds = useFocusSounds({
    features: entitled.features && features.focusSounds,
    focusMode,
    // A minute of them without Plus, where it's sold (lib/tastes).
    taste: nativeApp && entitled.known && !entitled.features && features.focusSounds,
    onTasted: () => setNotice({ text: SOUNDS_TASTED, plain: true, action: { label: 'Nib Plus', run: () => askPlus(SOUNDS_PLUS) } }),
    onPlus: () => askPlus(SOUNDS_PLUS),
  })
  // The buddy cheering you on (lib/cheers): the piece open, counted unless it's locked, and the title last written in, for a welcome back.
  const openBody = activeItem && !vault.isLocked(activeItem) ? activeItem.body : null
  const openWords = useMemo(() => (openBody ? countWords(plainText(openBody)) : 0), [openBody])
  const open = useMemo(() => (activeId && openBody ? { id: activeId, words: openWords } : null), [activeId, openBody, openWords])
  useCheers({
    on: buddy,
    ready: listed !== undefined,
    last: () => {
      const latest = [...notes, ...pages].filter((item) => !vault.isLocked(item)).sort((a, b) => b.updatedAt - a.updatedAt)[0]
      const title = latest && nameOf(latest)
      return title && title !== 'Untitled' ? title : undefined
    },
    goal: features.dailyGoal ? dailyGoal : null,
    sprint: sprints.done,
    running: sprints.sprint,
    open,
    here: writtenToday,
    documents: () => everything,
  })
  useExpiring(everything, archived, showLibrary ? null : activeId, guarded, setNotice)
  const sharing = useSharing({
    session,
    setNotice,
    activeItem,
    documents: [...everything, ...setAside, ...trash],
    subscribed: entitled.subscribed,
    jws: subscription.jws,
    askPlus,
    openNotes: () => panels.openReadersNotes(),
    keepTrack: tracking,
    features: entitled.features,
  })
  // The live list excludes trash, so a document trashed in another tab leaves
  // this editor holding an id that only `trash` still knows about. Do not
  // infer "gone" from a missing live-query hit: a draft's first save sets the
  // id before the query refreshes, and that is not a deletion.
  const activeTrashed = activeId !== null && trash.some((item) => item.id === activeId)
  // "Sent it?" over the writing (Docs/scope-1.21.0.md): the tracker on, and a note or page of the writer's own open, not
  // a template, nor one in the trash; not in focus mode, which keeps to the writing.
  const sendable = Boolean(tracking && activeItem && !focusMode && !activeTrashed && activeItem.template !== true)

  // What `[[` offers and what each link on screen calls its note (lib/links).
  useEffect(() => setLinkable([...notes, ...pages, ...archived], trash), [notes, pages, archived, trash])

  /** The line a link just followed is to (lib/links Part), or a to-do's, until its document is on screen: gone to then, once. */
  const arriving = useRef<((editor: TiptapEditor) => void) | null>(null)
  /** The match a book's find opened a chapter at (components/BookFind), till the chapter is on screen: its find bar opened on it then, once. */
  const findingAt = useRef<FindSeed | null>(null)
  /**
   * Whether the document opening now is opened at a place of its own: the line a link is to, or a find's match. It's gone
   * to once the document is on screen (the Editor's onEditor, below), and the document isn't put back where it was left on
   * this device (lib/places). Whatever opens a document at a place says so here, through one of these two.
   */
  const openingAtPlace = () => arriving.current !== null || findingAt.current !== null
  // Back, after following a link: to the document it was followed from, where it was left.
  const back = useBack({ activeId, documents: [...everything, ...setAside], open: openFromLibrary })

  function openAtMatch(id: string, seed: FindSeed) {
    hideListOverText()
    // Its chapter may be the one open, which `select` leaves as it is.
    if (id === activeId && editorRef.current) return openFind(editorRef.current, seed)
    findingAt.current = seed
    void select(id)
  }

  function followLink(id: string, block: string | null = null) {
    if (!everything.some((item) => item.id === id) && !archived.some((item) => item.id === id)) return setNotice(trash.some((item) => item.id === id) ? NOTE_IN_TRASH : NOTE_DELETED)
    // Its document may be the one open, which `select` leaves as it is.
    if (id === activeId) return void (block && editorRef.current && goToBlock(editorRef.current, block))
    if (activeId !== null) back.follow(activeId, id)
    arriving.current = block ? (editor) => goToBlock(editor, block) : null
    void select(id)
  }

  /**
   * A new draft, of `next` if it's said, with the library put away. With the
   * templates shown, a new template, within the free one or with Plus; with
   * a folder shown that has a template of this kind, a new document from it,
   * open to write in (lib/templates).
   */
  /** A new note or page, or with `screenplay` a page written as one (lib/fountain, Nib Plus). */
  /** `typing`: opened to type into, the keyboard up on iPhone and iPad as it comes (editor/Editor). */
  function startNew(next?: Kind, { screenplay = false, typing = false } = {}) {
    if (screenplay && !entitled.features) return askPlus(SCREENPLAY_PLUS)
    if (place && 'templates' in place && !canSaveTemplate(templates.length, unlimited)) return askPlus(TEMPLATES_PLUS)
    const own = screenplay ? null : folderTemplate()
    // A folder's template that's a screenplay starts one only with Plus, as New screenplay does: without, the page is a plain one.
    if (own && own.kind === (next ?? currentKind()) && (entitled.features || !isScreenplay(own))) {
      aboutToType()
      return void writeFromTemplate(own.id, { typing })
    }
    if (next) changeKind(next)
    hideListOverText()
    aboutToType()
    count(currentKind() === 'page' ? 'page_new' : 'note_new')
    flush()
    setViewingTrash(false)
    resetToDraft(screenplay)
    if (typing) typeInDraft()
  }

  // The library's New, the pen on a phone: a new note or page with the keyboard up, as the welcome's Start writing (the
  // owner's word, 14 December), its folder's own template too; so do New screenplay and Commands' New note. Elsewhere a
  // new one still waits to be tapped on iPhone and iPad.
  const newToType = () => startNew(undefined, { typing: true })

  // The library covers the text, so opening a document from it has to put it
  // away, or the writer lands on the list they just left.
  function hideListOverText() {
    setLibraryOpen(false)
  }

  /** The day's prompt (lib/rewards), as the first line of a new note, with the cursor on the line below. */
  function writeFrom(prompt: string) {
    changeKind('note')
    seatDraft({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: prompt }] }, { type: 'paragraph' }] })
    hideListOverText()
    typeInDraft()
  }

  // Before what opens Nib at a note or a new one (useLaunchServices): the tabs kept on this device come back first, and that goes in them.
  const tabs = useTabs({ session, ready: listed !== undefined, everything, archived: setAside, trash, kind, features: entitled.features, focusMode, newDraft: startNew })
  // After the tabs, which bring their document back under the library, and before a link or a reminder, which opens over either.
  useStartAt({
    start,
    ready: listed !== undefined,
    features: entitled.features,
    untouched: () => session.idle() && libraryOpen && kind === 'note' && place === null && query === '',
    has: (id) => everything.some((item) => item.id === id) || setAside.some((item) => item.id === id),
    library,
    changeKind,
    setPlace,
    open: openFromLibrary,
    onScreen: showLibrary ? null : activeId,
  })
  /**
   * What's shared into the document that's open goes in through its editor, after its last line, the cursor left where it is.
   * Only if the editor on the page is that document's: just after a link has opened it, the last one's still is, and
   * a capture put there went into the wrong document. Not that one's, the capture is added to the stored document.
   */
  const addToOpen = (id: string, content: JSONContent[]) => {
    const editor = editorRef.current
    if (!editor || currentId() !== id || shownKey.current !== session.currentKey()) return false
    return editor.commands.insertContentAt(editor.state.doc.content.size, content, { updateSelection: false })
  }
  // What the widgets show (lib/widgets): with Plus, on iPhone and iPad.
  useWidgets({ documents: everything, words: writtenEverywhere, goal: features.dailyGoal ? goalTarget : 0, plus: entitled.features, plusKnown: entitled.known, ready: listed !== undefined, until: plusEnds(subscription, entitled.pointsUntil) })
  // What the week's invitations are worked out from (lib/invitations): the day's first words take today's off.
  useEffect(() => tellInvitations({ documents: everything, plus: entitled.features, inkwell: buddy, stamps: features.stamps, wrote: writtenToday > 0 }), [everything, entitled.features, buddy, features.stamps, writtenToday])
  // An invite to a writing group a link opened (lib/inbox `linkAction`): for the library's Writing groups (useLibraryPanels).
  const [groupLink, setGroupLink] = useState<{ code: string; at: number } | null>(null)
  // The open document shared with a writing group (components/GroupsPanel `ShareToGroup`), and comments on what's shared coming back as notes to self.
  const [sharingToGroup, setSharingToGroup] = useState(false)
  // The one piece shared without Plus (groups/store `FreeShare`), read once, for Commands' row.
  useEffect(() => void loadFreeShare(), [])
  // Read for each comment, and its editor only if it's the open document's, as addToOpen (the audit of 2026-12-12, B7).
  useGroupComments(() => {
    const open = currentId()
    const editor = editorRef.current
    return { activeId: open, editor: open !== null && shownKey.current === session.currentKey() ? editor : null }
  })
  // A writing group's sprint joined (components/GroupsPanel): Nib's own sprint, ending as the group's does, its words sent to the group.
  useGroupSprint(sprints.sprint, sprints.done)
  async function joinGroupSprint(group: string, sprint: GroupSprint) {
    // One running already, the writer's own or another group's: ended first, as its time ending would end it, its words
    // summed up and its group sent their last count, not written over (the audit of 12 December, B20).
    await sprints.stop()
    joinSprint(group, sprint)
    void sprints.start(Math.max(1, (sprint.endsAt - Date.now()) / 60_000), sprint.endsAt)
  }
  /** Whether a feature is turned off (lib/features), asked for from outside Nib's own rows (a link, the Mac's menus): said then, with the way to turn it on. */
  function saidOff(feature: Feature) {
    if (features[feature]) return false
    setNotice({ text: offNotice(feature), action: { label: 'Open Features', run: () => showInLibrary(() => setSettingsTo({ view: 'features', at: Date.now() })) } })
    return true
  }
  useLaunchServices({ session, libraryRead: listed !== undefined, documents: everything, addToOpen, plus: entitled.features, plusKnown: entitled.known, changeKind, hideListOverText, open: openFromLibrary, openBook: (folder) => showInLibrary(() => { changeKind('page'); setPlace({ folder }) }), openTodo: (at) => features.todos && setTodosOpen({ at }), joinGroup: (code) => showInLibrary(() => setGroupLink({ code, at: Date.now() })), askPlus, saidOff, setNotice })

  /** Sync kept edits a lock beat as copies (sync/engine): say so, and seal them now if the vault is open. */
  function keptCopies() {
    setNotice(COPY_KEPT)
    void guarded(items.sealCopiesIfOpen)
  }

  // History and trash render only inside the library, so opening either has to
  // bring it back, and focus mode has to give way. From the palette, with a
  // document open, they would otherwise open unseen.
  function showInLibrary(open?: () => void) {
    setFocusMode(false)
    setLibraryOpen(true)
    open?.()
  }

  function searchLibrary() {
    showInLibrary(() => requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[data-search]')?.focus()))
  }

  // In the document on screen. With the library up, what's in view is its search.
  function find() {
    if (editorRef.current && !showLibrary) openFind(editorRef.current)
    else searchLibrary()
  }

  function toggleLibrary() {
    if (showLibrary) hideListOverText()
    else showInLibrary()
  }

  function changeKind(next: Kind) {
    changeOpenKind(next)
    setQuery('')
    setViewingTrash(false)
  }

  function showOtherVersion() {
    // The notice has done its job once the recovery surface is open.
    setConflict(null)
    panels.openHistory()
  }

  // What "Moved to the trash." has trashed while it's stood: its Undo puts back every one, not the last alone (the close
  // of the audit of 2026-11-29). Forgotten once another notice is up, or none.
  const trashed = useRef<{ notice: Notice | null; ids: string[] }>({ notice: null, ids: [] })
  // And "Moved to the archive." what it has archived.
  const archivedNow = useRef<{ notice: Notice | null; ids: string[] }>({ notice: null, ids: [] })
  useEffect(() => {
    if (notice !== trashed.current.notice) trashed.current = { notice: null, ids: [] }
    if (notice !== archivedNow.current.notice) archivedNow.current = { notice: null, ids: [] }
  }, [notice])

  async function destroy(which: string | string[]) {
    count('trashed')
    const ids = [which].flat()
    if (ids.includes(currentId() ?? '')) {
      // Flush first: trashing is undoable, so these keystrokes belong in the
      // trash copy rather than vanishing with the remount. Dropping `pending`
      // was inherited from when × permanently destroyed the record.
      await flush()
      // If it still is: another opened while that was saved stays where it is.
      if (ids.includes(currentId() ?? '')) resetToDraft()
    }
    // A note in the trash has nothing to remind you of: this device stops waiting to ring as the library changes (lib/reminders).
    // Said, with Undo: one tap of a card's × trashed it with nothing to take it back by (the audit of 2026-11-29).
    if (await guarded(() => items.remove(which).then(() => true))) {
      const all = [...trashed.current.ids, ...ids]
      const said = { text: 'Moved to the trash.', good: true, action: { label: 'Undo', run: () => void guarded(() => Promise.all(all.map((id) => items.restore(id)))) } }
      trashed.current = { notice: said, ids: all }
      setNotice(said)
    }
  }

  /** Into the archive, said with Undo as the trash is: the cards went with not a word (the audit of 2026-12-12). */
  async function archive(ids: string[]) {
    if (await guarded(() => items.setArchived(ids, true).then(() => true))) {
      const all = [...archivedNow.current.ids, ...ids]
      const said = { text: 'Moved to the archive.', good: true, action: { label: 'Undo', run: () => void guarded(() => items.setArchived(all, false)) } }
      archivedNow.current = { notice: said, ids: all }
      setNotice(said)
    }
  }

  function openFromLibrary(id: string) {
    hideListOverText()
    void select(id)
  }

  /** Settings → Nib Plus, saying what sent the writer there if something did (copy draft §40). */
  function openBilling(reason?: string) {
    showInLibrary(() => setSettingsTo({ view: 'billing', at: Date.now(), reason }))
  }

  // Held till Plus is known when Nib is to open somewhere of the writer's choosing, so it isn't seen opening on Notes first.
  useEndOpening(listed && (isDefaultStart(start) || entitled.known) ? listed : undefined)

  const { exportAll, exportCurrent, exportScript, exportTableCsv, insertTableCsv, compileManuscript, exportCurrentAs, sendToBlog, saveAsAudio, listenToManuscript, exportMany, importFiles, backupAll, restoreFromFile } = fileActions({
    session,
    setNotice,
    features: entitled.features,
    askPlus,
    everything,
    theme,
    sort,
    setImportReport,
    askPassword: (about) => new Promise((answer) => setPasswordAsked({ ...about, answer })),
    openBlog: () => showInLibrary(() => setSettingsTo({ view: 'blog', at: Date.now() })),
    keepTrack: tracking,
    noticesSaid,
    onRestored: () => {
      rereadTheme()
      rereadSort()
      setViewingTrash(false)
      setQuery('')
      tabs.reset()
    },
  })

  // The ribbon on a new note (components/Ribbon): on the one the welcome begins, which is 'next' till it's open, and with
  // Settings → Features' switch on, on each.
  const ribbonOn = useRibbonOn()
  const [welcomeNote, setWelcomeNote] = useState<string | null>(null)
  useEffect(() => {
    if (welcomeNote === 'next') setWelcomeNote(doc.key)
  }, [welcomeNote, doc.key])
  const welcome = useWelcome({
    sync,
    firsts,
    importFiles,
    // As the library's New note, with the keyboard up as from a nib:// link.
    write: () => {
      setWelcomeNote('next')
      startNew()
      typeInDraft()
    },
    openSync: () => showInLibrary(() => setSettingsTo({ view: 'sync', at: Date.now() })),
  })

  // What kind of writer this is (components/WriterTypeSheet), asked once of one from before Nib asked it in the welcome,
  // or who left the welcome before its page: as what Nib asks once is, in its place (lib/useUnprompted), never the
  // launch that welcomed them. A collector of stamps is told there where theirs went (lib/features).
  // From before: welcomed in an earlier launch, or with writing here as this one began. A device that has synced since
  // its first day was never marked as welcomed (components/useWelcome), so the mark alone left it unasked for good.
  const [welcomedBefore] = useState(askedAboutDevices)
  // Closed unanswered twice, it isn't brought up again (lib/writerTypeAsked).
  const [typeDue, setTypeDue] = useState(false)
  const launch = useLaunch()
  const typeDecided = useRef<number | null>(null)
  useEffect(() => {
    if (!nativeApp || !listed || typeDecided.current === launch) return
    // Once a launch, by the library as it was first read: a first note written after the welcome doesn't bring it up. A
    // later launch of a Nib left running (lib/launch) is as Nib opened again: the welcome, if any, was a launch ago.
    const before = typeDecided.current === null ? welcomedBefore : askedAboutDevices()
    typeDecided.current = launch
    setTypeDue((before || listed.length > 0) && writerTypeDue())
  }, [listed, welcomedBefore, launch])

  // Where free notes are kept (lib/onlyHere): said once on this device, after the third note or page with words in it,
  // in the app without a Nib Plus subscription and with sync off, at a pause, over no other notice.
  const [onlyHereWasSaid, setOnlyHereWasSaid] = useState(onlyHereSaid)
  const writtenIn = useMemo(() => {
    if (!nativeApp || onlyHereWasSaid) return 0
    let found = 0
    for (const item of everything) {
      // A locked one's words are sealed: it was locked with them.
      if (vault.isLocked(item) || countWords(plainText(item.body)) > 0) found++
      if (found === ONLY_HERE_AFTER) break
    }
    return found
  }, [everything, onlyHereWasSaid])
  const onlyHereDue = !onlyHereWasSaid && writtenIn >= ONLY_HERE_AFTER && entitled.known && !entitled.subscribed && sync.known && !sync.code && notice === null
  /**
   * The notice that stays a while over the writing (lib/onlyHere), on a phone as wide as the text and two lines and its
   * buttons tall: the writing starts a little below it (`--nib-notice`, its foot in main) rather than under it.
   */
  const keepWritingBelow = useCallback((element: HTMLDivElement | null) => {
    const main = element?.closest('main')
    if (!element || !main) return
    const observer = new ResizeObserver(() => main.style.setProperty('--nib-notice', `${element.getBoundingClientRect().bottom - main.getBoundingClientRect().top}px`))
    observer.observe(element)
    return () => {
      observer.disconnect()
      main.style.removeProperty('--nib-notice')
    }
  }, [])
  function sayOnlyHere() {
    sayOnlyHereOnce()
    setOnlyHereWasSaid(true)
    setNotice({ text: onlyHereNotice(), plain: true, action: { label: BACK_UP_WITH_PLUS, primary: true, run: () => askPlus(onlyHerePlus()) } })
  }

  // What comes up without being asked for, and when (lib/useUnprompted).
  // Submissions turned off at 1.21.0 (lib/features): said once, at a pause, to a writer with a submission kept and it off.
  // Read as it is each time: the writer changing the switch tells it (lib/features setFeatures).
  const [sayingTracker, setSayingTracker] = useState(false)
  // Where they stand, for the bar's plane and the cards' Out (components/SubmissionsButton), by today as the stamps keep it.
  const submissions = useSubmissions()
  // Counted as they change, not at each draw of the app (the audit of 19 December).
  const submitted = useMemo(() => standing(submissions, rewards.today), [submissions, rewards.today])
  const keptSubmissions = submitted.kept > 0
  const trackerDue = nativeApp && keptSubmissions && !features.submissions && trackerToTell()
  function sayTracker() {
    trackerTold()
    setSayingTracker(true)
  }
  const unprompted = useUnprompted({
    listed,
    writing: everything.length > 0,
    sync,
    plusKnown: entitled.known,
    // With stamps off (lib/features), neither comes up nor waits.
    coinsDue: features.stamps && rewards.market.login !== null,
    packWaiting: features.stamps && rewards.waiting,
    today: rewards.today,
    firsts,
    held: Boolean(welcome.greeting || welcoming || upselling || focusMode),
    sealed: sealedOpen !== null && sealedOpen === activeId,
    onlyHereDue,
    sayOnlyHere,
    typeDue,
    trackerDue,
    sayTracker,
    questionUp: upselling?.offered !== undefined,
  })
  const { asking, endAsking } = unprompted
  const keepsakes = useRewardSheets({ on: features.stamps, rewards, firsts, unprompted, everything, subscribed: entitled.subscribed, stampsOnto, theme, changeTheme, writeFrom, settingsOpen })

  useCounted(focusMode, 'focus_mode')
  useCounted(toFile !== null, 'filing_opened')
  useCounted(upselling !== null, 'plus_offer_seen')

  // Free days of Plus over (lib/upsell): said once, at a pause. Only where Plus
  // is sold, and only once the App Store has said it isn't on. Not at all when
  // the App Store has nothing to sell, offline say: a popup Nib opened itself
  // shouldn't only say it can't be had.
  // Offered on only as its own buttons answer it, and never a second question in a launch (the owner's word, 14 December).
  const offerPlus = useEffectEvent((shown: () => void) => {
    // Looked at again: after the App Store's answer, something else may have come up, or Nib been touched.
    if (!quiet() || !leftAlone() || unprompted.questionAsked()) return
    unprompted.questionCame()
    cardCame()
    setUpselling({ reason: DAYS_ENDED, offered: shown })
  })
  // The end of the latest free days of Plus, read at each look.
  const freeDaysUntil = useEffectEvent(() => rewards.market.plusUntil)

  useEffect(() => {
    if (!nativeApp || !entitled.known || entitled.features) return
    return watchUpsell(
      (shown) => {
        store
          .products()
          .then(({ products }) => {
            if (products.length > 0) offerPlus(shown)
          })
          .catch(() => {})
      },
      () => freeDaysUntil(),
    )
  }, [entitled.known, entitled.features])

  // Plus turned on here, by a purchase or a restore, from the popup or
  // Billing: welcomed. Not when it's only found on at launch.
  function changePlus(next: Entitlement) {
    if (next.active && !entitled.subscribed) {
      count('plus_bought')
      setUpselling(null)
      setWelcoming({ then: upselling?.then })
    }
    setSubscription(next)
  }

  // Something of Plus's asked for without it: the Plus sheet, saying why,
  // where Plus is sold, and `then` once it's on. Billing elsewhere.
  function askPlus(reason: string, then?: () => void) {
    if (nativeApp) setUpselling({ reason, then })
    else openBilling(reason)
  }

  // A piece just sent off, or about to be ("Sent it?", the line after an export, Compile or a shared draft): its
  // submissions with the form up and the piece filled in, with Plus; without, Plus's offer (Docs/scope-1.21.0.md).
  function keepTrack(piece: Piece) {
    // Not yet known, as Nib opens: the form, which asks for Plus as one's added if there's none (components/Submissions).
    if (unlimited) panels.addSubmission(piece)
    else askPlus(SUBMISSIONS_PLUS)
  }

  // A look of Plus's tried on without it (lib/trying): gone back at the next launch, or after a while away, said once.
  useTryingEnds({ active: entitled.features, known: entitled.known }, setNotice, askPlus)
  const typing = useWriting()

  // Free Nib makes three folders and three categories (lib/folders); one
  // more asks for Plus.
  const unlimited = entitled.features || !entitled.known
  // Free Nib also shows a folder's colour and icon, set with Plus, and asks for it to set one.
  function atLimit(kind: 'folder' | 'category' | 'look') {
    setToFile(null)
    // Past the first three, however many there are: imports keep theirs, and "3 folders is the most" read oddly beside a dozen (the audit of 2026-11-29).
    askPlus(
      kind === 'folder'
        ? `A folder past the first ${FREE_FOLDERS} is part of Nib Plus. With it, make as many as you like.`
        : kind === 'category'
          ? `A category past the first ${FREE_CATEGORIES} is part of Nib Plus. With it, make as many as you like.`
          : 'A colour and an icon for each folder come with Nib Plus.',
    )
  }

  const panels = useLibraryPanels({
    session,
    view: libraryView,
    activeItem,
    documents: useMemo(() => [...everything, ...setAside], [everything, setAside]),
    pages,
    trash,
    editorRef,
    setNotice,
    hideListOverText,
    showInLibrary,
    open: openFromLibrary,
    openAt: openAtMatch,
    compile: compileManuscript,
    listen: listenToManuscript,
    askPlus,
    onLimit: atLimit,
    unlimited,
    features: entitled.features,
    jws: subscription.active ? subscription.jws : undefined,
    joining: groupLink,
    joinSprint: joinGroupSprint,
  })

  // A document's goal and sprints are Nib Plus, so only in the app, where Plus is sold.
  const goals: GoalControls | undefined = nativeApp
    ? {
        plus: entitled.features,
        off: !features.sprints,
        inGroupSprint: joinedSprint() !== null,
        sprint: sprints.sprint,
        sprintDone: sprints.done,
        onSetGoal: (goal) => {
          if (activeId) void guarded(() => items.setGoal(activeId, goal))
        },
        onStartSprint: (minutes) => void sprints.start(minutes),
        onStopSprint: () => void sprints.stop(),
        onDismissSprint: sprints.dismiss,
        onPlus: askPlus,
        request: statusRequest,
      }
    : undefined

  function toggleArchived(item: Item) {
    const on = typeof item.archivedAt !== 'number'
    void guarded(() => items.setArchived(item.id, on))
    if (on) showInLibrary()
  }

  // Kept on this device only (db Item.deviceOnly), or synced again. Said, with the way back: it comes off every other device.
  function toggleDeviceOnly(item: Item) {
    const on = item.deviceOnly !== true
    void guarded(() => items.setDeviceOnly(item.id, on))
    if (on) {
      setNotice({
        text: `This ${item.kind} is now on this device only. It comes off your other devices at the next sync, and has no copy anywhere else.`,
        action: { label: 'Undo', run: () => void guarded(() => items.setDeviceOnly(item.id, false)) },
      })
    }
  }

  function togglePin(id: string) {
    const item = everything.find((candidate) => candidate.id === id)
    if (item?.pinnedAt === undefined) count('pinned')
    void guarded(() => items.setPinned(id, item?.pinnedAt === undefined))
  }

  /** A copy of the document open, kept as a template (lib/templates), within the free one or with Plus. */
  async function saveAsTemplate() {
    if (!canSaveTemplate(templates.length, unlimited)) return askPlus(TEMPLATES_PLUS)
    await whenSaved(async (id) => {
      await guarded(async () => {
        if (await items.saveAsTemplate(id)) setNotice({ text: 'Saved as a template. It’s in Templates, in the library.', good: true })
      })
    })
  }

  /** The template of the folder shown, or the one it's in (lib/folders), while it's still a template that can be read. */
  function folderTemplate() {
    // Templates off (lib/features): a new one in the folder starts empty.
    const id = features.templates && place && 'folder' in place ? library.folders.find((folder) => sameName(folder.name, place.folder))?.template : undefined
    return id === undefined ? undefined : usableTemplates.find((item) => item.id === id)
  }

  /**
   * A new note or page from a template (lib/templates), open to write in:
   * filed as one written now would be, or, from the templates themselves,
   * where one written with nothing shown would go.
   */
  async function writeFromTemplate(id: string, { typing = false } = {}) {
    // A new screenplay is Nib Plus however it's begun. A copy of one already written isn't new (`duplicateCurrent`).
    const from = templates.find((item) => item.id === id)
    if (from && isScreenplay(from) && !entitled.features) return askPlus(SCREENPLAY_PLUS)
    const filed = place && 'templates' in place ? filing(null, library, entitled.features ? start.newIn : null) : filingRef.current
    await guarded(async () => {
      const made = await items.fromTemplate(id, filed)
      if (!made) return
      // As openFromLibrary, ready to type when asked.
      hideListOverText()
      void select(made, { typing })
    })
  }
  /**
   * The end of Inkwell's story (components/BuddyAsk): Nell's book's title and
   * the sentence she stopped in, a new note of the writer's own, open with the
   * cursor after her last word. Written on past it, it's finished (lib/cheers).
   */
  async function finishHerSentence() {
    const body: JSONContent = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: HER_TITLE }] },
        { type: 'paragraph', content: [{ type: 'text', text: `${HER_SENTENCE} ` }] },
      ],
    }
    await guarded(async () => {
      const made = await items.create('note', body, filingRef.current)
      keepFinishing({ id: made, words: countWords(plainText(body)) })
      setBuddyOpen(false)
      openFromLibrary(made)
    })
  }
  // Choosing a template to write from (Commands → New from template…), and how the palette was opened.
  const [pickingTemplate, setPickingTemplate] = useState<'keyboard' | 'touch' | null>(null)
  const usableTemplates = templates.filter((item) => !vault.isLocked(item))

  async function duplicateCurrent() {
    await whenSaved(async (id) => {
      count('duplicated')
      await guarded(async () => {
        const copy = await items.duplicate(id)
        if (copy) openFromLibrary(copy)
      })
    })
  }

  // A taste of Read aloud without Plus (lib/tastes): one paragraph, then a line that says so, with Plus beside it.
  function tasteAloud() {
    aloud.taste(() => setNotice({ text: ALOUD_TASTED, plain: true, action: { label: 'Nib Plus', run: () => askPlus(READ_ALOUD_PLUS) } }))
  }

  // The row itself with Plus. Without, the row again, marked and asking for Plus, in the app, where it's sold, or `everywhere` (a browser's Billing says where).
  const plusRow = (row: Command, reason: string, { everywhere = false } = {}): Command[] =>
    entitled.features ? [row] : nativeApp || everywhere ? [{ ...row, badge: 'Plus', run: () => askPlus(reason) }] : []

  // A Plus row with no mark while the one piece shared without Plus isn't shared yet, or is `document` (groups/store `FreeShare`).
  const freely = (document: string, row: Command, reason: string) => {
    const free = freeShareOf(readFreeShare(), readGroups(), document)
    return free.here !== null ? [row] : plusRow(row, reason)
  }
  // A Plus row whose feature the writer has already made something with (`has`): what was made stays to open without Plus.
  const kept = (has: boolean, row: Command, reason: string) => (has ? [{ ...row, kept: true }] : plusRow(row, reason))
  // With sync on, where there's somewhere else for it to be; and always to take it off one that has it.
  const deviceOnlyRow = (item: Item): Command[] =>
    item.deviceOnly
      ? [{ id: 'device-only', label: 'Sync to my other devices again', run: () => toggleDeviceOnly(item) }]
      : sync.code !== null
        ? [{ id: 'device-only', label: 'Keep on this device only', run: () => toggleDeviceOnly(item) }]
        : []

  /** A row of Commands for a document that isn't open: it opens, under the library, which stays, and the row is run. */
  async function runOn(id: string, row: string) {
    await select(id)
    setAsked({ id, row })
  }
  const runAsked = useEffectEvent(({ id, row }: { id: string; row: string }) => {
    if (activeItem?.id === id) buildCommands().find((command) => command.id === row)?.run()
  })
  useEffect(() => {
    if (!asked) return
    setAsked(null)
    runAsked(asked)
  }, [asked])

  /** What a card's ··· menu is made from (lib/noteMenu): Commands' rows for the open document, for this one. */
  function cardCommands(item: Item, card: CardMenu): Command[] {
    const locked = vault.isLocked(item)
    const sealed = locked && !vault.vaultOpen()
    const on = (id: string, label = '', more: Partial<Command> = {}): Command => ({ id, label, run: () => void runOn(item.id, id), ...more })
    const away = typeof item.archivedAt === 'number'
    const list: Command[] = [
      { id: 'pin', label: item.pinnedAt === undefined ? 'Pin this' : 'Unpin this', run: () => togglePin(item.id) },
      ...(filingHidden(item) ? [] : [{ id: 'folder', label: 'Move to folder…', run: () => setToFile(item.id) }]),
      // Sealed, it can't be written in as it is.
      ...(item.readOnly || !sealed ? [{ id: 'read-only', label: item.readOnly ? 'Allow editing' : 'Make read-only', run: () => void guarded(() => items.setReadOnly(item.id, !item.readOnly)) }] : []),
      ...deviceOnlyRow(item),
      ...(item.template === true
        ? []
        : [
            {
              id: 'archive',
              label: away ? 'Take out of the archive' : 'Move to the archive',
              run: () => {
                card.next()
                if (away) void guarded(() => items.setArchived(item.id, false))
                else void archive([item.id])
              },
            },
          ]),
      { id: 'trash-this', label: 'Move this to trash', run: card.trash },
    ]
    // Its words are sealed: nothing here that reads them.
    if (!sealed) {
      list.push(...reminderRow(item, () => void runOn(item.id, 'remind')), ...expiryRow(item, plusRow, () => void runOn(item.id, 'expiry')), on('export-one'))
      if (isScreenplay(item)) list.push(on('export-fountain'), ...plusRow(on('export-fdx'), SCREENPLAY_PLUS))
      list.push(...RICH_FORMATS.flatMap((format) => plusRow(on(`export-${format}`), RICH_EXPORT_PLUS)))
      if (nativeApp) list.push(...plusRow(on('save-as-audio'), AUDIO_PLUS), ...plusRow(on('send-to-blog', 'Send to your blog'), BLOG_PLUS))
      if (nativeApp && liveGroups(readGroups()).length > 0) list.push(...freely(item.id, on('share-group', 'Share with a writing group…'), GROUPS_SHARE_PLUS))
      list.push(...kept(submissionsOf(readSubmissions(), { document: item.id }).length > 0, { id: 'submissions-here', label: '', run: () => panels.openSubmissions({ document: item.id }) }, SUBMISSIONS_PLUS))
      if (locked) list.push(on('vault-unlock', 'Remove the lock'))
      else {
        const live = liveShare(item)
        if (nativeApp) list.push(on('share-draft', 'Share a draft…', { kept: live !== undefined }), ...(live && !live.free ? [on('reader-notes', 'Notes from readers', { kept: true })] : []))
        if (item.template !== true) list.push(on('save-template', 'Save as template'))
        list.push(on('history', 'Version history'), on('duplicate'), ...plusRow(on('vault-lock', `Lock this ${item.kind}…`), lockPlus(item.kind), { everywhere: true }))
      }
    }
    return withFeatures(list, features)
  }

  function buildCommands(): Command[] {
    // How a row that picks another document opens its list: from the ··· menu on a touch screen, without the keyboard, as Commands from there.
    const opened = palette ?? (menuFor && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard')
    const list: Command[] = [
      { id: 'new-note', label: 'New note', hint: NEW_NOTE_SHORTCUT, run: () => startNew('note', { typing: true }) },
      { id: 'new-page', label: 'New page', run: () => startNew('page') },
      ...voice.commands,
      ...(usableTemplates.length > 0 ? [{ id: 'from-template', label: 'New from template…', run: () => setPickingTemplate(palette === 'touch' ? 'touch' : 'keyboard') }] : []),
      {
        id: 'focus',
        label: focusMode ? 'Leave focus mode' : 'Focus mode',
        hint: shortcut('F', { shift: true }),
        run: () => setFocusMode((value) => !value),
      },
      { id: 'library', label: showLibrary ? 'Hide library' : 'Show library', hint: LIBRARY_SHORTCUT, run: toggleLibrary },
    ]
    // On words selected. On iPhone and iPad, it's under the selection toolbar's •••.
    const writing = editorRef.current
    if (writing?.isEditable && !touchApp && !writing.state.selection.empty) {
      list.push({ id: 'note-to-self', label: 'Add a note to self…', run: () => askForNote(writing) })
    }
    const locked = activeItem !== undefined && vault.isLocked(activeItem)
    if (activeItem) {
      list.push(
        { id: 'pin', label: activeItem.pinnedAt === undefined ? 'Pin this' : 'Unpin this', run: () => togglePin(activeItem.id) },
        // Next to Pin, near the top: on a phone the palette shows only its first few rows.
        ...reminder.commands,
        ...expiry.commands(plusRow),
        // After Remind me, which a phone has to show. On a phone this row is the only way to it.
        ...(editorRef.current && !showLibrary ? [{ id: 'find', label: `Find in this ${kind === 'page' ? 'page' : 'note'}`, hint: shortcut('F'), run: find }] : []),
        // Near the top too, after Remind me, which a phone has to show. Stopping is free: Plus may end mid-sentence.
        // Without Plus, one paragraph of it, once (lib/tastes): then the row asks for Plus, as before.
        ...aloud.commands.flatMap((row) => (row.id !== 'read-aloud' ? [row] : nativeApp && entitled.known && !entitled.features && !tasted('aloud') ? [{ ...row, badge: 'Plus', run: tasteAloud }] : plusRow(row, READ_ALOUD_PLUS))),
        // A template is apart already, in Templates (lib/templates).
        ...(activeItem.template === true ? [] : [{ id: 'archive', label: typeof activeItem.archivedAt === 'number' ? 'Take out of the archive' : 'Move to the archive', run: () => toggleArchived(activeItem) }]),
        { id: 'read-only', label: activeItem.readOnly ? 'Allow editing' : 'Make read-only', run: () => void guarded(() => items.setReadOnly(activeItem.id, !activeItem.readOnly)) },
        ...deviceOnlyRow(activeItem),
        // A locked note is filed only while the vault is open (lib/folders filingHidden).
        ...(filingHidden(activeItem)
          ? []
          : [
              { id: 'folder', label: 'Move to folder…', run: () => setToFile(activeItem.id) },
              { id: 'categories', label: 'Categories…', run: () => setToFile(activeItem.id) },
            ]),
        // A locked document keeps no history, and its sealed text can't be copied.
        ...(locked
          ? []
          : [
              { id: 'duplicate', label: 'Duplicate this', run: () => void duplicateCurrent() },
              ...(activeItem.template === true ? [] : [{ id: 'save-template', label: 'Save as template', run: () => void saveAsTemplate() }]),
              { id: 'history', label: 'Version history', run: panels.openHistory },
            ]),
        // With Notes to self off, the list stays while this one has any to list (a writing group's comments are notes to self too). Only looked for then.
        ...plusRow({ id: 'notes-to-self', label: 'Notes to self and TKs', run: panels.openNotesToSelf, kept: !features.notesToSelf && writing !== null && notesAndTks(writing.state.doc).length > 0 }, NOTES_LIST_PLUS),
        // Those it already has stay to open without Plus (adding one asks for it, in the panel).
        ...kept(submissionsOf(readSubmissions(), { document: activeItem.id }).length > 0, { id: 'submissions-here', label: 'Submissions of this one…', run: () => panels.openSubmissions({ document: activeItem.id }) }, SUBMISSIONS_PLUS),
        // To a writing group this writer is in (components/GroupsPanel `ShareToGroup`): Plus, as the server checks, but for
        // the one piece shared without it (groups/store `FreeShare`), not shared yet or this one, which has no mark.
        ...(nativeApp && liveGroups(readGroups()).length > 0 ? freely(activeItem.id, { id: 'share-group', label: 'Share with a writing group…', run: () => setSharingToGroup(true) }, GROUPS_SHARE_PLUS) : []),
        ...beside.commands(plusRow, opened),
        { id: 'export-one', label: 'Export this one as Markdown', run: () => void exportCurrent() },
        // A screenplay as Fountain, free always, and as Final Draft with Plus (lib/fdx).
        ...(isScreenplay(activeItem)
          ? [
              { id: 'export-fountain', label: 'Export this one as Fountain', run: () => void exportScript('fountain') },
              ...plusRow({ id: 'export-fdx', label: 'Export this one as Final Draft', run: () => void exportScript('fdx') }, SCREENPLAY_PLUS),
            ]
          : []),
        ...RICH_FORMATS.flatMap((format) => plusRow({ id: `export-${format}`, label: `Export this one as ${FORMAT_NAMES[format]}`, run: () => void exportCurrentAs(format) }, RICH_EXPORT_PLUS)),
        // In the app alone, which sends it (lib/blog).
        ...(nativeApp ? plusRow({ id: 'send-to-blog', label: 'Send to your blog', run: () => void sendToBlog() }, BLOG_PLUS) : []),
        ...(nativeApp ? plusRow({ id: 'save-as-audio', label: 'Save as audio', run: () => void saveAsAudio() }, AUDIO_PLUS) : []),
        { id: 'trash-this', label: 'Move this to trash', run: () => void destroy(activeItem.id) },
      )
    }
    // Below the open document's rows: a phone shows only the first few, and Remind me has to be among them.
    if (features.screenplays) list.push(...plusRow({ id: 'new-screenplay', label: 'New screenplay', run: () => startNew('page', { screenplay: true }) }, SCREENPLAY_PLUS))
    list.push(...sounds.commands(plusRow))
    // With or without a saved document: a draft has a tab too.
    list.push(...back.commands(), ...tabs.commands(plusRow, palette))
    // In the app alone, which is what can fetch it (lib/pictureLink), and into something that can be written in.
    if (nativeApp && !showLibrary && editorRef.current?.isEditable) list.push(...plusRow({ id: 'picture-link', label: 'Add a picture from a link…', run: () => setPictureLink(true) }, PICTURE_LINK_PLUS))
    // Any file, kept beside the library and named in the document where the cursor is (editor/attach).
    if (!showLibrary && editorRef.current?.isEditable) list.push(...plusRow({ id: 'attach', label: 'Attach a file…', run: () => attachInput.current?.click() }, 'Attaching files to a note or a page is part of Nib Plus.'))
    // With or without a saved document: a new page can start from a spreadsheet.
    const writingPage = !showLibrary && kind === 'page' ? editorRef.current : null
    if (writingPage?.isActive('table')) list.push(...plusRow({ id: 'csv-export', label: 'Export this table as CSV', run: () => exportTableCsv(writingPage) }, CSV_PLUS))
    else if (writingPage?.isEditable) list.push(...plusRow({ id: 'csv-insert', label: 'Insert a table from CSV…', run: () => void insertTableCsv(writingPage) }, CSV_PLUS))
    // The open note's or page's goal, Plus's, as its word count names it: "Set a goal…", marked Plus, read as the daily goal, which is free (the audit of 2026-11-29).
    const goalRow: Command = { id: 'goal', label: 'Set a goal for this…', run: () => setStatusRequest({ form: 'goal', at: Date.now() }) }
    const sprintRow: Command = { id: 'sprint', label: 'Start a sprint…', run: () => setStatusRequest({ form: 'sprint', at: Date.now() }) }
    if (nativeApp && entitled.features) {
      if (activeItem) list.push({ ...goalRow, label: activeItem.goal ? 'Change the goal…' : goalRow.label, kept: Boolean(activeItem.goal) })
      if (sprints.sprint) list.push({ id: 'sprint-end', label: 'End the sprint', run: () => void sprints.stop() })
      else {
        for (const minutes of SPRINT_LENGTHS) {
          list.push({ id: `sprint-${minutes}`, label: `Start a ${minutes}-minute sprint`, run: () => void sprints.start(minutes) })
        }
        list.push(sprintRow)
      }
    } else if (nativeApp) {
      list.push(
        ...(activeItem ? plusRow(goalRow, 'A goal for each note and page, with a deadline, is part of Nib Plus.') : []),
        ...plusRow(sprintRow, SPRINTS_PLUS),
      )
    }
    list.push(...keepsakes.commands())
    // Free: it counts, and underlines the first few (STYLE_TASTE). With Plus it underlines them all (Editor's styleCheck).
    if (nativeApp && activeItem) {
      const on = checking(activeItem.id)
      list.push({ id: 'style-check', label: on ? 'Stop checking style' : 'Check style', run: () => setChecking(activeItem.id, !on) })
    }
    list.push(...sharing.commands())
    // The vault: lock needs Plus; opening, unlocking and closing never do.
    if (activeItem && !locked) {
      const what = activeItem.kind === 'page' ? 'page' : 'note'
      list.push(...plusRow({ id: 'vault-lock', label: `Lock this ${what}…`, run: () => void lockCurrent() }, lockPlus(what), { everywhere: true }))
    }
    if (activeItem && locked && vault.vaultOpen()) list.push({ id: 'vault-unlock', label: 'Remove the lock', run: () => void unlockCurrent() })
    // If the code has got out: Sync, asking.
    if (nativeApp && entitled.subscribed && sync.code) {
      list.push({ id: 'sync-change-code', label: 'Change sync code…', run: () => setSettingsTo({ view: 'sync', at: Date.now(), changeCode: true }) })
    }
    if (vault.vaultOpen()) {
      list.push(
        { id: 'vault-close', label: 'Lock the vault now', run: () => void closeVault() },
        { id: 'vault-passcode', label: 'Change the vault passcode…', run: () => setVaultAsk({ mode: 'change', then: 'none' }) },
      )
    }
    list.push(
      { id: 'export-all', label: 'Export everything as Markdown', run: () => void exportAll() },
      ...kept(submissionsOf(readSubmissions()).length > 0, { id: 'submissions', label: 'All submissions…', run: () => panels.openSubmissions() }, SUBMISSIONS_PLUS),
      // In the app: its members sign with keys the web view makes (groups/crypto). Joining is free; making one asks for Plus there.
      ...(nativeApp ? [{ id: 'groups', label: 'Writing groups…', kept: liveGroups(readGroups()).length > 0, run: () => panels.openGroups() }] : []),
      // Attaching is Plus's; without it the list is still reached from Settings, for what was attached before.
      ...(entitled.features ? [{ id: 'attachments', label: 'Attachments…', run: panels.openAttachments }] : []),
      { id: 'trash', label: `Open trash${trash.length ? ` (${trash.length})` : ''}`, run: panels.openTrash },
      ...(nativeApp
        ? [
            { id: 'feedback', label: 'Send feedback…', run: () => setFeedbackOpen('idea') },
            { id: 'bug', label: 'Report a bug…', run: () => setFeedbackOpen('bug') },
            { id: 'share-nib', label: 'Share Nib with a friend…', run: () => setSharingNib(true) },
            { id: 'rate-nib', label: 'Rate Nib on the App Store', run: rateNib },
          ]
        : []),
      ...themeCommands(rewards.winter, askPlus),
    )
    const editor = editorRef.current
    if (editor?.isEditable) {
      for (const format of formatsAt(editor, kind === 'page')) {
        list.push({ id: format.id, label: format.label, hint: format.keys, searchOnly: true, run: () => format.run(editor) })
      }
    }
    // A feature turned off in Settings → Features has no row here, and so no shortcut and no answer from the Mac's menus (lib/featureCommands).
    return withFeatures(list, features)
  }

  const togglePalette = () => setPalette((open) => (open || sheetUp() ? null : 'keyboard'))
  useShortcuts({
    toggleLibrary,
    startNew,
    togglePalette,
    toggleFocus: () => setFocusMode((value) => !value),
    find,
    searchLibrary,
    back: back.goBack,
    // As the palette would run it, so with Plus asked for where it's missing, and not at all where the row isn't offered.
    tab: (id) => {
      const row = buildCommands().find((candidate) => candidate.id === id)
      row?.run()
      return row !== undefined
    },
  })

  // The Mac app's menu bar (ios/App/App/AppDelegate.swift) sends each choice
  // here by the id of the matching palette command, plus a few of its own.
  const menu = useRef<(id: string) => void>(() => {})
  menu.current = (id) => {
    if (id === 'palette') return togglePalette()
    if (sheetUp()) return
    if (id === 'backup') return void backupAll()
    if (id === 'find') return find()
    if (id === 'search') return searchLibrary()
    const command = buildCommands().find((candidate) => candidate.id === id)
    if (command) return command.run()
    // The Mac's menus are the same whatever is on: one for a feature that's off says where it's turned on.
    const off = featureOfCommand(id)
    if (off && saidOff(off)) return
    // The Format menu is the same for both; a note just has no headings or
    // tables, and the row and column commands need the caret in a table.
    const format = formatById(id)
    if (format && editorRef.current && !editorRef.current.isEditable) return setNotice('This is read-only. To change it, choose Allow editing in the ••• menu.')
    if (format && kind === 'note' && format.pagesOnly) {
      return setNotice(id.startsWith('table-') ? 'Tables are for pages.' : 'Titles and headings are for pages.')
    }
    if (format?.inTable) return setNotice('Put the cursor in a table first.')
    if (id === 'share-draft') {
      return setNotice(activeItem && vault.isLocked(activeItem) ? 'A locked note can’t be shared. Remove its lock first.' : 'Write something first, then share it.')
    }
    if (id === 'remind') return setNotice('Write something first, then set a reminder.')
    if (RICH_FORMATS.some((format) => id === `export-${format}`) && !entitled.features) {
      askPlus(RICH_EXPORT_PLUS)
    }
  }
  useEffect(() => {
    if (!macApp) return
    const onMenu = (event: Event) => menu.current((event as Event & { id?: string }).id ?? '')
    window.addEventListener('nibmenu', onMenu)
    return () => window.removeEventListener('nibmenu', onMenu)
  }, [])

  const openSettings = () => setSettingsTo({ view: 'main', at: Date.now() })

  return (
    <Stars value={rewards.stars}>
      <div className={`flex h-dvh bg-paper pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]`}>
        {palette && (
          <CommandPalette
            items={everything}
            commands={buildCommands()}
            onSelectItem={openFromLibrary}
            onClose={() => setPalette(null)}
            focusSearch={palette === 'keyboard'}
          />
        )}
        {beside.picker}
        {pickingTemplate && (
          <CommandPalette
            items={usableTemplates}
            commands={[]}
            listItems
            placeholder="New from template: search your templates"
            onSelectItem={(id) => void writeFromTemplate(id)}
            onClose={() => setPickingTemplate(null)}
            focusSearch={pickingTemplate === 'keyboard'}
          />
        )}
        {tabs.picker}
        {importReport && <ImportReport {...importReport} onClose={() => setImportReport(null)} />}
        {passwordAsked && (
          <PasswordDialog
            // Asked again, it starts empty again.
            key={String(passwordAsked.again)}
            name={passwordAsked.name}
            again={passwordAsked.again}
            onPassword={(password) => {
              setPasswordAsked(null)
              passwordAsked.answer(password)
            }}
          />
        )}
        {keepsakes.sheets}
        {welcome.sheet}
        {/* Done, a kind picked or a switch changed answers it; closed unanswered, it's asked again at a later launch, till that's twice (lib/writerTypeAsked). Inkwell is left to its own question (lib/feedback). */}
        {asking === 'type' && (
          <WriterTypeSheet
            collector={rewards.stamps.length > 0}
            onDone={() => {
              markWriterTypeAsked()
              endAsking()
            }}
            onClose={() => {
              putOffWriterType()
              endAsking()
            }}
          />
        )}
        {asking === 'counts' && (
          <CountsAsk
            onAnswer={(yes) => {
              setCountsAnswer(yes)
              endAsking()
            }}
            onClose={endAsking}
          />
        )}
        {/* Kept as offered once answered by its own buttons: closed any other way, offered again at a later launch. */}
        {asking === 'card' && <YearCardOffer onAnswer={rememberCardOffered} onDone={endAsking} />}
        {asking === 'feedback' && (
          <FeedbackOffer
            gift={!entitled.subscribed}
            onLater={() => {
              void rememberOffered()
              endAsking()
            }}
            onSend={() => {
              void rememberOffered()
              endAsking()
              // Once the offer has grown into it (components/SmallMoments).
              afterMoment(() => setFeedbackOpen('idea'))
            }}
            onClose={endAsking}
          />
        )}
        {sayingTracker && <TrackerOff onClose={() => setSayingTracker(false)} />}
        {asking === 'invitations' && (
          <InvitationsOffer
            onYes={async () => {
              await keepsakes.daily.changeInvitations(true)
              endAsking()
            }}
            onNo={() => {
              keepsakes.daily.declineInvitations()
              endAsking()
            }}
            onClose={endAsking}
          />
        )}
        {asking === 'buddy' && (
          <BuddyOffer
            plus={entitled.features}
            onAnswer={(yes) => {
              setBuddy(yes)
              endAsking()
              // Once it has landed in its corner (components/SmallMoments).
              if (yes) afterMoment(() => setBuddyOpen(true))
            }}
            onClose={endAsking}
          />
        )}
        {/* Its story's next chapter waits for a day written; outside the app, where the day's words aren't counted (lib/goal), for a new day only. */}
        {buddyOpen && <BuddyPanel onClose={() => setBuddyOpen(false)} plus={entitled.features} wrote={writtenToday > 0 || !nativeApp} onFinish={() => void finishHerSentence()} />}
        {feedbackOpen && <FeedbackDialog key={feedbackOpen} kind={feedbackOpen} subscribed={entitled.subscribed} synced={sync.code !== null} onGift={() => rewards.market.giftPlus(FEEDBACK_GIFT)} onClose={() => setFeedbackOpen(null)} />}
        {sharingNib && <ShareNibDialog subscribed={entitled.subscribed} given={rewards.market.trades.some(({ id }) => id === SHARE_GIFT.id)} onGift={() => rewards.market.giftPlus(SHARE_GIFT)} onClose={() => setSharingNib(false)} />}
        {panels.submissions}
        {filed && !filingHidden(filed) && <FilingDialog targets={[filed]} library={library} run={(action) => void guarded(action)} onClose={() => setToFile(null)} unlimited={unlimited} onLimit={atLimit} />}
        {menuFor && (!menuFor.card || menuItem) && (
          <NoteMenu
            at={menuFor.at}
            kind={menuItem?.kind ?? kind}
            title={menuItem ? shownTitle(menuItem) : `New ${kind}`}
            commands={menuFor.card ? cardCommands(menuItem!, menuFor.card) : buildCommands()}
            onAll={menuFor.card ? undefined : () => setPalette(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard')}
            onClose={() => setMenuFor(null)}
          />
        )}
        {pictureLink && editorRef.current && <PictureLinkDialog editor={editorRef.current} onClose={() => setPictureLink(false)} />}
        {/* The system's own picker for Attach a file…, which the command opens. */}
        <input
          ref={attachInput}
          type="file"
          aria-label="A file to attach"
          tabIndex={-1}
          // Only ever opened by the command: no stop for a screen reader, which met it first on every screen (the audit of 2026-11-29).
          aria-hidden
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            const editor = editorRef.current
            if (file && editor) void attachFile(editor, file).then((went) => went !== 'added' && setNotice(ATTACH_PROBLEMS[went]))
          }}
        />
        {vaultAsk && <VaultDialog mode={vaultAsk.mode} onSubmit={answerVault} onClose={() => setVaultAsk(null)} />}
        {reminder.dialog}
        {voice.consenting && <VoiceConsent onGo={() => void voice.agree()} onClose={voice.decline} />}
        {sharingToGroup && activeItem && (
          <ShareToGroup
            item={activeItem}
            jws={subscription.active ? subscription.jws : undefined}
            known={entitled.known}
            onPlus={() => askPlus(GROUPS_SHARE_PLUS)}
            onDone={(said) => {
              setSharingToGroup(false)
              setNotice({ text: said, good: true })
            }}
            onClose={() => setSharingToGroup(false)}
          />
        )}
        {voice.recording && <RecordingBar recording={voice.recording} limit={voiceLimit(entitled, VOICE_LIMIT)} library={showLibrary} onPause={() => void voice.pause()} onResume={() => void voice.resume()} onStop={() => void voice.stop()} />}
        {voice.ready && (
          <VoiceReady
            seconds={voice.ready.seconds}
            words={countWords(voice.ready.segments.map((said) => said.text).join(' '))}
            plus={entitled.features}
            onMake={(choice) => void makeVoiceNote(voice.ready!, choice)}
            onSaveCopy={() => void saveVoiceCopy(voice.ready!)}
            onLater={voice.putOff}
            onPlus={(why) => askPlus(VOICE_PLUS[why])}
          />
        )}
        {voice.transcribing && <TranscribingBar transcribing={voice.transcribing} library={showLibrary} />}
        {/* A look of Nib Plus's tried on (lib/trying), over the library and the writing where the recording's bar goes; in Settings it's Look's own. Not while the keyboard is up, over the words being written; nor in focus mode, where nothing is; nor where a recording's bar or the reading's is. */}
        {!settingsOpen && !typing && !focusMode && !voice.recording && !voice.transcribing && !aloud.reading && (
          <div className={`pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3 ${atFoot(showLibrary)}`}>
            <TryingLine onKeep={(reason) => askPlus(reason)} />
          </div>
        )}
        {voice.left && !voice.recording && !voice.transcribing && <VoiceLeft left={voice.left} onFinish={() => void voice.finishLeft()} onLater={voice.later} />}
        {expiry.dialog}
        {sounds.dialog}
        {sharing.dialog}
        {/* Again at a to-do, from a notification tapped while it's open: drawn afresh there. */}
        {todosOpen && features.todos && (
          <Todos
            key={todosOpen.at ?? ''}
            startAt={todosOpen.at ? { id: todosOpen.at } : undefined}
            from={todosOpen.from}
            // A list's colour and icon are a folder's, set with Plus and shown without (`atLimit`). Not while the App Store has yet to say, as Nib opens.
            onPlus={unlimited ? undefined : () => askPlus(LIST_LOOK_PLUS)}
            onClose={() => setTodosOpen(null)}
          />
        )}
        {/* Plus's offer, and its welcome once bought there. After every sheet that asks for it, To-dos the last of them (a list's colour and icon): over it, and in the one place, or it would be drawn afresh, a purchase half made, as To-dos opened under it. */}
        {upselling && <UpgradeDialog reason={upselling.reason} offered={upselling.offered} onEntitlement={changePlus} onClose={() => setUpselling(null)} />}
        {welcoming && (
          <PlusWelcome
            onDone={() => {
              setWelcoming(null)
              welcoming.then?.()
            }}
          />
        )}
        {/* A screen of its own, opened by a gear. */}
        <Settings
          theme={theme}
          onThemeChange={changeTheme}
          folders={library.folders.map((folder) => folder.name)}
          onExport={exportAll}
          onExportCurrent={exportCurrent}
          onExportCurrentAs={(format) => void exportCurrentAs(format)}
          goal={goalTarget}
          written={writtenEverywhere}
          onGoalChange={setGoalTarget}
          daily={remindersAvailable ? keepsakes.daily : undefined}
          winter={rewards.winter}
          canExportCurrent={activeId !== null}
          onImport={importFiles}
          onBackup={backupAll}
          onRestore={restoreFromFile}
          onAttachments={panels.openAttachments}
          subscription={subscription}
          plus={entitled.features}
          pointsPlus={entitled.pointsUntil}
          market={nativeApp ? rewards.market : undefined}
          onPlusChange={changePlus}
          sync={sync}
          openTo={settingsTo}
          onFeedback={nativeApp ? () => setFeedbackOpen('idea') : undefined}
          onReportBug={nativeApp ? () => setFeedbackOpen('bug') : undefined}
          onShareNib={nativeApp ? () => setSharingNib(true) : undefined}
          onRateNib={nativeApp ? rateNib : undefined}
          onGroups={nativeApp && (features.groups || liveGroups(readGroups()).length > 0) ? panels.openGroups : undefined}
          voiceNotes={voice.available && features.voiceNotes}
          notice={notice}
          onOpenChange={setSettingsOpen}
          />
        {/* The two a sheet covers (components/Sheet holds them out of reach). No box of its own. */}
        <div className="contents" data-under-sheets>
        {/* Always mounted, over the text: `inert` keeps it out of the tab order
            and off the pointer while a document has the window. */}
        <Library
          open={showLibrary}
          onOpenSettings={openSettings}
          onOpenFeatures={() => setSettingsTo({ view: 'features', at: Date.now() })}
          stamps={keepsakes.library}
          kind={kind}
          onKindChange={changeKind}
          query={query}
          onQueryChange={setQuery}
          searching={searching}
          searched={searched}
          items={visible}
          activeId={activeId}
          // From a search, at the match its card shows, with the find bar open on it (editor/searchSeed).
          onSelect={(id) => {
            const found = searching ? visible.find((item) => item.id === id) : undefined
            if (found) openAtMatch(id, seedOf(found, searched))
            else openFromLibrary(id)
          }}
          onDelete={destroy}
          onArchive={(ids) => void archive(ids)}
          onTogglePin={togglePin}
          onMenu={(at, card) => setMenuFor({ at, card })}
          onNew={newToType}
          onNewScreenplay={features.screenplays && (entitled.features || nativeApp) ? () => startNew('page', { screenplay: true, typing: true }) : undefined}
          screenplayPlus={!entitled.features}
          onUseTemplate={(id) => void writeFromTemplate(id)}
          sort={shownSort}
          onSortChange={changeSort}
          trash={trash}
          onViewTrash={setViewingTrash}
          place={place}
          onPlaceChange={setPlace}
          library={library}
          chips={libraryView.chips}
          archived={archived.length}
          templates={templates.length}
          all={[...everything, ...setAside]}
          run={(action) => void guarded(action)}
          onExport={exportMany}
          unlimited={unlimited}
          onLimit={atLimit}
          saveFailed={saveFailed}
          notice={showLibrary && notice ? notice.text : null}
          // One that isn't about the document in front: Undo, for what expired (lib/useExpiring).
          noticeAction={notice?.docKey === undefined ? notice?.action : undefined}
          noticeSign={noticeSign}
          onDismissNotice={() => setNotice(null)}
          plus={entitled.features}
          sync={sync}
          panel={panels.panel}
          // Books off, only the way to start one goes: a book already made keeps its Manuscript (the audit of 2026-12-12).
          manuscript={features.manuscripts || (place && 'folder' in place && madeBook(pages, place.folder)) ? panels.manuscript : null}
          todos={theDay ? { count: theDay.of - theDay.done, done: theDay.done, onOpen: (at, from) => setTodosOpen({ at, from }) } : null}
          submissions={tracker ? { due: submitted.due, kept: submitted.kept, accepted: submitted.accepted, out: submitted.out, plus: trackerPlus && !keptSubmissions, onOpen: (from) => panels.openSubmissions(undefined, from) } : null}
          groups={nativeApp && features.groups ? { count: groupCount, onOpen: panels.openGroups } : null}
          onManage={panels.manageFolders}
          />
        {/* In Nib Plus's colours with Plus (components/Buddy). Here, so a sheet
            holds it out of reach with the rest, and Tab comes to it after the
            library, in the corner it's drawn in (the audit of 2026-11-29). */}
        {buddy && !focusMode && <BuddyCorner library={showLibrary} onOpen={() => setBuddyOpen(true)} plus={entitled.features} />}
        {/* main stays put so the outline rail does not scroll with the text. */}
        {/* Under the library while it's open, so out of reach as well as out of sight. */}
        {/* With a document beside, the writing has the left half of main, and
            what keeps to the writing (its count, its outline, the reading bar)
            is placed by that half: its middle, and the pane's width from the
            screen's right edge. main is the window less its safe areas. */}
        <main
          className={`relative min-w-0 flex-1 ${beside.item ? 'flex' : ''} ${tabs.shown ? '[--nib-tabs:2.25rem] pointer-coarse:[--nib-tabs:2.75rem]' : ''}`}
          inert={showLibrary}
          style={beside.item ? ({ '--nib-centre': '75%', '--nib-beside': 'calc((100vw - env(safe-area-inset-left) - env(safe-area-inset-right)) / 2)' } as CSSProperties) : undefined}
        >
          {aloud.reading && <ReadingBar beside={beside.item !== undefined} {...aloud.bar} />}
          {/* Both can be true at once and both are actionable, so they stack.
              pointer-events sit on the children, or the gap between them would
              swallow clicks meant for the text underneath. */}
          <div className="pointer-events-none absolute top-[calc(0.75rem-var(--nib-row-up,0px))] right-3 z-10 flex flex-col items-end gap-2 max-sm:left-3">
            {/* What can be done with this one (components/NoteMenu), and at its foot Commands, which a touch screen has no
                ⌘K for. There, kept through focus mode, which has no other way out without a keyboard. */}
            <div className="flex items-center gap-1">
              {/* Just sent this off? One tap to keep track of where it went (Docs/scope-1.21.0.md): with the tracker on, on a note or page of the writer's own. */}
              {sendable && (
                // Its room in points, which iOS's largest text leaves as they are: at 320 points it otherwise left the way back none.
                <button aria-label={trackerPlus ? 'Sent it?, Plus' : 'Sent it?'} onClick={() => tracking!({ document: activeItem!.id })} className="nib-tap pointer-events-auto flex cursor-pointer items-center gap-[4px] rounded-md px-[8px] py-1 text-[12px] whitespace-nowrap text-muted hover:text-ink">
                  <PlaneIcon due={false} size={14} />
                  Sent it?
                  {trackerPlus && <span className="text-[10.5px]">Plus</span>}
                </button>
              )}
              {sounds.button}
              <button
                aria-label={`${kind === 'page' ? 'Page' : 'Note'} menu`}
                aria-haspopup="dialog"
                aria-expanded={menuFor !== null && !menuFor.card}
                // The writing keeps the keyboard, for the menu to hand back to it: pressed, a button takes it (the Mac check of 23 December).
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => setMenuFor({ at: under(event.currentTarget) })}
                className={`nib-tap pointer-events-auto size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:text-ink ${focusMode ? 'hidden pointer-coarse:flex' : 'flex'}`}
              >
                <Dots />
              </button>
              {!focusMode && (
                <button
                  aria-label="Settings"
                  data-plus-landing
                  data-lands="settings"
                  onClick={openSettings}
                  className="nib-tap nib-gear pointer-events-auto flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:text-ink"
                >
                  <Gear />
                </button>
              )}
            </div>
            {/* The library's footer carries this warning, but writing with it
                put away is exactly when a writer is least likely to look
                at it — and a persistent storage failure would otherwise go
                unannounced for the whole session. */}
            {saveFailed && !showLibrary && <Banner urgent text={CANT_SAVE_OPEN} actions={[{ label: 'Copy text', run: copyUnsaved }]} />}
            {notice !== null && !showLibrary && (
              // Keyed by its words: a new notice in place of another arrives too.
              <div key={notice.text} ref={notice.plain ? keepWritingBelow : undefined}>
                <Banner
                  text={notice.text}
                  sign={noticeSign}
                  actions={[
                    ...(notice.action && (notice.docKey === undefined || notice.docKey === doc.key)
                      ? [
                          {
                            label: notice.action.label,
                            primary: notice.action.primary,
                            run: () => {
                              notice.action!.run()
                              setNotice(null)
                            },
                          },
                        ]
                      : []),
                    { label: 'Dismiss', run: () => setNotice(null) },
                  ]}
                />
              </div>
            )}
            {activeTrashed && (
              <Banner
                // Its expiry date came (lib/expiry), here or on another device: put back, it comes without it.
                text={dueOn(trash, localDay(Date.now())).some((item) => item.id === activeId) ? 'This expired and is in the trash.' : 'This was moved to the trash.'}
                actions={[
                  { label: 'Restore', run: () => void restoreTrashed() },
                  { label: 'Leave it there', run: () => void leaveTrashed() },
                ]}
              />
            )}
            {/* Scoped to its document by holding an id rather than a flag, so it
                cannot mis-target after an async write resolves. It stays until
                acted on: the overwritten copy lives only in version history,
                which the export file does not carry. */}
            {sharedLocked !== null && sharedLocked === activeId && (
              <Banner
                text="Locked. Its shared draft is still online, as it was shared."
                actions={[
                  { label: 'Stop sharing', run: () => void sharing.stopLocked(sharedLocked) },
                  { label: 'Leave it online', run: () => setSharedLocked(null) },
                ]}
              />
            )}
            {/* And one still shared in a writing group (useOpenDocument `groupLocked`). */}
            {session.groupLocked !== null && session.groupLocked.id === activeId && (
              <Banner
                text={session.groupLocked.groups.length === 1 ? `Locked. It’s still shared in “${session.groupLocked.groups[0].title}”, as it was shared.` : `Locked. It’s still shared in ${session.groupLocked.groups.length} writing groups, as it was shared.`}
                actions={[
                  { label: 'Stop sharing', run: () => void session.stopGroupLocked(subscription.active && subscription.jws !== undefined) },
                  { label: 'Leave it shared', run: () => session.setGroupLocked(null) },
                ]}
              />
            )}
            {conflict !== null && conflict === activeId && (
              <Banner
                text="Also edited elsewhere. Yours is what’s saved."
                actions={[
                  { label: 'Keep mine', run: () => setConflict(null) },
                  { label: 'See the other version', run: showOtherVersion },
                ]}
              />
            )}
          </div>
          <div className="nib-chrome" data-hidden={showLibrary || focusMode}>
            <BackToLibrary kind={kind} folder={activeItem && filingOf(activeItem).folder} look={activeItem ? lookOf(library, filingOf(activeItem).folder ?? '') : undefined} onShow={() => setLibraryOpen(true)} back={back.button} sendable={sendable ? (trackerPlus ? 'plus' : 'plain') : undefined}>
              {!focusMode && keepsakes.buttons}
            </BackToLibrary>
          </div>
          {tabs.strip}
          {/* data-scroll is the seam the outline rail uses to track position. It
              starts below the row of ••• and Commands, and below the tabs when
              there are two (--nib-tabs), so text scrolls away under the row
              rather than behind them. On iPhone and iPad it runs
              on under the keyboard and the formatting bar, as text does on iOS,
              with room at the end for its last line to clear them
              (`--nib-covered`, editor/FormatBar). And half a screen more: with
              the last line pinned to the bottom, every line deleted there made
              the whole text jump down to fill the space. The column is as tall
              as what it holds (self-start), or that room would sit inside the
              scroller's own height with the text running out past it. */}
          {/* Never sideways: its wide blocks scroll on their own, and at 320 points the selection's bubble ran 4 past it (the audit of 2026-11-29). */}
          <div data-scroll className="mt-[calc(2.75rem+var(--nib-tabs,0px))] flex h-[calc(100%-2.75rem-var(--nib-tabs,0px))] min-w-0 flex-1 justify-center overflow-x-hidden overflow-y-auto px-8">
            <div className="w-full max-w-[var(--nib-column,680px)] self-start pt-[max(70px,calc(var(--nib-notice,0px)+1rem-2.75rem-var(--nib-tabs,0px)))] pb-[calc(50dvh+var(--nib-covered,0px))]">
              {activeItem?.stamps?.length && !focusMode && sealedOpen !== activeId ? <WritingStamps stamps={activeItem.stamps} onOpen={keepsakes.lookAt} /> : null}
              {sealedOpen !== null && sealedOpen === activeId ? (
                <div className="mt-[18vh] flex flex-col items-center gap-3 text-center">
                  <p className="text-[13px] text-muted">This is locked in the vault.</p>
                  <button
                    onClick={() => setVaultAsk({ mode: 'open', then: 'open' })}
                    className="nib-tap cursor-pointer rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-paper"
                  >
                    Open the vault
                  </button>
                </div>
              ) : (
                <Editor
                  key={doc.key}
                  docKey={doc.key}
                  keptAs={session.keptAs}
                  placed={openingAtPlace}
                  kind={kind}
                  screenplay={activeItem ? isScreenplay(activeItem) : session.draftScreenplay}
                  initialBody={doc.body}
                  item={activeItem}
                  readOnly={activeItem?.readOnly === true}
                  focus={focusMode}
                  onChange={handleChange}
                  onBlur={flush}
                  onNotice={(text, action, good) => setNotice({ text, action, good, docKey: doc.key })}
                  goal={features.dailyGoal ? dailyGoal : null}
                  goals={goals}
                  onEditor={(next) => {
                    editorRef.current = next
                    shownKey.current = next ? doc.key : null
                    if (next && findingAt.current) {
                      openFind(next, findingAt.current)
                      findingAt.current = null
                    }
                    if (!next || !arriving.current) return
                    arriving.current(next)
                    arriving.current = null
                  }}
                  startTyping={startTyping}
                  styleCheck={nativeApp && features.styleCheck && activeId !== null && checking(activeId) && (entitled.features ? 'underline' : STYLE_TASTE)}
                  onOpenLink={followLink}
                  ribbon={activeId === null && !focusMode && (ribbonOn || welcomeNote === 'next' || welcomeNote === doc.key)}
                />
              )}
              {reminder.row}
              {expiry.row}
              {activeId && !focusMode && look.linkedFrom && <LinkedFrom key={`linked-from-${activeId}`} id={activeId} items={everything} onOpen={(id) => void select(id)} />}
            </div>
          </div>
          {beside.pane}
        </main>
        </div>
      </div>
    </Stars>
  )
}

/** Why a lock asks for Plus: Commands' row and a card's menu say it alike. */
const lockPlus = (what: Kind) => `Locking a ${what} behind the vault’s own passcode is part of Nib Plus.`

/**
 * Whether the folder's pages are a book already made: given what only Manuscript gives, its chapters an order, a card
 * or a status, or the book a title, an author, a goal or characters and places. Its pages show either way.
 */
function madeBook(pages: Item[], folder: string): boolean {
  const own = settingOf(readFolderSettings(), folder)
  if (own && (own.title || own.author || own.goal || own.cast?.length)) return true
  return partsOf(pages, folder).some((part) => part.chapters.some((page) => typeof page.position === 'number' || page.summary || page.status))
}

/** The way back to the library, and on touch the way back after a link (components/useBack), with the folder this is in, and beside it today's pack while it waits, and the presents. */
function BackToLibrary({ kind, folder, look, onShow, back, sendable, children }: { kind: Kind; folder?: string | null; look?: Look; onShow: () => void; back?: ReactNode; sendable?: 'plain' | 'plus'; children?: ReactNode }) {
  return (
    // On touch, no wider than reaches the ••• menu: 5.75rem is that, Settings and what's round them. What's beside the way
    // back (first steps, on a phone) goes under the way back, whole, rather than under the menu's button (the audit of
    // 2026-11-29: 15 points under Commands, there then, at 320 and 375, and all of it from 135% text). In rem, as they
    // are: iOS's Larger Text grows the root's font size, and counted in px, at 200% today's pack stood on Commands' first
    // letter (the check of 2026-12-11).
    // With "Sent it?" beside that, its plane, its room, and its words too; and without Plus, "Plus" after them, which
    // the folder's name ran 26 points under at 390 (the review of 19 December).
    <div className={`absolute top-3 left-3 ml-[var(--nib-buttons,0px)] flex ${sendable === 'plus' ? 'max-w-[calc(100%-5.75rem-9.1em-var(--nib-buttons,0px))]' : sendable ? 'max-w-[calc(100%-5.75rem-6.8em-var(--nib-buttons,0px))]' : 'max-w-[calc(100%-5.75rem-var(--nib-buttons,0px))]'} flex-wrap items-center gap-2 text-[12px] *:shrink-0`}>
      <button
        onClick={onShow}
        className="nib-tap flex cursor-pointer items-center gap-1 rounded-md bg-item-hover py-1 pr-2.5 pl-1.5 text-[12px] font-medium text-muted hover:text-ink"
      >
        <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        {kind === 'note' ? 'Notes' : 'Pages'}
      </button>
      {back}
      {folder && (
        // Narrower as iOS's Larger Text widens the words around it (lib/textSize), giving way, mark and all, before it
        // reaches Commands. At the default size, where 1em is 12px, as wide as ever.
        // Its gap from the way back is inside it, and the row's own taken back: given way to nothing, it asks for none.
        // Asking still, at 200% on a phone 375 wide it went to a line of its own, empty, and what's beside it to a third
        // (the independent check of 2026-12-11).
        <span className="-ml-2 flex max-w-[calc(28vw+20px+0.5rem-14*(1em-12px))] overflow-hidden text-[12px] text-muted">
          <span className="flex shrink-0 items-center gap-1 pl-2">
            <FolderMark look={look} />
            {/* A name can run to 60 characters, under Commands and past what's beside it. */}
            <span className="max-w-[calc(28vw-14*(1em-12px))] truncate">{saidAs(folder)}</span>
          </span>
        </span>
      )}
      {children}
    </div>
  )
}
