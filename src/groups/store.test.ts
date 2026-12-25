// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** The groups this writer is in (groups/store), kept on this device and merged with its other devices' through sync. */

const keychain = vi.hoisted(() => ({ value: null as string | null, ready: Promise.resolve(), get: vi.fn(), set: vi.fn(), remove: vi.fn() }))
vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true }))
vi.mock('../lib/keychain', () => ({ keychain }))

const G1 = 'A'.repeat(22)
const G2 = 'B'.repeat(22)
const membership = (group: string, at: number, extra = {}) => ({ group, key: 'a-key', member: 'a'.repeat(32), seed: 'a-seed', name: 'Ada', title: 'Thursday writers', joined: 1, at, ...extra })

beforeEach(() => {
  vi.resetModules()
  keychain.value = null
  keychain.ready = Promise.resolve()
  keychain.get.mockImplementation(async () => {
    await keychain.ready
    return { value: keychain.value }
  })
  keychain.set.mockImplementation(async ({ value }: { value: string }) => void (keychain.value = value))
})

describe('the groups this writer is in', () => {
  it('are kept in the Keychain, and said to sync when changed here', async () => {
    const store = await import('./store')
    const said = vi.fn()
    window.addEventListener(store.GROUPS_CHANGED, said)
    await store.keepMembership(membership(G1, 0))
    expect(store.liveGroups(store.readGroups()).map((one) => one.group)).toEqual([G1])
    expect(JSON.parse(keychain.value!)[G1].title).toBe('Thursday writers')
    expect(said).toHaveBeenCalledOnce()
    window.removeEventListener(store.GROUPS_CHANGED, said)
  })

  it('left, keep no key or seed, only that it was left, so other devices let go too', async () => {
    const store = await import('./store')
    await store.keepMembership(membership(G1, 0))
    await store.forgetMembership(G1)
    expect(store.liveGroups(store.readGroups())).toEqual([])
    const kept = JSON.parse(keychain.value!)[G1]
    expect([kept.key, kept.seed, typeof kept.left]).toEqual(['', '', 'number'])
  })

  it('merge group by group, the latest change winning: a leaving after a joining, a rejoining after a leaving', () => {
    return import('./store').then(({ mergeGroups }) => {
      const t = Date.now()
      const here = { [G1]: membership(G1, t + 5), [G2]: membership(G2, t + 2) }
      const there = { [G1]: membership(G1, t + 3, { title: 'older' }), [G2]: membership(G2, t + 4, { key: '', seed: '', left: t + 4 }) }
      const both = mergeGroups(here, there)
      expect(both[G1].at).toBe(t + 5)
      expect(both[G2].left).toBe(t + 4)
      const rejoined = mergeGroups(both, { [G2]: membership(G2, t + 9) })
      expect(rejoined[G2].left).toBeUndefined()
      // How far comments have been made notes, kept at the furthest either device got, whichever's kept.
      const told = mergeGroups({ [G1]: membership(G1, t + 5, { seen: 3 }) }, { [G1]: membership(G1, t + 1, { seen: 9 }) })
      expect([told[G1].at, told[G1].seen]).toEqual([t + 5, 9])
      // Left long ago: forgotten.
      expect(mergeGroups({ [G1]: membership(G1, 1, { key: '', seed: '', left: 1 }) }, {})).toEqual({})
    })
  })

  it('taken in from another device only once what this device kept is read, so none of it is lost', async () => {
    keychain.value = JSON.stringify({ [G1]: membership(G1, 1) })
    let ready!: () => void
    keychain.ready = new Promise((resolve) => (ready = resolve))
    const store = await import('./store')
    const taking = store.takeInGroups({ [G2]: membership(G2, 2) })
    ready()
    await taking
    expect(Object.keys(store.readGroups()).sort()).toEqual([G1, G2])
    expect(Object.keys(JSON.parse(keychain.value!)).sort()).toEqual([G1, G2])
  })

  it('kept in this page’s storage where the Keychain refuses them, and read back from there, so none is lost', async () => {
    keychain.set.mockRejectedValue(new Error('Keychain write failed (-34018).'))
    keychain.get.mockRejectedValue(new Error('Keychain read failed (-34018).'))
    localStorage.clear()
    const store = await import('./store')
    await store.keepMembership(membership(G1, 0))
    vi.resetModules()
    const again = await import('./store')
    await again.loadGroups()
    expect(again.liveGroups(again.readGroups()).map((one) => one.group)).toEqual([G1])
  })

  it('keep whom this writer blocked in each group, for every device of theirs, until unblocked or the group is left', async () => {
    const store = await import('./store')
    const [ben, cy] = ['b'.repeat(32), 'c'.repeat(32)]
    await store.keepMembership(membership(G1, 0))
    await store.blockMember(G1, ben, true)
    await store.blockMember(G1, cy, true)
    expect(JSON.parse(keychain.value!)[G1].blocked).toEqual([ben, cy])
    await store.blockMember(G1, ben, false)
    expect(store.readGroups()[G1].blocked).toEqual([cy])
    // Changed here, so it's the latest change, and goes to the writer's other devices.
    expect(store.readGroups()[G1].at).toBeGreaterThan(0)
    expect(store.asGroups({ [G1]: membership(G1, 1, { blocked: [cy] }) })![G1].blocked).toEqual([cy])
    expect(store.asGroups({ [G1]: membership(G1, 1, { blocked: ['not a member'] }) })![G1].blocked).toBeUndefined()
    await store.forgetMembership(G1)
    expect(store.readGroups()[G1].blocked).toBeUndefined()
  })

  // The audit of 2026-11-29 (Low 6): a group's name past 200 characters, which an owner's own build of Nib can give it,
  // had every member's device drop the group, and its key with it.
  it('never drop a group for its name: one too long is kept cut', async () => {
    const store = await import('./store')
    const long = 'T'.repeat(250)
    expect(store.asGroups({ [G1]: membership(G1, 1, { title: long }) })![G1]).toEqual(membership(G1, 1, { title: 'T'.repeat(200) }))
    expect(store.asGroups({ [G1]: membership(G1, 1, { title: 7 }) })![G1]).toEqual(membership(G1, 1, { title: '?' }))
    await store.keepMembership(membership(G1, 1, { title: long }))
    expect(store.readGroups()[G1].title).toBe('T'.repeat(200))
    expect(JSON.parse(keychain.value!)[G1].title).toBe('T'.repeat(200))
  })

  it('takes nothing that isn’t a membership', async () => {
    const { asGroups } = await import('./store')
    expect(asGroups({ [G1]: membership(G1, 1), nonsense: { group: 'x' }, [G2]: { ...membership(G2, 1), at: 'soon' } })).toEqual({ [G1]: membership(G1, 1) })
    expect(asGroups('nothing')).toBeUndefined()
  })
})

// Made on the server, its answer lost, and the screen begun again: a group no one could open, twice over, each
// holding one of the subscription's five (the owner's iPhone, build 64, 12 December).
describe('the group this device is making', () => {
  /** The Keychain by key, as the device's is; what's here outlives Nib being closed and opened (`vi.resetModules`). */
  const kept = new Map<string, string>()
  beforeEach(() => {
    kept.clear()
    localStorage.clear()
    keychain.get.mockImplementation(async ({ key }: { key: string }) => ({ value: kept.get(key) ?? null }))
    keychain.set.mockImplementation(async ({ key, value }: { key: string; value: string }) => void kept.set(key, value))
    keychain.remove.mockImplementation(async ({ key }: { key: string }) => void kept.delete(key))
  })

  it('is kept in the Keychain before it’s ever sent, and is the same one after Nib is closed and opened', async () => {
    const store = await import('./store')
    const first = await store.groupBeingMade()
    expect(first.group.id).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(JSON.parse(kept.get('nib-group-making')!)).toEqual(first)
    expect(await store.groupBeingMade()).toEqual(first)
    vi.resetModules()
    const reopened = await import('./store')
    expect(await reopened.groupBeingMade()).toEqual(first)
    // Not among the groups kept, and not sent to the writer's other devices.
    expect(reopened.readGroups()).toEqual({})
    expect(kept.has('nib-groups')).toBe(false)
  })

  it('once made and kept, or let go of, the next is another group', async () => {
    const store = await import('./store')
    const first = await store.groupBeingMade()
    await store.forgetMaking()
    expect(kept.has('nib-group-making')).toBe(false)
    const second = await store.groupBeingMade()
    expect(second.group.id).not.toBe(first.group.id)
    // Kept as a group, and Nib closed before it was let go of: never sent again as a new one, which would make it over.
    await store.keepMembership({ group: second.group.id, key: second.group.key, member: second.me.member, seed: second.me.seed, name: 'Ada', title: 'Thursday writers', joined: 1 })
    vi.resetModules()
    const reopened = await import('./store')
    const third = await reopened.groupBeingMade()
    expect(third.group.id).not.toBe(second.group.id)
    expect(JSON.parse(kept.get('nib-group-making')!)).toEqual(third)
  })

  it('is kept in the page’s storage where the Keychain refuses it, and anything that isn’t one is taken for none', async () => {
    keychain.set.mockRejectedValue(new Error('Keychain write failed (-34018).'))
    keychain.get.mockRejectedValue(new Error('Keychain read failed (-34018).'))
    const store = await import('./store')
    const first = await store.groupBeingMade()
    vi.resetModules()
    expect(await (await import('./store')).groupBeingMade()).toEqual(first)
    localStorage.setItem('nib-group-making', JSON.stringify({ group: { id: 'not an id', key: 'k' }, me: first.me }))
    vi.resetModules()
    expect((await (await import('./store')).groupBeingMade()).group.id).not.toBe('not an id')
  })
})

describe('the key a group is being joined with', () => {
  const kept = new Map<string, string>()
  beforeEach(() => {
    kept.clear()
    localStorage.clear()
    keychain.get.mockImplementation(async ({ key }: { key: string }) => ({ value: kept.get(key) ?? null }))
    keychain.set.mockImplementation(async ({ key, value }: { key: string; value: string }) => void kept.set(key, value))
    keychain.remove.mockImplementation(async ({ key }: { key: string }) => void kept.delete(key))
  })

  const A = 'g'.repeat(22)
  const B = 'h'.repeat(22)

  it('is kept before it’s sent and is the same after Nib is closed and opened, each group’s its own, until it’s let go of', async () => {
    const store = await import('./store')
    const first = await store.memberBeingJoined(A)
    expect(first.member).toMatch(/^[0-9a-f]{32}$/)
    expect(JSON.parse(kept.get('nib-group-joining')!)).toEqual({ [A]: first })
    vi.resetModules()
    const reopened = await import('./store')
    expect(await reopened.memberBeingJoined(A)).toEqual(first)
    // Another group is joined with another key, and the first group's is kept through it.
    const other = await reopened.memberBeingJoined(B)
    expect(other.member).not.toBe(first.member)
    expect(await reopened.memberBeingJoined(A)).toEqual(first)
    await reopened.forgetJoining(B)
    expect(JSON.parse(kept.get('nib-group-joining')!)).toEqual({ [A]: first })
    expect((await reopened.memberBeingJoined(B)).member).not.toBe(other.member)
    await reopened.forgetJoining(A)
    await reopened.forgetJoining(B)
    expect(kept.has('nib-group-joining')).toBe(false)
    // Not among the groups kept, nor sent to the writer's other devices.
    expect(kept.has('nib-groups')).toBe(false)
  })

  it('keeps no more than a few at once, the oldest let go of first; and anything kept that isn’t one is taken for none', async () => {
    const store = await import('./store')
    const ids = Array.from({ length: 10 }, (_, n) => String.fromCharCode(97 + n).repeat(22))
    const keys = []
    for (const id of ids) keys.push(await store.memberBeingJoined(id))
    expect(Object.keys(JSON.parse(kept.get('nib-group-joining')!) as object)).toEqual(ids.slice(2))
    expect(await store.memberBeingJoined(ids[9])).toEqual(keys[9])
    kept.set('nib-group-joining', JSON.stringify({ [A]: { member: 'not one', seed: 's', publicKey: 'p' }, 'not a group': keys[0] }))
    expect((await store.memberBeingJoined(A)).member).toMatch(/^[0-9a-f]{32}$/)
    expect(Object.keys(JSON.parse(kept.get('nib-group-joining')!) as object)).toEqual([A])
  })

  it('kept in the page’s storage while the Keychain refused one write, is the one joined with once the Keychain takes writes again', async () => {
    const store = await import('./store')
    const a = await store.memberBeingJoined(A)
    keychain.set.mockRejectedValueOnce(new Error('Keychain write failed (-25308).'))
    const b = await store.memberBeingJoined(B)
    expect((JSON.parse(localStorage.getItem('nib-group-joining')!) as Record<string, unknown>)[B]).toEqual(b)
    // The Keychain's own copy is the older one, without B: not what's gone by.
    expect(await store.memberBeingJoined(B)).toEqual(b)
    expect(await store.memberBeingJoined(A)).toEqual(a)
    // Written to the Keychain again, the page's copy is let go of: one place has it, the latest.
    const c = await store.memberBeingJoined('i'.repeat(22))
    expect(localStorage.getItem('nib-group-joining')).toBeNull()
    expect(JSON.parse(kept.get('nib-group-joining')!)).toEqual({ [A]: a, [B]: b, ['i'.repeat(22)]: c })
  })

})

// 1.21.0 (the owner's, 19 December): the one piece a writer shares without Nib Plus, remembered by this device.
describe('this device’s free share', () => {
  const KEY = 'nib-group-free-share'
  // The Keychain's two stores (NibKeychainPlugin): the lasting one stays through Nib being deleted and downloaded again.
  const kept = { lasting: new Map<string, string>(), other: new Map<string, string>() }
  const of = (lasting?: boolean) => (lasting ? kept.lasting : kept.other)
  const mark = { group: G1, member: 'a'.repeat(32), document: 'doc-1' }

  beforeEach(() => {
    kept.lasting.clear()
    kept.other.clear()
    keychain.get.mockImplementation(async ({ key, lasting }: { key: string; lasting?: boolean }) => ({ value: of(lasting).get(key) ?? null }))
    keychain.set.mockImplementation(async ({ key, value, lasting }: { key: string; value: string; lasting?: boolean }) => void of(lasting).set(key, value))
    keychain.remove.mockImplementation(async ({ key, lasting }: { key: string; lasting?: boolean }) => void of(lasting).delete(key))
  })

  it('is none until one is kept; then kept among the Keychain’s lasting entries, and there after Nib is put back', async () => {
    const store = await import('./store')
    await store.loadFreeShare()
    expect(store.readFreeShare()).toBeNull()
    await store.keepFreeShare(mark)
    expect(JSON.parse(kept.lasting.get(KEY)!)).toEqual(mark)
    // Not with the rest, which a new download of Nib starts without (the review of 19 December); nor among the groups, which sync.
    expect([...kept.other.keys()]).not.toContain(KEY)
    expect(kept.other.get('nib-groups') ?? '').not.toContain('doc-1')

    // Nib deleted and downloaded again: the lasting entries are all that's left.
    kept.other.clear()
    localStorage.clear()
    vi.resetModules()
    const again = await import('./store')
    expect(again.readFreeShare()).toBeNull()
    await again.loadFreeShare()
    expect(again.readFreeShare()).toEqual(mark)
  })

  it('is let go of from there too, when a first share was refused outright', async () => {
    const store = await import('./store')
    await store.keepFreeShare({ ...mark, unsure: true })
    expect(JSON.parse(kept.lasting.get(KEY)!)).toEqual({ ...mark, unsure: true })
    await store.keepFreeShare(null)
    expect(kept.lasting.has(KEY)).toBe(false)
    expect(store.readFreeShare()).toBeNull()
  })

  it('is for one document in one group, for as long as this writer is the same member of it', async () => {
    const store = await import('./store')
    await store.keepMembership(membership(G1, 0))
    await store.keepMembership(membership(G2, 0))
    const groups = store.readGroups()
    expect(store.freeShareOf(null, groups, 'doc-1')).toEqual({ first: true, here: true })
    expect(store.freeShareOf(mark, groups, 'doc-1')).toEqual({ first: false, here: G1 })
    expect(store.freeShareOf(mark, groups, 'doc-2')).toEqual({ first: false, here: null })
    expect(store.freeShareOf({ ...mark, over: true }, groups, 'doc-1')).toEqual({ first: false, here: null })
    // Joined again, with another key; or left.
    expect(store.freeShareOf({ ...mark, member: 'b'.repeat(32) }, groups, 'doc-1')).toEqual({ first: false, here: null })
    await store.forgetMembership(G1)
    expect(store.freeShareOf(mark, store.readGroups(), 'doc-1')).toEqual({ first: false, here: null })
    expect(store.freeShareOf({ ...mark, unsure: true }, store.readGroups(), 'doc-1')).toEqual({ first: false, here: null })
  })

  it('unsure, leaves it to the server: a first one begun is still the first, anywhere; one never known of, anything in its group', async () => {
    const store = await import('./store')
    await store.keepMembership(membership(G1, 0))
    await store.keepMembership(membership(G2, 0))
    const groups = store.readGroups()
    expect(store.freeShareOf({ ...mark, unsure: true }, groups, 'doc-1')).toEqual({ first: true, here: true })
    expect(store.freeShareOf({ ...mark, unsure: true }, groups, 'doc-2')).toEqual({ first: true, here: true })
    expect(store.freeShareOf({ ...mark, document: null, unsure: true }, groups, 'doc-2')).toEqual({ first: false, here: G1 })
    expect(store.freeShareOf({ ...mark, unsure: true, over: true }, groups, 'doc-1')).toEqual({ first: false, here: null })
  })

  it('ends for the piece it was, and only for that one', async () => {
    const store = await import('./store')
    await store.keepFreeShare(mark)
    await store.endFreeShare({ group: G2, member: mark.member }, 'doc-1')
    await store.endFreeShare({ group: G1, member: mark.member }, 'doc-2')
    await store.endFreeShare({ group: G1, member: 'b'.repeat(32) }, 'doc-1')
    expect(store.readFreeShare()).toEqual(mark)
    await store.endFreeShare({ group: G1, member: mark.member }, 'doc-1')
    expect(store.readFreeShare()).toEqual({ ...mark, over: true })
    expect(JSON.parse(kept.lasting.get(KEY)!)).toEqual({ ...mark, over: true })
  })

  it('reads anything that isn’t one as none', async () => {
    for (const bad of ['"used"', '{"group":7}', '[]', '{"group":"' + G1 + '","member":"x","document":"doc-1"}', '{"group":"' + G1 + '","member":"' + mark.member + '","document":7}', 'not json']) {
      vi.resetModules()
      kept.lasting.set(KEY, bad)
      const store = await import('./store')
      await store.loadFreeShare()
      expect(store.readFreeShare()).toBeNull()
    }
  })

  it('is read before one is kept over it: what’s there isn’t lost to something done before the Keychain answered', async () => {
    kept.lasting.set(KEY, JSON.stringify(mark))
    const store = await import('./store')
    // Asked at once, nothing read yet: it ends the one that's kept, not none.
    await store.endFreeShare({ group: G1, member: mark.member }, 'doc-1')
    expect(store.readFreeShare()).toEqual({ ...mark, over: true })
  })
})
