import { base64url } from '../../worker/base64'
import { bodyHash, groupMessage } from '../../worker/signing'
import { COMMENTS_PAGE, MAX_COMMENTS_PER_PIECE, MAX_MEMBERS, MAX_PIECES_PER_MEMBER, MAX_SEALED_COMMENT, MAX_SEALED_NAME, MAX_SEALED_PIECE } from '../../worker/wire.mjs'
import { SERVER } from '../lib/server'
import { within } from '../sync/api'
import { memberKey } from './crypto'

/** A refusal from the server, with its status, what it said, and why, where it says (worker/wire `GROUP_REFUSED`). */
export class GroupHttpError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * No answer came in the time a request is given (`ANSWER_MS`). On an iPhone the server's answer can be on its way for
 * far longer than the server took, or never arrive, and nothing in the page says so: a request waited on with no end
 * left its screen as it was ("Making…", build 64, 12 December).
 */
export class GroupUnanswered extends Error {
  constructor() {
    super('The writing groups server didn’t answer in time.')
  }
}

/**
 * How long a request is waited on with nothing coming: for its answer to begin, and then between one part of the
 * answer and the next; the server takes under a second. Not a limit on the whole of a long answer: a piece with
 * every comment it can take is megabytes, and comes for as long as it keeps coming.
 */
export const ANSWER_MS = 12_000
/**
 * The slowest a request's own body is taken to go up, in bytes a millisecond (128 kbit/s): nothing says how much of
 * it has gone, so one that carries a piece (up to 1.5 MB, worker/wire `MAX_SEALED_PIECE`) is waited on that much longer.
 */
export const SLOWEST_UP = 16

/** Who's asking: a member of a group, by the seed of its own key for it (groups/crypto). */
export type Asker = { group: string; member: string; seed: string }

/** A group, as the server answers a member (worker/group `read`): its name and members' names still sealed. */
export type Read = { me: string; title: string; prompt: boolean; members: { id: string; name: string; owner: boolean; joined: number }[]; invite: number | null }

/** A group sprint, as the server keeps it. */
export type GroupSprint = { id: string; startedAt: number; endsAt: number; by: string }

/** A member's count, sealed: of a week's words, or of a sprint's. */
export type SealedCount = { member: string; count: string }
/** A piece as the group's list has it: its title sealed, and nothing of its text. */
export type ListedPiece = { id: string; author: string; title: string; size: number; updated: number; comments: number }
/** All a group's page shows, as the server answers it in one (worker/group `page`): the group, a week's counts, its sprint and its pieces. */
export type PageRead = Read & { week: SealedCount[]; sprint: GroupSprint | null; counts: (SealedCount & { at: number })[]; pieces: ListedPiece[] }

/** The most an answer about a group is, but the three below: eight members' sealed names, and a little. */
const MOST_ANSWER = 64_000
/** What each row of a list carries besides what's sealed in it: its ids, its numbers and JSON's own marks. */
const ROW = 400
/**
 * The three answers that can be larger, each as large as the server may make it (worker/wire): every piece's
 * sealed title; one piece whole with every comment it can take; a page of comments. Held to the smaller size, a
 * piece of a few thousand words, or one with a dozen comments, couldn't be read by anyone (the audit of 2026-11-29).
 */
export const MOST_PIECES = MAX_MEMBERS * MAX_PIECES_PER_MEMBER * (MAX_SEALED_NAME + ROW)
export const MOST_PIECE = MAX_SEALED_PIECE + MAX_COMMENTS_PER_PIECE * (MAX_SEALED_COMMENT + ROW) + ROW
export const MOST_COMMENTS = COMMENTS_PAGE * (MAX_SEALED_COMMENT + ROW) + ROW
const encoder = new TextEncoder()

/**
 * The writing groups' routes (worker/groups), each request signed by the member asking, with its key for that
 * group: nothing sent is a secret that, caught on the way, would let anyone act as the member.
 */
export function groupsApi(base: string = SERVER, fetcher: typeof fetch = (...args) => fetch(...args)) {
  async function answer<T>(response: Response, most = MOST_ANSWER, onPart?: () => void): Promise<T> {
    // One too large is refused as that, not read as an answer with nothing in it. One cut short on the way is
    // neither: the connection dropped under it, or it was given up on (`asked`).
    const bytes = await within(response, most, onPart).catch((error: unknown) => {
      if (error instanceof TypeError || (error as { name?: string } | null)?.name === 'AbortError') throw error
      throw new Error('The writing groups server’s answer was too large.')
    })
    let json: { error?: string; code?: string } = {}
    try {
      json = JSON.parse(new TextDecoder().decode(bytes)) as { error?: string; code?: string }
    } catch {
      // Not JSON: said by its status alone.
    }
    if (!response.ok) throw new GroupHttpError(response.status, json.error ?? `The writing groups server said ${response.status}.`, typeof json.code === 'string' ? json.code : undefined)
    return json as T
  }

  /**
   * Asked, and waited on no longer than `ANSWER_MS` with nothing coming: for the answer to begin (and for what's
   * sent, `up` bytes of it, to go up first), then for each part of it after the last.
   */
  async function asked<T>(path: string, init: RequestInit, most: number | undefined, up = 0): Promise<T> {
    const ending = new AbortController()
    let timer = setTimeout(() => ending.abort(), ANSWER_MS + up / SLOWEST_UP)
    const more = () => {
      clearTimeout(timer)
      timer = setTimeout(() => ending.abort(), ANSWER_MS)
    }
    try {
      const response = await fetcher(`${base}${path}`, { ...init, signal: ending.signal })
      more()
      return await answer<T>(response, most, more)
    } catch (error) {
      if (ending.signal.aborted) throw new GroupUnanswered()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  /** Asked once more if no answer came, or the connection dropped under it. */
  async function twice<T>(ask: () => Promise<T>): Promise<T> {
    try {
      return await ask()
    } catch (error) {
      if (!(error instanceof GroupUnanswered || error instanceof TypeError)) throw error
      return ask()
    }
  }

  /** Sent once, signed as of now. */
  async function once<T>(who: Asker, method: string, path: string, text: string | undefined, hash: string, most: number | undefined): Promise<T> {
    const time = Date.now()
    const message = groupMessage({ group: who.group, member: who.member, method, path, time, bodyHash: hash })
    const { key } = await memberKey(who.seed)
    const signature = base64url(new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, encoder.encode(message))))
    const headers: Record<string, string> = {
      Authorization: `Member ${who.group}.${who.member}`,
      'X-Nib-Time': String(time),
      'X-Nib-Signature': signature,
      ...(text === undefined ? {} : { 'Content-Type': 'application/json' }),
    }
    return asked<T>(path, { method, headers, body: text }, most, text?.length)
  }

  /**
   * Sent, and sent once more if no answer comes, or the connection drops under it, where sending it twice comes to
   * the same as once: a read, or a change that puts something as it's said to be (PUT, PATCH). Signed afresh each
   * time: the server takes a signed request once (worker/group `taken`). What adds or takes away (POST, DELETE) is
   * sent once, and whoever asked hears that no answer came.
   */
  async function send<T>(who: Asker, method: string, path: string, body?: unknown, most?: number): Promise<T> {
    const text = body === undefined ? undefined : JSON.stringify(body)
    const hash = await bodyHash(encoder.encode(text ?? ''))
    const ask = () => once<T>(who, method, path, text, hash, most)
    return method === 'GET' || method === 'PUT' || method === 'PATCH' ? twice(ask) : ask()
  }

  const at = (who: Asker, rest = '') => `/v1/groups/${who.group}${rest}`
  return {
    create: (who: Asker, made: { publicKey: string; name: string; title: string; jws: string }) =>
      send<unknown>(who, 'POST', at(who), { key: made.publicKey, name: made.name, title: made.title, jws: made.jws }),
    read: (who: Asker) => send<Read>(who, 'GET', at(who)),
    /** All its page shows, for the week starting `week`, in the one request. */
    page: (who: Asker, week: string) => send<PageRead>(who, 'GET', at(who, `/page?week=${week}`), undefined, MOST_ANSWER + MOST_PIECES),
    rename: (who: Asker, title: string) => send<unknown>(who, 'PATCH', at(who), { title }),
    /** Inkwell's prompt of the day in the group, on or off: the owner's. */
    setPrompt: (who: Asker, prompt: boolean) => send<unknown>(who, 'PATCH', at(who), { prompt }),
    startSprint: (who: Asker, minutes: number, jws: string) => send<{ sprint: GroupSprint }>(who, 'POST', at(who, '/sprint'), { minutes, jws }),
    sprint: (who: Asker) => send<{ sprint: GroupSprint | null; counts: (SealedCount & { at: number })[] }>(who, 'GET', at(who, '/sprint')),
    countSprint: (who: Asker, sprint: string, count: string) => send<unknown>(who, 'PUT', at(who, '/sprint/count'), { sprint, count }),
    countWeek: (who: Asker, week: string, count: string) => send<unknown>(who, 'PUT', at(who, '/week'), { week, count }),
    week: (who: Asker, week: string) => send<{ counts: SealedCount[] }>(who, 'GET', at(who, `/week?week=${week}`)),
    invite: (who: Asker, invite: { id: string; proof: string; envelope: string }) => send<{ expiresAt: number }>(who, 'PUT', at(who, '/invite'), invite),
    endInvite: (who: Asker) => send<unknown>(who, 'DELETE', at(who, '/invite')),
    /** An invite, by its id: null for none, or one that's ended. */
    lookup: (id: string): Promise<{ group: string; envelope: string; expiresAt: number } | null> =>
      twice(() => asked<{ group: string; envelope: string; expiresAt: number }>(`/v1/invites/${id}`, { method: 'GET' }, undefined)).catch((error: unknown) => {
        if (error instanceof GroupHttpError && error.status === 404) return null
        throw error
      }),
    join: (who: Asker, joining: { publicKey: string; name: string; invite: string; proof: string }) =>
      send<unknown>(who, 'POST', at(who, '/members'), { key: joining.publicKey, name: joining.name, invite: joining.invite, proof: joining.proof }),
    /** `whom` out: the member itself, leaving, or one the owner removes. */
    leave: (who: Asker, whom: string) => send<{ deleted: boolean }>(who, 'DELETE', at(who, `/members/${whom}`)),
    delete: (who: Asker) => send<unknown>(who, 'DELETE', at(who)),
    pieces: (who: Asker) => send<{ pieces: ListedPiece[] }>(who, 'GET', at(who, '/pieces'), undefined, MOST_PIECES),
    /** `jws` left out altogether: the member's one share without Nib Plus (worker/groups). */
    share: (who: Asker, piece: string, sealed: { title: string; body: string; jws?: string }) => send<unknown>(who, 'PUT', at(who, `/pieces/${piece}`), sealed),
    piece: (who: Asker, piece: string) =>
      send<{ id: string; author: string; title: string; body: string; updated: number; comments: { id: number; piece: string; author: string; body: string; at: number }[] }>(who, 'GET', at(who, `/pieces/${piece}`), undefined, MOST_PIECE),
    unshare: (who: Asker, piece: string) => send<unknown>(who, 'DELETE', at(who, `/pieces/${piece}`)),
    comment: (who: Asker, piece: string, body: string) => send<{ id: number }>(who, 'POST', at(who, `/pieces/${piece}/comments`), { body }),
    uncomment: (who: Asker, piece: string, id: number) => send<unknown>(who, 'DELETE', at(who, `/pieces/${piece}/comments/${id}`)),
    /** Notifications on for this device, by its token for Apple's push service (groups/push); and off. */
    pushOn: (who: Asker, token: string, sandbox: boolean) => send<unknown>(who, 'PUT', at(who, '/push'), { token, sandbox }),
    pushOff: (who: Asker, token: string) => send<unknown>(who, 'DELETE', at(who, `/push/${token}`)),
    /** Comments left on this member's pieces after comment `since`. */
    commentsFor: (who: Asker, since: number) =>
      send<{ comments: { id: number; piece: string; author: string; body: string; at: number }[]; more: boolean }>(who, 'GET', at(who, `/comments?since=${since}`), undefined, MOST_COMMENTS),
  }
}

export type GroupsApi = ReturnType<typeof groupsApi>
