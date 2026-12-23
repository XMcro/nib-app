// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { JSONContent } from '@tiptap/react'

// A write held until the test lets it go, so another document can open while a restore is under way.
const write = vi.hoisted(() => ({ held: Promise.resolve() as Promise<void> }))
vi.mock('../db/items', async (importOriginal) => {
  const real = await importOriginal<typeof import('../db/items')>()
  return {
    ...real,
    update: async (...args: Parameters<typeof real.update>) => {
      await write.held
      return real.update(...args)
    },
  }
})

// The backup folder (lib/backupFolder), stood in for: whether a note just locked could be taken out of it.
const folder = vi.hoisted(() => ({ lockedOut: vi.fn(async (_id: string) => false) }))
vi.mock('./backupFolder', () => folder)

const { useOpenDocument } = await import('./useOpenDocument')
const { db } = await import('../db/db')
const items = await import('../db/items')
const { firstWords } = await import('./review')

const bodyOf = (text: string): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const textOf = (body?: JSONContent) => body?.content?.[0]?.content?.[0]?.text

beforeEach(async () => {
  await db.items.clear()
  await db.revisions.clear()
  write.held = Promise.resolve()
})

describe('useOpenDocument', () => {
  // A book's Replace all (components/BookFind), with the writer's last words in the one on screen not yet saved.
  it('rewrites documents with what was just typed in the one on screen, shows it its new words, and keeps each one’s before in History', async () => {
    await items.create('page', bodyOf('A, Mara'), { id: 'a' })
    await items.create('page', bodyOf('B, Mara'), { id: 'b' })
    const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
    await act(() => result.current.select('a'))
    act(() => result.current.handleChange(bodyOf('A, Mara typed')))

    const swap = (body: JSONContent) => bodyOf(textOf(body)!.replace('Mara', 'Maren'))
    let changed: Awaited<ReturnType<typeof result.current.rewrite>> = []
    await act(async () => void (changed = await result.current.rewrite(['a', 'b'], swap)))

    expect(changed.map(({ id, before, after }) => [id, textOf(before), textOf(after)])).toEqual([
      ['a', 'A, Mara typed', 'A, Maren typed'],
      ['b', 'B, Mara', 'B, Maren'],
    ])
    expect(textOf((await items.get('a'))!.body)).toBe('A, Maren typed')
    expect(textOf(result.current.doc.body)).toBe('A, Maren typed')
    expect((await db.revisions.where('itemId').equals('a').toArray()).map((revision) => textOf(revision.body))).toContain('A, Mara typed')

    // Typed on, it saves over its new words, at their version: no conflict.
    act(() => result.current.handleChange(bodyOf('A, Maren typed on')))
    await act(() => result.current.flush())
    expect(textOf((await items.get('a'))!.body)).toBe('A, Maren typed on')
    expect(result.current.conflict).toBeNull()
  })

  // The restored text went on screen under the document just opened, and the next keystroke saved it there.
  it('keeps a restore off a document opened during its writes', async () => {
    await items.create('note', bodyOf('A'), { id: 'a' })
    await items.create('note', bodyOf('B'), { id: 'b' })
    const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
    await act(() => result.current.select('a'))

    let release = () => {}
    write.held = new Promise<void>((resolve) => (release = resolve))
    const restoring = result.current.putBack('a', await items.get('a'), bodyOf('RESTORED'))
    await act(() => result.current.select('b'))
    await act(async () => {
      release()
      await restoring
    })

    expect(textOf((await items.get('a'))!.body)).toBe('RESTORED')
    expect(result.current.activeId).toBe('b')
    expect(textOf(result.current.doc.body)).toBe('B')

    // Saved at B's own version, not at the one the restore gave A.
    act(() => result.current.handleChange(bodyOf('B, typed')))
    await act(() => result.current.flush())
    expect(textOf((await items.get('b'))!.body)).toBe('B, typed')
    expect(result.current.conflict).toBeNull()
  })

  // The audit of 12 December (B5): something put into the editor from outside it (an inbox capture, a group comment)
  // as History puts a version back. Its save, still waiting, was written at the restore's version, over the restore:
  // the screen showed the version put back, and the library, and every other device, the words from before it.
  describe('what the editor said just as a version is put back', () => {
    const opened = () => renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
    const history = async () => (await db.revisions.where('itemId').equals('a').sortBy('createdAt')).map((revision) => textOf(revision.body))
    const aWhile = () => act(() => new Promise((resolve) => setTimeout(resolve, 500)))

    it('is saved first, and kept in History as what the restore replaced, which stays put back', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = opened()
      await act(() => result.current.select('a'))
      const current = await items.get('a')
      act(() => result.current.handleChange(bodyOf('A, and a capture')))
      await act(() => result.current.putBack('a', current, bodyOf('RESTORED')))
      await aWhile()

      expect(textOf((await items.get('a'))!.body)).toBe('RESTORED')
      expect(textOf(result.current.doc.body)).toBe('RESTORED')
      expect(result.current.conflict).toBeNull()
      expect((await history()).slice(-2)).toEqual(['A, and a capture', 'RESTORED'])
    })

    it('while it’s being written is kept in History before it, and isn’t written over it', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = opened()
      await act(() => result.current.select('a'))
      let release = () => {}
      write.held = new Promise<void>((resolve) => (release = resolve))
      const restoring = result.current.putBack('a', await items.get('a'), bodyOf('RESTORED'))
      act(() => result.current.handleChange(bodyOf('A, and a capture')))
      await act(async () => {
        release()
        await restoring
      })
      await aWhile()

      expect(textOf((await items.get('a'))!.body)).toBe('RESTORED')
      expect(textOf(result.current.doc.body)).toBe('RESTORED')
      expect(result.current.conflict).toBeNull()
      expect((await history()).slice(-3)).toEqual(['A', 'A, and a capture', 'RESTORED'])

      // Typed on, it saves over the version put back, at its version.
      act(() => result.current.handleChange(bodyOf('RESTORED, typed on')))
      await act(() => result.current.flush())
      expect(textOf((await items.get('a'))!.body)).toBe('RESTORED, typed on')
      expect(result.current.conflict).toBeNull()
    })

    // Replace all's new words are worked out from the chapter as read: given a capture just after, it was saved first,
    // then written over by words worked out without it, and only History had it (the check of the 12 December fixes).
    it('just after Replace all read its chapter is in the chapter it writes, changed with the rest', async () => {
      await items.create('page', bodyOf('A, Mara'), { id: 'a' })
      const { result } = opened()
      await act(() => result.current.select('a'))
      let given = false
      await act(() =>
        result.current.rewrite(['a'], (body) => {
          if (!given) result.current.handleChange(bodyOf('A, Mara, and a capture by Mara'))
          given = true
          return bodyOf(textOf(body)!.replaceAll('Mara', 'Maren'))
        }),
      )
      await aWhile()

      expect(textOf((await items.get('a'))!.body)).toBe('A, Maren, and a capture by Maren')
      expect(textOf(result.current.doc.body)).toBe('A, Maren, and a capture by Maren')
      expect(result.current.conflict).toBeNull()
    })

    it('just as a passage is brought back says the text changed, and the passage isn’t put over it', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = opened()
      await act(() => result.current.select('a'))
      const current = await items.get('a')
      act(() => result.current.handleChange(bodyOf('A, and a capture')))
      let put: boolean | 'changed' = true
      await act(async () => void (put = await result.current.putBack('a', current, bodyOf('A, with a passage back'), true)))
      await aWhile()

      expect(put).toBe('changed')
      expect(textOf((await items.get('a'))!.body)).toBe('A, and a capture')
    })

    // A book's Replace all, over a locked chapter on screen: it keeps no History, so what came meanwhile is a note of its own.
    it('in a locked one while Replace all writes it is a separate locked note, and the words replaced stay', async () => {
      const vault = await import('./vault')
      await vault.openVault('harbour lights', [])
      await items.create('page', bodyOf('A, Mara'), { id: 'a' })
      await items.lock('a', bodyOf('A, Mara'), 1)
      const setNotice = vi.fn()
      const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
      await act(() => result.current.select('a'))
      let release = () => {}
      write.held = new Promise<void>((resolve) => (release = resolve))
      const rewriting = result.current.rewrite(['a'], (body) => bodyOf(textOf(body)!.replace('Mara', 'Maren')))
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
      act(() => result.current.handleChange(bodyOf('A, Mara, and a capture')))
      await act(async () => {
        release()
        await rewriting
      })
      await act(() => new Promise((resolve) => setTimeout(resolve, 500)))

      expect(textOf((await items.opened((await items.get('a'))!))!.body)).toBe('A, Maren')
      expect(textOf(result.current.doc.body)).toBe('A, Maren')
      const copies = (await items.listAll()).filter((item) => item.id !== 'a')
      expect(copies).toHaveLength(1)
      expect(textOf((await items.opened(copies[0]))!.body)).toBe('A, Mara, and a capture')
      expect(JSON.stringify(await items.listAll())).not.toContain('capture')
      expect(setNotice).toHaveBeenCalledWith(expect.stringMatching(/separate locked note/))
      vault.closeVault()
    })
  })

  describe('what a document left for another is kept as', () => {
    const opened = () => renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))

    it('is the version it was last saved at, said once, to the editor that was on screen', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      await items.create('note', bodyOf('B'), { id: 'b' })
      const { result } = opened()
      await act(() => result.current.select('a'))
      const was = result.current.doc.key
      act(() => result.current.handleChange(bodyOf('A, typed')))
      await act(() => result.current.select('b'))
      expect(result.current.keptAs(result.current.doc.key)).toBeNull()
      expect(result.current.keptAs(was)).toEqual({ key: 'a:2', id: 'a' })
      expect(result.current.keptAs(was)).toBeNull()
      // And is what it's opened as when it's come back to.
      await act(() => result.current.select('a'))
      expect(result.current.doc.key).toBe('a:2')
    })

    it('is said for a new draft too, and for a draft once it has been saved', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = opened()
      await act(() => result.current.select('a'))
      const was = result.current.doc.key
      act(() => result.current.resetToDraft())
      expect(result.current.keptAs(was)).toEqual({ key: 'a:1', id: 'a' })
      const draft = result.current.doc.key
      act(() => result.current.handleChange(bodyOf('New')))
      await act(() => result.current.select('a'))
      const made = (await items.listAll()).find((item) => item.id !== 'a')!
      expect(result.current.keptAs(draft)).toEqual({ key: `${made.id}:1`, id: made.id })
    })

    // For a review, whose moment is a new document's first words (lib/review): typed here, not opened or made elsewhere.
    it('knows a draft saved as a document was made here, and not a document opened', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = opened()
      act(() => result.current.handleChange(bodyOf('New')))
      await act(() => result.current.select('a'))
      const made = (await items.listAll()).find((item) => item.id !== 'a')!
      expect(firstWords('a')).toBe(false)
      expect(firstWords(made.id)).toBe(true)
    })

    it('is nothing for a draft never saved, or a document opened again as it changed', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = opened()
      const draft = result.current.doc.key
      await act(() => result.current.select('a'))
      expect(result.current.keptAs(draft)).toBeNull()
      const was = result.current.doc.key
      await items.update('a', bodyOf('A, changed elsewhere'))
      await act(() => result.current.select('a'))
      expect(result.current.doc.key).toBe('a:2')
      expect(result.current.keptAs(was)).toBeNull()
    })

    // Its words would outlast the vault being shut.
    it('is nothing for a locked document', async () => {
      const vault = await import('./vault')
      await items.create('note', bodyOf('A'), { id: 'a' })
      await items.create('note', bodyOf('B'), { id: 'b' })
      await vault.openVault('harbour lights', [])
      await items.lock('a', bodyOf('A'), 1)
      const { result } = opened()
      await act(() => result.current.select('a'))
      expect(textOf(result.current.doc.body)).toBe('A')
      const was = result.current.doc.key
      await act(() => result.current.select('b'))
      expect(result.current.keptAs(was)).toBeNull()
      vault.closeVault()
    })
  })

  // The audit of 12 December (S1): a note locked stayed in the backup folder, words, past versions and all, till the next day's backup.
  it('takes a note just locked out of the backup folder at once, and says so if it couldn’t, the lock standing', async () => {
    const vault = await import('./vault')
    await vault.openVault('harbour lights', [])
    await items.create('note', bodyOf('Dear diary'), { id: 'a' })
    const setNotice = vi.fn()
    const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
    await act(() => result.current.select('a'))
    folder.lockedOut.mockResolvedValueOnce(true)
    await act(() => result.current.lockCurrent())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(folder.lockedOut).toHaveBeenCalledExactlyOnceWith('a')
    expect(vault.isLocked((await items.get('a'))!)).toBe(true)
    expect(setNotice).toHaveBeenLastCalledWith(expect.stringMatching(/backup folder/))
    vault.closeVault()
  })

  // Seen in the audit of 25 November: a link opening B (a widget, a Shortcut) moves which document is open at once,
  // while A's editor stays on the page until React draws again. What A's editor said in that moment (a keystroke,
  // or an inbox capture put into it) was saved into B, as B, with nothing to say so: B's words were gone.
  it('saves what the editor being left says after another document is chosen into its own document, not the new one', async () => {
    await items.create('note', bodyOf('A text'), { id: 'a' })
    await items.create('note', bodyOf('B text'), { id: 'b' })
    const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
    await act(() => result.current.select('a'))
    const aKey = result.current.currentKey()
    await act(async () => {
      await result.current.select('b')
      result.current.handleChange(bodyOf('A text, and more'), aKey)
    })
    await act(() => result.current.flush())
    expect(textOf((await items.get('b'))!.body)).toBe('B text')
    expect(textOf((await items.get('a'))!.body)).toBe('A text, and more')
    expect(result.current.conflict).toBeNull()
    // And B's own typing still goes to B.
    await act(async () => result.current.handleChange(bodyOf('B text, then more'), result.current.currentKey()))
    await act(() => result.current.flush())
    expect(textOf((await items.get('b'))!.body)).toBe('B text, then more')
  })

  // Seen in the audit of 25 November: a document deleted for good elsewhere (the Trash emptied on another device, or in
  // another window) while it was open here refused every save, and the words typed since were on the screen alone.
  describe('a document deleted for good elsewhere while it’s open here', () => {
    it('keeps what’s typed as a new one, says so, and saves on into that', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const setNotice = vi.fn()
      const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
      await act(() => result.current.select('a'))
      await items.purge('a')
      act(() => result.current.handleChange(bodyOf('A, typed')))
      await act(() => result.current.flush())
      expect(result.current.saveFailed).toBe(false)
      const [kept] = await items.listAll()
      expect(textOf(kept.body)).toBe('A, typed')
      expect(setNotice).toHaveBeenCalledWith(expect.stringMatching(/deleted for good/))

      act(() => result.current.handleChange(bodyOf('A, typed on')))
      await act(() => result.current.flush())
      expect(await items.listAll()).toHaveLength(1)
      expect(textOf((await items.get(kept.id))!.body)).toBe('A, typed on')
      expect(result.current.saveFailed).toBe(false)
    })

    it('makes one new note of two saves queued before the first was refused, with the later words', async () => {
      await items.create('note', bodyOf('A'), { id: 'a' })
      const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
      await act(() => result.current.select('a'))
      await items.purge('a')
      await act(async () => {
        result.current.handleChange(bodyOf('A, typed'))
        const first = result.current.flush()
        result.current.handleChange(bodyOf('A, typed and more'))
        const second = result.current.flush()
        await Promise.all([first, second])
      })
      expect(result.current.saveFailed).toBe(false)
      const all = await items.listAll()
      expect(all.map((item) => textOf(item.body))).toEqual(['A, typed and more'])
    })

    it('keeps what’s typed into a locked one as a separate locked note, the latest of it, and never in the clear', async () => {
      const vault = await import('./vault')
      await vault.openVault('harbour lights', [])
      await items.create('note', bodyOf('A'), { id: 'a' })
      await items.lock('a', bodyOf('A'), 1)
      const setNotice = vi.fn()
      const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
      await act(() => result.current.select('a'))
      await items.purge('a')
      act(() => result.current.handleChange(bodyOf('A, secret')))
      await act(() => result.current.flush())
      act(() => result.current.handleChange(bodyOf('A, secret and more')))
      await act(() => result.current.flush())
      expect(result.current.saveFailed).toBe(false)
      expect(setNotice).toHaveBeenCalledWith(expect.stringMatching(/deleted for good/))
      const all = await items.listAll()
      expect(all).toHaveLength(1)
      expect(JSON.stringify(all)).not.toContain('secret')
      expect(textOf((await items.opened(all[0]))!.body)).toBe('A, secret and more')
      vault.closeVault()
    })
  })

  // Seen in the audit of 25 November: a vault made before Argon2id stayed on PBKDF2 for good, however often its passcode was given.
  it('reseals a vault from before Argon2id with it once its passcode has opened it, under the same passcode, its time left as it was', async () => {
    const vault = await import('./vault')
    const { fromBase64url } = await import('../../worker/base64')
    // Sealed by Nib 1.10.02, with PBKDF2, under the passcode "tide" (lib/vault.test).
    const before = {
      salt: 'gJZGG155czZXOC69NCe8wg',
      sealed: 'd_au8mQrHpBkfMIoKrlYjwA4RJ_wfi_GJlhi05S86_hte5NawbLCck0Ep0ffa1R0RnuEg0pUEstCsK-lIT-_4YoIo33uk5IUP6EZCSa7DeECp39i-CxJ1sQs-C2K1HGSghVIyJ-QVso0KQG1frQnKk0bDPZ3wrkxdCPEdlrqTUhQtFR3',
    }
    await db.items.add({ id: 'doc-1', kind: 'note', body: vault.LOCKED_BODY, version: 1, rev: 1, createdAt: 1, updatedAt: 2, vault: before })
    const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
    act(() => result.current.setVaultAsk({ mode: 'open', then: 'none' }))
    await act(() => result.current.answerVault('tide'))
    const note = (await items.get('doc-1'))!
    expect(note.vault!.salt).not.toBe(before.salt)
    expect(fromBase64url(note.vault!.salt)[0]).toBe(0xa2) // Argon2id's (lib/vault `newSalt`)
    // Sent by sync, and against an edit made meanwhile under the passcode as it was sealed, it stays (sync/engine).
    expect(note.rev).toBeGreaterThan(1)
    expect(note.vault!.nth).toBe(1)
    expect(note.updatedAt).toBe(2)
    // Another device opens it with the passcode it has.
    vault.closeVault()
    await vault.openVault('tide', [{ id: 'doc-1', vault: note.vault! }])
    expect(textOf((await vault.unseal('doc-1', note.vault!))!)).toBe('Sealed before eight')
    vault.closeVault()
  })

  // Seen in the audit of 25 November: an edit to a locked note waiting here, kept by sync as a copy under the
  // passcode it was typed under, after the passcode changed. Neither passcode opened it, and it was never sent.
  describe('a copy of a locked note, sealed under an earlier passcode', () => {
    const P1 = 'harbour lights at dusk'
    const P2 = 'a different passcode now'
    async function lockedWithCopy() {
      const vault = await import('./vault')
      await vault.openVault(P1, [])
      await items.create('note', bodyOf('chapter one'), { id: 'a' })
      await items.lock('a', bodyOf('chapter one'), 1)
      // The edit sync kept as a copy: its seal is the note's, under the passcode it was typed under.
      await db.items.add({ id: 'copy', kind: 'note', body: vault.LOCKED_BODY, version: 1, rev: 1, createdAt: 1, updatedAt: 1, unsealed: { vault: await vault.seal('a', bodyOf('the new scene')), from: 'a' } })
      return vault
    }

    // Not sealed then under the passcode it was typed under, which the other devices, given the new one, wouldn't open
    // (the audit of 25 November): it waits for the new one too, and goes under that.
    it('opens with the passcode it was typed under, after the passcode changed on another device, and goes under the new one once that is given too', async () => {
      const vault = await lockedWithCopy()
      // The other device's change, here by sync: the note resealed under the new passcode.
      const note = (await items.get('a'))!
      const { sealed } = await vault.changePasscode(P2, [{ id: 'a', vault: note.vault! }])
      await items.reseal(sealed)
      vault.closeVault()
      const setNotice = vi.fn()
      const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
      act(() => result.current.setVaultAsk({ mode: 'open', then: 'none' }))
      await act(() => result.current.answerVault(P1))
      expect((await items.get('copy'))!.unsealed).toBeDefined()
      expect(setNotice).toHaveBeenLastCalledWith(expect.objectContaining({ text: expect.stringMatching(/earlier passcode and the new one/) }))
      act(() => result.current.setVaultAsk({ mode: 'open', then: 'none' }))
      await act(() => result.current.answerVault(P2))
      const copy = (await items.get('copy'))!
      expect(copy.unsealed).toBeUndefined()
      expect(copy.vault!.salt).toBe(sealed.get('a')!.salt)
      expect(textOf((await items.opened(copy))!.body)).toBe('the new scene')
      vault.closeVault()
    })

    it('says so when the vault is opened with the new passcode, and the earlier one then keeps it', async () => {
      const vault = await lockedWithCopy()
      const note = (await items.get('a'))!
      const { sealed } = await vault.changePasscode(P2, [{ id: 'a', vault: note.vault! }])
      await items.reseal(sealed)
      vault.closeVault()
      const setNotice = vi.fn()
      const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
      // As the other device now asks: the new passcode. It opens the note, not the copy.
      act(() => result.current.setVaultAsk({ mode: 'open', then: 'none' }))
      await act(() => result.current.answerVault(P2))
      expect((await items.get('copy'))!.unsealed).toBeDefined()
      const said = setNotice.mock.calls.at(-1)?.[0] as { text: string; action: { label: string; run: () => void } }
      expect(said.text).toMatch(/earlier passcode/)
      act(() => said.action.run())
      expect(result.current.vaultAsk).toEqual({ mode: 'open', then: 'none' })
      await act(() => result.current.answerVault(P1))
      expect(textOf((await items.opened((await items.get('copy'))!))!.body)).toBe('the new scene')
      vault.closeVault()
    })

    it('stops this device’s own passcode change while it can’t be opened, rather than strand it', async () => {
      const vault = await lockedWithCopy()
      // Open to the new passcode only: as after a change made elsewhere, the copy's passcode not given here.
      const note = (await items.get('a'))!
      const { sealed, adopt } = await vault.changePasscode(P2, [{ id: 'a', vault: note.vault! }])
      await items.reseal(sealed)
      adopt()
      const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
      act(() => result.current.setVaultAsk({ mode: 'change', then: 'none' }))
      await expect(act(() => result.current.answerVault('yet another passcode, longer'))).rejects.toThrow(/earlier passcode/)
      // Still openable with the passcode it was typed under, and kept under the new one.
      vault.closeVault()
      act(() => result.current.setVaultAsk({ mode: 'open', then: 'none' }))
      await act(() => result.current.answerVault(P1))
      act(() => result.current.setVaultAsk({ mode: 'open', then: 'none' }))
      await act(() => result.current.answerVault(P2))
      expect(textOf((await items.opened((await items.get('copy'))!))!.body)).toBe('the new scene')
      vault.closeVault()
    })
  })
})


describe('a document that can’t be opened', () => {
  // The audit of 2026-11-29: it was said as "Can’t save to this device", which it isn't, and that stayed up.
  it('is said as that, and not as a save that failed', async () => {
    const id = await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tides' }] }] })
    const setNotice = vi.fn()
    const { result } = renderHook(() => useOpenDocument({ setNotice, filingRef: { current: {} }, onDraft: vi.fn() }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const refused = vi.spyOn(db.items, 'get').mockRejectedValueOnce(new Error('The document couldn’t be read.'))
    await act(async () => result.current.select(id))
    expect(setNotice).toHaveBeenCalledWith('Nib couldn’t open that. Try again.')
    expect(result.current.saveFailed).toBe(false)
    refused.mockRestore()
  })

  // A note from a folder's own template, opened by New to type into (App): ready to type then, and only then.
  it('opens a document to type into only when asked: opened again later, it waits to be tapped', async () => {
    const made = await items.create('note', bodyOf('SCENE'))
    const other = await items.create('note', bodyOf('Another'))
    const { result } = renderHook(() => useOpenDocument({ setNotice: vi.fn(), filingRef: { current: {} }, onDraft: vi.fn() }))
    await act(() => result.current.select(made, { typing: true }))
    expect(result.current.startTyping).toBe(true)
    await act(() => result.current.select(other))
    expect(result.current.startTyping).toBe(false)
    await act(() => result.current.select(made))
    expect(result.current.doc.key.startsWith(made)).toBe(true)
    expect(result.current.startTyping).toBe(false)
  })
})
