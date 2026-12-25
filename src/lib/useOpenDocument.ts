import { attachedIn, hasAttachment } from './attachment'
import { lockedOut } from './backupFolder'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { JSONContent } from '@tiptap/react'
import type { Item, Kind } from '../db/db'
import * as items from '../db/items'
import * as revisionStore from '../db/revisions'
import { liveShare } from '../share'
import { GroupHttpError, groupsApi, type GroupsApi } from '../groups/api'
import type { Membership } from '../groups/index'
import { FREE_SHARE_STOPPED, sharedIn, STOP_SHARING_PIECE, unsharePiece } from '../groups/pieces'
import { isFreePiece, liveGroups, loadGroups, readFreeShare, readGroups } from '../groups/store'
import { count } from './counts'
import type { filing } from './folders'
import { notWrittenHere, startedHere } from './writtenHere'
import { filterBodyImages } from './image'
import { CANT_OPEN, CANT_REACH, COPY_KEPT, type Notice } from './notices'
import { aboutToType, caretInText } from './quiet'
import { madeHere } from './review'
import { createSaveQueue } from './saveQueue'
import { written, type Typed } from './typed'
import { countWords } from './stats'
import { plainText } from './text'
import * as vault from './vault'

const SAVE_DELAY = 400

/** A note just locked that couldn't be taken out of the backup folder (lib/backupFolder `lockedOut`). */
const STILL_IN_FOLDER = 'Locked, but Nib couldn’t take this note out of your backup folder, so its words may still be there.'

/** Put in a locked note's editor as its words were replaced (rewrite), and kept apart. */
const KEPT_MEANWHILE = 'What came into this locked note as its words were replaced is kept as a separate locked note.'

/** Writing groups' server (groups/api), asked of a note just locked: made once it's first needed. */
let groupsAt: GroupsApi | undefined
const groups = () => (groupsAt ??= groupsApi())

/**
 * What the editor is keyed by, and so what remounts it: a draft by its
 * generation, a document by its version or as sealed, a restore by its count.
 */
const editorKey = {
  draft: (generation: number) => `new-${generation}`,
  sealed: (id: string) => `${id}:sealed`,
  at: (id: string, version: number) => `${id}:${version}`,
  restore: (nth: number) => `restore-${nth}`,
}

/** Everything locked, trash included: the vault's passcode proves against these, and changing it reseals them all. */
async function lockedItems() {
  return (await items.listAll()).flatMap((item) => (item.vault ? [{ id: item.id, vault: item.vault }] : []))
}

/**
 * The seals copies of locked notes wait under (items.sealCopies), bound to the
 * note each came from. The vault opens with their passcode too: after a change
 * of passcode, an edit kept as a copy under the one before opened with neither.
 */
async function waitingSeals() {
  return (await items.listAll()).flatMap((item) => (item.unsealed && 'vault' in item.unsealed ? [{ id: item.unsealed.from, vault: item.unsealed.vault, copy: true as const }] : []))
}

/**
 * `write` again, from a fresh read, while sync keeps changing what it read
 * first (items.ChangedSince). Three tries: a sync pass lands far less often.
 */
async function afresh(write: () => Promise<void>) {
  for (let tries = 1; ; tries++) {
    try {
      return await write()
    } catch (error) {
      if (!(error instanceof items.ChangedSince) || tries === 3) throw error
    }
  }
}

/**
 * The document open in the editor and the saving of it: what is on screen, the
 * debounce and the save queue, opening another, and the vault's locking and
 * unlocking of it, which change the same versions and the same screen.
 */
export function useOpenDocument({
  setNotice,
  filingRef,
  onDraft,
  onId,
}: {
  setNotice: (notice: string | Notice) => void
  /** Where a draft goes when it's first saved. */
  filingRef: RefObject<ReturnType<typeof filing>>
  /** Back to a new draft: what was showing about the last document closes. */
  onDraft: () => void
  /** The open document is now this one, or a draft: each change, in the order made (tabs follow it, lib/tabs). */
  onId?: (id: string | null) => void
}) {
  const [kind, setKind] = useState<Kind>('note')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  // The document another tab wrote while this editor held it. An id rather than
  // a flag, so the notice scopes itself to its own document for free.
  const [conflict, setConflict] = useState<string | null>(null)
  // `key` remounts the editor on select/new; it must NOT change when a blank
  // draft is first persisted, or the caret would jump mid-sentence.
  const [doc, showDoc] = useState<{ key: string; body?: JSONContent }>({ key: editorKey.draft(0) })
  // A note just locked whose shared draft is still online, by id (see lockCurrent).
  const [sharedLocked, setSharedLocked] = useState<string | null>(null)
  // And one still shared in writing groups, by id, with the groups (see lockCurrent).
  const [groupLocked, setGroupLocked] = useState<{ id: string; groups: Membership[] } | null>(null)
  // The vault (lib/vault): a locked document on screen while the vault is
  // shut, and the passcode dialog, with what to do once it is given.
  const [sealedOpen, setSealedOpen] = useState<string | null>(null)
  const [vaultAsk, setVaultAsk] = useState<{ mode: vault.VaultMode; then: 'lock' | 'open' | 'none' } | null>(null)
  // The draft a nib:// link opened, whose editor brings the keyboard up at once.
  const [typingKey, setTypingKey] = useState<string | null>(null)

  const idRef = useRef<string | null>(null)
  // The key of what's on screen as of now, and the document last left for another: what its editor was on screen as,
  // and what the document will next be opened as, if nothing changes it meanwhile (keptAs).
  const keyRef = useRef(doc.key)
  const left = useRef<{ from: string; key: string; id: string } | null>(null)
  // The version this editor was seeded with. A write that finds a different
  // one in the database is overwriting somebody else's — another tab, usually.
  const versionRef = useRef<number | null>(null)
  // Whether this editor's text was opened locked. Text opened unlocked isn't
  // saved into its document once that is locked elsewhere (keepLocked).
  const seededLocked = useRef(false)
  const kindRef = useRef<Kind>(kind)
  // A draft begun as a screenplay (lib/fountain) is made one at its first save.
  const screenplayDraft = useRef(false)
  const [draftScreenplay, setDraftScreenplay] = useState(false)
  // What's typed, waiting for the save: written out then (lib/typed).
  const pending = useRef<Typed | null>(null)
  // The document just left, for what its editor says before React has drawn the next one in its place.
  const leaving = useRef<{ key: string; id: string; version: number | undefined; wasLocked: boolean; kind: Kind } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const drafts = useRef(0)
  // The document a draft's first save created. A save queued before that one
  // landed still holds a null id, and has to update it rather than create the
  // draft a second time.
  const createdDraft = useRef<{ draft: number; id: string } | null>(null)
  // The versions this window's own saves have taken one document through, in a row: from `first` to `last`.
  const ownSaves = useRef<{ id: string; first: number; last: number } | null>(null)
  // Keeps restores' keys apart: a restore is no new draft.
  const restores = useRef(0)
  // What was typed into locked documents after their passcode changed on
  // another device, by id, with the version the save was refused at, kept
  // until the new passcode is given (see keepLocked).
  const lockedElsewhere = useRef(new Map<string, { kind: Kind; body: JSONContent; version?: number; copy: string }>())
  // The document what's typed into one deleted for good elsewhere is kept in, by the id of the one deleted (see keepLocked).
  const purgedKept = useRef(new Map<string, string>())
  // Counts selections, so one still opening (a locked document takes a while)
  // when a later one has started knows to drop what it found.
  const selections = useRef(0)
  const enqueue = useRef(
    createSaveQueue((error: unknown) => {
      console.error('Nib: save failed', error)
      setSaveFailed(true)
    }),
  )
  // The latest render's, for the debounce's timer and what listens for Nib leaving.
  const latest = useRef({ flush, closeVault })
  latest.current = { flush, closeVault }

  function setId(id: string | null) {
    idRef.current = id
    setActiveId(id)
    onId?.(id)
  }

  function setDoc(next: { key: string; body?: JSONContent }) {
    keyRef.current = next.key
    showDoc(next)
  }

  /**
   * Called as the document on screen is left for another, after the save:
   * what it will be opened as when it's come back to, for its editor to be
   * kept under (editor/kept). Not a draft with nothing saved, nor a locked
   * document, whose words mustn't outlast the vault being shut.
   */
  function leave() {
    const id = idRef.current
    left.current = id !== null && versionRef.current !== null && !seededLocked.current ? { from: keyRef.current, key: editorKey.at(id, versionRef.current), id } : null
  }

  /** For the editor on screen as `from`, as it goes: what to be kept as, if its document was left for another. Once. */
  function keptAs(from: string) {
    const was = left.current
    if (was?.from !== from) return null
    left.current = null
    return { key: was.key, id: was.id }
  }

  function setOpenKind(next: Kind) {
    kindRef.current = next
    setKind(next)
  }

  // Returns the write it enqueued, so callers that go on to read the database
  // can wait for it. The queue never rejects, so ignoring the result is safe.
  function flush(): Promise<void> {
    clearTimeout(timer.current)
    const typed = pending.current
    // Not Promise.resolve(): with nothing pending there may still be a write in
    // flight on the queue — a blur enqueues one and clears `pending` — and
    // `await flush()` is what export, the only backup this app has, relies on
    // to be reading the newest text. Join the queue rather than skipping it.
    if (!typed) return enqueue.current(async () => {})
    pending.current = null
    const body = written(typed)

    const id = idRef.current
    const writeKind = kindRef.current
    // Captured here rather than read inside the task: a select() landing first
    // would otherwise hand this write the *incoming* document's version, and
    // the mismatch would look exactly like another tab having raced us.
    const expected = versionRef.current ?? undefined
    const wasLocked = seededLocked.current
    // `idRef.current === null` alone cannot tell "still this draft" from "a
    // different, newer draft" — resetToDraft restores that same null. The
    // generation counter is what distinguishes them.
    const draft = drafts.current
    const screenplay = screenplayDraft.current
    return enqueue.current(async () => {
      // Not idRef inside the task: a select() since would hand this draft's
      // text to the document now on screen.
      const target = id ?? (createdDraft.current?.draft === draft ? createdDraft.current.id : null)
      if (target === null) {
        const created = await items.create(writeKind, body, { ...filingRef.current, screenplay })
        createdDraft.current = { draft, id: created }
        startedHere(created) // for the daily goal: all of its words are today's
        madeHere(created) // and for a review, whose moment its first words may be (lib/review)
        if (idRef.current === null && drafts.current === draft) {
          setId(created)
          versionRef.current = 1
        }
      } else {
        // Queued while an earlier save of this document was still being written (a slow one, and a blur behind it):
        // the version it was queued at is the one that save has since moved on, and no one else's edit. Taken for
        // one, it was an "Also edited elsewhere" over the writer's own words, or a copy of a locked note made of them.
        const own = ownSaves.current?.id === target ? ownSaves.current : null
        const from = own && expected !== undefined && expected >= own.first && expected < own.last ? own.last : expected
        const next = await items
          .update(target, body, { expectedVersion: from, wasLocked })
          .catch((error: unknown) => keepLocked(error, target, writeKind, body, wasLocked))
        if (next === null) return
        if (from !== undefined) ownSaves.current = { id: target, first: own && from === own.last ? own.first : from, last: next }
        // Guarded for the same reason: a write resolving after the user has
        // moved on must not stamp this document's version over the one now on
        // screen.
        if (idRef.current === target) versionRef.current = next
        // update() always increments by exactly one (pinned in items.test.ts),
        // so overshooting means a foreign writer landed between our seed and
        // our write. Their text is preserved as a revision; say so. A locked
        // note keeps no history, so there it became a locked copy instead.
        if (from !== undefined && next !== from + 1) {
          const saved = await items.get(target)
          if (!saved || !vault.isLocked(saved)) setConflict(target)
          else {
            await items.sealCopiesIfOpen()
            setNotice(COPY_KEPT)
          }
        }
      }
      setSaveFailed(false)
    })
  }

  /**
   * A save another device's lock got to first. `pending` is already spent, and
   * the editor's text goes when the writer leaves, so it is kept. Text opened
   * unlocked, into a document locked since: the lock wins, as in sync, and the
   * text becomes a separate locked note. Text opened locked, after the vault's
   * passcode changed: kept here until the new one is given (answerVault).
   * `wasLocked`: the text was opened locked.
   */
  async function keepLocked(error: unknown, id: string, kind: Kind, body: JSONContent, wasLocked: boolean): Promise<null> {
    if (error instanceof items.Purged) {
      // Deleted for good elsewhere, on another device or in another window, while it was open here: every save was
      // refused, and the words were on the screen alone. Kept in a document of their own: a new one, which is the one
      // on screen from now on, as a draft becomes one at its first save; or, opened locked, a separate locked note,
      // one copy of the latest words, as below for a passcode changed elsewhere.
      const into = purgedKept.current.get(id)
      if (wasLocked) {
        purgedKept.current.set(id, await items.addCopy(kind, { body }))
        if (into) await items.purge(into)
        await items.sealCopiesIfOpen()
      } else if (into) {
        // Another save of it refused, queued before the first was: into the same one, not a second.
        const version = await items.update(into, body)
        if (idRef.current === into) versionRef.current = version
      } else {
        const made = crypto.randomUUID()
        purgedKept.current.set(id, made)
        // Before it's written: what's typed meanwhile is saved to it, after it, on this queue.
        if (idRef.current === id) {
          setId(made)
          versionRef.current = 1
        }
        await items.create(kind, body, { id: made, ...filingRef.current })
      }
      setNotice(`This note was deleted for good elsewhere. What you typed is kept as ${wasLocked ? 'a separate locked note' : 'a new note'}.`)
      return null
    }
    if (error instanceof items.LockedElsewhere) {
      // What was typed since this save was queued goes with it.
      if (idRef.current === id && pending.current) {
        body = written(pending.current)
        pending.current = null
        clearTimeout(timer.current)
      }
      await items.addCopy(kind, { body })
      setNotice(`This note was locked on another device. What you typed is kept as a separate locked note${attachedIn(body).length ? ', and its attachments in a note of their own' : ''}.`)
      await items.sealCopiesIfOpen()
      // Not awaited: select() waits for this save queue, which this is on.
      if (idRef.current === id) void select(id)
      return null
    }
    if (!(error instanceof vault.VaultError)) throw error
    // Kept as a copy too, so it outlives Nib closing before the passcode is
    // given; then it is a separate locked note. One copy, of the latest text.
    const before = lockedElsewhere.current.get(id)
    const copy = await items.addCopy(kind, { body })
    if (before) await items.purge(before.copy)
    lockedElsewhere.current.set(id, { kind, body, version: (await items.get(id))?.version, copy })
    // Not the passcode's dialog straight off: this comes in the middle of typing, the words are safe in the copy, and the keys would go into it.
    setNotice({ text: 'The vault’s passcode was changed on another device. Give the new one to save what you’ve typed.', action: { label: 'Open the vault', run: () => setVaultAsk({ mode: 'open', then: 'none' }) } })
    return null
  }

  // Every caller saves what is typed first, bar a backup being restored, which
  // throws it away instead (dropPending). `screenplay`: a page's draft begun as a screenplay.
  function resetToDraft(screenplay = false) {
    screenplayDraft.current = screenplay
    setDraftScreenplay(screenplay)
    onDraft()
    leave()
    setSealedOpen(null)
    selections.current += 1 // a selection still opening must not land on the draft
    drafts.current += 1
    setId(null)
    versionRef.current = null
    seededLocked.current = false
    setDoc({ key: editorKey.draft(drafts.current) })
  }

  // However the vault shuts, a locked document on screen closes with it.
  useEffect(
    () =>
      vault.onVaultChange(() => {
        const id = idRef.current
        if (!id || vault.vaultOpen()) return
        void items.get(id).then((item) => {
          if (!item?.vault || idRef.current !== id || vault.vaultOpen()) return
          showSealed(id)
        })
      }),
    [],
  )

  // What's typed is saved as Nib leaves the screen and as the page goes.
  useEffect(() => {
    const onHide = () => latest.current.flush()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
    }
  }, [])

  useEffect(() => {
    // The vault shuts when Nib leaves the screen; what was being written is saved first.
    const onHidden = () => document.visibilityState === 'hidden' && void latest.current.closeVault()
    // And when Lock Nib covers it without its leaving, as it covers a Mac
    // window left showing behind another app's (NibLockPlugin.swift `lock`).
    const onLocked = () => void latest.current.closeVault()
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('niblock', onLocked)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('niblock', onLocked)
    }
  }, [])

  useEffect(() => {
    // IndexedDB writes started during unload are not guaranteed to finish.
    // Warn while a debounce is still pending or a write is on the queue, so
    // closing the tab cannot silently drop the only copy of the last edit.
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (pending.current === null && !enqueue.current.busy()) return
      void latest.current.flush()
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  /**
   * The editor's text, as it changes. `key` is the key its editor was made
   * under: one other than the open document's is from the editor of the one
   * just left, still on the page until React draws the next. A link opening
   * a document (a widget) moves which is open at once, and a
   * keystroke or an inbox capture in that moment went into the new one.
   */
  function handleChange(body: Typed, key?: string) {
    if (key !== undefined && key !== keyRef.current) return saveLeft(key, body)
    pending.current = body
    clearTimeout(timer.current)
    timer.current = setTimeout(() => latest.current.flush(), SAVE_DELAY)
  }

  /** `typing`: opened to type into, as `typeInDraft` opens a draft. */
  async function select(id: string, { typing = false } = {}) {
    const selection = ++selections.current
    // Awaited: the body read below has to include what was just typed.
    await flush()
    try {
      const item = await items.get(id)
      if (!item) return
      // Already on screen, at the version stored: remounting would only move
      // the caret to the end and lose the undo history.
      if (id === idRef.current && item.version === versionRef.current && sealedOpen !== id) return
      const readable = await items.opened(item)
      // Nothing changes before this point, so a selection overtaken while it
      // opened leaves no trace.
      if (selection !== selections.current) return
      // Typed while this opened, into the document still on screen: saved to
      // it now, while it is the one flush() reads, not to this one later.
      if (pending.current) void flush()
      // A search result may live in the other tab; follow it there.
      if (item.kind !== kindRef.current) setOpenKind(item.kind)
      if (id !== idRef.current) leave()
      const was = idRef.current
      leaving.current = was === null ? null : { key: keyRef.current, id: was, version: versionRef.current ?? undefined, wasLocked: seededLocked.current, kind: kindRef.current }
      setId(id)
      seat(item, readable)
      // Ready to type this once: opened again later, at the same version, it waits to be tapped like any other.
      setTypingKey(typing && readable ? editorKey.at(item.id, item.version) : null)
      if (typing && readable) aboutToType()
    } catch (error) {
      console.error('Nib: could not open item', error)
      // Not a save that failed: said as what it is, and the words on screen, if any, are as they were.
      setNotice(CANT_OPEN)
    }
  }

  /** What the editor of the document just left said after it was left: saved to that document, after what's queued for it. */
  function saveLeft(key: string, typed: Typed) {
    const left = leaving.current
    if (left?.key !== key) return console.warn('Nib: words from an editor already gone, not saved', key)
    const body = written(typed)
    void enqueue.current(async () => {
      const next = await items.update(left.id, body, { expectedVersion: left.version, wasLocked: left.wasLocked }).catch((error: unknown) => keepLocked(error, left.id, left.kind, body, left.wasLocked))
      if (next !== null) left.version = next
    })
  }

  /**
   * A stored document on screen: `readable` its text, or null while the vault
   * is shut to it.
   */
  function seat(item: Item, readable: Item | null) {
    versionRef.current = item.version
    seededLocked.current = Boolean(item.vault)
    if (!readable) {
      // Locked, with the vault shut: no editor, only the way to open it.
      showSealed(item.id)
      return
    }
    // From sync as well: a note unlocked on another device kept its "locked in the vault" over the text.
    setSealedOpen(null)
    // Keyed by version too, so re-opening the document on screen after
    // someone else changed it shows their text instead of writing over it.
    setDoc({ key: editorKey.at(item.id, item.version), body: readable.body })
  }

  function showSealed(id: string) {
    setSealedOpen(id)
    setDoc({ key: editorKey.sealed(id) })
  }

  /** The key of the draft on screen, or the one a new document has just made. */
  const draftKey = () => editorKey.draft(drafts.current)

  /** The draft on screen, opened to be typed in. */
  function typeInDraft() {
    setTypingKey(draftKey())
    aboutToType()
  }

  /** Words for the draft on screen to open with. */
  function seatDraft(body: JSONContent) {
    setDoc({ key: draftKey(), body })
  }

  /** What every "save, then act on this document" starts with: saved, then `then` with its id; a draft nothing was typed in has none. */
  async function whenSaved(then: (id: string) => Promise<unknown>, noDocument?: () => void) {
    await flush()
    const id = idRef.current
    if (!id) return noDocument?.()
    await then(id)
  }

  /** Throws away what's waiting to be saved, ahead of a backup replacing the database. */
  function dropPending() {
    clearTimeout(timer.current)
    pending.current = null
  }

  /**
   * And what's waiting for the vault's passcode to be saved into a note (`lockedElsewhere`), once a backup has
   * replaced the database: that note is the backup's now, or gone, and the text was written into it all the same.
   */
  function dropKept() {
    lockedElsewhere.current.clear()
  }

  /** Lock this note or page, asking for the vault's passcode first if the vault is shut. */
  async function lockCurrent() {
    await whenSaved(async (id) => {
      count('vault_locked')
      if (!vault.vaultOpen()) {
        setVaultAsk({ mode: (await lockedItems()).length ? 'open' : 'create', then: 'lock' })
        return
      }
      await guarded(() => afresh(async () => {
        const item = await items.get(id)
        if (!item || vault.isLocked(item)) return
        // A lock seals the text; a file is kept beside the library, where it wouldn't cover it.
        if (hasAttachment(item.body)) return setNotice('A note with attachments can’t be locked. Take them out first.')
        // Before the lock, not after: a save made while it finishes is of this
        // note as locked here, not an edit a lock from elsewhere beat
        // (keepLocked), nor another tab's write.
        // Only if it's still the one on screen: another opened meanwhile has a version, and a lock or none, of its own.
        if (idRef.current === id) {
          seededLocked.current = true
          versionRef.current = item.version + 1
        }
        try {
          await items.lock(id, item.body, item.version)
        } catch (error) {
          if (idRef.current === id) {
            seededLocked.current = false
            versionRef.current = item.version
          }
          // The passcode was changed on another device, and the vault here is open to the one before (lib/vault `sealingSalt`): the new one is asked for, as with the vault shut.
          if (error instanceof vault.VaultError) return setVaultAsk({ mode: 'open', then: 'lock' })
          throw error
        }
        // Hidden by the lock, not unwritten: today's count keeps them.
        notWrittenHere(id, -countWords(plainText(item.body)))
        // A lock stops nothing already online: the link still serves the draft
        // as it was shared. Said, with the way to stop it, rather than done.
        if (liveShare(item)) setSharedLocked(id)
        // Its summary went with the lock (db/items lock): said, as it would otherwise just be missing from its card.
        else setNotice(`Locked. Only the vault’s passcode opens it now, and its past versions are gone${item.summary ? ', as is its summary on the corkboard' : ''}.`)
        // Out of the backup folder now, not with the next day's backup (lib/backupFolder `lockedOut`). Not waited for: a
        // folder out of reach doesn't hold up the lock, or undo it, and is said.
        void lockedOut(id).then((failed) => failed && setNotice(STILL_IN_FOLDER))
        // Nor anything shared in a writing group: its piece is still there, as it was shared, which a lock said nothing
        // of (the audit of 2026-11-29). Each group asked once it's locked; said, with the way to stop it, if so.
        void inGroups(id).catch((error: unknown) => console.warn('Nib: could not ask the writing groups about a note just locked', error))
      }))
    }, () => setNotice('Write something first, then lock it.'))
  }

  /** The writing groups a note just locked is shared in, if any, said (`groupLocked`). */
  async function inGroups(id: string) {
    await loadGroups()
    const memberships = liveGroups(readGroups())
    if (memberships.length === 0) return
    const shared = await sharedIn(groups(), memberships, id)
    if (shared.length > 0) setGroupLocked({ id, groups: shared })
  }

  /** Its pieces taken out of those groups, once that's said again, as on a piece's own page (components/GroupsPanel). */
  async function stopGroupLocked(plus: boolean) {
    const locked = groupLocked
    if (!locked) return
    // The one piece shared without Nib Plus, stopped without it, is used up: said first, as on its own page.
    const free = !plus && locked.groups.some((membership) => isFreePiece(readFreeShare(), membership, locked.id))
    if (!confirm(free ? `${STOP_SHARING_PIECE} ${FREE_SHARE_STOPPED}` : STOP_SHARING_PIECE)) return
    try {
      for (const membership of locked.groups) {
        await unsharePiece(groups(), membership, locked.id).catch((error: unknown) => {
          // Not shared there any more, by now: as good as stopped.
          if (!(error instanceof GroupHttpError && error.status === 404)) throw error
        })
      }
    } catch {
      return setNotice(CANT_REACH)
    }
    setGroupLocked(null)
  }

  async function unlockCurrent() {
    await whenSaved(async (id) => {
      await guarded(() => afresh(async () => {
        const item = await items.get(id)
        const readable = item && (await items.opened(item))
        if (!item || !readable) return
        await items.unlock(id, readable.body, item.version)
        notWrittenHere(id, countWords(plainText(readable.body)))
        if (idRef.current === id) {
          versionRef.current = item.version + 1
          seededLocked.current = false
        }
        setNotice({ text: 'Unlocked. It’s stored like any other note again.', good: true })
      }))
    })
  }

  /** Saves what is on screen, then forgets the vault's key: locked documents close. */
  async function closeVault() {
    await flush()
    vault.closeVault()
  }

  async function answerVault(passcode: string) {
    const ask = vaultAsk!
    if (ask.mode === 'change') {
      // Copies sealed now, under their own ids, are changed with the rest; one whose passcode isn't open would be stranded.
      await items.sealCopies()
      if ((await waitingSeals()).length) throw new vault.VaultError('A copy of a locked note is under an earlier passcode. Open the vault with that passcode too, then change it.')
      await afresh(async () => {
        const locked = await lockedItems()
        const { sealed, adopt } = await vault.changePasscode(passcode, locked)
        await items.reseal(sealed, locked)
        adopt() // only once the new seals are saved
      })
      setNotice({ text: 'The vault’s passcode is changed.', good: true })
      return
    }
    const { old } = await vault.openVault(passcode, [...(await lockedItems()), ...(await waitingSeals())])
    const kept = [...lockedElsewhere.current]
    lockedElsewhere.current.clear()
    for (const [id, { kind, body, version, copy }] of kept) {
      await enqueue.current(async () => {
        // Changed again since the save was refused: not this text's to write
        // over, so its copy stays, a separate locked note.
        if ((await items.get(id))?.version !== version) {
          setNotice('This note changed again on another device. What you typed is kept as a separate locked note.')
          return
        }
        const next = await items.update(id, body, { expectedVersion: version }).catch((error: unknown) => keepLocked(error, id, kind, body, true))
        // Saved, or kept again, as a copy of its own: this one is spent.
        await items.purge(copy)
        if (next !== null && idRef.current === id) versionRef.current = next
      })
    }
    // After, so a copy just spent isn't sealed, and sent, first.
    await guarded(() => items.sealCopies())
    // Made before Argon2id, a vault stayed on PBKDF2 for good: now its passcode is known, it's resealed with it (lib/vault `toArgon2id`).
    if (old) {
      await guarded(() =>
        afresh(async () => {
          const locked = await lockedItems()
          const moved = await vault.toArgon2id(passcode, locked)
          if (!moved) return
          await items.reseal(moved.sealed, locked, { moved: false })
          moved.adopt()
        }),
      )
    }
    if (ask.then === 'lock') await lockCurrent()
    if (idRef.current && sealedOpen === idRef.current) await select(idRef.current)
    // What was typed into a locked note before its passcode changed on another device opens only with the
    // passcode it was typed under: asked for, or the writer, given the new one, would never know to (the audit of 25 November, H2).
    // And it's sealed again only under the new one (items `sealCopies`): given the one before, the new one is asked for.
    if ((await waitingSeals()).length) {
      setNotice({ text: 'What you typed in a locked note before its passcode changed waits for the earlier passcode and the new one. Open the vault with the other one too to keep it.', action: { label: 'Open the vault', run: () => setVaultAsk({ mode: 'open', then: 'none' }) } })
    } else if (vault.checkPasscode(passcode)) {
      // Set before passcodes were asked to be longer and more than digits
      // (vault checkPasscode), it still opens the vault.
      setNotice('The vault’s passcode could be guessed from a copy of your library. Change it in Commands.')
    }
  }

  function guarded(action: () => Promise<unknown>) {
    return action().catch((error: unknown) => {
      console.error('Nib: storage action failed', error)
      setSaveFailed(true)
    })
  }

  async function restoreTrashed() {
    // Read before the save, not after (so not whenSaved): it's the document the banner is about that comes back, whatever opens meanwhile.
    const id = idRef.current
    if (!id) return
    await flush()
    await guarded(() => items.restore(id))
  }

  async function leaveTrashed() {
    // Flush first: these keystrokes were not the writer's delete, so they
    // belong in the trash copy rather than vanishing with the remount.
    await flush()
    resetToDraft()
  }

  // Another device changed the document on screen. If this one is not in the
  // middle of it — nothing pending, caret elsewhere — show the new text. If it
  // is, leave it: the next save meets the version sync bumped, and the
  // conflict path keeps both.
  async function refreshFromSync(ids: string[]) {
    const id = idRef.current
    if (!id || !ids.includes(id) || pending.current !== null) return
    if (caretInText()) return
    // Not a selection of its own: a sync pass ending must not cancel the
    // writer's click. But a click, or typing, while this opens wins.
    const selection = selections.current
    const overtaken = () => selection !== selections.current || idRef.current !== id || pending.current !== null
    // After any save of it still being written (a blur's, a moment ago): read before that landed, the other
    // device's text went on screen with this one's stored under it, and the next keystroke saved over it unseen.
    await enqueue.current(async () => {})
    if (overtaken()) return
    const item = await items.get(id)
    if (overtaken()) return
    if (!item) {
      resetToDraft()
      return
    }
    const readable = await items.opened(item)
    if (overtaken()) return
    seat(item, readable)
  }

  function changeKind(next: Kind) {
    flush() // saves under the outgoing kind
    setOpenKind(next)
    resetToDraft()
  }

  /**
   * `body` put in the document's place, the text it replaces kept in History first. Says whether it was: not into one
   * locked on another device since, which is said. `derived`, for a `body` worked out from `current`'s words (rewrite,
   * a passage brought back): `changed`, and nothing written, if the editor had more to say than `current` has, since
   * words worked out without it would be put over it (the check of the 12 December fixes).
   */
  async function putBack(id: string, current: Item | undefined, body: JSONContent, derived = false): Promise<boolean | 'changed'> {
    // Snapshot what is on screen first, so restoring is itself undoable.
    // Both revisions are forced and the write is told not to record, or the
    // save would fold into the snapshot and overwrite the draft.
    // Locked on another device while History was open: its versions are from before, in the clear, and put back
    // they'd be the locked note's text in its history again. The save itself refuses one locked in the moment since.
    const lockedSince = () => (setNotice('This note was locked on another device. Open it from the vault to change it.'), false)
    // What its editor said since `current` was read (an inbox capture, a group comment put in it): saved first, at its
    // own version, and so in the version kept of the text this replaces. Left to its timer, it was saved after this, at
    // this one's version, over it, and nothing said so (the audit of 2026-12-12, B5).
    if (idRef.current === id && pending.current) {
      await flush()
      const saved = await items.get(id)
      if (derived && JSON.stringify(saved?.body) !== JSON.stringify(current?.body)) return 'changed'
      current = saved
    }
    if (current && vault.isLocked(current)) return lockedSince()
    // The two stamped apart, after every version there is: written in the same millisecond, they came back in
    // either order, and the next save could fold into the text before, which was the restore undone for good.
    // `at + 1` is for what the editor says while these are written (shownAnew).
    const at = Math.max(Date.now(), ((await revisionStore.newest(id))?.createdAt ?? 0) + 1)
    if (current) await revisionStore.record(id, current.body, { force: true, now: at })
    const next = filterBodyImages(body)
    let version: number
    try {
      version = await items.update(id, next, { record: false, wasLocked: false })
    } catch (error) {
      if (error instanceof items.LockedElsewhere) return lockedSince()
      throw error
    }
    // As the version the restore made: the next save folds into it, as into any save's (db/revisions `record`).
    await revisionStore.record(id, next, { force: true, now: at + 2, version })
    // Another document opened during these writes: this one is restored, and what's on screen, with its version, stays that one's.
    const meanwhile = shownAnew(id, version, next)
    if (meanwhile) await revisionStore.record(id, meanwhile, { force: true, now: at + 1 })
    return true
  }

  /**
   * The document `id`, if it's still the one on screen, shown with words written to it from outside its editor
   * (putBack, rewrite), at `version`. Gives what the editor going said while they were written, still waiting to
   * be saved: it isn't saved over them, as it was at their version with nothing said (the audit of 2026-12-12, B5),
   * and is for the caller to keep.
   */
  function shownAnew(id: string, version: number, body: JSONContent): JSONContent | null {
    if (idRef.current !== id) return null
    // Read now, while its editor is the one on the page.
    const meanwhile = pending.current && written(pending.current)
    dropPending()
    versionRef.current = version
    showAnew(body)
    return meanwhile
  }

  /**
   * The document on screen, with words it's been given from outside its
   * editor. A fresh key every time: restoring the same revision twice must
   * still remount, or the editor keeps the text the restore just replaced and
   * writes it straight back on the next keystroke.
   */
  function showAnew(body: JSONContent) {
    restores.current += 1
    setDoc({ key: editorKey.restore(restores.current), body })
  }

  /**
   * Documents given new words from outside their editor, by a book's Replace
   * all (components/BookFind): what's typed saved first, then each read
   * afresh and `change`d, null leaving it as it is. Each is kept as a restore
   * keeps one (putBack), its words before in History; a locked one sealed,
   * with none, as a locked document keeps none. The one on screen is shown
   * with its new words. Gives each one changed, its words before and after
   * as stored; one that couldn't be written stops it there, and says so.
   */
  async function rewrite(ids: string[], change: (body: JSONContent, id: string) => JSONContent | null): Promise<Rewritten[]> {
    await flush()
    const done: Rewritten[] = []
    try {
      for (const id of ids) {
        let before: JSONContent | null = null
        // Read and changed again if its editor has more to say by the time it's written: three times, then written
        // as a restore is, what came since kept in History.
        for (let tries = 0; ; tries++) {
          // What the one on screen was given since the save above (an inbox capture, a group comment): saved first, so it's changed too.
          if (idRef.current === id && pending.current) await flush()
          const current = await items.get(id)
          const readable = current && (await items.opened(current))
          const after = readable && change(readable.body, id)
          if (!current || !readable || !after) break
          if (vault.isLocked(current)) {
            const version = await items.update(id, after)
            // Said to its editor while this was written: a locked note keeps no History, so it's a locked note of its own.
            const meanwhile = shownAnew(id, version, after)
            if (meanwhile) {
              await items.addCopy(current.kind, { body: meanwhile })
              await items.sealCopiesIfOpen()
              setNotice(KEPT_MEANWHILE)
            }
          } else if ((await putBack(id, current, after, tries < 3)) === 'changed') continue
          before = readable.body
          break
        }
        if (!before) continue
        const stored = await items.get(id)
        const now = stored && (await items.opened(stored))
        if (now) done.push({ id, before, after: now.body })
      }
    } catch (error) {
      console.error('Nib: could not rewrite a document', error)
      setSaveFailed(true)
    }
    return done
  }

  return {
    kind,
    activeId,
    doc,
    saveFailed,
    setSaveFailed,
    conflict,
    setConflict,
    sharedLocked,
    setSharedLocked,
    groupLocked,
    setGroupLocked,
    stopGroupLocked,
    sealedOpen,
    vaultAsk,
    setVaultAsk,
    /** The document on screen as of now, not as of this render. */
    currentId: () => idRef.current,
    /** Likewise: a tab just changed hasn't rendered yet. */
    currentKind: () => kindRef.current,
    /** And the key the open document's editor is made under: until React draws again, the editor on the page can be the last one's. */
    currentKey: () => keyRef.current,
    /** A draft with nothing written in it is all that's open: what the tabs kept on this device can take the place of. */
    idle: () => idRef.current === null && pending.current === null,
    keptAs,
    /** The editor on screen brings the keyboard up at once. */
    startTyping: doc.key === typingKey,
    /** The draft on screen was begun as a screenplay. */
    draftScreenplay,
    typeInDraft,
    seatDraft,
    dropPending,
    dropKept,
    flush,
    whenSaved,
    guarded,
    handleChange,
    select,
    resetToDraft,
    refreshFromSync,
    changeKind,
    restoreTrashed,
    leaveTrashed,
    putBack,
    rewrite,
    lockCurrent,
    unlockCurrent,
    closeVault,
    answerVault,
  }
}

export type OpenDocument = ReturnType<typeof useOpenDocument>

/** A document a book's Replace all changed (`rewrite`): its words before and after, as stored. */
export type Rewritten = { id: string; before: JSONContent; after: JSONContent }
