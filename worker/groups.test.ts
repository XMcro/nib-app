import { describe, expect, it, vi } from 'vitest'
import { frontDoor, type Routes } from './door'
import { COMMENTS_FOR, COUNT_COMMENTS, Group, GROUP_IDLE_MS, LIST_PIECES, groupRequests, Invite, inviteRequests, OWED_RETRY_MS, retireGroup, type GroupEffects, type InviteRequests } from './group'
import { handleGroups, INVITE_HEADERS, INVITE_LOOKUPS_PER_DAY, type GroupDeps } from './groups'
import type { Claims } from './jws'
import { FreeQuota, quotaRequests } from './quota'
import { bodyHash, groupMessage, memberOf } from './signing'
import { MAX_GROUPS, MAX_MEMBERS_PAID, MEMBER_IDLE_MS, NEW_GROUPS_PER_DAY, Subscriber, subscriberRequests, type SubscriberRequests } from './subscriber'
import { sha256 } from './http'
import type { Sql } from './library'
import { Refused } from './answer'
import { sqlite } from './testing'
import { COMMENTS_PAGE, FREE_SHARE_USED, GROUP_REFUSED, INVITE_DAYS, MAX_COMMENTS_PER_MEMBER, MAX_COMMENTS_PER_PIECE, MAX_MEMBERS, MAX_PIECES_PER_MEMBER } from './wire.mjs'

/**
 * Writing groups' membership, through the front door, wired to real Group, Invite, Subscriber and quota objects in
 * memory as index.ts wires Durable Objects. A member is a fresh Ed25519 key that signs each request. Receipts are
 * "valid-until-<ms>" or "lapsed"; the clock is the test's.
 */

const DAY = 86_400_000
const GROUP = 'G'.repeat(22)
const OTHER_GROUP = 'H'.repeat(22)
const INVITE = 'a'.repeat(32)
const PROOF = 'the-invite-proof'
const ENVELOPE = Buffer.from('sealed group key and id').toString('base64')
const NAME = Buffer.from('a sealed name').toString('base64')
const TITLE = Buffer.from('a sealed group name').toString('base64')

function server() {
  const clock = { now: Date.UTC(2027, 0, 1) }
  // The kill switch and the blocked groups, as the Worker's variables are: changed between requests by a test. `down`:
  // the invite and subscription objects a group asks of, unreachable for now, as a Durable Object can be.
  // `held`: their answers held back until it settles, so that requests meet as they can in a Durable Object.
  // `making`: a group's own object, as it's made, unreachable, or making it and its answer lost on the way back.
  // `sharing`: a group's own object unreachable as a piece is shared. `setting`: an invite's object asked to set one,
  // its answer held until this settles, and none if it rejects. `limit`: each member's requests of a group a minute,
  // as Cloudflare's rate limit counts them (`limited`, worker/index); null for none.
  const switches = { off: false, blocked: [] as string[], down: false, held: null as Promise<void> | null, making: null as null | 'unreachable' | 'lost', sharing: false, setting: null as Promise<void> | null, limit: null as number | null }
  const limited = new Map<string, number>()
  const counting = { member: null as string | null, held: Promise.resolve() }
  const unreachable = new Proxy({}, { get: (_, name) => (name === 'then' ? undefined : async () => Promise.reject(new Error('The object couldn’t be reached.'))) })
  const groups = new Map<string, Group>()
  const invites = new Map<string, Invite>()
  const subscribers = new Map<string, Subscriber>()
  const quotas = new Map<string, FreeQuota>()
  const alarms = new Map<string, number | null>()
  // Each object's own database, to see what it's left holding.
  const sqls = new Map<string, Sql>()
  const db = (name: string) => sqls.get(name) ?? sqls.set(name, sqlite()).get(name)!
  // Its own tables, not SQLite's (`sqlite_sequence`, empty once they're dropped; the object's `deleteAll` takes it, worker/index).
  const tables = (name: string) => (sqls.get(name)?.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name") ?? []).map((row) => String(row.name))
  // Notifications sent, as Apple would be asked to (worker/apns): to which devices, of what.
  const pushed: { what: string; devices: { token: string; sandbox: boolean }[] }[] = []
  const subscriber: GroupDeps['subscriber'] = (key) => subscriberRequests(subscribers.get(key) ?? subscribers.set(key, new Subscriber(sqlite())).get(key)!, () => clock.now)
  const invite: GroupDeps['invite'] = (id) =>
    inviteRequests(invites.get(id) ?? invites.set(id, new Invite(db(`invite ${id}`))).get(id)!, () => clock.now, { alarm: async (at) => void alarms.set(`invite ${id}`, at) })
  const effects = (id: string): GroupEffects => ({
    alarm: async (at) => void alarms.set(id, at),
    invite: (key) => {
      if (switches.down) return unreachable as InviteRequests
      const [asked, held] = [invite(key), switches.setting]
      return held ? { ...asked, set: async (...args: Parameters<InviteRequests['set']>) => (await held, asked.set(...args)) } : asked
    },
    limited: async (member) => {
      // The count taking its time for one member, as the call to Cloudflare's does: the object answers others meanwhile.
      if (counting.member === member) await counting.held
      if (switches.limit === null) return false
      const n = (limited.get(`${id} ${member}`) ?? 0) + 1
      limited.set(`${id} ${member}`, n)
      return n > switches.limit
    },
    subscriber: (key) => {
      if (switches.down) return unreachable as SubscriberRequests
      const asked = subscriber(key)
      return { ...asked, releaseGroup: async (...args: Parameters<SubscriberRequests['releaseGroup']>) => (await switches.held, asked.releaseGroup(...args)) }
    },
    push: (devices, what) => void pushed.push({ what, devices: [...devices].sort((a, b) => a.token.localeCompare(b.token)) }),
  })
  const groupOf = (id: string) => groups.get(id) ?? groups.set(id, new Group(db(`group ${id}`))).get(id)!
  const group: GroupDeps['group'] = (id) => {
    const asked = groupRequests(groupOf(id), () => clock.now, effects(id))
    if (switches.sharing) return { ...asked, share: async () => Promise.reject(new Error('The object couldn’t be reached.')) }
    if (switches.making === null) return asked
    const lost = switches.making === 'lost'
    return {
      ...asked,
      create: async (...args: Parameters<typeof asked.create>) => {
        if (lost) await asked.create(...args)
        throw new Error('The object couldn’t be reached.')
      },
    }
  }
  const verify = async (jws: string): Promise<Claims> => {
    if (jws === 'lapsed') return { originalTransactionId: 'lapsed', expiresAt: clock.now - 30 * DAY, purchasedAt: clock.now - 60 * DAY } as Claims
    const until = Number(/^valid-until-(\d+)(?:-buyer-[a-z]+)?$/.exec(jws)?.[1])
    if (!until) throw new Error('not a receipt')
    return { originalTransactionId: `buyer-${jws.split('-buyer-')[1] ?? 'one'}`, expiresAt: until, purchasedAt: clock.now - DAY } as Claims
  }
  const deps: GroupDeps = {
    group,
    invite,
    subscriber,
    quota: (key) => quotaRequests(quotas.get(key) ?? quotas.set(key, new FreeQuota(sqlite())).get(key)!, { alarm: async () => {} }, () => clock.now),
    secret: 'the-secret',
    verify,
    get off() {
      return switches.off
    },
    get blocked() {
      return switches.blocked
    },
    now: () => clock.now,
  }
  const nothing = async () => new Response(null, { status: 599 })
  const routes: Routes = {
    assets: nothing,
    notifications: nothing,
    shares: nothing,
    coins: nothing,
    counts: nothing,
    feedback: nothing,
    inbox: nothing,
    alarms: nothing,
    sweeps: nothing,
    sync: nothing,
    groups: (request) => handleGroups(request, deps),
  }
  const send = async (request: Request) => {
    const answer = await frontDoor(request, routes)
    return { status: answer.status, body: (await answer.json().catch(() => null)) as Record<string, unknown> }
  }
  // An idle group's alarm, gone off: as GroupObject's does.
  const ring = (id: string) => retireGroup(groupOf(id), clock.now, effects(id))
  return { clock, send, alarms, ring, groups, invites, subscribers, switches, pushed, tables, db, limited, counting }
}

type Member = { key: string; member: string; sign: CryptoKey }

async function newMember(): Promise<Member> {
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const key = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url')
  return { key, member: await memberOf(key), sign: pair.privateKey }
}

/** A request from `who`, signed as the app signs one (src/groups), at `time`. */
async function signed(who: Member, method: string, path: string, body?: unknown, { time, group = GROUP, ip = '203.0.113.7' } = {} as { time?: number; group?: string; ip?: string }) {
  const bytes = body === undefined ? new Uint8Array() : new TextEncoder().encode(JSON.stringify(body))
  const at = time ?? Date.UTC(2027, 0, 1)
  const message = groupMessage({ group, member: who.member, method, path, time: at, bodyHash: await bodyHash(bytes) })
  const signature = Buffer.from(await crypto.subtle.sign({ name: 'Ed25519' }, who.sign, new TextEncoder().encode(message))).toString('base64url')
  return new Request(`https://sync.nibprivacy.com${path}`, {
    method,
    headers: {
      Authorization: `Member ${group}.${who.member}`,
      'X-Nib-Time': String(at),
      'X-Nib-Signature': signature,
      'CF-Connecting-IP': ip,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : bytes,
  })
}

const sha = async (text: string) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex')

/** A group made by a new member with Nib Plus, and an invite to it: the server and the owner. */
async function made() {
  const s = server()
  const owner = await newMember()
  const created = await s.send(await signed(owner, 'POST', `/v1/groups/${GROUP}`, { key: owner.key, name: NAME, title: TITLE, jws: `valid-until-${s.clock.now + 30 * DAY}` }, { time: s.clock.now }))
  expect(created.status).toBe(200)
  const invited = await s.send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: INVITE, proof: await sha(PROOF), envelope: ENVELOPE }, { time: s.clock.now }))
  expect(invited.status).toBe(200)
  const join = async (who: Member, proof = PROOF) => s.send(await signed(who, 'POST', `/v1/groups/${GROUP}/members`, { key: who.key, name: NAME, invite: INVITE, proof }, { time: s.clock.now }))
  const read = async (who: Member) => s.send(await signed(who, 'GET', `/v1/groups/${GROUP}`, undefined, { time: s.clock.now }))
  return { ...s, owner, join, read }
}

describe('a writing group', () => {
  it('is made with Nib Plus, by its owner, its only member', async () => {
    const { send, clock, owner, read } = await made()
    const group = await read(owner)
    expect(group.status).toBe(200)
    expect(group.body.members).toEqual([{ id: owner.member, name: NAME, owner: true, joined: clock.now }])
    expect(group.body.me).toBe(owner.member)
    expect(group.body.title).toBe(TITLE)

    // Not without Plus, nor with a lapsed subscription, nor twice.
    const other = await newMember()
    const at = { time: clock.now, group: OTHER_GROUP }
    expect((await send(await signed(other, 'POST', `/v1/groups/${OTHER_GROUP}`, { key: other.key, name: NAME, title: TITLE }, at))).status).toBe(400)
    expect((await send(await signed(other, 'POST', `/v1/groups/${OTHER_GROUP}`, { key: other.key, name: NAME, title: TITLE, jws: 'lapsed' }, at))).status).toBe(403)
    expect((await send(await signed(other, 'POST', `/v1/groups/${GROUP}`, { key: other.key, name: NAME, title: TITLE, jws: `valid-until-${clock.now + DAY}` }, { time: clock.now }))).status).toBe(409)
  })

  it('answers only a member, signing for itself, in time, and only once for a change', async () => {
    const { send, clock, owner, read } = await made()
    const stranger = await newMember()
    expect((await read(stranger)).status).toBe(401)
    // A member's id with another key's signature.
    expect((await send(await signed({ ...stranger, member: owner.member }, 'GET', `/v1/groups/${GROUP}`, undefined, { time: clock.now }))).status).toBe(401)
    // A clock six minutes off.
    expect((await send(await signed(owner, 'GET', `/v1/groups/${GROUP}`, undefined, { time: clock.now - 6 * 60_000 }))).status).toBe(401)
    // The same change, sent again. (A moment after the invite `made` set: Ed25519 signs the same message the same way.)
    const change = await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: INVITE, proof: await sha(PROOF), envelope: ENVELOPE }, { time: clock.now + 1 })
    const again = change.clone()
    expect((await send(change)).status).toBe(200)
    expect((await send(again)).status).toBe(401)
  })
})

describe('a group’s name', () => {
  it('is sealed, set as it’s made, and changed by its owner alone', async () => {
    const { owner, join, read, send, clock } = await made()
    const friend = await newMember()
    await join(friend)
    const renamed = Buffer.from('another sealed name').toString('base64')
    expect((await send(await signed(friend, 'PATCH', `/v1/groups/${GROUP}`, { title: renamed }, { time: clock.now }))).status).toBe(403)
    expect((await send(await signed(owner, 'PATCH', `/v1/groups/${GROUP}`, { title: 'not sealed!' }, { time: clock.now }))).status).toBe(400)
    expect((await send(await signed(owner, 'PATCH', `/v1/groups/${GROUP}`, { title: renamed }, { time: clock.now + 1 }))).status).toBe(200)
    expect((await read(friend)).body.title).toBe(renamed)
  })
})

describe('an invite', () => {
  it('hands its sealed envelope to whoever has its id, for seven days; a new one ends it, and so does ending it', async () => {
    const { send, clock, owner, alarms, invites } = await made()
    const lookup = (id = INVITE) => send(new Request(`https://sync.nibprivacy.com/v1/invites/${id}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))
    const found = await lookup()
    expect(found.status).toBe(200)
    expect(found.body).toEqual({ group: GROUP, envelope: ENVELOPE, expiresAt: clock.now + INVITE_DAYS * DAY })
    expect(alarms.get(`invite ${INVITE}`)).toBe(clock.now + INVITE_DAYS * DAY)

    // A new invite: the old is gone.
    const next = 'b'.repeat(32)
    expect((await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: next, proof: await sha('another'), envelope: ENVELOPE }, { time: clock.now }))).status).toBe(200)
    expect((await lookup()).status).toBe(404)
    expect((await lookup(next)).status).toBe(200)

    // Ended.
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/invite`, undefined, { time: clock.now }))).status).toBe(200)
    expect((await lookup(next)).status).toBe(404)

    // Past its seven days, by itself.
    await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: INVITE, proof: await sha(PROOF), envelope: ENVELOPE }, { time: clock.now + 1 }))
    clock.now += INVITE_DAYS * DAY + 1
    expect((await lookup()).status).toBe(404)
    expect(invites.size).toBeGreaterThan(0)
  })

  it('is looked up only so many times a day from one network', async () => {
    const { send } = await made()
    const lookup = () => send(new Request(`https://sync.nibprivacy.com/v1/invites/${'c'.repeat(32)}`, { headers: { 'CF-Connecting-IP': '198.51.100.9' } }))
    for (let i = 0; i < INVITE_LOOKUPS_PER_DAY; i++) expect((await lookup()).status).toBe(404)
    expect((await lookup()).status).toBe(429)
  })
})

describe('joining', () => {
  it('takes the invite and its proof, up to eight members, each once', async () => {
    const { owner, join, read, clock } = await made()
    const friend = await newMember()
    expect((await join(friend, 'a-wrong-proof-of-it')).status).toBe(403)
    // Joining a moment after the owner made it: members are in the order they joined.
    clock.now += 1
    expect((await join(friend)).status).toBe(200)
    // Asked again, a moment later: a new request, not the same one sent twice.
    clock.now += 1
    expect((await join(friend)).status).toBe(409)
    const members = (await read(owner)).body.members as { id: string; owner: boolean }[]
    expect(members.map((one) => one.id)).toEqual([owner.member, friend.member])
    expect(members[1].owner).toBe(false)

    for (let i = 2; i < MAX_MEMBERS; i++) expect((await join(await newMember())).status).toBe(200)
    expect((await join(await newMember())).status).toBe(403)
    expect(((await read(owner)).body.members as unknown[]).length).toBe(MAX_MEMBERS)
    expect(clock.now).toBeGreaterThan(0)
  })

  it('isn’t possible once the invite has ended or run out', async () => {
    const { owner, join, send, clock } = await made()
    await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/invite`, undefined, { time: clock.now }))
    expect((await join(await newMember())).status).toBe(403)
    await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: INVITE, proof: await sha(PROOF), envelope: ENVELOPE }, { time: clock.now + 1 }))
    clock.now += INVITE_DAYS * DAY + 1
    expect((await join(await newMember())).status).toBe(403)
  })
})

describe('leaving', () => {
  it('a member leaves; the owner removes one; no one else can; and one gone is answered no more', async () => {
    const { owner, join, read, send, clock } = await made()
    const [a, b, c] = [await newMember(), await newMember(), await newMember()]
    for (const one of [a, b, c]) await join(one)

    expect((await send(await signed(a, 'DELETE', `/v1/groups/${GROUP}/members/${b.member}`, undefined, { time: clock.now }))).status).toBe(403)
    expect((await send(await signed(a, 'DELETE', `/v1/groups/${GROUP}/members/${a.member}`, undefined, { time: clock.now }))).status).toBe(200)
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/members/${b.member}`, undefined, { time: clock.now }))).status).toBe(200)
    expect((await read(a)).status).toBe(401)
    expect((await read(b)).status).toBe(401)
    expect(((await read(owner)).body.members as { id: string }[]).map((one) => one.id).sort()).toEqual([owner.member, c.member].sort())
  })

  it('the owner leaving hands the group to the member longest in it; the last to leave deletes it', async () => {
    const { owner, join, read, send, clock, groups } = await made()
    const [a, b] = [await newMember(), await newMember()]
    await join(a)
    clock.now += 1000
    await join(b)
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/members/${owner.member}`, undefined, { time: clock.now }))).status).toBe(200)
    const members = (await read(a)).body.members as { id: string; owner: boolean }[]
    expect(members.find((one) => one.owner)?.id).toBe(a.member)

    await send(await signed(b, 'DELETE', `/v1/groups/${GROUP}/members/${b.member}`, undefined, { time: clock.now }))
    expect((await send(await signed(a, 'DELETE', `/v1/groups/${GROUP}/members/${a.member}`, undefined, { time: clock.now }))).status).toBe(200)
    expect(groups.get(GROUP)!.exists()).toBe(false)
  })
})

describe('deleting a group', () => {
  it('is the owner’s, and takes everything with it: members, invite, and its place in the subscription', async () => {
    const { owner, join, read, send, clock, groups } = await made()
    const friend = await newMember()
    await join(friend)
    expect((await send(await signed(friend, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: clock.now }))).status).toBe(403)
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: clock.now }))).status).toBe(200)
    expect(groups.get(GROUP)!.exists()).toBe(false)
    expect((await read(owner)).status).toBe(401)
    const lookup = await send(new Request(`https://sync.nibprivacy.com/v1/invites/${INVITE}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))
    expect(lookup.status).toBe(404)
  })

  it('happens by itself after a year with nothing asked of it', async () => {
    const { owner, read, clock, alarms, ring, groups } = await made()
    // A day more, since use is written once a day (worker/group `used`).
    expect(alarms.get(GROUP)).toBe(clock.now + GROUP_IDLE_MS + DAY)
    clock.now += GROUP_IDLE_MS + DAY + 1
    await ring(GROUP)
    expect(groups.get(GROUP)!.exists()).toBe(false)
    expect((await read(owner)).status).toBe(401)
  })
})

describe('one subscription', () => {
  it('has up to five groups at a time, a place freed by deleting one, and only so many new in a day', async () => {
    const s = server()
    const jws = `valid-until-${s.clock.now + 30 * DAY}`
    const create = async (id: string) => {
      const who = await newMember()
      return { who, answer: await s.send(await signed(who, 'POST', `/v1/groups/${id}`, { key: who.key, name: NAME, title: TITLE, jws }, { time: s.clock.now, group: id })) }
    }
    const ids = Array.from({ length: MAX_GROUPS + 1 }, (_, i) => String.fromCharCode(65 + i).repeat(22))
    const made: Member[] = []
    for (const id of ids.slice(0, MAX_GROUPS)) {
      const { who, answer } = await create(id)
      expect(answer.status).toBe(200)
      made.push(who)
    }
    expect((await create(ids[MAX_GROUPS])).answer.status).toBe(403)
    // One deleted frees its place.
    await s.send(await signed(made[0], 'DELETE', `/v1/groups/${ids[0]}`, undefined, { time: s.clock.now, group: ids[0] }))
    expect((await create(ids[MAX_GROUPS])).answer.status).toBe(200)
    expect(NEW_GROUPS_PER_DAY).toBeGreaterThan(MAX_GROUPS)
  })
})

describe('the kill switch', () => {
  it('turned on, nothing is made, joined, looked up or read; leaving and deleting still work', async () => {
    const { owner, join, read, send, clock, switches } = await made()
    const friend = await newMember()
    await join(friend)
    switches.off = true
    const who = await newMember()
    const at = { time: clock.now, group: OTHER_GROUP }
    expect((await send(await signed(who, 'POST', `/v1/groups/${OTHER_GROUP}`, { key: who.key, name: NAME, title: TITLE, jws: `valid-until-${clock.now + DAY}` }, at))).status).toBe(503)
    expect((await join(await newMember())).status).toBe(503)
    expect((await send(new Request(`https://sync.nibprivacy.com/v1/invites/${INVITE}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))).status).toBe(503)
    expect((await read(owner)).status).toBe(503)
    expect((await send(await signed(owner, 'GET', `/v1/groups/${GROUP}/page?week=2026-12-28`, undefined, { time: clock.now }))).status).toBe(503)
    expect((await send(await signed(friend, 'DELETE', `/v1/groups/${GROUP}/members/${friend.member}`, undefined, { time: clock.now }))).status).toBe(200)
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: clock.now }))).status).toBe(200)
  })

  it('a blocked group answers no one but to be left or deleted', async () => {
    const { owner, join, read, send, clock, switches } = await made()
    const friend = await newMember()
    await join(friend)
    switches.blocked = [GROUP]
    expect((await read(owner)).status).toBe(451)
    expect((await send(await signed(owner, 'GET', `/v1/groups/${GROUP}/page?week=2026-12-28`, undefined, { time: clock.now }))).status).toBe(451)
    expect((await join(await newMember())).status).toBe(451)
    expect((await send(new Request(`https://sync.nibprivacy.com/v1/invites/${INVITE}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))).status).toBe(404)
    expect((await send(await signed(friend, 'DELETE', `/v1/groups/${GROUP}/members/${friend.member}`, undefined, { time: clock.now }))).status).toBe(200)
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: clock.now }))).status).toBe(200)
  })
})

describe('an invite’s link', () => {
  it('opens a page of its own on share.nibprivacy.com, whose one script, from there, hands the code after the # to Nib', async () => {
    const nothing = async () => new Response('the site', { status: 200 })
    const page = await frontDoor(new Request('https://share.nibprivacy.com/g'), { assets: nothing } as unknown as Routes)
    expect(page.status).toBe(200)
    const html = await page.text()
    expect(html).toContain('<script type="module" src="/invite.js"></script>')
    expect(html).not.toMatch(/<script>(?!<\/script>)/)
    expect(page.headers.get('Content-Security-Policy')).toBe(INVITE_HEADERS['Content-Security-Policy'])
    expect(INVITE_HEADERS['Content-Security-Policy']).toContain("script-src 'self'")
    expect(INVITE_HEADERS['Content-Security-Policy']).toContain("connect-src 'none'")
    // Not on the sync host, nor anywhere but /g.
    expect(await (await frontDoor(new Request('https://sync.nibprivacy.com/g'), { assets: nothing } as unknown as Routes)).text()).toBe('the site')
  })

  // The audit of 2026-11-29: a stray % after the # threw in the page's script, and the page showed no code and a link to nowhere.
  it('shows the code, and opens Nib at it, from a link with a stray % in it', async () => {
    const page = { code: { textContent: '', className: 'code' }, open: { href: 'nib://group/', gone: false, remove: () => void (page.open.gone = true) } }
    vi.stubGlobal('location', { hash: '#ABCD-EFGH-JK01%' })
    vi.stubGlobal('document', { getElementById: (id: 'code' | 'open') => page[id] })
    try {
      vi.resetModules()
      // A page's script, not a module of the app's: imported as the page loads it, by its address.
      await import(/* @vite-ignore */ new URL('../site/invite.js', import.meta.url).href)
    } finally {
      vi.unstubAllGlobals()
    }
    expect(page.code.textContent).toBe('ABCD-EFGH-JK01')
    expect(page.open).toMatchObject({ href: 'nib://group/ABCD-EFGH-JK01', gone: false })
  })
})

const PIECE = 'P'.repeat(22)
const sealedText = (text: string) => Buffer.from(text).toString('base64')

/** A group of three: Ada owns it with Plus, Ben and Cy joined. */
async function three() {
  const s = await made()
  const [ben, cy] = [await newMember(), await newMember()]
  s.clock.now += 1
  await s.join(ben)
  s.clock.now += 1
  await s.join(cy)
  let tick = 0
  const at = () => ({ time: s.clock.now + ++tick })
  const jws = `valid-until-${s.clock.now + 30 * DAY}`
  const share = async (who: Member, piece = PIECE, body = 'a draft', withPlus = true) =>
    s.send(await signed(who, 'PUT', `/v1/groups/${GROUP}/pieces/${piece}`, { title: sealedText('Chapter one'), body: sealedText(body), ...(withPlus ? { jws } : {}) }, at()))
  const comment = async (who: Member, text: string, piece = PIECE) => s.send(await signed(who, 'POST', `/v1/groups/${GROUP}/pieces/${piece}/comments`, { body: sealedText(text) }, at()))
  const get = async (who: Member, path: string) => s.send(await signed(who, 'GET', `/v1/groups/${GROUP}${path}`, undefined, at()))
  const del = async (who: Member, path: string) => s.send(await signed(who, 'DELETE', `/v1/groups/${GROUP}${path}`, undefined, at()))
  const pushOn = async (who: Member, token: string, sandbox = false) => s.send(await signed(who, 'PUT', `/v1/groups/${GROUP}/push`, { token, sandbox }, at()))
  const sprint = async (who: Member, minutes = 25) => s.send(await signed(who, 'POST', `/v1/groups/${GROUP}/sprint`, { minutes, jws }, at()))
  return { ...s, ben, cy, share, comment, get, del, pushOn, sprint }
}

describe('a piece shared in a group', () => {
  it('is shared with Plus, listed for every member without its text, and read whole with its comments', async () => {
    const s = await three()
    const { owner, ben, share, comment, get } = s
    expect((await s.send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/pieces/${PIECE}`, { title: sealedText('Chapter one'), body: sealedText('a draft'), jws: 7 }, { time: s.clock.now + 500 }))).status).toBe(400)
    expect((await share(owner)).status).toBe(200)
    const listed = await get(ben, '/pieces')
    expect(listed.status).toBe(200)
    expect(listed.body.pieces).toEqual([expect.objectContaining({ id: PIECE, author: owner.member, title: sealedText('Chapter one'), comments: 0 })])
    expect(JSON.stringify(listed.body)).not.toContain(sealedText('a draft'))

    expect((await comment(ben, 'the second paragraph drags')).status).toBe(200)
    const read = await get(ben, `/pieces/${PIECE}`)
    expect(read.body.body).toBe(sealedText('a draft'))
    expect(read.body.comments).toEqual([expect.objectContaining({ author: ben.member, body: sealedText('the second paragraph drags') })])
  })

  it('is updated only by its author, and shared again in place, its comments kept', async () => {
    const { owner, ben, share, comment, get } = await three()
    await share(owner)
    await comment(ben, 'nice')
    expect((await share(ben)).status).toBe(403)
    expect((await share(owner, PIECE, 'a second draft')).status).toBe(200)
    const read = await get(ben, `/pieces/${PIECE}`)
    expect(read.body.body).toBe(sealedText('a second draft'))
    expect((read.body.comments as unknown[]).length).toBe(1)
  })

  it('is one of up to twenty a member has shared in the group', async () => {
    const { owner, share } = await three()
    const ids = Array.from({ length: MAX_PIECES_PER_MEMBER + 1 }, (_, i) => `${String(i).padStart(2, '0')}${'Q'.repeat(20)}`)
    for (const id of ids.slice(0, MAX_PIECES_PER_MEMBER)) expect((await share(owner, id)).status).toBe(200)
    expect((await share(owner, ids[MAX_PIECES_PER_MEMBER])).status).toBe(403)
  })

  it('takes up to three hundred comments', () => {
    // From more writers than a group has, each leaving as many as one may (the audit of 2026-11-29): the piece's own limit still holds.
    const group = new Group(sqlite())
    group.create(GROUP, 'owner', 'key', NAME, TITLE, 'subscription', 0)
    group.share('owner', PIECE, TITLE, 'a draft', 0)
    for (let i = 0; i < MAX_COMMENTS_PER_PIECE; i++) group.comment(`writer ${Math.floor(i / MAX_COMMENTS_PER_MEMBER)}`, PIECE, 'a comment', 0)
    expect(() => group.comment('one more writer', PIECE, 'one too many', 0)).toThrow(Refused)
  })

  it('stops being shared when its author says so, with its comments; a comment is deleted by whoever left it', async () => {
    const { owner, ben, cy, share, comment, get, del } = await three()
    await share(owner)
    const said = (await comment(ben, 'nice')).body.id as number
    expect((await del(cy, `/pieces/${PIECE}/comments/${said}`)).status).toBe(403)
    expect((await del(ben, `/pieces/${PIECE}/comments/${said}`)).status).toBe(200)
    await comment(cy, 'still here')
    expect((await del(ben, `/pieces/${PIECE}`)).status).toBe(403)
    expect((await del(owner, `/pieces/${PIECE}`)).status).toBe(200)
    expect((await get(ben, '/pieces')).body.pieces).toEqual([])
    expect((await get(ben, `/pieces/${PIECE}`)).status).toBe(404)
  })

  it('or any piece or comment is removed by the group’s owner, and by no other member', async () => {
    const { owner, ben, cy, share, comment, get, del } = await three()
    await share(ben)
    const said = (await comment(cy, 'something unkind')).body.id as number
    expect((await del(ben, `/pieces/${PIECE}/comments/${said}`)).status).toBe(403)
    expect((await del(owner, `/pieces/${PIECE}/comments/${said}`)).status).toBe(200)
    expect((await get(ben, `/pieces/${PIECE}`)).body.comments).toEqual([])
    expect((await del(cy, `/pieces/${PIECE}`)).status).toBe(403)
    expect((await del(owner, `/pieces/${PIECE}`)).status).toBe(200)
    expect((await get(ben, '/pieces')).body.pieces).toEqual([])
  })
})

describe('a member’s one free share (1.21.0)', () => {
  const OTHER = 'B'.repeat(22)

  it('is a piece shared with no receipt, as anyone’s: listed, read, commented on, told of, and no subscription asked', async () => {
    const { owner, ben, cy, share, comment, get, pushOn, pushed, subscribers, clock } = await three()
    await pushOn(owner, 'a'.repeat(64))
    const before = [...subscribers.keys()]
    expect((await share(ben, PIECE, 'a draft', false)).status).toBe(200)
    // No place taken for Ben in the subscription that made the group, as one is by a share with Plus: it's there to take.
    const paying = subscribers.get(await sha256('buyer-one'))!
    expect(paying.claimMember(await sha256(`${GROUP} ${ben.member}`), clock.now, 0, clock.now + DAY).added).toBe(true)
    await share(cy, OTHER, 'with Plus')
    expect(paying.claimMember(await sha256(`${GROUP} ${cy.member}`), clock.now, 0, clock.now + DAY).added).toBe(false)
    expect((await get(cy, '/pieces')).body.pieces).toEqual(expect.arrayContaining([expect.objectContaining({ id: PIECE, author: ben.member, comments: 0 })]))
    expect((await comment(cy, 'more of this')).status).toBe(200)
    expect((await get(owner, `/pieces/${PIECE}`)).body.body).toBe(sealedText('a draft'))
    expect(pushed.filter((one) => one.what === 'share').length).toBe(1)
    // Shared again in place, no one is told again.
    clock.now += 11 * 60_000
    expect((await share(ben, PIECE, 'a second draft', false)).status).toBe(200)
    expect(pushed.filter((one) => one.what === 'share').length).toBe(1)
    expect([...subscribers.keys()]).toEqual(before)
  })

  it('is kept up to date in place, its comments kept', async () => {
    const { ben, cy, share, comment, get } = await three()
    await share(ben, PIECE, 'a draft', false)
    await comment(cy, 'nice')
    expect((await share(ben, PIECE, 'a second draft', false)).status).toBe(200)
    const read = await get(cy, `/pieces/${PIECE}`)
    expect(read.body.body).toBe(sealedText('a second draft'))
    expect((read.body.comments as unknown[]).length).toBe(1)
  })

  it('is the only one: another piece is refused, in words and by a code, and taken with Nib Plus', async () => {
    const { ben, share, get } = await three()
    await share(ben, PIECE, 'a draft', false)
    const second = await share(ben, OTHER, 'another', false)
    expect(second.status).toBe(403)
    expect(second.body).toEqual({ error: 'You’ve shared your free piece. Sharing more with a writing group is part of Nib Plus.', code: FREE_SHARE_USED })
    expect(((await get(ben, '/pieces')).body.pieces as unknown[]).length).toBe(1)
    expect((await share(ben, OTHER, 'another')).status).toBe(200)
    // Still the one it was, with Plus gone again.
    expect((await share(ben, PIECE, 'a third draft', false)).status).toBe(200)
    expect((await share(ben, OTHER, 'another, again', false)).status).toBe(403)
  })

  it('is used up for good once it’s taken down, by its author or by the group’s owner', async () => {
    const { owner, ben, cy, share, del } = await three()
    await share(ben, PIECE, 'a draft', false)
    expect((await del(ben, `/pieces/${PIECE}`)).status).toBe(200)
    expect((await share(ben, PIECE, 'a draft', false)).body.code).toBe(FREE_SHARE_USED)
    expect((await share(ben, OTHER, 'another', false)).body.code).toBe(FREE_SHARE_USED)

    await share(cy, OTHER, 'Cy’s', false)
    expect((await del(owner, `/pieces/${OTHER}`)).status).toBe(200)
    expect((await share(cy, OTHER, 'Cy’s', false)).body.code).toBe(FREE_SHARE_USED)
  })

  it('isn’t used up by a share that was refused', async () => {
    const { owner, ben, share } = await three()
    await share(owner)
    // The owner's piece, which isn't Ben's to share again.
    expect((await share(ben, PIECE, 'not mine', false)).status).toBe(403)
    expect((await share(ben, OTHER, 'mine', false)).status).toBe(200)

    // And one past the twenty a member has.
    const group = new Group(sqlite())
    group.create(GROUP, 'owner', 'key', NAME, TITLE, 'subscription', 0)
    for (let i = 0; i < MAX_PIECES_PER_MEMBER; i++) group.share('owner', `${String(i).padStart(2, '0')}${'Q'.repeat(20)}`, TITLE, 'a draft', 0)
    expect(() => group.share('owner', OTHER, TITLE, 'one too many', 0, true)).toThrow(/pieces shared in this group already/)
    group.unshare('owner', `00${'Q'.repeat(20)}`, 0)
    expect(group.share('owner', OTHER, TITLE, 'now there’s room', 0, true)).toEqual({ shared: true, updated: 0 })
  })

  it('brings one piece shared with Nib Plus up to date, for a member whose Plus has ended, and no other after', async () => {
    const { ben, share, get } = await three()
    await share(ben, PIECE, 'with Plus')
    await share(ben, OTHER, 'with Plus too')
    expect((await share(ben, OTHER, 'without it', false)).status).toBe(200)
    expect((await get(ben, `/pieces/${OTHER}`)).body.body).toBe(sealedText('without it'))
    expect((await share(ben, PIECE, 'without it', false)).body.code).toBe(FREE_SHARE_USED)
    expect((await share(ben, 'C'.repeat(22), 'a third', false)).body.code).toBe(FREE_SHARE_USED)
  })

  it('is each member’s own, and forgotten with a member who leaves or is removed', async () => {
    const { owner, ben, cy, share, del, tables, db } = await three()
    const meta = () => JSON.stringify(db(`group ${GROUP}`).all('SELECT k FROM meta'))
    await share(ben, PIECE, 'Ben’s', false)
    expect((await share(cy, OTHER, 'Cy’s', false)).status).toBe(200)
    expect(meta()).toContain(ben.member)
    // One left by a member who went while a Worker from before was put back, which knew nothing of it.
    const gone = 'f'.repeat(32)
    db(`group ${GROUP}`).run('INSERT INTO meta (k, v) VALUES (?, ?)', `free ${gone}`, PIECE)
    expect((await del(owner, `/members/${ben.member}`)).status).toBe(200)
    expect(meta()).toContain(cy.member)
    expect(meta()).not.toContain(ben.member)
    expect(meta()).not.toContain(gone)
    // And nothing of it is left when the group goes.
    expect((await del(cy, `/members/${cy.member}`)).status).toBe(200)
    expect((await del(owner, `/members/${owner.member}`)).status).toBe(200)
    expect(tables(`group ${GROUP}`)).not.toContain('meta')
  })

  it('still takes a receipt that’s sent: one that has lapsed is refused as it was, and uses nothing up', async () => {
    const s = await three()
    const lapsed = await s.send(await signed(s.ben, 'PUT', `/v1/groups/${GROUP}/pieces/${PIECE}`, { title: sealedText('Chapter one'), body: sealedText('a draft'), jws: 'lapsed' }, { time: s.clock.now + 500 }))
    expect(lapsed.status).toBe(403)
    expect(lapsed.body).toEqual({ error: 'Sharing a piece in a writing group takes Nib Plus.' })
    // Nor is anything in a receipt's place no receipt: only none at all is.
    for (const jws of [null, 0, false]) {
      expect((await s.send(await signed(s.ben, 'PUT', `/v1/groups/${GROUP}/pieces/${PIECE}`, { title: sealedText('Chapter one'), body: sealedText('a draft'), jws }, { time: s.clock.now + 600 + Number(jws) }))).status).toBe(400)
    }
    expect((await s.share(s.ben, PIECE, 'a draft', false)).status).toBe(200)
  })

  it('answers no one with the switch off, or in a group taken down', async () => {
    const { ben, share, switches } = await three()
    switches.off = true
    expect((await share(ben, PIECE, 'a draft', false)).status).toBe(503)
    switches.off = false
    switches.blocked = [GROUP]
    expect((await share(ben, PIECE, 'a draft', false)).status).toBe(451)
    switches.blocked = []
    expect((await share(ben, PIECE, 'a draft', false)).status).toBe(200)
  })
})

describe('comments on a member’s pieces', () => {
  it('are told to its author, newest after the last it was told of, never its own, a page at a time', async () => {
    const { owner, ben, cy, share, comment, get } = await three()
    await share(owner)
    await share(ben, 'B'.repeat(22))
    await comment(ben, 'one')
    await comment(owner, 'the author’s own')
    await comment(cy, 'two')
    await comment(owner, 'on Ben’s', 'B'.repeat(22))
    const told = await get(owner, '/comments?since=0')
    expect((told.body.comments as { body: string }[]).map((one) => one.body)).toEqual([sealedText('one'), sealedText('two')])
    const last = (told.body.comments as { id: number }[]).at(-1)!.id
    expect((await get(owner, `/comments?since=${last}`)).body.comments).toEqual([])
    expect(((await get(ben, '/comments?since=0')).body.comments as { body: string }[]).map((one) => one.body)).toEqual([sealedText('on Ben’s')])
    expect(told.body.more).toBe(false)
    expect(COMMENTS_PAGE).toBeGreaterThan(2)
  })
})

describe('leaving a group', () => {
  it('takes the member’s pieces with it, the comments on them, and the comments it left', async () => {
    const { owner, ben, cy, share, comment, get, del } = await three()
    await share(owner)
    await share(ben, 'B'.repeat(22))
    await comment(cy, 'on Ben’s', 'B'.repeat(22))
    await comment(ben, 'Ben on Ada’s')
    await comment(cy, 'Cy on Ada’s')
    expect((await del(ben, `/members/${ben.member}`)).status).toBe(200)
    expect(((await get(owner, '/pieces')).body.pieces as { id: string }[]).map((one) => one.id)).toEqual([PIECE])
    expect(((await get(owner, `/pieces/${PIECE}`)).body.comments as { body: string }[]).map((one) => one.body)).toEqual([sealedText('Cy on Ada’s')])
  })
})

describe('a group sprint', () => {
  it('is started with Plus by any member, one at a time, and every member sees it and the sealed counts sent during it', async () => {
    const { owner, ben, cy, get, clock, send } = await three()
    let tick = 0
    const at = () => ({ time: clock.now + 1000 + ++tick })
    const start = async (who: Member, minutes: number, jws?: string) => send(await signed(who, 'POST', `/v1/groups/${GROUP}/sprint`, { minutes, ...(jws ? { jws } : {}) }, at()))
    const count = async (who: Member, sprint: string, n: string) => send(await signed(who, 'PUT', `/v1/groups/${GROUP}/sprint/count`, { sprint, count: sealedText(n) }, at()))
    const plus = `valid-until-${clock.now + 30 * DAY}`

    expect((await start(ben, 25)).status).toBe(400)
    expect((await start(ben, 2, plus)).status).toBe(400)
    const started = await start(ben, 25, plus)
    expect(started.status).toBe(200)
    const sprint = started.body.sprint as { id: string; startedAt: number; endsAt: number; by: string }
    expect(sprint.endsAt - sprint.startedAt).toBe(25 * 60_000)
    expect(sprint.by).toBe(ben.member)
    expect((await start(owner, 15, plus)).status).toBe(409)

    expect((await count(cy, sprint.id, '120')).status).toBe(200)
    expect((await count(cy, sprint.id, '240')).status).toBe(200)
    expect((await count(owner, sprint.id, '90')).status).toBe(200)
    const seen = await get(owner, '/sprint')
    expect(seen.body.sprint).toEqual(sprint)
    expect((seen.body.counts as { member: string; count: string }[]).map((one) => [one.member, one.count]).sort()).toEqual(
      [
        [cy.member, sealedText('240')],
        [owner.member, sealedText('90')],
      ].sort(),
    )
    // Not for another sprint, nor long after it ended.
    expect((await count(cy, 'f'.repeat(22), '1')).status).toBe(409)
    clock.now += 25 * 60_000 + 11 * 60_000
    expect((await count(cy, sprint.id, '300')).status).toBe(409)
    // Ended, another can start; the last one's counts go with it.
    expect((await start(owner, 15, plus)).status).toBe(200)
    expect((await get(cy, '/sprint')).body.counts).toEqual([])
  })
})

describe('a group’s week', () => {
  it('keeps each member’s sealed count for the week, the latest sent, for every member to add up', async () => {
    const { owner, ben, get, clock, send } = await three()
    let tick = 0
    const week = async (who: Member, w: string, n: string) => send(await signed(who, 'PUT', `/v1/groups/${GROUP}/week`, { week: w, count: sealedText(n) }, { time: clock.now + 1000 + ++tick }))
    // The clock's Friday, 1 January 2027: this week is Monday 28 December's.
    expect((await week(owner, '2026-12-28', '1200')).status).toBe(200)
    expect((await week(owner, '2026-12-28', '1500')).status).toBe(200)
    expect((await week(ben, '2026-12-28', '800')).status).toBe(200)
    expect((await week(ben, '2026-12-21', '3000')).status).toBe(200)
    expect((await week(ben, 'not a week', '1')).status).toBe(400)
    const seen = await get(ben, '/week?week=2026-12-28')
    expect((seen.body.counts as { member: string; count: string }[]).map((one) => one.count).sort()).toEqual([sealedText('1500'), sealedText('800')].sort())
  })
})

describe('the day’s prompt in a group', () => {
  it('is switched on and off by the owner alone, and every member is told', async () => {
    const { owner, ben, read, send, clock } = await made().then(async (s) => {
      const b = await newMember()
      s.clock.now += 1
      await s.join(b)
      return { ...s, ben: b }
    })
    expect((await read(ben)).body.prompt).toBe(false)
    expect((await send(await signed(ben, 'PATCH', `/v1/groups/${GROUP}`, { prompt: true }, { time: clock.now + 5 }))).status).toBe(403)
    expect((await send(await signed(owner, 'PATCH', `/v1/groups/${GROUP}`, { prompt: true }, { time: clock.now + 6 }))).status).toBe(200)
    expect((await read(ben)).body.prompt).toBe(true)
  })
})

describe('notifications from a group', () => {
  const [A, B, C] = ['a', 'b', 'c'].map((letter) => letter.repeat(64))
  const to = (...tokens: string[]) => tokens.map((token) => ({ token, sandbox: false }))

  it('go to the devices members turned them on for: a new piece to the others, a comment to its writer, a sprint to the others', async () => {
    const { owner, ben, cy, share, comment, pushOn, sprint, del, pushed, clock } = await three()
    for (const [who, token] of [[owner, A], [ben, B], [cy, C]] as const) expect((await pushOn(who, token)).status).toBe(200)
    await share(owner)
    expect(pushed).toEqual([{ what: 'share', devices: to(B, C) }])
    // Shared again in place, and a comment on one's own: nothing.
    await share(owner, PIECE, 'a second draft')
    await comment(owner, 'note to self')
    expect(pushed.length).toBe(1)
    await comment(ben, 'nice')
    expect(pushed.at(-1)).toEqual({ what: 'comment', devices: to(A) })
    await sprint(cy)
    expect(pushed.at(-1)).toEqual({ what: 'sprint', devices: to(A, B) })
    // Turned off on Ben's device, and gone with Cy as Cy leaves.
    expect((await del(ben, `/push/${B}`)).status).toBe(200)
    expect((await del(cy, `/members/${cy.member}`)).status).toBe(200)
    clock.now += 11 * 60_000
    const told = pushed.length
    await share(owner, 'Q'.repeat(22))
    expect(pushed.length).toBe(told)
  })

  it('take only a device’s token, and only its member turns its own off', async () => {
    const { owner, ben, cy, pushOn, del } = await three()
    expect((await pushOn(ben, 'not a token')).status).toBe(400)
    expect((await pushOn(ben, B)).status).toBe(200)
    expect((await del(owner, `/push/${B}`)).status).toBe(404)
    // A token another member had: theirs now, the last to turn notifications on there. Refused, a device that joined
    // again (Nib's data reset), its old self still in the group, went without them for good (the check of 2026-11-27).
    expect((await pushOn(cy, B)).status).toBe(200)
    expect((await del(ben, `/push/${B}`)).status).toBe(404)
  })
})

// The review of the groups' server, 27 November 2026: what it found, each shown to fail first.
describe('after the review of 27 November', () => {
  it('makes nothing for a group or an invite that isn’t there', async () => {
    const s = server()
    const stranger = await newMember()
    const joined = await s.send(await signed(stranger, 'POST', `/v1/groups/${OTHER_GROUP}/members`, { key: stranger.key, name: NAME, invite: INVITE, proof: PROOF }, { time: s.clock.now, group: OTHER_GROUP }))
    expect(joined.status).toBe(404)
    expect(s.tables(`group ${OTHER_GROUP}`)).toEqual([])
    const nowhere = 'b'.repeat(32)
    expect((await s.send(new Request(`https://sync.nibprivacy.com/v1/invites/${nowhere}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))).status).toBe(404)
    expect(s.tables(`invite ${nowhere}`)).toEqual([])
  })

  it('lets go of an invite replaced or ended, keeping nothing of it', async () => {
    const { owner, send, clock, tables } = await made()
    const next = 'c'.repeat(32)
    expect((await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: next, proof: await sha(PROOF), envelope: ENVELOPE }, { time: clock.now + 1 }))).status).toBe(200)
    expect(tables(`invite ${INVITE}`)).toEqual([])
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/invite`, undefined, { time: clock.now + 2 }))).status).toBe(200)
    expect(tables(`invite ${next}`)).toEqual([])
  })

  it('ends the invite when the owner removes someone, so they can’t come back by it; not when someone leaves', async () => {
    const { owner, ben, cy, get, del, join, clock, tables } = await three()
    expect((await del(cy, `/members/${cy.member}`)).status).toBe(200)
    expect((await get(owner, '')).body.invite).not.toBeNull()
    expect((await del(owner, `/members/${ben.member}`)).status).toBe(200)
    expect((await get(owner, '')).body.invite).toBeNull()
    expect(tables(`invite ${INVITE}`)).toEqual([])
    clock.now += 1
    expect((await join(await newMember())).status).toBe(403)
  })

  it('stops taking a refunded subscription for sharing a piece or starting a sprint', async () => {
    const { owner, share, sprint, subscribers, clock } = await three()
    subscribers.get(await sha256('buyer-one'))!.revoke(clock.now, clock.now)
    expect((await share(owner)).status).toBe(403)
    expect((await sprint(owner)).status).toBe(403)
  })

  it('keeps a group’s place in its subscription when it’s asked to be made again', async () => {
    const s = server()
    const jws = `valid-until-${s.clock.now + 30 * DAY}`
    const create = async (id: string, who?: Member, time = s.clock.now) => {
      const maker = who ?? (await newMember())
      return { maker, answer: await s.send(await signed(maker, 'POST', `/v1/groups/${id}`, { key: maker.key, name: NAME, title: TITLE, jws }, { time, group: id })) }
    }
    const ids = Array.from({ length: MAX_GROUPS + 1 }, (_, i) => String.fromCharCode(65 + i).repeat(22))
    const makers: Member[] = []
    for (const id of ids.slice(0, MAX_GROUPS)) makers.push((await create(id)).maker)
    // Its maker's, sent again: made, as it is (the audit of 2026-11-29); anyone else's, refused.
    expect((await create(ids[0], makers[0], s.clock.now + 1)).answer.status).toBe(200)
    expect((await create(ids[0], undefined, s.clock.now + 2)).answer.status).toBe(409)
    expect((await create(ids[MAX_GROUPS])).answer.status).toBe(403)
  })

  it('takes a week only by a real Monday, this week’s or last, so no one can push the others’ weeks out', async () => {
    const { owner, ben, get, clock, send } = await three()
    let tick = 0
    const week = async (who: Member, w: string) => send(await signed(who, 'PUT', `/v1/groups/${GROUP}/week`, { week: w, count: sealedText('1') }, { time: clock.now + 1000 + ++tick }))
    expect((await week(owner, '2026-12-28')).status).toBe(200)
    for (const wrong of ['9999-99-98', '2026-12-29', '2027-03-01', '2026-11-30']) expect((await week(ben, wrong)).status, wrong).toBe(400)
    expect(((await get(ben, '/week?week=2026-12-28')).body.counts as unknown[]).length).toBe(1)
  })

  it('tells a member of shares, and of comments on their pieces, at most once in ten minutes, however many come or from whom', async () => {
    const { owner, ben, cy, share, comment, pushOn, del, join, pushed, clock } = await three()
    for (const [who, token] of [[owner, 'a'], [ben, 'b'], [cy, 'c']] as const) await pushOn(who, token.repeat(64))
    const bens = 'B'.repeat(22)
    await share(ben, bens)
    await share(ben, 'C'.repeat(22))
    expect(pushed.filter((one) => one.what === 'share').length).toBe(1)
    const said = (await comment(cy, 'one', bens)).body.id as number
    await del(cy, `/pieces/${bens}/comments/${said}`)
    await comment(cy, 'two', bens)
    await comment(owner, 'three', bens)
    expect(pushed.filter((one) => one.what === 'comment').length).toBe(1)
    clock.now += 10 * 60_000
    await comment(owner, 'four', bens)
    expect(pushed.filter((one) => one.what === 'comment').length).toBe(2)
    await share(ben, 'F'.repeat(22))
    expect(pushed.filter((one) => one.what === 'share').length).toBe(2)
    // Left and joined again, or someone new: still told once. Counted by who's told, not by who shares.
    expect((await del(ben, `/members/${ben.member}`)).status).toBe(200)
    clock.now += 1
    expect((await join(ben)).status).toBe(200)
    await share(ben, 'D'.repeat(22))
    const dee = await newMember()
    clock.now += 1
    expect((await join(dee)).status).toBe(200)
    await share(dee, 'E'.repeat(22))
    expect(pushed.filter((one) => one.what === 'share').length).toBe(2)
  })

  it('tells of each sprint, one straight after another: only one runs at a time', async () => {
    const { owner, ben, cy, pushOn, sprint, pushed, clock } = await three()
    await pushOn(owner, 'a'.repeat(64))
    // The shortest, five minutes.
    expect((await sprint(ben, 5)).status).toBe(200)
    clock.now += 5 * 60_000 + 1
    expect((await sprint(cy, 5)).status).toBe(200)
    expect(pushed.filter((one) => one.what === 'sprint').length).toBe(2)
  })

  it('gives a group’s place back only once every request counting on it was refused, and its count for the day with it', () => {
    const subscriber = new Subscriber(sqlite())
    const now = Date.now()
    const claim = (id: string) => subscriber.claimGroup(id, now, 0, now + DAY)
    const [g, others] = ['G'.repeat(22), ['H', 'I', 'J', 'K'].map((letter) => letter.repeat(22))]
    // Made twice at once (a retry): the one that took the place refused after the other made it.
    const took = claim(g)
    const retry = claim(g)
    expect([took.added, retry.added]).toEqual([true, false])
    subscriber.releaseGroup(g, took.claim)
    for (const id of others) claim(id)
    expect(() => claim('L'.repeat(22))).toThrow(Refused)
    // Both refused: given back.
    subscriber.releaseGroup(g, retry.claim)
    expect(claim('L'.repeat(22)).added).toBe(true)
    // A claim from before a place was given back and taken again has no say in it.
    subscriber.releaseGroup('L'.repeat(22))
    const before = claim('M'.repeat(22))
    subscriber.releaseGroup('M'.repeat(22))
    claim('M'.repeat(22))
    subscriber.releaseGroup('M'.repeat(22), before.claim)
    expect(() => claim('N'.repeat(22))).toThrow(Refused)
  })

  it('counts only the groups made for the day, not makings refused', () => {
    const subscriber = new Subscriber(sqlite())
    const now = Date.now()
    for (let n = 0; n <= NEW_GROUPS_PER_DAY; n++) {
      const id = String(n).padStart(22, 'x')
      subscriber.releaseGroup(id, subscriber.claimGroup(id, now, 0, now + DAY).claim)
    }
  })

  it('won’t make a deleted group again from its making sent once more; and keeps nothing of it once that can’t be', async () => {
    const s = server()
    const owner = await newMember()
    const making = await signed(owner, 'POST', `/v1/groups/${GROUP}`, { key: owner.key, name: NAME, title: TITLE, jws: `valid-until-${s.clock.now + 30 * DAY}` }, { time: s.clock.now })
    const again = making.clone()
    expect((await s.send(making)).status).toBe(200)
    expect((await s.send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: s.clock.now + 1 }))).status).toBe(200)
    expect((await s.send(again)).status).toBe(401)
    // Apple's answer about its devices, come after it was deleted, makes nothing again.
    s.groups.get(GROUP)!.forgetDevices(['a'.repeat(64)])
    expect(s.tables(`group ${GROUP}`)).toEqual(['taken'])
    s.clock.now += 16 * 60_000
    await s.ring(GROUP)
    expect(s.tables(`group ${GROUP}`)).toEqual([])
    expect(s.alarms.get(GROUP)).toBeNull()
  })

  it('forgets who started a sprint once they’re removed', async () => {
    const { owner, ben, cy, get, del, sprint } = await three()
    expect((await sprint(ben)).status).toBe(200)
    expect((await del(owner, `/members/${ben.member}`)).status).toBe(200)
    const now = await get(cy, '/sprint')
    expect(JSON.stringify(now.body)).not.toContain(ben.member)
  })
})

// What the check of the review's fixes found, 28 November 2026: each shown to fail first.
describe('after the check of 28 November', () => {
  /** How many more groups the maker's subscription can make now: each place free, taken to count it. */
  async function room(subscribers: Map<string, Subscriber>, now: number, tag = 'room') {
    const subscriber = subscribers.get(await sha256('buyer-one'))!
    let free = 0
    for (; free <= MAX_GROUPS; free++) {
      try {
        subscriber.claimGroup(`${tag}${free}`.padEnd(22, 'z'), now, 0, now + DAY)
      } catch {
        break
      }
    }
    return free
  }

  it('gives a deleted group’s place back, and ends its invite, once the objects that hold them can be reached again', async () => {
    const { owner, send, clock, switches, alarms, ring, tables, subscribers } = await made()
    switches.down = true
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: clock.now + 1 }))).status).toBe(200)
    expect(await room(subscribers, clock.now)).toBe(MAX_GROUPS - 1)
    expect(tables(`invite ${INVITE}`)).not.toEqual([])
    switches.down = false
    clock.now += OWED_RETRY_MS
    expect(alarms.get(GROUP)).toBeLessThanOrEqual(clock.now)
    await ring(GROUP)
    expect(tables(`invite ${INVITE}`)).toEqual([])
    expect(tables(`group ${GROUP}`)).toEqual([])
    expect(alarms.get(GROUP)).toBeNull()
    expect(await room(subscribers, clock.now)).toBe(MAX_GROUPS - 1 + 1)
  })

  it('and so when its year is up with them unreachable', async () => {
    const { clock, switches, alarms, ring, groups, tables, subscribers } = await made()
    clock.now += GROUP_IDLE_MS + DAY + 1
    switches.down = true
    await ring(GROUP)
    expect(groups.get(GROUP)!.exists()).toBe(false)
    switches.down = false
    clock.now = alarms.get(GROUP)!
    await ring(GROUP)
    expect(tables(`invite ${INVITE}`)).toEqual([])
    expect(tables(`group ${GROUP}`)).toEqual([])
    expect(await room(subscribers, clock.now)).toBe(MAX_GROUPS)
  })

  it('keeps a group its members still open: reading it, counting words or turning on notifications is using it', async () => {
    const { ben, get, clock, alarms, ring, groups } = await three()
    clock.now += GROUP_IDLE_MS - DAY
    expect((await get(ben, '/pieces')).status).toBe(200)
    const read = clock.now
    // Counted once a day, not written at every request.
    clock.now += 60_000
    expect((await get(ben, '/pieces')).status).toBe(200)
    expect(alarms.get(GROUP)).toBe(read + GROUP_IDLE_MS + DAY)
    clock.now += 2 * DAY
    await ring(GROUP)
    expect(groups.get(GROUP)!.exists()).toBe(true)
  })

  it('counts a group against its maker until it’s deleted, though they leave it and others keep it going', async () => {
    const { owner, ben, del, clock, subscribers } = await three()
    expect((await del(owner, `/members/${owner.member}`)).status).toBe(200)
    // Given back as they left, one subscription kept as many going as it could make in a day, with a second key of
    // its own in each (the check of 2026-11-28; the user kept the cap).
    expect(await room(subscribers, clock.now)).toBe(MAX_GROUPS - 1)
    // Ben owns it now, and deletes it: the maker's place given back then.
    expect((await del(ben, '')).status).toBe(200)
    expect(await room(subscribers, clock.now, 'again')).toBe(1)
  })

  it('settles what’s owed once, though two requests try at the same moment', async () => {
    const { owner, ben, get, del, switches } = await three()
    let open!: () => void
    switches.held = new Promise<void>((resolve) => (open = resolve))
    const leaving = del(owner, `/members/${owner.member}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const reading = get(ben, '/pieces')
    await new Promise((resolve) => setTimeout(resolve, 50))
    open()
    expect((await leaving).status).toBe(200)
    expect((await reading).status).toBe(200)
  })

  it('gives no invite it couldn’t make, its object unreachable, and ends it and the one before once it can', async () => {
    const { owner, send, read, clock, switches, alarms, ring, tables } = await made()
    switches.down = true
    expect((await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: 'c'.repeat(32), proof: await sha(PROOF), envelope: ENVELOPE }, { time: clock.now + 1 }))).status).toBe(503)
    expect((await read(owner)).body.invite).toBeNull()
    expect(alarms.get(GROUP)).toBeLessThanOrEqual(clock.now + OWED_RETRY_MS)
    switches.down = false
    clock.now += OWED_RETRY_MS
    await ring(GROUP)
    expect(tables(`invite ${INVITE}`)).toEqual([])
  })

  it('keeps an invite given again while its end was still owed', async () => {
    const { owner, send, clock, switches, ring } = await made()
    switches.down = true
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/invite`, undefined, { time: clock.now + 1 }))).status).toBe(200)
    switches.down = false
    expect((await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id: INVITE, proof: await sha(PROOF), envelope: ENVELOPE }, { time: clock.now + 2 }))).status).toBe(200)
    clock.now += OWED_RETRY_MS
    await ring(GROUP)
    expect((await send(new Request(`https://sync.nibprivacy.com/v1/invites/${INVITE}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))).status).toBe(200)
  })

  it('is deleted no sooner than a year after it was last asked of, though use is written once a day', async () => {
    const { ben, get, clock, ring, groups } = await three()
    clock.now += DAY - 60_000
    expect((await get(ben, '/pieces')).status).toBe(200)
    clock.now += GROUP_IDLE_MS - 1
    await ring(GROUP)
    expect(groups.get(GROUP)!.exists()).toBe(true)
  })

  it('makes nothing again of a subscription forgotten, given a place back', () => {
    const sql = sqlite()
    new Subscriber(sql).releaseGroup('G'.repeat(22))
    expect(sql.all("SELECT name FROM sqlite_master WHERE type = 'table'")).toEqual([])
  })
})

describe('after the audit of 29 November', () => {
  it('answers a receipt that isn’t accepted in Nib’s own words, the check’s kept for the log', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = server()
    const ada = await newMember()
    const refused = await s.send(await signed(ada, 'POST', `/v1/groups/${GROUP}`, { key: ada.key, name: NAME, title: TITLE, jws: 'not-a-receipt' }, { time: s.clock.now }))
    expect(refused).toMatchObject({ status: 403, body: { error: 'The App Store receipt was not accepted.' } })
    warned.mockRestore()
  })

  it('finds a piece’s comments by an index, so no list or count reads every comment in the group', () => {
    const sql = sqlite()
    new Group(sql).pieces()
    expect(sql.all("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'comments'").map((row) => row.name)).toContain('comments_piece')
    const plan = (query: string, ...args: string[]) => sql.all(`EXPLAIN QUERY PLAN ${query}`, ...args).map((row) => String(row.detail)).join(' | ')
    // The three that ask for one piece's comments: each piece's count made right (the list reads none since the audit
    // of 2026-12-12), a piece read whole, and the count before a comment is taken.
    for (const query of [COUNT_COMMENTS, 'SELECT id, piece, author, body, at FROM comments WHERE piece = ? ORDER BY id', 'SELECT COUNT(*) AS n FROM comments WHERE piece = ?']) {
      const steps = plan(query, ...(query.includes('?') ? ['p'] : []))
      expect(steps).toContain('comments_piece')
      expect(steps).not.toMatch(/SCAN (c|comments)\b(?! USING)/)
    }
  })

  it('finds the comments on a member’s pieces from their pieces, not by walking every comment after the last seen', () => {
    const sql = sqlite()
    new Group(sql).pieces()
    const steps = sql.all(`EXPLAIN QUERY PLAN ${COMMENTS_FOR}`, 'm', 'm', 0, 201).map((row) => String(row.detail)).join(' | ')
    expect(steps).toMatch(/SEARCH c USING INDEX comments_piece \(piece=\? AND id>\?\)/)
    expect(steps).not.toMatch(/SCAN c\b|SEARCH c USING INTEGER PRIMARY KEY/)
  })
})

describe('after the audit of 29 November, its Lows', () => {
  /** How many more groups a subscription can make now: each place free, taken to count it. */
  async function room(subscribers: Map<string, Subscriber>, now: number) {
    const subscriber = subscribers.get(await sha256('buyer-one'))!
    let free = 0
    for (; free <= MAX_GROUPS; free++) {
      try {
        subscriber.claimGroup(`room${free}`.padEnd(22, 'z'), now, 0, now + DAY)
      } catch {
        break
      }
    }
    return free
  }

  // Low 2: a making that threw, unlike one refused, held one of the subscription's five places for good.
  it('gives a group’s place back when making it throws; its maker, sending it again, makes it, counted once', async () => {
    const s = server()
    const owner = await newMember()
    const jws = `valid-until-${s.clock.now + 30 * DAY}`
    const make = async (time: number, group = GROUP) => s.send(await signed(owner, 'POST', `/v1/groups/${group}`, { key: owner.key, name: NAME, title: TITLE, jws }, { time, group }))
    s.switches.making = 'unreachable'
    for (let i = 0; i < MAX_GROUPS; i++) await expect(make(s.clock.now + i, String.fromCharCode(65 + i).repeat(22))).rejects.toThrow()
    // Made, and its answer lost: the app tries again with the same group and key.
    s.switches.making = 'lost'
    await expect(make(s.clock.now + 10)).rejects.toThrow()
    s.switches.making = null
    const renamed = Buffer.from('another sealed name').toString('base64')
    const again = await s.send(await signed(owner, 'POST', `/v1/groups/${GROUP}`, { key: owner.key, name: NAME, title: renamed, jws }, { time: s.clock.now + 11 }))
    expect(again.status).toBe(200)
    const read = await s.send(await signed(owner, 'GET', `/v1/groups/${GROUP}`, undefined, { time: s.clock.now }))
    expect(read.body).toMatchObject({ title: renamed, members: [{ id: owner.member, owner: true }] })
    expect(await room(s.subscribers, s.clock.now)).toBe(MAX_GROUPS - 1)
  })

  // Low 4: one member could leave all three hundred comments a piece takes.
  it('takes as many comments on a piece from one member as leave room for every other member of a full group', async () => {
    const { owner, ben, cy, share, comment } = await three()
    await share(owner)
    expect(MAX_COMMENTS_PER_MEMBER).toBe(37)
    expect(MAX_COMMENTS_PER_MEMBER * MAX_MEMBERS).toBeLessThanOrEqual(MAX_COMMENTS_PER_PIECE)
    for (let i = 0; i < MAX_COMMENTS_PER_MEMBER; i++) expect((await comment(ben, `comment ${i}`)).status).toBe(200)
    const refused = await comment(ben, 'one too many')
    expect(refused.status).toBe(403)
    expect(refused.body.error).toBe(`You’ve left ${MAX_COMMENTS_PER_MEMBER} comments on this piece, as many as one person can.`)
    expect((await comment(cy, 'still room')).status).toBe(200)
    expect((await comment(owner, 'and here')).status).toBe(200)
  })

  // Low 5: four causes answered alike, and the app read each as this writer being out of the group.
  it('says why it refused a signed request, so the app lets go of a group only when this writer isn’t in it', async () => {
    const { send, clock, owner, read } = await made()
    const stranger = await newMember()
    expect((await read(stranger)).body).toMatchObject({ code: GROUP_REFUSED.member })
    expect((await send(await signed(owner, 'GET', `/v1/groups/${GROUP}`, undefined, { time: clock.now - 6 * 60_000 }))).body).toMatchObject({ code: GROUP_REFUSED.clock, error: 'This device’s clock is too far off. Check its date and time.' })
    expect((await send(await signed({ ...stranger, member: owner.member }, 'GET', `/v1/groups/${GROUP}`, undefined, { time: clock.now }))).body).toMatchObject({ code: GROUP_REFUSED.signature })
    const change = await signed(owner, 'PATCH', `/v1/groups/${GROUP}`, { prompt: true }, { time: clock.now + 1 })
    const twice = change.clone()
    expect((await send(change)).status).toBe(200)
    expect((await send(twice)).body).toMatchObject({ code: GROUP_REFUSED.taken })
    // Deleted, the group answers its owner as one not in it.
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}`, undefined, { time: clock.now + 2 }))).status).toBe(200)
    expect((await read(owner)).body).toMatchObject({ code: GROUP_REFUSED.member })
  })
})

// Any receipt paid for any member's sharing and sprints in any group: one subscriber's shared a piece for 21 strangers
// in three groups another subscription made (the audit of 2026-11-29, Low 3; the owner's decision of 30 November).
describe('the members one subscription pays for', () => {
  /** Three full groups Bob's subscription made, and the twenty-one who joined them, none of them Alice, whose receipt they send. */
  async function strangers() {
    const s = server()
    let tick = 0
    const at = (group: string) => ({ time: s.clock.now + ++tick, group })
    const members: { who: Member; group: string }[] = []
    for (const [group, invite] of [['A', 'a'], ['B', 'b'], ['C', 'c']].map(([g, i]) => [g.repeat(22), i.repeat(32)])) {
      const owner = await newMember()
      expect((await s.send(await signed(owner, 'POST', `/v1/groups/${group}`, { key: owner.key, name: NAME, title: TITLE, jws: `valid-until-${s.clock.now + 400 * DAY}-buyer-bob` }, at(group)))).status).toBe(200)
      expect((await s.send(await signed(owner, 'PUT', `/v1/groups/${group}/invite`, { id: invite, proof: await sha(PROOF), envelope: ENVELOPE }, at(group)))).status).toBe(200)
      for (let m = 1; m < MAX_MEMBERS; m++) {
        const who = await newMember()
        expect((await s.send(await signed(who, 'POST', `/v1/groups/${group}/members`, { key: who.key, name: NAME, invite, proof: PROOF }, at(group)))).status).toBe(200)
        members.push({ who, group })
      }
    }
    const alices = `valid-until-${s.clock.now + 400 * DAY}-buyer-alice`
    const share = async ({ who, group }: { who: Member; group: string }, jws = alices) =>
      s.send(await signed(who, 'PUT', `/v1/groups/${group}/pieces/${who.member.slice(0, 22)}`, { title: sealedText('Chapter one'), body: sealedText('a draft'), jws }, at(group)))
    const sprint = async ({ who, group }: { who: Member; group: string }, jws = alices) => s.send(await signed(who, 'POST', `/v1/groups/${group}/sprint`, { minutes: 25, jws }, at(group)))
    const leave = async ({ who, group }: { who: Member; group: string }) => s.send(await signed(who, 'DELETE', `/v1/groups/${group}/members/${who.member}`, undefined, at(group)))
    return { ...s, members, share, sprint, leave }
  }
  const FULL = `One Nib Plus subscription shares pieces and starts sprints for up to ${MAX_MEMBERS_PAID} members of writing groups at a time, and ${MAX_MEMBERS_PAID} others have used it in the last 60 days. Try again once one has gone 60 days unused.`

  it('are twenty: on one subscriber’s receipt the twenty-first stranger is refused, in Nib’s words, and shares on their own', async () => {
    const { members, share, sprint, clock } = await strangers()
    expect(members).toHaveLength(21)
    const shared = []
    for (const one of members) shared.push((await share(one)).status)
    expect(shared).toEqual([...Array(MAX_MEMBERS_PAID).fill(200), 403])
    expect(await share(members[MAX_MEMBERS_PAID])).toEqual({ status: 403, body: { error: FULL } })
    expect((await sprint(members[MAX_MEMBERS_PAID])).status).toBe(403)
    expect((await share(members[MAX_MEMBERS_PAID], `valid-until-${clock.now + 30 * DAY}-buyer-cy`)).status).toBe(200)
    // Those it pays for share again in place, and start a sprint, in the places they hold.
    expect((await share(members[0])).status).toBe(200)
    expect((await sprint(members[0])).status).toBe(200)
  })

  it('gives a place back when the group refuses, or doesn’t answer, what it was taken for', async () => {
    const { members, share, sprint, switches } = await strangers()
    for (const one of members.slice(0, MAX_MEMBERS_PAID - 1)) expect((await share(one)).status).toBe(200)
    const last = members[MAX_MEMBERS_PAID - 1]
    // A sprint under way already in its group, and its own refused.
    expect((await sprint(members.find((one) => one.group === last.group)!)).status).toBe(200)
    expect((await sprint(last)).status).toBe(409)
    // Not a member of the group at all, a dozen times, with the receipt.
    for (let i = 0; i < 12; i++) expect((await share({ who: await newMember(), group: last.group })).status).toBe(401)
    // The group's object unreachable.
    switches.sharing = true
    await expect(share(last)).rejects.toThrow()
    switches.sharing = false
    expect((await share(last)).status).toBe(200)
    expect((await share(members[MAX_MEMBERS_PAID])).status).toBe(403)
  })

  it('lets a place unused for 60 days go, so a writer who has left their groups has it back', async () => {
    const { members, share, leave, clock } = await strangers()
    for (const one of members.slice(0, MAX_MEMBERS_PAID)) await share(one)
    for (const one of members.slice(0, 5)) expect((await leave(one)).status).toBe(200)
    expect((await share(members[MAX_MEMBERS_PAID])).status).toBe(403)
    clock.now += MEMBER_IDLE_MS - DAY
    expect((await share(members[MAX_MEMBERS_PAID])).status).toBe(403)
    clock.now += DAY
    expect((await share(members[MAX_MEMBERS_PAID])).status).toBe(200)
  })
})

// A group's page asked for its name and members, its week, its sprint and its pieces in four requests, each signed
// and each a round trip to the group's object; and its members only as it opened (build 64, 12 December).
describe('a group’s page, in one request', () => {
  it('gives a member everything its page shows: the group, its week, its sprint and its pieces, as each is given alone', async () => {
    const { owner, ben, cy, get, share, clock, send } = await three()
    let tick = 0
    const at = () => ({ time: clock.now + 5000 + ++tick })
    const plus = `valid-until-${clock.now + 30 * DAY}`
    expect((await share(ben)).status).toBe(200)
    expect((await send(await signed(owner, 'PUT', `/v1/groups/${GROUP}/week`, { week: '2026-12-28', count: sealedText('1500') }, at()))).status).toBe(200)
    const started = await send(await signed(ben, 'POST', `/v1/groups/${GROUP}/sprint`, { minutes: 25, jws: plus }, at()))
    expect(started.status).toBe(200)
    const sprint = (started.body.sprint as { id: string }).id
    expect((await send(await signed(cy, 'PUT', `/v1/groups/${GROUP}/sprint/count`, { sprint, count: sealedText('240') }, at()))).status).toBe(200)

    const page = await get(cy, '/page?week=2026-12-28')
    expect(page.status).toBe(200)
    const [group, week, running, pieces] = [await get(cy, ''), await get(cy, '/week?week=2026-12-28'), await get(cy, '/sprint'), await get(cy, '/pieces')]
    expect(page.body).toEqual({ ...group.body, week: week.body.counts, sprint: running.body.sprint, counts: running.body.counts, pieces: pieces.body.pieces })
    expect(page.body.me).toBe(cy.member)
    expect((page.body.members as unknown[]).length).toBe(3)
    expect((page.body.pieces as unknown[]).length).toBe(1)
    expect((page.body.week as unknown[]).length).toBe(1)
  })

  it('is a member’s alone, signed as any request of theirs is, and for a week said as one', async () => {
    const { owner, ben, get, clock, send } = await three()
    const stranger = await newMember()
    const asked = await send(await signed(stranger, 'GET', `/v1/groups/${GROUP}/page?week=2026-12-28`, undefined, { time: clock.now }))
    expect(asked.status).toBe(401)
    expect(asked.body.code).toBe(GROUP_REFUSED.member)
    expect(asked.body.members).toBeUndefined()
    // Signed for another path, it isn't this one's.
    const elsewhere = await signed(owner, 'GET', `/v1/groups/${GROUP}/pieces`, undefined, { time: clock.now })
    const moved = await send(new Request(`https://sync.nibprivacy.com/v1/groups/${GROUP}/page?week=2026-12-28`, { method: 'GET', headers: elsewhere.headers }))
    expect(moved.status).toBe(401)
    expect(moved.body.code).toBe(GROUP_REFUSED.signature)
    expect((await get(owner, '/page')).status).toBe(400)
    expect((await get(owner, '/page?week=soon')).status).toBe(400)
    // Only read: nothing else is done at it.
    expect((await send(await signed(owner, 'POST', `/v1/groups/${GROUP}/page?week=2026-12-28`, {}, { time: clock.now + 1 }))).status).toBe(405)
    expect((await send(await signed(owner, 'DELETE', `/v1/groups/${GROUP}/page?week=2026-12-28`, undefined, { time: clock.now + 2 }))).status).toBe(405)
    expect((await get(owner, '/page/count?week=2026-12-28')).status).toBe(405)
    // Someone who has left is no member of it.
    expect((await send(await signed(ben, 'DELETE', `/v1/groups/${GROUP}/members/${ben.member}`, undefined, { time: clock.now + 3 }))).status).toBe(200)
    const gone = await get(ben, '/page?week=2026-12-28')
    expect(gone.status).toBe(401)
    expect(gone.body.code).toBe(GROUP_REFUSED.member)
    expect((await get(owner, '/page?week=2026-12-28')).status).toBe(200)
  })
})

// The audit of 12 December 2026: what it found in the groups' server, each shown to fail first.
describe('after the audit of 12 December', () => {
  it('answers a member asking too much of it in a minute in words the app shows, counting only what that member signed', async () => {
    const { owner, ben, get, send, share, comment, clock, switches, limited } = await three()
    expect((await share(owner)).status).toBe(200)
    switches.limit = 3
    // Requests in Ada's name that Ada didn't sign use up none of hers: no one can keep her out of her group.
    const stranger = await newMember()
    for (let i = 0; i < 5; i++) expect((await send(await signed({ ...stranger, member: owner.member }, 'GET', `/v1/groups/${GROUP}/pieces`, undefined, { time: clock.now + i }))).status).toBe(401)
    for (let i = 0; i < 3; i++) expect((await get(owner, '/pieces')).status).toBe(200)
    const refused = await get(owner, '/page?week=2026-12-28')
    expect(refused).toEqual({ status: 429, body: { error: 'Too many requests to this group just now. Try again in a minute.' } })
    // Anyone else's are their own. A change refused is not made, and a minute on, it's taken.
    for (let i = 0; i < 3; i++) expect((await get(ben, '/pieces')).status).toBe(200)
    expect((await comment(ben, 'nice')).status).toBe(429)
    limited.clear()
    expect(((await get(ben, '/pieces')).body.pieces as { comments: number }[])[0].comments).toBe(0)
    expect((await comment(ben, 'nice')).status).toBe(200)
  })

  // The count is a call out of the object, which answers others while it waits: a member removed in that wait was
  // still answered as one, their piece shared and their device told of the group after (the check of the 12 December fixes).
  it('refuses a member removed while their request was being counted', async () => {
    const { owner, ben, share, pushOn, del, get, counting, pushed } = await three()
    let counted = () => {}
    counting.member = ben.member
    counting.held = new Promise((resolve) => (counted = resolve))
    const [sharing, telling] = [share(ben), pushOn(ben, 'b'.repeat(64))]
    expect((await del(owner, `/members/${ben.member}`)).status).toBe(200)
    counted()
    for (const answer of [await sharing, await telling]) expect(answer).toMatchObject({ status: 401, body: { code: 'not a member' } })
    expect((await get(owner, '/pieces')).body.pieces).toEqual([])
    expect((await share(owner)).status).toBe(200)
    expect(pushed.flatMap((one) => one.devices).filter((device) => device.token === 'b'.repeat(64))).toEqual([])
  })

  it('tells of a member’s sprint started within half an hour of their last no more, and of another member’s at once', async () => {
    const { owner, ben, cy, pushOn, sprint, pushed, clock } = await three()
    await pushOn(owner, 'a'.repeat(64))
    const told = () => pushed.filter((one) => one.what === 'sprint').length
    // The shortest, one after another as each ends: told of the first.
    expect((await sprint(ben, 5)).status).toBe(200)
    for (let i = 0; i < 2; i++) {
      clock.now += 5 * 60_000 + 1
      expect((await sprint(ben, 5)).status).toBe(200)
    }
    expect(told()).toBe(1)
    clock.now += 5 * 60_000 + 1
    expect((await sprint(cy, 5)).status).toBe(200)
    expect(told()).toBe(2)
    clock.now += 5 * 60_000 + 1
    expect((await sprint(ben, 5)).status).toBe(200)
    expect(told()).toBe(3)
    // Half an hour, not the ten minutes a share's or a comment's has: the owner's choice, 12 December.
    clock.now += 10 * 60_000
    expect((await sprint(ben, 5)).status).toBe(200)
    expect(told()).toBe(3)
    clock.now += 30 * 60_000
    expect((await sprint(ben, 5)).status).toBe(200)
    expect(told()).toBe(4)
  })

  /** An invite sent by the owner, whose object's answer is held until `fail` rejects it: and one sent while it waits. */
  async function meeting(second: string) {
    const s = await made()
    const put = async (id: string, time: number) => s.send(await signed(s.owner, 'PUT', `/v1/groups/${GROUP}/invite`, { id, proof: await sha(PROOF), envelope: ENVELOPE }, { time }))
    const joinBy = async (who: Member, id: string) => s.send(await signed(who, 'POST', `/v1/groups/${GROUP}/members`, { key: who.key, name: NAME, invite: id, proof: PROOF }, { time: s.clock.now }))
    const lookup = (id: string) => s.send(new Request(`https://sync.nibprivacy.com/v1/invites/${id}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }))
    let fail!: (error: Error) => void
    s.switches.setting = new Promise<void>((_, reject) => (fail = reject))
    const first = put('c'.repeat(32), s.clock.now + 1)
    await new Promise((resolve) => setTimeout(resolve, 50))
    s.switches.setting = null
    // The app sends a PUT again after 12 seconds with no answer (src/groups/api `twice`).
    s.clock.now += 12_000
    expect((await put(second, s.clock.now + 2)).status).toBe(200)
    fail(new Error('The object couldn’t be reached.'))
    expect((await first).status).toBe(503)
    return { ...s, joinBy, lookup }
  }

  it('keeps a new invite given while the one before it was still being made, when that one fails after', async () => {
    const second = 'd'.repeat(32)
    const { owner, read, joinBy, lookup, clock, ring } = await meeting(second)
    expect((await read(owner)).body.invite).toBe(clock.now + INVITE_DAYS * DAY)
    clock.now += OWED_RETRY_MS
    await ring(GROUP)
    expect((await lookup(second)).status).toBe(200)
    expect((await joinBy(await newMember(), second)).status).toBe(200)
  })

  it('keeps an invite sent again while it was still being made, when the first sending fails after', async () => {
    const again = 'c'.repeat(32)
    const { owner, read, joinBy, lookup, clock, ring } = await meeting(again)
    expect((await read(owner)).body.invite).toBe(clock.now + INVITE_DAYS * DAY)
    clock.now += OWED_RETRY_MS
    await ring(GROUP)
    expect((await lookup(again)).status).toBe(200)
    expect((await joinBy(await newMember(), again)).status).toBe(200)
  })
})

// A group's list of pieces counted each one's comments, every comment read at every look: about 48,500 rows a look in
// a full group, every five seconds from each open page (the audit of 2026-12-12, S3). Each piece keeps its count.
describe('the comments each piece keeps count of', () => {
  const [A, B] = ['A'.repeat(22), 'B'.repeat(22)]

  /** A group of three, made in its object's own database: Ada's piece A and Ben's piece B, Ben and Cy commenting. */
  function commented(sql = sqlite()) {
    const group = new Group(sql)
    group.create(GROUP, 'ada', 'key a', NAME, TITLE, 'subscription', 0)
    group.setInvite('ada', INVITE, 'proof', 0)
    group.join('ben', 'key b', NAME, INVITE, 'proof', 1)
    group.join('cy', 'key c', NAME, INVITE, 'proof', 2)
    group.share('ada', A, TITLE, 'a draft', 3)
    group.share('ben', B, TITLE, 'a draft', 4)
    for (const [who, piece] of [['ben', A], ['cy', A], ['cy', A], ['ada', B], ['cy', B]]) group.comment(who, piece, 'a comment', 5)
    return { sql, group }
  }
  /** Each piece's count, as listed, as kept, and as its comments are: the three the same. */
  const counts = (sql: Sql, group: Group) => {
    // Asked first, as every request asks it before anything else (`keyOf`).
    const listed = Object.fromEntries(group.pieces().map((one) => [one.id, one.comments]))
    const kept = sql.all('SELECT p.id, p.comments AS kept, (SELECT COUNT(*) FROM comments c WHERE c.piece = p.id) AS really FROM pieces p ORDER BY p.id')
    for (const row of kept) expect(row.kept).toBe(row.really)
    expect(listed).toEqual(Object.fromEntries(kept.map((row) => [row.id, row.kept])))
    return listed
  }

  it('lists the pieces without reading a comment, and counts them all again through the index', () => {
    const sql = sqlite()
    new Group(sql).pieces()
    const plan = (query: string) => sql.all(`EXPLAIN QUERY PLAN ${query}`).map((row) => String(row.detail)).join(' | ')
    expect(plan(LIST_PIECES)).not.toMatch(/comments|\bc\b/)
    expect(plan(COUNT_COMMENTS)).toContain('comments_piece')
    expect(plan(COUNT_COMMENTS)).not.toMatch(/SCAN (c|comments)\b(?! USING)/)
  })

  // The audit of 15 December (A2, B1): the list gave each piece's size as its letters, which SQLite counts by reading
  // the whole body through, every body at every look. Its bytes are the same for what Nib seals, and aren't counted.
  it('lists each piece’s size as its bytes', () => {
    const { sql, group } = commented()
    sql.run('UPDATE pieces SET body = ? WHERE id = ?', 'é'.repeat(10), A)
    expect(Object.fromEntries(group.pieces().map((one) => [one.id, one.size]))).toEqual({ [A]: 20, [B]: 'a draft'.length })
  })

  it('goes up with each comment', () => {
    const { sql, group } = commented()
    expect(counts(sql, group)).toEqual({ [A]: 3, [B]: 2 })
  })

  it('goes down with a comment taken back, or taken down by the owner', () => {
    const { sql, group } = commented()
    const [first, second] = group.piece(A).comments
    group.uncomment('ben', A, first.id, 6)
    group.uncomment('ada', A, second.id, 6)
    expect(counts(sql, group)).toEqual({ [A]: 1, [B]: 2 })
  })

  it('starts again at none for a piece no longer shared, then shared again', () => {
    const { sql, group } = commented()
    group.unshare('ben', B, 6)
    expect(counts(sql, group)).toEqual({ [A]: 3 })
    group.share('ben', B, TITLE, 'a draft', 7)
    expect(counts(sql, group)).toEqual({ [A]: 3, [B]: 0 })
  })

  it('loses a member’s comments as the owner removes them', () => {
    const { sql, group } = commented()
    group.leave('ada', 'cy', 6)
    expect(counts(sql, group)).toEqual({ [A]: 1, [B]: 1 })
  })

  it('loses a member’s comments, and their pieces, as they leave', () => {
    const { sql, group } = commented()
    group.leave('ben', 'ben', 6)
    expect(counts(sql, group)).toEqual({ [A]: 2 })
  })

  it('goes with a group deleted, and starts at none in one made again in the same object', () => {
    const { sql, group } = commented()
    group.delete('ada', 6)
    group.create(GROUP, 'ada', 'key a', NAME, TITLE, 'subscription', 7)
    group.share('ada', A, TITLE, 'a draft', 8)
    expect(counts(sql, group)).toEqual({ [A]: 0 })
    group.comment('ada', A, 'a comment', 9)
    expect(counts(sql, group)).toEqual({ [A]: 1 })
  })

  it('is counted for a group made before counts were kept, as its object starts, and the Worker from before reads and writes it as it did', () => {
    const sql = sqlite()
    // The tables as the Worker from before made them, and what it kept in them.
    sql.run('CREATE TABLE pieces (id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL)')
    sql.run('CREATE TABLE comments (id INTEGER PRIMARY KEY AUTOINCREMENT, piece TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)')
    for (const piece of [A, B]) sql.run("INSERT INTO pieces (id, author, title, body, updated) VALUES (?, 'ada', 't', 'b', 1)", piece)
    for (const piece of [A, A, A, B]) sql.run("INSERT INTO comments (piece, author, body, at) VALUES (?, 'ben', 'c', 2)", piece)
    const group = new Group(sql)
    expect(counts(sql, group)).toEqual({ [A]: 3, [B]: 1 })
    // Rolled back to: the Worker from before lists, shares and comments as it did, its own way.
    const before = 'SELECT p.id, p.author, p.title, LENGTH(p.body) AS size, p.updated, (SELECT COUNT(*) FROM comments c WHERE c.piece = p.id) AS comments FROM pieces p ORDER BY p.updated DESC, p.id'
    sql.run("INSERT INTO pieces (id, author, title, body, updated) VALUES (?, 'ben', 't', 'b', 3) ON CONFLICT (id) DO UPDATE SET title = excluded.title, body = excluded.body, updated = excluded.updated", 'C'.repeat(22))
    sql.run("INSERT INTO comments (piece, author, body, at) VALUES (?, 'ben', 'c', 4)", 'C'.repeat(22))
    expect(sql.all(before).map((row) => [row.id, row.comments])).toEqual([['C'.repeat(22), 1], [A, 3], [B, 1]])
  })

  it('is counted again as its object starts, so comments a Worker rolled back to left or took back leave no count wrong', () => {
    const { sql } = commented()
    // The Worker from before, rolled back to, counts nothing as it adds and deletes comments.
    sql.run("INSERT INTO comments (piece, author, body, at) VALUES (?, 'ada', 'c', 6)", A)
    sql.run("DELETE FROM comments WHERE piece = ? AND author = 'cy'", B)
    // Rolled forward: the group's object starts again.
    const again = new Group(sql)
    expect(counts(sql, again)).toEqual({ [A]: 4, [B]: 1 })
  })
})
