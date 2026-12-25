import type { Call } from './answer'
import { isBase64 } from './base64'
import type { GroupProof, GroupRequests, InviteRequests } from './group'
import { json, MAX_RECEIPT, networksOf, parseJson, readBytes, sha256 } from './http'
import { JwsError, type Claims } from './jws'
import { paidThrough } from './paid'
import { spendEach, type QuotaRequests } from './quota'
import { bodyHash, groupMessage, PUBLIC_KEY } from './signing'
import type { SubscriberRequests } from './subscriber'
import { GROUP_ID_SHAPE, GROUP_SPRINT_MINUTES, INVITE_ID_SHAPE, MAX_SEALED_COMMENT, MAX_SEALED_COUNT, MAX_SEALED_ENVELOPE, MAX_SEALED_NAME, MAX_SEALED_PIECE, MEMBER_ID_SHAPE, PIECE_ID_SHAPE, PUSH_TOKEN_SHAPE } from './wire.mjs'

/**
 * Writing groups, over HTTP: private groups of a few writers, joined by an invite (src/groups). A plain function
 * over its dependencies, like shares.ts, so it can be tested without a Worker runtime.
 *
 *   POST   /v1/groups/:group                   { key, name, title, jws }       make one, with Nib Plus: its maker owns it
 *   GET    /v1/groups/:group                                                   a member: its name, who's in it, and the invite's end
 *   PATCH  /v1/groups/:group                   { title?, prompt? }             the owner: a new name; Inkwell's prompt of the day on or off
 *   POST   /v1/groups/:group/sprint            { minutes, jws }                a sprint, with Nib Plus, one at a time
 *   GET    /v1/groups/:group/sprint                                            a member: the sprint, and each member's count, sealed
 *   PUT    /v1/groups/:group/sprint/count      { sprint, count }               what this member wrote in it, sealed
 *   PUT    /v1/groups/:group/week              { week, count }                 this member's words for a week, sealed
 *   GET    /v1/groups/:group/week?week=:monday                                 a member: each member's words for the week, sealed
 *   GET    /v1/groups/:group/page?week=:monday                                 a member: all of the above its page shows, and its pieces, in one
 *   PUT    /v1/groups/:group/invite            { id, proof, envelope }         the owner: a new invite, in place of any before
 *   DELETE /v1/groups/:group/invite                                            the owner: no invite
 *   GET    /v1/invites/:invite                                                 whoever has the code: the group, and its key sealed
 *   POST   /v1/groups/:group/members           { key, name, invite, proof }    join, by the invite
 *   DELETE /v1/groups/:group/members/:member                                   leave; or the owner removes a member
 *   DELETE /v1/groups/:group                                                   the owner: the group, and everything in it
 *   GET    /v1/groups/:group/pieces                                            a member: the pieces shared, without their text
 *   PUT    /v1/groups/:group/pieces/:piece     { title, body, jws }            share a piece, or again in place, with Nib Plus
 *                                              { title, body }                 or without it, the one piece a member may (worker/group `share`)
 *   GET    /v1/groups/:group/pieces/:piece                                     a member: a piece whole, and its comments
 *   DELETE /v1/groups/:group/pieces/:piece                                     its author, or the owner: not shared any more
 *   POST   /v1/groups/:group/pieces/:piece/comments          { body }          a comment on a passage
 *   DELETE /v1/groups/:group/pieces/:piece/comments/:id                        whoever left it, or the owner: taken back
 *   GET    /v1/groups/:group/comments?since=:id                                comments on this member's pieces, after `since`
 *   PUT    /v1/groups/:group/push              { token, sandbox }              notifications on for one of this member's devices (worker/apns)
 *   DELETE /v1/groups/:group/push/:token                                       and off
 *
 * Every request but an invite's lookup is signed by a member, with a key of its own for this group made on joining
 * (src/groups): `Authorization: Member <group>.<member>`, `X-Nib-Time` and `X-Nib-Signature`, over worker/signing
 * `groupMessage`. Making a group or joining one, the key comes in the body, and the member is its hash. The server
 * never has the group's key: names, and the invite's envelope, are sealed with it before they're sent.
 */

/** An invite's link (groups/index `inviteLink`): this page, the code after the #, which a browser never sends. */
export const INVITE_PATH = '/g'

/** The invite page's headers: its one script from this site, nothing fetched, nothing framed. */
export const INVITE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-cache',
}

/** The page an invite's link opens: it says what it is, and its script (site/invite.js) shows the code and opens Nib at it. */
export const INVITE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>An invite to a writing group in Nib</title>
<link rel="icon" href="/favicon.png">
<style>
:root { color-scheme: light dark; --ink: #1a1a1a; --muted: #6b6b6b; --paper: #fff; --line: #e8e8e8 }
@media (prefers-color-scheme: dark) { :root { --ink: #e6e6e6; --muted: #8b8b90; --paper: #111214; --line: #232529 } }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif }
main { max-width: 30rem; margin: 0 auto; padding: 3rem 1.25rem }
h1 { font-size: 1.4rem; margin: 0 0 .75rem }
p { color: var(--muted) }
.code { font: 600 1.6rem/1.3 ui-monospace, Menlo, monospace; letter-spacing: .08em; color: var(--ink); margin: 1.5rem 0 }
.open { display: inline-block; background: var(--ink); color: var(--paper); text-decoration: none; padding: .7rem 1.1rem; border-radius: .5rem; font-weight: 600 }
a { color: inherit }
</style>
<script type="module" src="/invite.js"></script>
</head>
<body>
<main>
<h1>You’re invited to a writing group</h1>
<p>It’s in Nib, the writing app. Open the invite in Nib, or type its code there, in Writing groups, then Join with a code.</p>
<p class="code" id="code"></p>
<p><a class="open" id="open" href="nib://group/">Open in Nib</a></p>
<p>Don’t have Nib yet? <a href="https://apps.apple.com/app/nib-private-notes/id6815422995">Get it from the App Store</a>, then come back to this link.</p>
<noscript><p>The invite’s code is the end of this page’s address, after the #.</p></noscript>
</main>
</body>
</html>
`

export type GroupDeps = {
  group(id: string): GroupRequests
  invite(id: string): InviteRequests
  subscriber(key: string): SubscriberRequests
  /** Lookups of invites from one network, by a hash of it keyed with `secret`. */
  quota(key: string): QuotaRequests
  /** COINS_ADMIN, the Worker's secret: the key a quota's name is hashed with. */
  secret: string | undefined
  verify(jws: string): Promise<Claims>
  /** The kill switch: nothing made, joined, looked up or read. Members can still leave, and owners delete. */
  off: boolean
  /** Groups taken down: answered only to be left or deleted. */
  blocked: string[]
  now(): number
}

const ROUTE = new RegExp(`^/v1/groups/(${GROUP_ID_SHAPE})(?:/(invite|members|sprint|week|push|page)(?:/(${MEMBER_ID_SHAPE}|count|${PUSH_TOKEN_SHAPE}))?)?$`)
const PUSH_TOKEN = new RegExp(`^${PUSH_TOKEN_SHAPE}$`)
/** A week, by its Monday. */
const WEEK = /^\d{4}-\d{2}-\d{2}$/

/**
 * A week to count words for: a real Monday, this week's or last week's somewhere in the world. Any date taken, one
 * far ahead let go of every other member's weeks (worker/group `countWeek`; the review of 2026-11-27).
 */
export function aWeek(week: string, now: number): boolean {
  if (!WEEK.test(week)) return false
  const monday = Date.parse(`${week}T00:00:00Z`)
  if (Number.isNaN(monday) || new Date(monday).toISOString().slice(0, 10) !== week || new Date(monday).getUTCDay() !== 1) return false
  return monday >= now - 15 * 86_400_000 && monday <= now + 86_400_000
}
const SPRINT_ID = /^[0-9a-f]{22}$/
/** A piece, its comments, or one of them; or the comments on a member's pieces. */
const PIECE_ROUTE = new RegExp(`^/v1/groups/(${GROUP_ID_SHAPE})/(?:pieces(?:/(${PIECE_ID_SHAPE})(?:/comments(?:/(\\d{1,12}))?)?)?|(comments))$`)
const INVITE_ROUTE = new RegExp(`^/v1/invites/(${INVITE_ID_SHAPE})$`)
const MEMBER = new RegExp(`^Member (${GROUP_ID_SHAPE})\\.(${MEMBER_ID_SHAPE})$`)
const INVITE_ID = new RegExp(`^${INVITE_ID_SHAPE}$`)
/** A hash, in hex: an invite's proof, as the owner sends it. */
const HASH = /^[0-9a-f]{64}$/
/** The proof an invite's code makes (src/groups), as a joining member sends it: hashed here, and compared. */
const PROOF = /^[A-Za-z0-9_-]{16,128}$/
/** Lookups of invites from one network in a day, and from the wider one around it: far past anyone joining, and far short of guessing a code. */
export const INVITE_LOOKUPS_PER_DAY = 30
export const INVITE_LOOKUPS_PER_WIDE_PER_DAY = 120
/** The most any request carries: making a group brings a receipt; sharing a piece, that and the piece. */
const MAX_GROUP_BODY = MAX_RECEIPT + 4_000
const MAX_PIECE_BODY = MAX_SEALED_PIECE + MAX_RECEIPT + 4_000

const sealed = (value: unknown, most: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= most && isBase64(value)

/** Handles writing groups' routes. */
export async function handleGroups(request: Request, deps: GroupDeps): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const reply = ({ status, body }: Call) => json(request, status, body)
  const unavailable = () => json(request, 503, { error: 'Writing groups are turned off for now.' })

  const invite = INVITE_ROUTE.exec(path)
  if (invite && request.method === 'GET') {
    if (deps.off) return unavailable()
    const [here, around] = await networksOf(request, deps.secret, 'nib-quota', (network) => `invites ${network}`)
    const tooMany = 'Too many invites looked up from here today. Try again tomorrow.'
    const spent = await spendEach([
      [deps.quota(here), INVITE_LOOKUPS_PER_DAY, tooMany],
      [deps.quota(around), INVITE_LOOKUPS_PER_WIDE_PER_DAY, tooMany],
    ])
    if ('refused' in spent) return reply(spent.refused)
    const found = await deps.invite(invite[1]).get()
    // One to a group taken down is no invite at all.
    if (found.status === 200 && deps.blocked.includes((found.body as { group: string }).group)) return json(request, 404, { error: 'That invite has ended, or there never was one.' })
    return reply(found)
  }

  const route = ROUTE.exec(path)
  const pieceRoute = route ? null : PIECE_ROUTE.exec(path)
  if (!route && !pieceRoute) return json(request, 404, { error: 'Not found.' })
  const [, groupId, part, whom] = route ?? [path, pieceRoute![1], 'pieces', undefined]
  const [, , pieceId, commentId, mine] = pieceRoute ?? []
  const auth = MEMBER.exec(request.headers.get('Authorization') ?? '')
  if (!auth || auth[1] !== groupId) return json(request, 401, { error: 'Expected a member’s signed request.' })
  const member = auth[2]
  const method = request.method
  // Leaving, deleting and taking back take nothing more in: they're answered when the group is taken down, or all groups are off.
  const lettingGo = method === 'DELETE'
  if (!lettingGo && deps.blocked.includes(groupId)) return json(request, 451, { error: 'This group has been taken down.' })
  if (!lettingGo && deps.off) return unavailable()

  // The body, read once: what's signed is its hash, so it's read before the signature is checked.
  const bytes = await readBytes(request, pieceId !== undefined && method === 'PUT' ? MAX_PIECE_BODY : MAX_GROUP_BODY)
  const body = bytes.length > 0 ? parseJson(bytes) : null
  const proof: GroupProof = {
    member,
    message: groupMessage({ group: groupId, member, method, path: path + url.search, time: Number(request.headers.get('X-Nib-Time')), bodyHash: await bodyHash(bytes) }),
    time: Number(request.headers.get('X-Nib-Time')),
    signature: request.headers.get('X-Nib-Signature') ?? '',
    // One that changes something is taken once (worker/group `taken`).
    ...(method === 'GET' ? {} : { once: crypto.randomUUID() }),
  }
  const group = deps.group(groupId)
  const bad = (what: string) => json(request, 400, { error: `Expected ${what}.` })

  // A current subscription, by its receipt, and not one refunded since (worker/subscriber `entitle`): the claims, or the answer refusing it.
  // With `place`, a member of this group it's to pay for, one of the subscription's places for members too, in the same call (`claimMember`).
  const paid = async (jws: unknown, refusal: string, place?: string): Promise<(Claims & { claim?: number }) | Response> => {
    if (typeof jws !== 'string') return bad('an App Store receipt')
    let claims: Claims
    try {
      claims = await deps.verify(jws)
    } catch (error) {
      // The check's own words are for the log, and never the receipt, as sync's are (the audit of 2026-11-29).
      console.warn('Nib: an App Store receipt was refused', error instanceof JwsError ? error.message : error instanceof Error ? error.name : 'unknown')
      return json(request, 403, { error: 'The App Store receipt was not accepted.' })
    }
    if (!paidThrough(claims.expiresAt, deps.now())) return json(request, 403, { error: refusal })
    const subscriber = deps.subscriber(await sha256(claims.originalTransactionId))
    const entitled = place === undefined ? await subscriber.entitle(claims.expiresAt, claims.purchasedAt) : await subscriber.claimMember(place, claims.purchasedAt, claims.expiresAt)
    return entitled.status === 200 ? { ...claims, claim: (entitled.body as { claim?: number }).claim } : reply(entitled)
  }

  /**
   * A piece shared, or a sprint started, which take Nib Plus: the member it's for takes one of the places for members
   * of the subscription whose receipt pays (worker/subscriber `claimMember`), given back if the group refuses it or
   * doesn't answer. Any receipt paid for any member of any group, and one subscriber's shared a piece for 21 strangers
   * in three groups another subscription made (the audit of 2026-11-29, Low 3; the owner's decision of 30 November).
   * Kept as a hash of the group's id and the member's: the subscription's record is outside the EU, as groups aren't.
   */
  const paidFor = async (jws: unknown, refusal: string, act: () => Promise<Call>): Promise<Response> => {
    const place = await sha256(`${groupId} ${member}`)
    const claims = await paid(jws, refusal, place)
    if (claims instanceof Response) return claims
    const giveBack = async () => deps.subscriber(await sha256(claims.originalTransactionId)).releaseMember(place, claims.claim!)
    let done: Call
    try {
      done = await act()
    } catch (error) {
      try {
        await giveBack()
      } catch {
        // Unreachable too: as it was, until the place goes unused for 60 days.
      }
      throw error
    }
    if (done.status !== 200) await giveBack()
    return reply(done)
  }

  if (pieceRoute) {
    if (mine !== undefined && method === 'GET') {
      const since = Number(url.searchParams.get('since') ?? '0')
      if (!Number.isSafeInteger(since) || since < 0) return bad('`since`, a comment’s id')
      return reply(await group.commentsFor(proof, since))
    }
    if (pieceId === undefined && mine === undefined && method === 'GET') return reply(await group.pieces(proof))
    if (pieceId !== undefined && commentId === undefined && !path.endsWith('/comments')) {
      if (method === 'GET') return reply(await group.piece(proof, pieceId))
      if (method === 'DELETE') return reply(await group.unshare(proof, pieceId))
      if (method === 'PUT') {
        if (!sealed(body?.title, MAX_SEALED_NAME)) return bad('a sealed title')
        if (!sealed(body.body, MAX_SEALED_PIECE)) return bad('a sealed piece')
        const [title, text]: string[] = [body.title, body.body]
        // No receipt at all is the member's one free share (the owner's, 19 December): asked of no subscription, and
        // taking no place in one. A Nib from before never sends one: without Plus it never asked (src/components/GroupsPanel).
        if (body.jws === undefined) return reply(await group.share(proof, pieceId, title, text, true))
        return paidFor(body.jws, 'Sharing a piece in a writing group takes Nib Plus.', () => group.share(proof, pieceId, title, text))
      }
    }
    if (pieceId !== undefined && path.endsWith('/comments') && method === 'POST') {
      if (!sealed(body?.body, MAX_SEALED_COMMENT)) return bad('a sealed comment')
      return reply(await group.comment(proof, pieceId, body.body))
    }
    if (pieceId !== undefined && commentId !== undefined && method === 'DELETE') return reply(await group.uncomment(proof, pieceId, Number(commentId)))
    return json(request, 405, { error: 'Not a request a group takes.' })
  }

  if (part === undefined && method === 'POST') {
    if (typeof body?.key !== 'string' || !PUBLIC_KEY.test(body.key)) return bad('a public key')
    if (!sealed(body.name, MAX_SEALED_NAME)) return bad('a sealed name')
    if (!sealed(body.title, MAX_SEALED_NAME)) return bad('a sealed name for the group')
    const claims = await paid(body.jws, 'Making a writing group takes Nib Plus.')
    if (claims instanceof Response) return claims
    const subscription = await sha256(claims.originalTransactionId)
    const claimed = await deps.subscriber(subscription).claimGroup(groupId, claims.purchasedAt, claims.expiresAt)
    if (claimed.status !== 200) return reply(claimed)
    const { claim } = claimed.body as { claim: number }
    let created: Call
    try {
      created = await group.create({ ...proof, key: body.key }, groupId, body.name, body.title, subscription)
    } catch (error) {
      // No answer from its object: its claim given back too, as for a refusal. Kept, one of the subscription's places
      // was held for good (the audit of 2026-11-29); made all the same, its maker sending it again takes it again.
      try {
        await deps.subscriber(subscription).releaseGroup(groupId, claim)
      } catch {
        // Unreachable too: as it was.
      }
      throw error
    }
    // Not made after all (its id taken, or the request refused): its claim on the place given back (worker/subscriber `releaseGroup`).
    if (created.status !== 200) await deps.subscriber(subscription).releaseGroup(groupId, claim)
    return reply(created)
  }
  if (part === undefined && method === 'GET') return reply(await group.read(proof))
  if (part === undefined && method === 'PATCH') {
    const title = body?.title
    const prompt = body?.prompt
    if (title !== undefined && !sealed(title, MAX_SEALED_NAME)) return bad('a sealed name for the group')
    if (prompt !== undefined && typeof prompt !== 'boolean') return bad('`prompt` to be true or false')
    if (title === undefined && prompt === undefined) return bad('a name or `prompt`')
    return reply(await group.change(proof, { title: title as string | undefined, prompt: prompt as boolean | undefined }))
  }

  if (part === 'sprint' && whom === undefined && method === 'POST') {
    const minutes = body?.minutes
    const [least, most] = GROUP_SPRINT_MINUTES
    if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < least || minutes > most) return bad(`a sprint of ${least} to ${most} minutes`)
    return paidFor(body?.jws, 'Starting a group sprint takes Nib Plus.', () => group.startSprint(proof, minutes))
  }
  if (part === 'sprint' && whom === undefined && method === 'GET') return reply(await group.sprint(proof))
  if (part === 'sprint' && whom === 'count' && method === 'PUT') {
    if (typeof body?.sprint !== 'string' || !SPRINT_ID.test(body.sprint)) return bad('a sprint id')
    if (!sealed(body.count, MAX_SEALED_COUNT)) return bad('a sealed count')
    return reply(await group.countSprint(proof, body.sprint, body.count))
  }
  if (part === 'week' && whom === undefined && method === 'PUT') {
    if (typeof body?.week !== 'string' || !aWeek(body.week, deps.now())) return bad('this week or last, by its Monday')
    if (!sealed(body.count, MAX_SEALED_COUNT)) return bad('a sealed count')
    return reply(await group.countWeek(proof, body.week, body.count))
  }
  if (part === 'week' && whom === undefined && method === 'GET') {
    const week = url.searchParams.get('week') ?? ''
    if (!WEEK.test(week)) return bad('a week, by its Monday')
    return reply(await group.week(proof, week))
  }
  // Everything a group's page shows, in the one request (src/components/GroupsPanel): asked again as the page stays open.
  if (part === 'page' && whom === undefined && method === 'GET') {
    const week = url.searchParams.get('week') ?? ''
    if (!WEEK.test(week)) return bad('a week, by its Monday')
    return reply(await group.page(proof, week))
  }
  if (part === undefined && method === 'DELETE') return reply(await group.delete(proof))

  if (part === 'invite' && method === 'PUT') {
    if (typeof body?.id !== 'string' || !INVITE_ID.test(body.id)) return bad('an invite id')
    if (typeof body.proof !== 'string' || !HASH.test(body.proof)) return bad('the hash of the invite’s proof')
    if (!sealed(body.envelope, MAX_SEALED_ENVELOPE)) return bad('a sealed envelope')
    return reply(await group.setInvite(proof, { id: body.id, proof: body.proof, envelope: body.envelope }))
  }
  if (part === 'invite' && method === 'DELETE') return reply(await group.endInvite(proof))

  if (part === 'members' && whom === undefined && method === 'POST') {
    if (typeof body?.key !== 'string' || !PUBLIC_KEY.test(body.key)) return bad('a public key')
    if (!sealed(body.name, MAX_SEALED_NAME)) return bad('a sealed name')
    if (typeof body.invite !== 'string' || !INVITE_ID.test(body.invite)) return bad('an invite id')
    if (typeof body.proof !== 'string' || !PROOF.test(body.proof)) return bad('the invite’s proof')
    return reply(await group.join({ ...proof, key: body.key }, body.name, body.invite, await sha256(body.proof)))
  }
  if (part === 'members' && whom !== undefined && method === 'DELETE') return reply(await group.leave(proof, whom))

  if (part === 'push' && whom === undefined && method === 'PUT') {
    if (typeof body?.token !== 'string' || !PUSH_TOKEN.test(body.token)) return bad('a device’s token')
    if (typeof body.sandbox !== 'boolean') return bad('`sandbox` to be true or false')
    return reply(await group.pushOn(proof, body.token, body.sandbox))
  }
  if (part === 'push' && whom !== undefined && method === 'DELETE') return reply(await group.pushOff(proof, whom))

  return json(request, 405, { error: 'Not a request a group takes.' })
}
