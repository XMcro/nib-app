import { base64, base64url } from '../../worker/base64'
import { memberOf } from '../../worker/signing'
import { signer } from '../sync/crypto'

/**
 * A writing group's keys, which only its members hold, and the server never sees (worker/groups):
 *   - the group's own key, AES-GCM, that seals its name, its members' names and all they share in it;
 *   - each member's signing key, Ed25519, its own for that group and made on joining, kept as a seed: the server
 *     knows the member by a hash of the public half, and checks every request against it;
 *   - an invite's code, twelve characters, from which come the id the server files the invite under, the proof
 *     that joining has the code, and the key that seals the group's key in the invite's envelope. All three come
 *     from one key made slowly from the code, so neither the envelope nor the id can be matched by trying codes.
 */

const encoder = new TextEncoder()
// Crockford base32, as sync codes are (sync/crypto): no I, L, O or U.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CODE_LENGTH = 12
/** How slowly an invite's envelope key is made: as a shared draft's password is (share/crypto). */
const ENVELOPE_ITERATIONS = 600_000
/** Names, and a group's name, are sealed at this size whatever their length: sixty characters fit, of any script. */
export const NAME_BYTES = 256
const ENVELOPE_BYTES = 512

/** XXXX-XXXX-XXXX: twelve characters, 60 bits, read out or typed. */
export function newInviteCode(): string {
  // 32 goes into 256 whole, so each character is as likely as any other.
  const raw = [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((byte) => ALPHABET[byte & 31]).join('')
  return raw.match(/.{4}/g)!.join('-')
}

/** An invite's code, from whatever was typed or pasted (its link too), forgiving where Crockford is: O as 0, I and L as 1. */
export function parseInviteCode(input: string): string | null {
  const after = input.includes('#') ? input.slice(input.lastIndexOf('#') + 1) : input.replace(/^nib:\/\/group\//i, '')
  const raw = after
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
  if (raw.length !== CODE_LENGTH || [...raw].some((char) => !ALPHABET.includes(char))) return null
  return raw.match(/.{4}/g)!.join('-')
}

export type InviteParts = { id: string; proof: string; key: CryptoKey }

/**
 * What an invite's code makes: the invite's id, the proof of having the code, and the key its envelope is sealed with,
 * each from the one key made slowly from it. The id and the proof made quickly from the code itself, whoever held the
 * server's copy could try codes against the id about a thousand times faster than the slow key meant (the audit of
 * 2026-11-29). Writing groups weren't out yet: no invite was made the old way.
 */
export async function inviteParts(code: string): Promise<InviteParts> {
  const raw = encoder.encode(code.replace(/-/g, ''))
  const salt = encoder.encode('nib-group-invite-v1')
  const slow = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveBits'])
  const made = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ENVELOPE_ITERATIONS, hash: 'SHA-256' }, slow, 256)
  const base = await crypto.subtle.importKey('raw', made, 'HKDF', false, ['deriveBits', 'deriveKey'])
  const hkdf = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt, info: encoder.encode(info) })
  const id = new Uint8Array(await crypto.subtle.deriveBits(hkdf('invite-id'), base, 128))
  const proof = new Uint8Array(await crypto.subtle.deriveBits(hkdf('invite-proof'), base, 192))
  const key = await crypto.subtle.deriveKey(hkdf('invite-envelope'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  return { id: [...id].map((byte) => byte.toString(16).padStart(2, '0')).join(''), proof: base64url(proof), key }
}

/** Sealed with `key`, as `what`, at `size` bytes whatever its length: base64 of the IV and the ciphertext. */
async function seal(key: CryptoKey, what: string, value: unknown, size: number): Promise<string> {
  const json = encoder.encode(JSON.stringify(value))
  // Padded with spaces after the JSON, which JSON.parse skips; one longer than `size` goes as it is.
  const plain = new Uint8Array(Math.max(size, json.length)).fill(0x20)
  plain.set(json)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`nib-group/${what}`) }, key, plain))
  const out = new Uint8Array(iv.length + cipher.length)
  out.set(iv)
  out.set(cipher, iv.length)
  return base64(out)
}

async function open(key: CryptoKey, what: string, sealed: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(sealed), (char) => char.charCodeAt(0))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(`nib-group/${what}`) }, key, bytes.slice(12))
  return JSON.parse(new TextDecoder().decode(plain))
}

/** What an invite's envelope holds: the group, its key, and its name, to say what joining is joining. */
export type Envelope = { group: string; key: string; title: string }

export const sealEnvelope = (parts: InviteParts, envelope: Envelope) => seal(parts.key, `invite/${parts.id}`, envelope, ENVELOPE_BYTES)

export async function openEnvelope(parts: InviteParts, sealed: string): Promise<Envelope> {
  const value = (await open(parts.key, `invite/${parts.id}`, sealed)) as Partial<Envelope> | null
  if (typeof value?.group !== 'string' || typeof value.key !== 'string' || typeof value.title !== 'string') throw new Error('Not an invite’s envelope.')
  return value as Envelope
}

/** A new group: its id, which the server sees, and its key, which it never does. */
export function newGroup(): { id: string; key: string } {
  return { id: base64url(crypto.getRandomValues(new Uint8Array(16))), key: base64(crypto.getRandomValues(new Uint8Array(32))) }
}

/**
 * A key made ready for use, once for each: every request a member sends is signed with theirs, and every name and
 * count opened with the group's, and made ready each time that was five imports a request (build 64, 12 December).
 * Kept only while Nib is open, as the seeds and keys they're made from are (groups/store); one that couldn't be made
 * isn't kept, and a handful of groups is all there is to keep.
 */
function once<T>(made: Map<string, Promise<T>>, from: string, make: () => Promise<T>): Promise<T> {
  const kept = made.get(from)
  if (kept) return kept
  if (made.size >= 64) made.clear()
  const making = make()
  made.set(from, making)
  making.catch(() => made.delete(from))
  return making
}
const groupKeys = new Map<string, Promise<CryptoKey>>()
const memberKeys = new Map<string, Promise<{ key: CryptoKey; publicKey: string }>>()

const groupKey = (raw: string) => once(groupKeys, raw, () => crypto.subtle.importKey('raw', Uint8Array.from(atob(raw), (char) => char.charCodeAt(0)), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']))

/**
 * A name, a group's name or anything else of the group's, sealed with its key as `what` (`name/<group>/<member>`,
 * `title/<group>`, `piece/<id>/<member>`, `comment/<piece>/<member>`), padded to `size` bytes: 256, for names, by
 * default. What a member seals names them, so it opens only as theirs: tied to the group and the piece alone, the
 * server could say one member's name, piece, comment or count was another's (the audit of 2026-11-29).
 */
export async function sealIn(key: string, what: string, value: unknown, size = NAME_BYTES): Promise<string> {
  return seal(await groupKey(key), what, value, size)
}

/** The ids of a member's pieces in a group (groups/pieces): a key of its own, made from the group's, so the same document has the same piece on every one of its writer's devices. */
export async function pieceKey(key: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', Uint8Array.from(atob(key), (char) => char.charCodeAt(0)), 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('nib-group-v1'), info: encoder.encode('piece-ids') }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])
}

export async function openIn(key: string, what: string, sealed: string): Promise<unknown> {
  return open(await groupKey(key), what, sealed)
}

/** A member's signing key, from its seed. */
export function memberKey(seed: string): Promise<{ key: CryptoKey; publicKey: string }> {
  return once(memberKeys, seed, async () => {
    const made = await signer(Uint8Array.from(atob(seed), (char) => char.charCodeAt(0)))
    if (!made) throw new Error('This device can’t sign for a writing group.')
    return made
  })
}

/** A new member's key, for one group: its seed, kept; its public half, sent; and the id the server knows it by. */
export async function newMember(): Promise<{ seed: string; publicKey: string; member: string }> {
  const seed = base64(crypto.getRandomValues(new Uint8Array(32)))
  const { publicKey } = await memberKey(seed)
  return { seed, publicKey, member: await memberOf(publicKey) }
}
