import { answered, ok, Refused, type Call } from './answer'
import type { Sql } from './library'
import { inSignedWindow, memberOf, verifySignature } from './signing'
import type { SubscriberRequests } from './subscriber'
import { COMMENTS_PAGE, FREE_SHARE_USED, GROUP_REFUSED, INVITE_DAYS, MAX_COMMENTS_PER_MEMBER, MAX_COMMENTS_PER_PIECE, MAX_MEMBERS, MAX_PIECES_PER_MEMBER, MAX_PUSH_DEVICES, SPRINT_GRACE_MS } from './wire.mjs'

const DAY_MS = 86_400_000
/**
 * A group none of its members has asked anything of for this long (none has opened Nib) is deleted, with all in it:
 * a day after that at the most, since use is written once a day (`used`), so never sooner.
 */
export const GROUP_IDLE_MS = 365 * DAY_MS
/** How long until what a group owes elsewhere (`Group.owe`) is tried again, when it couldn't be done. */
export const OWED_RETRY_MS = 60 * 60_000
/** How long a signed request that changed something is remembered, so it isn't taken twice: past the window it can be sent in (worker/signing). */
const REPLAY_MS = 15 * 60_000
/** Notifications of shares, or of comments on one's pieces, at most one of each in this long to a member: the device shows one at a time anyway (worker/apns). */
export const NOTIFY_GAP_MS = 10 * 60_000
/** A member's sprint is told of at most once in this long, counted from the start of their last: the longest the app starts is 45 minutes, most 15 to 25. */
export const SPRINT_GAP_MS = 30 * 60_000
/** A week's words are kept this long after its Monday: through the week after it, wherever its members are. */
export const WEEKS_KEPT_MS = 15 * DAY_MS

/** A member, as the group answers a member who asks: its id, its name sealed with the group's key, whether it owns the group, and when it joined. */
export type Member = { id: string; name: string; owner: boolean; joined: number }

/**
 * A signed request, as the route read it (worker/groups): the member it says it's from, what it signed, when, and
 * the signature. `once` for one that changes something, which is taken only once. `key` for one from a member not
 * yet in the group, making it or joining it: its own public key, which `member` must be the hash of.
 */
export type GroupProof = { member: string; message: string; time: number; signature: string; once?: string; key?: string }

/**
 * One writing group (worker/groups), in its own SQLite database: its members, each by a hash of its public key,
 * with its name sealed with the group's key, which the server never has; its invite, by the id its code makes and
 * a hash of the proof the code makes; and the signed requests lately taken. Everything the group holds is the
 * members' and goes with it: the owner deletes it, its last member leaves it, or a year goes by with none of them asking anything of it.
 */
export class Group {
  private raw: Sql
  private made = false

  constructor(sql: Sql) {
    this.raw = sql
  }

  private get sql(): Sql {
    if (!this.made) {
      const sql = this.raw
      sql.run('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)')
      sql.run('CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, key TEXT NOT NULL, name TEXT NOT NULL, owner INTEGER NOT NULL, joined INTEGER NOT NULL)')
      sql.run('CREATE TABLE IF NOT EXISTS invite (id TEXT PRIMARY KEY, proof TEXT NOT NULL, expires INTEGER NOT NULL)')
      sql.run('CREATE TABLE IF NOT EXISTS taken (signature TEXT PRIMARY KEY, at INTEGER NOT NULL)')
      sql.run('CREATE TABLE IF NOT EXISTS pieces (id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL, comments INTEGER NOT NULL DEFAULT 0)')
      sql.run('CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, piece TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)')
      // A piece's comments, found by the piece: without it the list of pieces read every comment in the group once for
      // each piece, 7.68 million rows a request in a full group, and Cloudflare bills by the row (the audit of 2026-11-29).
      sql.run('CREATE INDEX IF NOT EXISTS comments_piece ON comments (piece, id)')
      // Each piece's count of its comments, kept on it: counted at every look, the list still read every comment, about
      // 48,500 rows a look in a full group (the audit of 2026-12-12). Added to a group made before; and counted again
      // as the object starts, since a Worker from before, rolled back to, adds and deletes comments without counting.
      if (!sql.all('PRAGMA table_info(pieces)').some((column) => column.name === 'comments')) sql.run('ALTER TABLE pieces ADD COLUMN comments INTEGER NOT NULL DEFAULT 0')
      sql.run(COUNT_COMMENTS)
      // The one sprint kept, the latest, and what each member said they wrote in it; each member's words for each week, two weeks kept.
      sql.run('CREATE TABLE IF NOT EXISTS sprint (one INTEGER PRIMARY KEY CHECK (one = 1), id TEXT NOT NULL, started INTEGER NOT NULL, ends INTEGER NOT NULL, by TEXT NOT NULL)')
      sql.run('CREATE TABLE IF NOT EXISTS counts (member TEXT PRIMARY KEY, count TEXT NOT NULL, at INTEGER NOT NULL)')
      sql.run('CREATE TABLE IF NOT EXISTS weeks (member TEXT NOT NULL, week TEXT NOT NULL, count TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (member, week))')
      // The devices each member has notifications on for here (worker/apns): Apple's token for each, and whether it's a development build's.
      sql.run('CREATE TABLE IF NOT EXISTS push (token TEXT PRIMARY KEY, member TEXT NOT NULL, sandbox INTEGER NOT NULL, at INTEGER NOT NULL)')
      this.made = true
    }
    return this.raw
  }

  private get(key: string): string | number | null {
    return this.sql.all('SELECT v FROM meta WHERE k = ?', key)[0]?.v ?? null
  }

  private set(key: string, value: string | number) {
    this.sql.run('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', key, value)
  }

  /** Whether this group has been made and not deleted. Asked only to read, a group that holds nothing is left holding nothing. */
  exists(): boolean {
    if (this.raw.all("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").length === 0) return false
    return this.get('id') !== null
  }

  /** Its own id, the one its members name it by. */
  id(): string {
    return String(this.get('id'))
  }

  /**
   * Made, by `member`, its owner and first member, with its name sealed; and the subscription that made it, to free its
   * place when it goes. Made already by the same member and subscription, no one else in it yet, it's made again in
   * place: its answer lost on the way, its maker's app sends the same group again, and it was left with no one able to
   * open it (the audit of 2026-11-29).
   */
  create(id: string, member: string, key: string, name: string, title: string, subscription: string, now: number) {
    if (this.exists()) {
      const members = this.members()
      if (members.length !== 1 || members[0].id !== member || this.get('subscription') !== subscription) throw new Refused(409, 'There is a group with this id already.')
      this.sql.transaction(() => {
        this.set('title', title)
        this.sql.run('UPDATE members SET name = ? WHERE id = ?', name, member)
        this.touch(now)
      })
      return { members: this.members() }
    }
    this.sql.transaction(() => {
      this.set('id', id)
      this.set('title', title)
      this.set('subscription', subscription)
      this.sql.run('INSERT INTO members (id, key, name, owner, joined) VALUES (?, ?, ?, 1, ?)', member, key, name, now)
      this.touch(now)
    })
    return { members: this.members() }
  }

  /** Its name, sealed with its key. */
  title(): string {
    return String(this.get('title'))
  }

  /** A new name, sealed, and whether Inkwell's prompt of the day is shown in the group: by its owner, either or both. */
  change(member: string, { title, prompt }: { title?: string; prompt?: boolean }, now: number) {
    this.owns(member)
    if (title !== undefined) this.set('title', title)
    if (prompt !== undefined) this.set('prompt', prompt ? 1 : 0)
    this.touch(now)
    return { title: this.title(), prompt: this.prompt() }
  }

  /** Whether Inkwell's prompt of the day is shown in the group (its members' apps show it). */
  prompt(): boolean {
    return Number(this.get('prompt') ?? 0) === 1
  }

  /** The sprint under way, or the last, if any. */
  sprint(): Sprint | null {
    const row = this.sql.all('SELECT id, started, ends, by FROM sprint')[0]
    return row ? { id: String(row.id), startedAt: Number(row.started), endsAt: Number(row.ends), by: String(row.by) } : null
  }

  /** A sprint started by `member` (Plus is checked by the route), `minutes` long; refused while another is under way. The last one's counts go. */
  startSprint(member: string, id: string, minutes: number, now: number): Sprint {
    const running = this.sprint()
    if (running && running.endsAt > now) throw new Refused(409, 'A sprint is under way in this group already.')
    this.sql.transaction(() => {
      this.sql.run('DELETE FROM counts')
      this.sql.run('INSERT INTO sprint (one, id, started, ends, by) VALUES (1, ?, ?, ?, ?) ON CONFLICT (one) DO UPDATE SET id = excluded.id, started = excluded.started, ends = excluded.ends, by = excluded.by', id, now, now + minutes * 60_000, member)
    })
    this.touch(now)
    return this.sprint()!
  }

  /** What a member wrote in the sprint under way, sealed, the latest kept; taken until a little after it ends. */
  countSprint(member: string, id: string, count: string, now: number) {
    const running = this.sprint()
    if (!running || running.id !== id || now > running.endsAt + SPRINT_GRACE_MS) throw new Refused(409, 'That sprint has ended.')
    this.sql.run('INSERT INTO counts (member, count, at) VALUES (?, ?, ?) ON CONFLICT (member) DO UPDATE SET count = excluded.count, at = excluded.at', member, count, now)
    return { counted: true }
  }

  /** The sprint, and every member's count in it, sealed. */
  sprintCounts(): { sprint: Sprint | null; counts: { member: string; count: string; at: number }[] } {
    return { sprint: this.sprint(), counts: this.sql.all('SELECT member, count, at FROM counts ORDER BY member').map((row) => ({ member: String(row.member), count: String(row.count), at: Number(row.at) })) }
  }

  /**
   * A member's words for a week (its Monday, YYYY-MM-DD, this week's or last: worker/groups `aWeek`), sealed, the
   * latest kept; weeks older than that, by the clock, let go of. By the clock, not by the weeks sent: a member sending
   * a week far ahead had every other member's let go of (the review of 2026-11-27).
   */
  countWeek(member: string, week: string, count: string, now: number) {
    this.sql.transaction(() => {
      this.sql.run('INSERT INTO weeks (member, week, count, at) VALUES (?, ?, ?, ?) ON CONFLICT (member, week) DO UPDATE SET count = excluded.count, at = excluded.at', member, week, count, now)
      this.sql.run('DELETE FROM weeks WHERE week < ?', new Date(now - WEEKS_KEPT_MS).toISOString().slice(0, 10))
    })
    return { counted: true }
  }

  /** Every member's sealed words for a week. */
  week(week: string): { counts: { member: string; count: string }[] } {
    return { counts: this.sql.all('SELECT member, count FROM weeks WHERE week = ? ORDER BY member', week).map((row) => ({ member: String(row.member), count: String(row.count) })) }
  }

  /** A member's public key, or null for one that isn't a member, or a group that isn't. */
  keyOf(member: string): string | null {
    if (!this.exists()) return null
    const row = this.sql.all('SELECT key FROM members WHERE id = ?', member)[0]
    return row ? String(row.key) : null
  }

  /**
   * Whether a signed request that changes something has been taken already; if not, it is now. Kept past the group's
   * deletion (`wipe`) for as long as a request can be sent: its making, sent again, made it again (the review of
   * 2026-11-27). Only this table: a group asked of after it's gone holds nothing else.
   */
  taken(signature: string, now: number): boolean {
    this.raw.run('CREATE TABLE IF NOT EXISTS taken (signature TEXT PRIMARY KEY, at INTEGER NOT NULL)')
    this.raw.run('DELETE FROM taken WHERE at < ?', now - REPLAY_MS)
    if (this.raw.all('SELECT 1 FROM taken WHERE signature = ?', signature).length > 0) return true
    this.raw.run('INSERT INTO taken (signature, at) VALUES (?, ?)', signature, now)
    return false
  }

  /** What's kept of its requests that can't be sent again any more, let go of; the table too, once nothing is. */
  forgetTaken(now: number) {
    if (!this.holds('taken')) return
    this.raw.run('DELETE FROM taken WHERE at < ?', now - REPLAY_MS)
    if (this.raw.all('SELECT 1 FROM taken LIMIT 1').length === 0) this.raw.run('DROP TABLE taken')
  }

  private holds(table: string): boolean {
    return this.raw.all("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", table).length > 0
  }

  /**
   * Something to be done elsewhere for this group: an invite's object to end (`key`, its id), or a subscription's
   * place to give back (`key`, the subscription). Kept in a table of its own, past the group's deletion, until it's
   * done (`settle`), tried again each OWED_RETRY_MS: done only once, with that object unreachable just then, the
   * place was held for good (the check of 2026-11-28).
   */
  owe(kind: 'invite' | 'place', key: string, group: string, now: number) {
    this.raw.run('CREATE TABLE IF NOT EXISTS owed (kind TEXT NOT NULL, key TEXT NOT NULL, grp TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, key))')
    this.raw.run('INSERT INTO owed (kind, key, grp, at) VALUES (?, ?, ?, ?) ON CONFLICT (kind, key) DO UPDATE SET grp = excluded.grp, at = excluded.at', kind, key, group, now)
  }

  /** What's owed and due to be tried by `now`. */
  owing(now: number): { kind: 'invite' | 'place'; key: string; group: string }[] {
    if (!this.holds('owed')) return []
    return this.raw.all('SELECT kind, key, grp FROM owed WHERE at <= ?', now).map((row) => ({ kind: row.kind as 'invite' | 'place', key: String(row.key), group: String(row.grp) }))
  }

  /**
   * Done, or no longer to be; the table let go of once nothing is owed. Or not, to be tried again `at`. Done already
   * by another request at the same moment, which let go of the table, nothing (the check of 2026-11-28).
   */
  settled(kind: 'invite' | 'place', key: string, at?: number) {
    if (!this.holds('owed')) return
    if (at !== undefined) return void this.raw.run('UPDATE owed SET at = ? WHERE kind = ? AND key = ?', at, kind, key)
    this.raw.run('DELETE FROM owed WHERE kind = ? AND key = ?', kind, key)
    if (this.raw.all('SELECT 1 FROM owed LIMIT 1').length === 0) this.raw.run('DROP TABLE owed')
  }

  members(): Member[] {
    return this.sql
      .all('SELECT id, name, owner, joined FROM members ORDER BY joined, id')
      .map((row) => ({ id: String(row.id), name: String(row.name), owner: Number(row.owner) === 1, joined: Number(row.joined) }))
  }

  /** When the invite runs out, or null if there's none live. */
  inviteExpires(now: number): number | null {
    const expires = Number(this.sql.all('SELECT expires FROM invite')[0]?.expires ?? 0)
    return expires > now ? expires : null
  }

  private isOwner(member: string) {
    return Number(this.sql.all('SELECT owner FROM members WHERE id = ?', member)[0]?.owner ?? 0) === 1
  }

  private owns(member: string) {
    if (!this.isOwner(member)) throw new Refused(403, 'Only the group’s owner can do that.')
  }

  /** A new invite, by the owner, in place of any before it: which one that was, to be ended too, and when this one runs out. */
  setInvite(member: string, id: string, proof: string, now: number): { old: string | null; expires: number } {
    this.owns(member)
    const old = this.sql.all('SELECT id FROM invite')[0]?.id
    const expires = now + INVITE_DAYS * DAY_MS
    this.sql.transaction(() => {
      this.sql.run('DELETE FROM invite')
      this.sql.run('INSERT INTO invite (id, proof, expires) VALUES (?, ?, ?)', id, proof, expires)
      this.touch(now)
    })
    return { old: old === undefined ? null : String(old), expires }
  }

  /**
   * The invite `id` that runs out at `expires`, let go of if it's still the one here: whether it was. One given since,
   * while its object was being asked, stays, another or this one sent again: whatever was here was deleted, and the
   * owner's link stopped working (the audit of 2026-12-12).
   */
  dropInvite(id: string, expires: number): boolean {
    if (this.sql.all('SELECT 1 FROM invite WHERE id = ? AND expires = ?', id, expires).length === 0) return false
    this.sql.run('DELETE FROM invite WHERE id = ?', id)
    return true
  }

  /** The invite, ended by the owner: which one it was, if there was one. */
  endInvite(member: string, now: number): string | null {
    this.owns(member)
    const old = this.sql.all('SELECT id FROM invite')[0]?.id
    this.sql.run('DELETE FROM invite')
    this.touch(now)
    return old === undefined ? null : String(old)
  }

  /** A new member, by the live invite and the hash of the proof its code makes, while there's room. */
  join(member: string, key: string, name: string, invite: string, proof: string, now: number) {
    if (!this.exists()) throw new Refused(404, 'There’s no such group.')
    if (this.keyOf(member)) throw new Refused(409, 'Already a member of this group.')
    const live = this.sql.all('SELECT proof, expires FROM invite WHERE id = ?', invite)[0]
    if (!live || Number(live.expires) <= now || live.proof !== proof) throw new Refused(403, 'That invite has ended, or isn’t to this group.')
    if (this.members().length >= MAX_MEMBERS) throw new Refused(403, `This group is full: it has ${MAX_MEMBERS} members.`)
    this.sql.run('INSERT INTO members (id, key, name, owner, joined) VALUES (?, ?, ?, 0, ?)', member, key, name, now)
    this.touch(now)
    return { members: this.members() }
  }

  /**
   * `whom` out of the group: leaving, by itself, or removed by the owner; whether that deleted it. The owner leaving
   * hands the group to the member longest in it; the last to leave deletes it. Removed, the invite ends too: they have
   * its code, and came back by it (the review of 2026-11-27). What's to be done elsewhere is owed (`owe`). Its maker
   * leaving, its place in their subscription is kept until it's deleted: given back then, one subscription kept as
   * many going as it could make in a day, with a second key of its own in each (the check of 2026-11-28).
   */
  leave(asker: string, whom: string, now: number): boolean {
    const row = this.sql.all('SELECT owner FROM members WHERE id = ?', whom)[0]
    if (!row) throw new Refused(404, 'Not a member of this group.')
    if (asker !== whom) this.owns(asker)
    const invite = asker !== whom ? ((this.sql.all('SELECT id FROM invite')[0]?.id as string | undefined) ?? null) : null
    this.sql.transaction(() => {
      if (invite) this.sql.run('DELETE FROM invite')
      // Who started the sprint, and when they were last told of things, forgotten with them.
      this.sql.run("UPDATE sprint SET by = '' WHERE by = ?", whom)
      this.sql.run('DELETE FROM meta WHERE k IN (?, ?)', `told share ${whom}`, `told comment ${whom}`)
      this.sql.run('DELETE FROM members WHERE id = ?', whom)
      // And their free share (`share`): joining again is with another key (src/groups/store), so it's the device that
      // remembers. Anyone's who isn't a member, not only theirs: a Worker from before, put back for a while, lets a
      // member go and leaves it (the review of 19 December).
      this.sql.run("DELETE FROM meta WHERE k LIKE 'free %' AND substr(k, 6) NOT IN (SELECT id FROM members)")
      // What they shared goes with them, and what was said of it; and what they said of others'.
      this.sql.run('DELETE FROM comments WHERE author = ? OR piece IN (SELECT id FROM pieces WHERE author = ?)', whom, whom)
      this.sql.run('DELETE FROM pieces WHERE author = ?', whom)
      this.sql.run(COUNT_COMMENTS)
      this.sql.run('DELETE FROM counts WHERE member = ?', whom)
      this.sql.run('DELETE FROM weeks WHERE member = ?', whom)
      this.sql.run('DELETE FROM push WHERE member = ?', whom)
    })
    if (this.members().length === 0) {
      this.wipe(now)
      return true
    }
    if (invite) this.owe('invite', invite, this.id(), now)
    if (Number(row.owner) === 1) {
      const next = this.sql.all('SELECT id FROM members ORDER BY joined, id LIMIT 1')[0].id
      this.sql.run('UPDATE members SET owner = 1 WHERE id = ?', next)
    }
    this.touch(now)
    return false
  }

  /** Deleted by its owner. */
  delete(asker: string, now: number) {
    this.owns(asker)
    this.wipe(now)
  }

  /** Every piece shared in it: who shared it, its title sealed, how large, when last shared, and how many comments it has. Not its text. */
  pieces(): Piece[] {
    return this.sql
      .all(LIST_PIECES)
      .map((row) => ({ id: String(row.id), author: String(row.author), title: String(row.title), size: Number(row.size), updated: Number(row.updated), comments: Number(row.comments) }))
  }

  /**
   * A piece shared, or shared again in place by its author, its comments kept; up to MAX_PIECES_PER_MEMBER a member.
   * `free`, without Nib Plus (which the route checks otherwise): the one piece a member may, once (the owner's, 19
   * December). Which one is kept by the member (`free <member>`), from the first that's taken: that piece is shared
   * again in place for as long as it's shared, and nothing else is, nor that one once it's been taken down. A share
   * refused for another reason uses nothing up. One shared with Plus before can be the one.
   */
  share(member: string, id: string, title: string, body: string, now: number, free = false) {
    const held = this.sql.all('SELECT author FROM pieces WHERE id = ?', id)[0]
    if (held && held.author !== member) throw new Refused(403, 'Only whoever shared this piece can share it again.')
    const used = free ? this.get(`free ${member}`) : null
    if (used !== null && (used !== id || !held)) throw new Refused(403, 'You’ve shared your free piece. Sharing more with a writing group is part of Nib Plus.', FREE_SHARE_USED)
    if (!held && Number(this.sql.all('SELECT COUNT(*) AS n FROM pieces WHERE author = ?', member)[0].n) >= MAX_PIECES_PER_MEMBER) {
      throw new Refused(403, `You’ve ${MAX_PIECES_PER_MEMBER} pieces shared in this group already. Stop sharing one to share another.`)
    }
    this.sql.transaction(() => {
      this.sql.run(
        'INSERT INTO pieces (id, author, title, body, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET title = excluded.title, body = excluded.body, updated = excluded.updated',
        id,
        member,
        title,
        body,
        now,
      )
      if (free && used === null) this.set(`free ${member}`, id)
    })
    this.touch(now)
    return { shared: true, updated: now }
  }

  /** A piece whole, and every comment on it, the oldest first. */
  piece(id: string): { id: string; author: string; title: string; body: string; updated: number; comments: Comment[] } {
    const row = this.sql.all('SELECT author, title, body, updated FROM pieces WHERE id = ?', id)[0]
    if (!row) throw new Refused(404, 'That piece isn’t shared here any more.')
    const comments = this.sql.all('SELECT id, piece, author, body, at FROM comments WHERE piece = ? ORDER BY id', id).map(commentOf)
    return { id, author: String(row.author), title: String(row.title), body: String(row.body), updated: Number(row.updated), comments }
  }

  /** Not shared any more, by its author, or taken down by the group's owner: its comments go with it. */
  unshare(member: string, id: string, now: number) {
    const row = this.sql.all('SELECT author FROM pieces WHERE id = ?', id)[0]
    if (!row) throw new Refused(404, 'That piece isn’t shared here any more.')
    if (row.author !== member && !this.isOwner(member)) throw new Refused(403, 'Only whoever shared this piece can stop sharing it.')
    this.sql.transaction(() => {
      this.sql.run('DELETE FROM comments WHERE piece = ?', id)
      this.sql.run('DELETE FROM pieces WHERE id = ?', id)
    })
    this.touch(now)
    return { unshared: true }
  }

  /**
   * A comment, by any member, on a piece shared here; up to MAX_COMMENTS_PER_PIECE, and MAX_COMMENTS_PER_MEMBER from
   * any one: one member could use up a piece's comments for everyone (the audit of 2026-11-29).
   */
  comment(member: string, piece: string, body: string, now: number) {
    if (this.sql.all('SELECT 1 FROM pieces WHERE id = ?', piece).length === 0) throw new Refused(404, 'That piece isn’t shared here any more.')
    if (Number(this.sql.all('SELECT COUNT(*) AS n FROM comments WHERE piece = ? AND author = ?', piece, member)[0].n) >= MAX_COMMENTS_PER_MEMBER) {
      throw new Refused(403, `You’ve left ${MAX_COMMENTS_PER_MEMBER} comments on this piece, as many as one person can.`)
    }
    if (Number(this.sql.all('SELECT COUNT(*) AS n FROM comments WHERE piece = ?', piece)[0].n) >= MAX_COMMENTS_PER_PIECE) {
      throw new Refused(403, `This piece has ${MAX_COMMENTS_PER_PIECE} comments, as many as one takes.`)
    }
    this.sql.transaction(() => {
      this.sql.run('INSERT INTO comments (piece, author, body, at) VALUES (?, ?, ?, ?)', piece, member, body, now)
      this.counted(piece)
    })
    this.touch(now)
    return { id: Number(this.sql.all('SELECT MAX(id) AS id FROM comments')[0].id) }
  }

  /** A piece's count of its comments, as they are now (COUNT_COMMENTS). */
  private counted(piece: string) {
    this.sql.run('UPDATE pieces SET comments = (SELECT COUNT(*) FROM comments WHERE piece = ?) WHERE id = ?', piece, piece)
  }

  /** A comment taken back, by whoever left it, or taken down by the group's owner. */
  uncomment(member: string, piece: string, id: number, now: number) {
    const row = this.sql.all('SELECT author FROM comments WHERE id = ? AND piece = ?', id, piece)[0]
    if (!row) throw new Refused(404, 'That comment isn’t here any more.')
    if (row.author !== member && !this.isOwner(member)) throw new Refused(403, 'Only whoever left this comment can take it back.')
    this.sql.transaction(() => {
      this.sql.run('DELETE FROM comments WHERE id = ?', id)
      this.counted(piece)
    })
    this.touch(now)
    return { deleted: true }
  }

  /** Who shared a piece, if it's shared here. */
  authorOf(piece: string): string | null {
    const row = this.sql.all('SELECT author FROM pieces WHERE id = ?', piece)[0]
    return row ? String(row.author) : null
  }

  /** Notifications on for one of `member`'s devices, or again: up to MAX_PUSH_DEVICES of theirs, the oldest let go. */
  pushOn(member: string, token: string, sandbox: boolean, now: number) {
    this.sql.run(
      'INSERT INTO push (token, member, sandbox, at) VALUES (?, ?, ?, ?) ON CONFLICT (token) DO UPDATE SET member = excluded.member, sandbox = excluded.sandbox, at = excluded.at',
      token,
      member,
      sandbox ? 1 : 0,
      now,
    )
    this.sql.run('DELETE FROM push WHERE member = ? AND token NOT IN (SELECT token FROM push WHERE member = ? ORDER BY at DESC LIMIT ?)', member, member, MAX_PUSH_DEVICES)
    return { on: true }
  }

  /** Notifications off for one of `member`'s own devices. */
  pushOff(member: string, token: string) {
    if (this.sql.all('SELECT 1 FROM push WHERE token = ? AND member = ?', token, member).length === 0) throw new Refused(404, 'Notifications aren’t on for that device here.')
    this.sql.run('DELETE FROM push WHERE token = ?', token)
    return { off: true }
  }

  /** The devices to tell: `only` member's, or everyone's but `but`'s. */
  devices(who: { only: string } | { but: string }): Device[] {
    return this.pushRows(who).map((row) => ({ token: String(row.token), sandbox: Number(row.sandbox) === 1 }))
  }

  private pushRows(who: { only: string } | { but: string }) {
    return 'only' in who ? this.sql.all('SELECT token, sandbox, member FROM push WHERE member = ?', who.only) : this.sql.all('SELECT token, sandbox, member FROM push WHERE member != ?', who.but)
  }

  /** Devices Apple says are gone: the app deleted, or notifications turned off for good. Not in a group gone since it asked, made again by asking. */
  forgetDevices(tokens: string[]) {
    if (!this.exists()) return
    for (const token of tokens) this.sql.run('DELETE FROM push WHERE token = ?', token)
  }

  /**
   * The devices to tell of `what` (`who`), each member's at most once in NOTIFY_GAP_MS, counted for them if so. A
   * comment taken back and left again, or pieces shared and taken back, told each time, were a notification a moment
   * with a sound (the review of 2026-11-27). Counted by who's told: by who shared, a member left and joined again, or
   * another joined, to be told of once more (the check of 2026-11-27). Not sprints: those go by who started them (groupRequests `startSprint`).
   */
  devicesDue(what: 'share' | 'comment', who: { only: string } | { but: string }, now: number): Device[] {
    const due = new Map<string, boolean>()
    const told = (member: string) => {
      const key = `told ${what} ${member}`
      const last = Number(this.get(key) ?? 0)
      if (now >= last && now - last < NOTIFY_GAP_MS) return false
      this.set(key, now)
      return true
    }
    return this.pushRows(who)
      .filter((row) => {
        const member = String(row.member)
        if (!due.has(member)) due.set(member, told(member))
        return due.get(member)
      })
      .map((row) => ({ token: String(row.token), sandbox: Number(row.sandbox) === 1 }))
  }

  /** Comments others left on `member`'s pieces since comment `since`, a page at a time: for its devices to make into notes to self. */
  commentsFor(member: string, since: number): { comments: Comment[]; more: boolean } {
    const rows = this.sql
      .all(
        COMMENTS_FOR,
        member,
        member,
        since,
        COMMENTS_PAGE + 1,
      )
      .map(commentOf)
    return { comments: rows.slice(0, COMMENTS_PAGE), more: rows.length > COMMENTS_PAGE }
  }

  /** Something was done in it: a year from now, it's deleted if nothing else is. */
  private touch(now: number) {
    this.set('active', now)
  }

  /**
   * A member asked something of it, a read or a count: it's in use, counted once a day so as not to be written at
   * every request. Only what changed it counted, a group its members opened every day, reading and counting words,
   * was deleted after a year (the check of 2026-11-28).
   */
  used(now: number) {
    if (this.exists() && now - Number(this.get('active') ?? 0) >= DAY_MS) this.touch(now)
  }

  /** Whether it's been a year with nothing asked of it. */
  idle(now: number): boolean {
    return this.exists() && Number(this.get('active')) + GROUP_IDLE_MS + DAY_MS <= now
  }

  /**
   * When its alarm is next due, null for nothing to do: deleted for having been left alone; or, deleted already, its
   * requests lately taken let go of (`taken`); and sooner, what it owes elsewhere tried again (`owe`).
   */
  idleAt(): number | null {
    const latest = (table: string, sql: string) => (this.holds(table) ? ((this.raw.all(sql)[0]?.at as number | null | undefined) ?? null) : null)
    const taken = latest('taken', 'SELECT MAX(at) AS at FROM taken')
    const own = this.exists() ? Number(this.get('active')) + GROUP_IDLE_MS + DAY_MS : taken === null ? null : taken + REPLAY_MS
    const owed = latest('owed', 'SELECT MIN(at) AS at FROM owed')
    if (owed === null) return own
    return own === null ? owed : Math.min(own, owed)
  }

  /**
   * Everything in it deleted: its tables, and so its members, invite and all, but its requests lately taken, until
   * none can be sent again (`taken`). Its invite's object to end, and its place in the subscription that made it, owed.
   */
  wipe(now: number) {
    const id = this.id()
    const invite = this.sql.all('SELECT id FROM invite')[0]?.id
    if (typeof invite === 'string') this.owe('invite', invite, id, now)
    this.owe('place', String(this.get('subscription')), id, now)
    for (const table of ['meta', 'members', 'invite', 'pieces', 'comments', 'sprint', 'counts', 'weeks', 'push']) this.raw.run(`DROP TABLE IF EXISTS ${table}`)
    this.forgetTaken(now)
    this.made = false
  }
}

/** A piece, as listed: its id, who shared it, its title sealed, its sealed size, when last shared, and how many comments. */
export type Piece = { id: string; author: string; title: string; size: number; updated: number; comments: number }
/** A group sprint: its id, when it started and ends, and who started it. */
export type Sprint = { id: string; startedAt: number; endsAt: number; by: string }
/** A comment: its id, the piece it's on, who left it, and what it says sealed (the passage and the words). */
export type Comment = { id: number; piece: string; author: string; body: string; at: number }

const commentOf = (row: Record<string, string | number | null>): Comment => ({ id: Number(row.id), piece: String(row.piece), author: String(row.author), body: String(row.body), at: Number(row.at) })

/** A device to notify: Apple's token for it, and whether it's a development build's (worker/apns). */
export type Device = { token: string; sandbox: boolean }
/** What a notification is of: a new piece, a comment on one's own, a sprint started. */
export type Happened = 'share' | 'comment' | 'sprint'

/** What a group's Durable Object does beyond its own database: its alarm, the invite and subscription objects, and notifications, sent after the answer. */
export type GroupEffects = {
  alarm(at: number | null): Promise<void>
  invite(id: string): InviteRequests
  subscriber(key: string): SubscriberRequests
  push(devices: Device[], what: Happened): void
  /** Whether `member` has asked too much of the group this minute (wrangler.jsonc GROUP_LIMIT). Not there, no one has. */
  limited?(member: string): Promise<boolean>
}

/**
 * The comments on a member's pieces after one: their pieces first, then each one's comments through the index on
 * `comments (piece, id)`. Left to SQLite to order, it walked every comment in the group after `since` and looked up
 * each one's piece: 96,000 rows for a member with no piece shared, at every look (the check of the 29 November fixes).
 */
export const COMMENTS_FOR =
  'SELECT c.id, c.piece, c.author, c.body, c.at FROM pieces p CROSS JOIN comments c ON c.piece = p.id WHERE p.author = ? AND c.author != ? AND c.id > ? ORDER BY c.id LIMIT ?'

/**
 * Every piece with how many comments it has, as each keeps count (COUNT_COMMENTS): no comment read. Its size is its
 * bytes: the same as its letters for what Nib seals, and SQLite counts letters by decoding each body, every one at
 * every look, about three times the work (the audit of 15 December). Each body is still passed through, whatever is
 * asked of it: `updated` and `comments` are stored after it, and are reached past it. `octet_length` is no quicker here
 * for that (measured, 25 ms either way for 160 pieces of 1.2 MB); not reading them wants the table laid out again.
 */
export const LIST_PIECES = 'SELECT p.id, p.author, p.title, LENGTH(CAST(p.body AS BLOB)) AS size, p.updated, p.comments FROM pieces p ORDER BY p.updated DESC, p.id'

/** Every piece's count of its comments made right, through the index on `comments (piece, id)`; written only where it was wrong. */
export const COUNT_COMMENTS =
  'UPDATE pieces SET comments = (SELECT COUNT(*) FROM comments c WHERE c.piece = pieces.id) WHERE pieces.comments != (SELECT COUNT(*) FROM comments c WHERE c.piece = pieces.id)'

/**
 * A group's requests, for its Durable Object. Each is checked first: signed by the member it says it's from, with
 * the key the group holds for it, or for one making or joining it, with the key it brings; in time; and if it
 * changes something, not taken before. Then answered, and the alarm moved to a year past the last thing done.
 */
export function groupRequests(group: Group, clock: () => number, effects: GroupEffects) {
  async function asked(proof: GroupProof, act: (member: string, now: number) => Call | Promise<Call>): Promise<Call> {
    const now = clock()
    const key = proof.key ?? group.keyOf(proof.member)
    // Each with its own `code`: only the first is this member not in the group (the audit of 2026-11-29).
    if (!key || (proof.key !== undefined && (await memberOf(proof.key)) !== proof.member)) return { status: 401, body: { error: 'Not a member of this group.', code: GROUP_REFUSED.member } }
    if (!inSignedWindow(proof.time, now)) return { status: 401, body: { error: 'This device’s clock is too far off. Check its date and time.', code: GROUP_REFUSED.clock } }
    if (!(await verifySignature(key, proof.signature, proof.message))) return { status: 401, body: { error: 'That request isn’t signed by this member.', code: GROUP_REFUSED.signature } }
    // Past what the app asks of a group in a minute, refused: nothing held a member to it, and every look at a full
    // group's page read about 48,500 rows (the audit of 2026-12-12). Counted once the member has signed: counted by the
    // name alone, anyone who knew it could have kept them out of their group.
    if (await effects.limited?.(proof.member)) return { status: 429, body: { error: 'Too many requests to this group just now. Try again in a minute.' } }
    // The count is a call out of the object, which answers others while it waits: a member removed meanwhile was still
    // answered as one, their piece shared and their device told of the group after (the check of the 12 December fixes).
    if (proof.key === undefined && group.keyOf(proof.member) !== key) return { status: 401, body: { error: 'Not a member of this group.', code: GROUP_REFUSED.member } }
    if (proof.once !== undefined && group.taken(proof.signature, now)) return { status: 401, body: { error: 'That request has been taken already.', code: GROUP_REFUSED.taken } }
    // What's owed tried, and the alarm kept, however the request ended: one that failed left them for a year.
    try {
      const answer = await answered(() => act(proof.member, now))
      if (answer.status === 200) group.used(now)
      return answer
    } finally {
      await settle(group, now, effects)
      await effects.alarm(group.idleAt())
    }
  }

  /** Devices told of `what`, those not told of it too lately (`Group.devicesDue`). */
  function tell(what: 'share' | 'comment', who: { only: string } | { but: string }, now: number) {
    const devices = group.devicesDue(what, who, now)
    if (devices.length > 0) effects.push(devices, what)
  }

  return {
    create: (proof: GroupProof, id: string, name: string, title: string, subscription: string) => asked(proof, (member, now) => ok(group.create(id, member, proof.key!, name, title, subscription, now))),
    read: (proof: GroupProof) => asked(proof, (member, now) => ok({ me: member, title: group.title(), prompt: group.prompt(), members: group.members(), invite: group.inviteExpires(now) })),
    // What `read`, `week`, `sprint` and `pieces` each give, in one answer: the page of a group asked for all four, each
    // signed and each a round trip here, and asked for its members only as it opened (build 64, 12 December).
    page: (proof: GroupProof, week: string) =>
      asked(proof, (member, now) =>
        ok({ me: member, title: group.title(), prompt: group.prompt(), members: group.members(), invite: group.inviteExpires(now), week: group.week(week).counts, ...group.sprintCounts(), pieces: group.pieces() }),
      ),
    change: (proof: GroupProof, changes: { title?: string; prompt?: boolean }) => asked(proof, (member, now) => ok(group.change(member, changes, now))),
    startSprint: (proof: GroupProof, minutes: number) =>
      asked(proof, (member, now) => {
        const last = group.sprint()
        const sprint = group.startSprint(member, crypto.randomUUID().replace(/-/g, '').slice(0, 22), minutes, now)
        // Not told of within SPRINT_GAP_MS of the same member's last: started again as the shortest ended, every other
        // member's devices rang every five minutes (the audit of 2026-12-12). Another member's is told at once.
        const again = last !== null && last.by === member && now >= last.startedAt && now - last.startedAt < SPRINT_GAP_MS
        const devices = again ? [] : group.devices({ but: member })
        if (devices.length > 0) effects.push(devices, 'sprint')
        return ok({ sprint })
      }),
    countSprint: (proof: GroupProof, sprint: string, count: string) => asked(proof, (member, now) => ok(group.countSprint(member, sprint, count, now))),
    sprint: (proof: GroupProof) => asked(proof, () => ok(group.sprintCounts())),
    countWeek: (proof: GroupProof, week: string, count: string) => asked(proof, (member, now) => ok(group.countWeek(member, week, count, now))),
    week: (proof: GroupProof, week: string) => asked(proof, () => ok(group.week(week))),
    setInvite: (proof: GroupProof, invite: { id: string; proof: string; envelope: string }) =>
      asked(proof, async (member, now) => {
        const { old, expires } = group.setInvite(member, invite.id, invite.proof, now)
        if (old && old !== invite.id) group.owe('invite', old, group.id(), now)
        // Given again: not to be ended for having been ended before.
        group.settled('invite', invite.id)
        // Not given, its object unreachable or refusing: none is live here, and it's ended there if it was made after all.
        const set = await effects.invite(invite.id).set(group.id(), invite.envelope, expires).catch(() => ({ status: 503, body: { error: 'The invite couldn’t be made just now. Try again in a moment.' } }))
        if (set.status !== 200) {
          // Only if it's still this one: one given while this waited owes this one's end already, or is this one, live.
          if (group.dropInvite(invite.id, expires)) group.owe('invite', invite.id, group.id(), now)
          return set
        }
        return ok({ expiresAt: expires })
      }),
    endInvite: (proof: GroupProof) =>
      asked(proof, async (member, now) => {
        const old = group.endInvite(member, now)
        if (old) group.owe('invite', old, group.id(), now)
        return ok({ ended: true })
      }),
    // Not to a group that isn't: checking its signature would make one, holding the request (the review of 2026-11-27).
    join: async (proof: GroupProof, name: string, invite: string, inviteProof: string): Promise<Call> =>
      group.exists() ? asked(proof, (member, now) => ok(group.join(member, proof.key!, name, invite, inviteProof, now))) : { status: 404, body: { error: 'There’s no such group.' } },
    leave: (proof: GroupProof, whom: string) =>
      asked(proof, (member, now) => ok({ left: true, deleted: group.leave(member, whom, now) })),
    pieces: (proof: GroupProof) => asked(proof, () => ok({ pieces: group.pieces() })),
    share: (proof: GroupProof, id: string, title: string, body: string, free = false) =>
      asked(proof, (member, now) => {
        const fresh = group.authorOf(id) === null
        const shared = group.share(member, id, title, body, now, free)
        // A new piece, not one shared again in place.
        if (fresh) tell('share', { but: member }, now)
        return ok(shared)
      }),
    piece: (proof: GroupProof, id: string) => asked(proof, () => ok(group.piece(id))),
    unshare: (proof: GroupProof, id: string) => asked(proof, (member, now) => ok(group.unshare(member, id, now))),
    comment: (proof: GroupProof, piece: string, body: string) =>
      asked(proof, (member, now) => {
        const said = group.comment(member, piece, body, now)
        const author = group.authorOf(piece)
        if (author !== null && author !== member) tell('comment', { only: author }, now)
        return ok(said)
      }),
    pushOn: (proof: GroupProof, token: string, sandbox: boolean) => asked(proof, (member, now) => ok(group.pushOn(member, token, sandbox, now))),
    pushOff: (proof: GroupProof, token: string) => asked(proof, (member) => ok(group.pushOff(member, token))),
    uncomment: (proof: GroupProof, piece: string, id: number) => asked(proof, (member, now) => ok(group.uncomment(member, piece, id, now))),
    commentsFor: (proof: GroupProof, since: number) => asked(proof, (member) => ok(group.commentsFor(member, since))),
    delete: (proof: GroupProof) =>
      asked(proof, (member, now) => {
        group.delete(member, now)
        return ok({ deleted: true })
      }),
  }
}

export type GroupRequests = ReturnType<typeof groupRequests>

/**
 * A group's alarm: deleted if nothing's been asked of it for GROUP_IDLE_MS; deleted already, its requests let go of
 * once none can be sent again; and what it owes elsewhere tried again. The alarm moved to when it's next due.
 */
export async function retireGroup(group: Group, now: number, effects: GroupEffects) {
  if (group.idle(now)) group.wipe(now)
  else if (!group.exists()) group.forgetTaken(now)
  await settle(group, now, effects)
  await effects.alarm(group.idleAt())
}

/** What a group owes elsewhere and is due (`Group.owe`), done; what can't be just now, tried again in OWED_RETRY_MS. */
async function settle(group: Group, now: number, effects: GroupEffects) {
  for (const { kind, key, group: id } of group.owing(now)) {
    try {
      const done = kind === 'invite' ? await effects.invite(key).end(id) : await effects.subscriber(key).releaseGroup(id)
      if (done.status >= 500) throw new Error(`answered ${done.status}`)
      group.settled(kind, key)
    } catch (error) {
      console.warn('Nib: what a writing group owes couldn’t be done; tried again later', (error as Error).message)
      group.settled(kind, key, now + OWED_RETRY_MS)
    }
  }
}

/**
 * An invite to a group, in an object of its own named by the invite's id, which the app makes from its code: so
 * that whoever has the code finds the group without being told its id. It holds the group's id and the group's key
 * sealed with a key the code makes (src/groups), which the server can't open; and deletes itself when it runs out.
 */
export class Invite {
  private sql: Sql

  constructor(sql: Sql) {
    this.sql = sql
  }

  /** Made whenever it's asked: the object deletes all it holds when the invite runs out, and may be asked again. */
  private table() {
    this.sql.run('CREATE TABLE IF NOT EXISTS invite (one INTEGER PRIMARY KEY CHECK (one = 1), grp TEXT NOT NULL, envelope TEXT NOT NULL, expires INTEGER NOT NULL)')
  }

  /** Set for `group`, until `expires`. Refused while another group's invite, by the same id, is live. */
  set(group: string, envelope: string, expires: number, now: number) {
    this.table()
    const held = this.sql.all('SELECT grp, expires FROM invite')[0]
    if (held && held.grp !== group && Number(held.expires) > now) throw new Refused(409, 'That invite id is taken. Make another invite.')
    this.sql.run('INSERT INTO invite (one, grp, envelope, expires) VALUES (1, ?, ?, ?) ON CONFLICT (one) DO UPDATE SET grp = excluded.grp, envelope = excluded.envelope, expires = excluded.expires', group, envelope, expires)
  }

  /** Whether it holds an invite's table at all: asking of one never made makes nothing (the review of 2026-11-27). */
  private held(): boolean {
    return this.sql.all("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'invite'").length > 0
  }

  /** The group and its sealed envelope, while the invite is live. */
  get(now: number): { group: string; envelope: string; expiresAt: number } | null {
    if (!this.held()) return null
    const row = this.sql.all('SELECT grp, envelope, expires FROM invite')[0]
    if (!row || Number(row.expires) <= now) return null
    return { group: String(row.grp), envelope: String(row.envelope), expiresAt: Number(row.expires) }
  }

  /** Ended by `group`, if it's that group's: whether it was. Ended, nothing of it is kept. */
  end(group: string): boolean {
    if (!this.held()) return false
    const was = this.sql.all('SELECT 1 FROM invite WHERE grp = ?', group).length > 0
    if (was) this.sql.run('DROP TABLE invite')
    return was
  }
}

/** An invite's requests, for its Durable Object; `alarm` is when it deletes itself. */
export function inviteRequests(invite: Invite, clock: () => number, effects: { alarm(at: number | null): Promise<void> }) {
  return {
    set: (group: string, envelope: string, expires: number) =>
      answered(async () => {
        invite.set(group, envelope, expires, clock())
        await effects.alarm(expires)
        return ok({ set: true })
      }),
    get: () =>
      answered(() => {
        const live = invite.get(clock())
        if (!live) throw new Refused(404, 'That invite has ended, or there never was one.')
        return ok(live)
      }),
    end: (group: string) =>
      answered(async () => {
        // Another group's, by the same id, keeps its alarm.
        if (invite.end(group)) await effects.alarm(null)
        return ok({ ended: true })
      }),
  }
}

export type InviteRequests = ReturnType<typeof inviteRequests>
