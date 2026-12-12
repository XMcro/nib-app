import { describe, expect, it, vi } from 'vitest'
import { memberOf } from '../../worker/signing'
import { inviteParts, memberKey, newGroup, newInviteCode, newMember, openEnvelope, openIn, parseInviteCode, sealEnvelope, sealIn } from './crypto'

/** A writing group's keys (src/groups): its own, the invite's, and each member's. None of them ever reaches the server. */

describe('an invite’s code', () => {
  it('is twelve letters and digits a person can read out, in threes of four', () => {
    const code = newInviteCode()
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(newInviteCode()).not.toBe(code)
  })

  it('is read however it’s typed or pasted: lower case, spaced, with O for 0 and I or L for 1, or in its link', () => {
    expect(parseInviteCode('abcd efgh jk01')).toBe('ABCD-EFGH-JK01')
    expect(parseInviteCode('ABCD-EFGH-JKOI')).toBe('ABCD-EFGH-JK01')
    expect(parseInviteCode('https://share.nibprivacy.com/g#ABCD-EFGH-JK01')).toBe('ABCD-EFGH-JK01')
    expect(parseInviteCode('nib://group/ABCD-EFGH-JK01')).toBe('ABCD-EFGH-JK01')
    expect(parseInviteCode('ABCD-EFGH')).toBeNull()
    expect(parseInviteCode('ABCD-EFGH-JKU1')).toBeNull()
  })

  it('makes the same id, proof and envelope key wherever it’s typed, and different ones for another code', async () => {
    const code = 'ABCD-EFGH-JK01'
    const [one, two, other] = await Promise.all([inviteParts(code), inviteParts(code), inviteParts('ABCD-EFGH-JK02')])
    expect(one.id).toMatch(/^[0-9a-f]{32}$/)
    expect(one.proof).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(two.id).toBe(one.id)
    expect(two.proof).toBe(one.proof)
    expect(other.id).not.toBe(one.id)
    // The envelope opens with the key the same code makes, and with no other.
    const envelope = await sealEnvelope(one, { group: 'G'.repeat(22), key: 'k', title: 'Thursday writers' })
    expect(await openEnvelope(two, envelope)).toEqual({ group: 'G'.repeat(22), key: 'k', title: 'Thursday writers' })
    await expect(openEnvelope(other, envelope)).rejects.toThrow()
  })

  // The audit of 2026-11-29 (Low 1): the id and the proof were made from the code in one quick step, so whoever held
  // the server's copy could try codes against the id about a thousand times faster than the envelope's slow key meant.
  it('makes its id and proof, as its envelope key, only from the slow key', async () => {
    const encoder = new TextEncoder()
    const salt = encoder.encode('nib-group-invite-v1')
    const hkdf = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt, info: encoder.encode(info) })
    const hex = (bits: ArrayBuffer) => Buffer.from(bits).toString('hex')
    const parts = await inviteParts('ABCD-EFGH-JK01')
    // Not from the code quickly, as they were.
    const quick = await crypto.subtle.importKey('raw', encoder.encode('ABCDEFGHJK01'), 'HKDF', false, ['deriveBits'])
    expect(parts.id).not.toBe(hex(await crypto.subtle.deriveBits(hkdf('invite-id'), quick, 128)))
    expect(parts.proof).not.toBe(Buffer.from(await crypto.subtle.deriveBits(hkdf('invite-proof'), quick, 192)).toString('base64url'))
    // From 600,000 rounds of PBKDF2 first.
    const code = await crypto.subtle.importKey('raw', encoder.encode('ABCDEFGHJK01'), 'PBKDF2', false, ['deriveBits'])
    const slow = await crypto.subtle.importKey('raw', await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' }, code, 256), 'HKDF', false, ['deriveBits'])
    expect(parts.id).toBe(hex(await crypto.subtle.deriveBits(hkdf('invite-id'), slow, 128)))
    expect(parts.proof).toBe(Buffer.from(await crypto.subtle.deriveBits(hkdf('invite-proof'), slow, 192)).toString('base64url'))
  })
})

describe('a group’s key', () => {
  it('seals names so that only its members open them, each for what it was sealed as', async () => {
    const group = newGroup()
    expect(group.id).toMatch(/^[A-Za-z0-9_-]{22}$/)
    const sealed = await sealIn(group.key, `name/${group.id}`, 'Ada')
    expect(sealed).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(sealed.length).toBeLessThanOrEqual(400)
    expect(await openIn(group.key, `name/${group.id}`, sealed)).toBe('Ada')
    // Not as something else, nor with another group's key.
    await expect(openIn(group.key, `title/${group.id}`, sealed)).rejects.toThrow()
    await expect(openIn(newGroup().key, `name/${group.id}`, sealed)).rejects.toThrow()
    // Every name seals to the same length, so the server can't tell a short one from a long one.
    expect((await sealIn(group.key, 'name/x', 'A long name, sixty characters at most, of a writer here.')).length).toBe(sealed.length)
  })
})

describe('a member’s key', () => {
  it('is its own, kept as a seed, and the server knows the member by a hash of its public half', async () => {
    const member = await newMember()
    expect(member.member).toBe(await memberOf(member.publicKey))
    const again = await memberKey(member.seed)
    expect(again.publicKey).toBe(member.publicKey)
    const message = new TextEncoder().encode('signed')
    const signature = await crypto.subtle.sign({ name: 'Ed25519' }, again.key, message)
    const publicKey = await crypto.subtle.importKey('raw', Buffer.from(member.publicKey, 'base64url'), { name: 'Ed25519' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'Ed25519' }, publicKey, signature, message)).toBe(true)
    expect((await newMember()).member).not.toBe(member.member)
  })
})

// Every request a member sends is signed, and every name opened: with the keys made ready each time, a group's page
// did five key imports a request, and four requests to open (build 64, 12 December).
describe('a group’s keys, made ready once', () => {
  it('a member’s signing key is made from its seed once, however many requests it signs', async () => {
    const { seed } = await newMember()
    const imports = vi.spyOn(crypto.subtle, 'importKey')
    const one = await memberKey(seed)
    const made = imports.mock.calls.length
    const two = await memberKey(seed)
    expect(imports.mock.calls.length).toBe(made)
    expect(two.key).toBe(one.key)
    // Another member's is its own.
    expect((await memberKey((await newMember()).seed)).key).not.toBe(one.key)
    imports.mockRestore()
  })

  it('a group’s key is made ready once, for all it seals and opens', async () => {
    const { key } = newGroup()
    const imports = vi.spyOn(crypto.subtle, 'importKey')
    const sealed = await sealIn(key, 'name/g/m', 'Ana')
    const made = imports.mock.calls.length
    expect(await openIn(key, 'name/g/m', sealed)).toBe('Ana')
    await sealIn(key, 'title/g', 'Thursdays')
    expect(imports.mock.calls.length).toBe(made)
    imports.mockRestore()
  })
})
