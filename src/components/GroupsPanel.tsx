import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { Share } from '@capacitor/share'
import { groupsApi, GroupHttpError, GroupUnanswered, type GroupSprint, type GroupsApi } from '../groups/api'
import { dayPrompt, startGroupSprint, thisWeek, type SprintNow } from '../groups/together'
import { openPage, type GroupPage as PageNow } from '../groups/page'
import { joinedSprint } from '../groups/useGroupSprint'
import { ActionRow, Group, Switch, SwitchRow } from './SettingsParts'
import { NibMark } from './NibMark'
import { countUp } from './countUp'
import { motion } from '../lib/motion'
import { createGroup, deleteGroup, endInvite, inviteLink, joinGroup, leaveGroup, makeInvite, previewInvite, removeMember, renameGroup, type Preview, type Seen } from '../groups/index'
import { blockMember, endFreeShare, forgetJoining, forgetMaking, forgetMembership, freeShareOf, groupBeingMade, isFreePiece, keepFreeShare, keepMembership, memberBeingJoined, liveGroups, loadFreeShare, loadGroups, readFreeShare, readGroups, useFreeShare, useGroups, type Kept, type Making } from '../groups/store'
import { openMail, report, REPORT_TO } from '../groups/report'
import { pushOnFor, PushRefused, setGroupPush } from '../groups/push'
import { commentOn, FREE_SHARE_STOPPED, isShared, MAX_COMMENT, MAX_QUOTE, pieceIdFor, readPiece, sharePiece, STOP_SHARING_PIECE, uncomment, type CommentRead } from '../groups/pieces'
import type { Item } from '../db/db'
import { isLocked } from '../lib/vault'
import { Sheet } from './Sheet'
import { copyText } from '../lib/clipboard'
import { nativeApp } from '../lib/platform'
import { FREE_SHARE_USED, GROUP_REFUSED, MAX_MEMBERS, INVITE_DAYS } from '../../worker/wire.mjs'

/** Why Nib Plus is asked for: making a group takes a subscription, which the server checks (worker/groups). */
export const GROUPS_PLUS = 'Making a writing group is part of Nib Plus. Anyone can join one they’re invited to.'
/** Said once the one piece a member shares without Plus is shared (`ShareToGroup`): until then nothing asks. */
export const GROUPS_SHARE_PLUS = 'You’ve shared your free piece. Sharing more with a writing group is part of Nib Plus.'
export const GROUPS_SPRINT_PLUS = 'Starting a group sprint is part of Nib Plus. Anyone in the group can join one.'

/** Sent on the window when this writer shares a piece, for a group's page open under the sheet to show it. */
const PIECES_CHANGED = 'nib-group-pieces-changed'

/** Said of a group the writer isn't in any more: deleted, or they were removed, or it went a year untouched. */
const GONE = 'This group has ended, or you’re no longer in it.'
const UNREACHABLE = 'Couldn’t reach Nib’s server. Check the connection, and try again.'
/** Said once a page's looks have failed twice running: what it shows may be out of date (the audit of 12 December). */
const STALE = 'Not up to date: Nib can’t reach its server just now.'
const NAME_MOST = 60
/** What a group's notifications are (groups/push), and where Nib's are off. */
const PUSH_SAID = 'On this device: when something’s shared, someone comments on your piece, or a sprint starts. They don’t name the group or anyone in it.'
const PUSH_DENIED = 'Notifications are off for Nib. Turn them on in Settings, then try again.'
const PUSH_FAILED = 'Couldn’t turn on notifications for this device. Try again in a while.'

type Screen = { at: 'list' } | { at: 'new' } | { at: 'join'; code: string } | { at: 'group'; id: string; joined?: true } | { at: 'piece'; id: string; piece: string }

const said = (error: unknown) => (error instanceof GroupHttpError ? error.message : UNREACHABLE)

let defaultApi: GroupsApi | undefined

/**
 * Writing groups (groups/index), in the library like the submissions: the groups this writer is in; one made, with
 * Nib Plus, or joined by an invite's code or link (`joining`, from a nib://group link); and a group's own page, its
 * members by name, its invite for its owner to give, and leaving it, removing a member or deleting it. Everything
 * the server is told of names is sealed first (groups/crypto).
 */
export function GroupsPanel({
  api = (defaultApi ??= groupsApi()),
  joining,
  jws,
  onPlus,
  onBack,
  onJoinSprint = () => {},
}: {
  api?: GroupsApi
  joining?: string
  jws: string | undefined
  /** The Plus screen, saying why. */
  onPlus: (why: string) => void
  onBack: () => void
  /** A group's sprint joined: Nib's own sprint started, to end when it does (groups/useGroupSprint). */
  onJoinSprint?: (group: string, sprint: GroupSprint) => void
}) {
  const groups = useGroups()
  const [screen, setScreen] = useState<Screen>(joining ? { at: 'join', code: joining } : { at: 'list' })
  useEffect(() => void loadGroups(), [])
  // A link opened while the panel is up.
  useEffect(() => {
    if (joining) setScreen({ at: 'join', code: joining })
  }, [joining])

  // Each screen from its top: the panel is one scroller for them all, and kept the last one's place, so that Join, opened
  // from the foot of a long list, showed its end and not its field (the check of 2026-12-11).
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
  }, [screen.at])

  const toList = () => setScreen({ at: 'list' })
  const back = screen.at === 'list' ? onBack : screen.at === 'piece' ? () => setScreen({ at: 'group', id: screen.id }) : toList
  // Where Back goes: the library, the groups, or the group a piece is in.
  const to = screen.at === 'list' ? 'Back' : screen.at === 'piece' ? (groups[screen.id]?.title ?? 'Back') : 'Groups'
  return (
    <div ref={panel} className="nib-swap flex flex-1 flex-col overflow-y-auto">
      <div className="flex items-center px-3 pb-1">
        <button onClick={back} className="nib-tap flex min-h-9 max-w-full cursor-pointer items-center gap-0.5 rounded-md pr-2 text-[14px] text-accent hover:opacity-75 pointer-coarse:min-h-11">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span className="truncate">{to}</span>
        </button>
      </div>
      {screen.at === 'list' && (
        <GroupList
          groups={liveGroups(groups)}
          jws={jws}
          onPlus={onPlus}
          onNew={() => setScreen({ at: 'new' })}
          onJoin={() => setScreen({ at: 'join', code: '' })}
          onOpen={(id) => setScreen({ at: 'group', id })}
        />
      )}
      {screen.at === 'new' && jws && <NewGroup api={api} jws={jws} onMade={(id) => setScreen({ at: 'group', id })} onCancel={toList} />}
      {screen.at === 'join' && <JoinGroup api={api} code={screen.code} groups={groups} onJoined={(id, now) => setScreen({ at: 'group', id, ...(now ? { joined: true as const } : {}) })} onCancel={toList} />}
      {screen.at === 'group' && groups[screen.id] && !groups[screen.id].left && (
        <GroupPage
          api={api}
          joined={screen.joined === true}
          membership={groups[screen.id]}
          jws={jws}
          onPlus={onPlus}
          onJoinSprint={onJoinSprint}
          onGone={toList}
          onPiece={(piece) => setScreen({ at: 'piece', id: screen.id, piece })}
        />
      )}
      {screen.at === 'piece' && groups[screen.id] && !groups[screen.id].left && (
        <PieceView api={api} membership={groups[screen.id]} piece={screen.piece} plus={jws !== undefined} onBack={() => setScreen({ at: 'group', id: screen.id })} />
      )}
    </div>
  )
}

function GroupList({ groups, jws, onPlus, onNew, onJoin, onOpen }: { groups: Kept[]; jws: string | undefined; onPlus: (why: string) => void; onNew: () => void; onJoin: () => void; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-28">
      <Heading
        sub={
          groups.length === 0 &&
          'Share pieces with a few writers you know, comment on each other’s passages, and write together in sprints. Private: only those you invite can join, and everything in a group is encrypted so only its members can read it.'
        }
      >
        Writing groups
      </Heading>
      {groups.length > 0 && (
        <Card title="Your groups" order={1}>
          <ul className="[&>li+li]:border-t [&>li+li]:border-line">
            {groups.map((group, at) => (
              <li key={group.group} className="nib-group-row" style={{ '--j': at } as CSSProperties}>
                <button onClick={() => onOpen(group.group)} className="nib-tap flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-item-hover">
                  <Initial name={group.title} order={at} className="size-9 rounded-[10px] text-[15px]" />
                  <span className="min-w-0 flex-1 leading-[1.35]">
                    <span className="block truncate text-[15px] font-medium">{group.title}</span>
                    <span className="mt-0.5 block text-[12.5px] text-muted">as {group.name}</span>
                  </span>
                  <Chevron />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card order={2}>
        <Row onClick={jws ? onNew : () => onPlus(GROUPS_PLUS)} more>
          New group
          {!jws && <PlusTag />}
        </Row>
        <Row onClick={onJoin} more>
          Join with a code
        </Row>
      </Card>
    </div>
  )
}

/**
 * What a writer agrees to by making a group or joining one, said before they do: Apple asks an app where people
 * share what they've written for terms accepted first, with no tolerance for what's objectionable (guideline 1.2;
 * the audit of 2026-11-29). Report, block and remove are on every piece and comment; this is what they're for.
 */
function Rules() {
  return (
    <p className="px-1 text-[12.5px] leading-[1.5] text-muted">
      Be kind. Don’t share anything abusive, hateful, sexually explicit or illegal, or anyone else’s writing as your own. Anyone in a group can report a piece or a comment to Nib, and Nib can take down a group that breaks these rules.
    </p>
  )
}

function NewGroup({ api, jws, onMade, onCancel }: { api: GroupsApi; jws: string; onMade: (id: string) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The one group being made, however many tries it takes, on this screen or on it begun again (groups/store `groupBeingMade`).
  const making = useRef<Promise<Making> | null>(null)
  const wrong = useId()
  async function make(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const send = async () => {
      making.current ??= groupBeingMade()
      return createGroup(api, { title: title.trim(), name: name.trim(), jws }, await making.current)
    }
    try {
      const made = await send().catch(async (failed: unknown) => {
        // Its id is another's (a group begun under another subscription, say): never to be made, and made as a new one instead.
        if (!(failed instanceof GroupHttpError && failed.status === 409)) throw failed
        making.current = null
        await forgetMaking()
        return send()
      })
      await keepMembership(made)
      await forgetMaking()
      onMade(made.group)
    } catch (failed) {
      setError(said(failed))
      setBusy(false)
    }
  }
  return (
    <form onSubmit={(event) => void make(event)} className="flex flex-col gap-4 px-4 pt-2 pb-28">
      <Heading sub={`Up to ${MAX_MEMBERS} writers, who join only by your invite.`}>New group</Heading>
      <Card order={1}>
        <div className="flex flex-col gap-3.5 px-4 py-4">
          <Field label="The group’s name" value={title} onChange={setTitle} error={error ? wrong : undefined} />
          <Field label="Your name in it" value={name} onChange={setName} hint="What the others in the group see you as." error={error ? wrong : undefined} />
        </div>
      </Card>
      {error && (
        <p id={wrong} role="alert" className="-mt-2 px-1 text-[12.5px] text-muted">
          {error}
        </p>
      )}
      <Rules />
      <Buttons>
        <Action submit disabled={busy || !title.trim() || !name.trim()}>
          {busy ? 'Making…' : 'Agree and make the group'}
        </Action>
        <Action onClick={onCancel} quiet>
          Cancel
        </Action>
      </Buttons>
    </form>
  )
}

function JoinGroup({ api, code: given, groups, onJoined, onCancel }: { api: GroupsApi; code: string; groups: Record<string, Kept>; onJoined: (id: string, now?: boolean) => void; onCancel: () => void }) {
  const [code, setCode] = useState(given)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wrong = useId()
  // The code as it was looked up: one changed since isn't marked wrong (the close of the audit of 2026-11-29).
  const [looked, setLooked] = useState<string | null>(null)

  async function lookUp(typed: string) {
    setBusy(true)
    setError(null)
    setLooked(typed)
    try {
      const found = await previewInvite(api, typed)
      if (!found) setError('That code isn’t an invite, or the invite has ended.')
      setPreview(found)
    } catch (failed) {
      setError(said(failed))
    }
    setBusy(false)
  }
  // Opened from a link: looked up at once.
  useEffect(() => {
    if (given) void lookUp(given)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [given])

  async function join(event: FormEvent) {
    event.preventDefault()
    if (!preview) return
    setBusy(true)
    setError(null)
    try {
      // With the one key for this group, however many tries joining it takes, on this screen or on it begun again
      // (groups/store `memberBeingJoined`): with a new one each time, a try whose answer was lost left two of this writer in it.
      const joined = await joinGroup(api, preview, name.trim(), await memberBeingJoined(preview.group))
      await keepMembership(joined)
      await forgetJoining(joined.group)
      onJoined(joined.group, true)
    } catch (failed) {
      // Kept whatever went wrong, "already a member" too: said of this key, it's this writer the group has, by a try
      // whose answer was lost, and joined with another instead there were two of them in it (the review of 12 December).
      setError(said(failed))
      setBusy(false)
    }
  }

  const already = preview && groups[preview.group] && !groups[preview.group].left
  if (preview && already) {
    return (
      <div className="flex flex-col gap-4 px-4 pt-2 pb-28">
        <Heading>You’re in “{preview.title}” already.</Heading>
        <Buttons>
          <Action onClick={() => onJoined(preview.group)}>Open it</Action>
        </Buttons>
      </div>
    )
  }
  if (preview) {
    return (
      <form onSubmit={(event) => void join(event)} className="flex flex-col gap-4 px-4 pt-2 pb-28">
        <div className="nib-group-in flex flex-col items-start gap-3">
          <Initial name={preview.title} order={0} className="size-14 rounded-2xl text-[24px]" />
          <p className="text-[13.5px] text-muted">You’ve been invited to a writing group.</p>
        </div>
        <Heading>Join “{preview.title}”</Heading>
        <Card order={2}>
          <div className="px-4 py-4">
            <Field label="Your name in it" value={name} onChange={setName} hint="What the others in the group see you as." error={error ? wrong : undefined} />
          </div>
        </Card>
        {error && (
          <p id={wrong} role="alert" className="-mt-2 px-1 text-[12.5px] text-muted">
            {error}
          </p>
        )}
        <Rules />
        <Buttons>
          <Action submit disabled={busy || !name.trim()}>
            {busy ? 'Joining…' : 'Agree and join'}
          </Action>
          <Action onClick={onCancel} quiet>
            Not now
          </Action>
        </Buttons>
      </form>
    )
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void lookUp(code)
      }}
      className="flex flex-col gap-4 px-4 pt-2 pb-28"
    >
      <Heading>Join with a code</Heading>
      <Card order={1}>
        <div className="px-4 py-4">
          {/* What the server said of the code is about the code; that it couldn't be reached isn't. */}
          <Field label="Invite code" value={code} onChange={setCode} hint="Twelve letters and digits, from whoever invited you." mono error={error ? wrong : undefined} invalid={error !== null && error !== UNREACHABLE && code === looked} />
        </div>
      </Card>
      {error && (
        <p id={wrong} role="alert" className="-mt-2 px-1 text-[12.5px] text-muted">
          {error}
        </p>
      )}
      <Buttons>
        <Action submit disabled={busy || !code.trim()}>
          {busy ? 'Looking…' : 'Look it up'}
        </Action>
        <Action onClick={onCancel} quiet>
          Cancel
        </Action>
      </Buttons>
    </form>
  )
}

/** How often a group's page asks again how the group is, while it's open and Nib is in front. */
const PAGE_LOOK_MS = 5000

function GroupPage({
  api,
  joined,
  membership,
  jws,
  onPlus,
  onJoinSprint,
  onGone,
  onPiece,
}: {
  api: GroupsApi
  /** Opened on this writer joining it just now. */
  joined: boolean
  membership: Kept
  jws: string | undefined
  /** The Plus screen, saying why. */
  onPlus: (why: string) => void
  onJoinSprint: (group: string, sprint: GroupSprint) => void
  onGone: () => void
  onPiece: (piece: string) => void
}) {
  // All the page shows, from the one request (groups/page), asked again every few seconds: who's joined, what's been
  // shared and how the sprint is going show as they happen, not on leaving the page and coming back.
  const [page, setPage] = useState<PageNow | null>(null)
  const opened = page?.group ?? null
  // The membership as it is now, for a look begun from a timer; and which look is the latest, so an older answer isn't shown over a newer.
  const mine = useRef(membership)
  mine.current = membership
  const looks = useRef(0)
  const looking = useRef(false)
  // Who's arrived since the page last looked, shown coming in as a folder just made does (the owner's word, 12
  // December): whoever joins while it's open, and this writer, on the group they've just joined. Not everyone each
  // time it opens: who was there is known only from a look before. A mark stays while the page is open: taken off, the
  // row's own coming-in would run again, and the row come in a second time.
  const [arrived, setArrived] = useState<ReadonlyMap<string, 'live' | 'joined'>>(() => new Map(joined ? [[membership.member, 'joined']] : []))
  const known = useRef<ReadonlySet<string> | null>(null)
  // A look that was asked for and failed, said under the page: taken away by the next that doesn't, asked for or not.
  const unreached = useRef(false)
  // Not asked again once the server says this writer isn't in it; nor while the library this is in is put away
  // (inert, components/Library), where a sprint begun here would otherwise have it asked for as long as the writing takes.
  const out = useRef(false)
  const root = useRef<HTMLElement>(null)
  // Looks failed one after another: two, and the page says it may be out of date, till one works.
  const misses = useRef(0)
  const [stale, setStale] = useState(false)
  // The card of the action under way: what goes wrong in the look it asks for after is said there too.
  const doing = useRef<Where>('settings')
  /** What an action says went wrong, beside its card (`at`): its own to keep, not a failed look's for the next look to take away. */
  const tell = (message: string, at: Where) => {
    unreached.current = false
    setError({ said: message, at })
  }
  // What the prompt's switch was just set to, shown before the server's word on it.
  const [promptSet, setPromptSet] = useState<boolean | null>(null)
  const [pushing, setPushing] = useState(false)
  const [gone, setGone] = useState(false)
  const [error, setError] = useState<{ said: string; at: Where } | null>(null)
  const [asking, setAsking] = useState<null | 'leave' | 'delete' | { remove: Seen } | { block: Seen }>(null)
  const [busy, setBusy] = useState(false)
  const [push, setPush] = useState(() => pushOnFor(membership.group))
  // The writer whose ••• is open: what can be done about them, under their row.
  const [menu, setMenu] = useState<string | null>(null)

  // A switch shows what it's set to at once, and goes back if that can't be done: shown only once the server had
  // answered, on a slow connection it looked as if nothing had been pressed (build 64, 12 December).
  async function turnPush(on: boolean) {
    setPushing(true)
    setPush(on)
    try {
      await setGroupPush(api, membership, on)
      setError(null)
    } catch (failed) {
      setPush(!on)
      tell(failed instanceof PushRefused ? (failed.denied ? PUSH_DENIED : PUSH_FAILED) : said(failed), 'settings')
    }
    setPushing(false)
  }

  async function turnPrompt(on: boolean) {
    setPromptSet(on)
    try {
      await api.setPrompt(membership, on)
      // Set, as the server has it now: shown so whether or not the look after it comes back.
      setPage((now) => now && { ...now, group: { ...now.group, prompt: on } })
      setError(null)
      await load(true)
    } catch (failed) {
      tell(said(failed), 'settings')
    }
    setPromptSet(null)
  }

  /** The page as it is now. `quiet`: asked again by itself, so what went wrong asking isn't said, nor what's said taken away. */
  async function load(quiet = false): Promise<PageNow | null> {
    const look = ++looks.current
    looking.current = true
    try {
      const now = await openPage(api, mine.current, thisWeek().week)
      // An older look, answered after a newer one was begun: not shown over it.
      if (look !== looks.current) return now
      setPage(now)
      const ids = now.group.members.map((one) => one.id)
      const before = known.current
      known.current = new Set(ids)
      if (before) {
        const fresh = ids.filter((id) => !before.has(id))
        if (fresh.length) setArrived((was) => new Map([...was, ...fresh.map((id) => [id, 'live'] as const)]))
      }
      if (!quiet || unreached.current) setError(null)
      unreached.current = false
      misses.current = 0
      setStale(false)
      // Renamed by its owner on another device, or here: kept as it's called now.
      if (now.group.title !== mine.current.title && now.group.title !== '?') await keepMembership({ ...mine.current, title: now.group.title })
      return now
    } catch (failed) {
      // Gone only when the server says this writer isn't in it: a clock that's off, or a request it took already, read as
      // that, offered to let go of the group's keys (the audit of 2026-11-29). Those say what they are.
      if (failed instanceof GroupHttpError && failed.status === 401 && failed.code === GROUP_REFUSED.member) {
        out.current = true
        setGone(true)
      } else {
        if (++misses.current >= 2) setStale(true)
        if (!quiet) {
          unreached.current = true
          setError({ said: said(failed), at: doing.current })
        }
      }
      return null
    } finally {
      if (look === looks.current) looking.current = false
    }
  }
  useEffect(() => {
    void load()
    // Again while it's open: not with Nib put away, and not while a look is still out.
    const again = () => {
      if (document.visibilityState === 'visible' && !looking.current && !out.current && !root.current?.closest('[inert]')) void load(true)
    }
    const timer = window.setInterval(again, PAGE_LOOK_MS)
    document.addEventListener('visibilitychange', again)
    // A piece this writer shared just now, from the sheet over this page.
    const shared = () => void load(true)
    window.addEventListener(PIECES_CHANGED, shared)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener(PIECES_CHANGED, shared)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membership.group])
  // Someone blocked or unblocked: their pieces go from the list, or come back to it.
  const blocked = (membership.blocked ?? []).join(' ')
  const blockedAt = useRef(blocked)
  useEffect(() => {
    if (blockedAt.current === blocked) return
    blockedAt.current = blocked
    void load(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked])

  /** Done from the card `at`, and the page looked at again `after`: whether it was done. */
  async function act(run: () => Promise<unknown>, after: (() => Promise<unknown> | void) | undefined, at: Where): Promise<boolean> {
    setBusy(true)
    doing.current = at
    let done = false
    try {
      await run()
      done = true
      await after?.()
      setAsking(null)
    } catch (failed) {
      tell(said(failed), at)
    }
    setBusy(false)
    return done
  }

  if (gone) {
    return (
      <div ref={root as RefObject<HTMLDivElement>} className="flex flex-col gap-4 px-4 pt-2 pb-28">
        <Heading sub={GONE}>{membership.title}</Heading>
        <Buttons>
          <Action onClick={() => void forgetMembership(membership.group).then(onGone)}>Let it go</Action>
        </Buttons>
      </div>
    )
  }
  if (!page || !opened) return <p ref={root as RefObject<HTMLParagraphElement>} className="px-4 py-3 text-[13px] text-muted">{error?.said ?? 'Opening…'}</p>

  const owner = opened.members.find((one) => one.me)?.owner === true
  const invite = membership.invite && opened.invite === membership.invite.expiresAt && opened.invite > Date.now() ? membership.invite : null
  return (
    <div ref={root as RefObject<HTMLDivElement>} className="flex flex-col gap-4 px-4 pt-2 pb-28">
      <header className="nib-group-in">
        <div className="flex items-end gap-3">
          <h2 className="min-w-0 flex-1 text-[26px] leading-[1.15] font-bold tracking-[-0.02em] break-words">{opened.title}</h2>
          <span className="flex shrink-0 pb-1">
            {opened.members.map((one, at) => (
              <Initial key={one.id} name={one.name} order={at} className={`size-[30px] text-[12.5px] ring-2 ring-paper ${at > 0 ? '-ml-2' : ''}`} />
            ))}
          </span>
        </div>
        <p className="mt-0.5 text-[13.5px] text-muted">
          {opened.members.length} of {MAX_MEMBERS} writers{owner ? ' · you own it' : ''}
        </p>
        <Stale on={stale} />
      </header>

      <Together
        api={api}
        membership={membership}
        names={new Map(opened.members.map((one) => [one.id, one.name]))}
        week={page.week}
        sprint={page.sprint}
        prompt={promptSet ?? opened.prompt}
        jws={jws}
        onPlus={onPlus}
        onJoinSprint={onJoinSprint}
        onLook={() => load(true)}
      />

      <Pieces pieces={page.pieces} names={new Map(opened.members.map((one) => [one.id, one.name]))} onPiece={onPiece} order={5} />

      <Card title="People" order={6}>
        <ul aria-label="People">
          {opened.members.map((one, at) => {
            const blocked = membership.blocked?.includes(one.id) === true
            // Blocking or removing someone, asked under their row.
            const about = asking && typeof asking === 'object' ? asking : null
            const blocking = about !== null && 'block' in about
            const asked = about === null ? null : 'block' in about ? about.block : about.remove
            return (
              <li key={one.id} data-member={one.id} data-fresh={arrived.get(one.id)} className="nib-group-row border-line [&+li]:border-t" style={{ '--j': at } as CSSProperties}>
                <div className={`flex min-h-12 items-center gap-3 px-4 py-2 transition-opacity ${blocked ? 'opacity-55' : ''}`}>
                  <Initial name={one.name} order={at} className="size-8 text-[13px]" />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[14.5px]">
                    <span className="truncate">{one.name}</span>
                    {one.me && <Tag>you</Tag>}
                    {one.owner && <Tag>owner</Tag>}
                    {blocked && <Tag>blocked</Tag>}
                  </span>
                  {!one.me && (
                    <button
                      aria-label={`More for ${one.name}`}
                      aria-haspopup="menu"
                      aria-expanded={menu === one.id}
                      onClick={() => {
                        setAsking(null)
                        setMenu(menu === one.id ? null : one.id)
                      }}
                      className="nib-tap flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-item-hover hover:text-ink"
                    >
                      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="5" cy="12" r="1.8" />
                        <circle cx="12" cy="12" r="1.8" />
                        <circle cx="19" cy="12" r="1.8" />
                      </svg>
                    </button>
                  )}
                </div>
                {asked?.id === one.id ? (
                  <div className="nib-group-drawer px-4 pb-3">
                    <Confirm
                      busy={busy}
                      question={
                        blocking ? blockQuestion(one.name) : `Remove ${one.name} from the group?${invite ? ' The invite ends too, so they can’t come back by it.' : ''}`
                      }
                      yes={blocking ? 'Block' : 'Remove'}
                      onYes={() => void (blocking ? act(() => blockMember(membership.group, one.id, true), undefined, 'people') : act(() => removeMember(api, membership, one.id), load, 'people'))}
                      onNo={() => setAsking(null)}
                    />
                  </div>
                ) : (
                  menu === one.id && (
                    <div role="menu" aria-label={one.name} className="nib-group-drawer flex flex-wrap gap-2 px-4 pb-3 pl-[60px]">
                      <MenuItem
                        onClick={() => {
                          setMenu(null)
                          if (blocked) void blockMember(membership.group, one.id, false)
                          else setAsking({ block: one })
                        }}
                      >
                        {blocked ? 'Unblock' : 'Block'}
                      </MenuItem>
                      {owner && (
                        <MenuItem
                          onClick={() => {
                            setMenu(null)
                            setAsking({ remove: one })
                          }}
                        >
                          Remove from the group
                        </MenuItem>
                      )}
                    </div>
                  )
                )}
              </li>
            )
          })}
        </ul>
      </Card>
      {error?.at === 'people' && <Wrong>{error.said}</Wrong>}

      {owner && (
        <Card title="Invite" order={7}>
          {invite ? (
            <InviteCard
              code={invite.code}
              onNew={() => act(async () => keepMembership({ ...membership, invite: await makeInvite(api, membership) }), load, 'invite')}
              onEnd={() =>
                act(
                  async () => {
                    await endInvite(api, membership)
                    const { invite: _ended, ...rest } = membership
                    await keepMembership(rest)
                  },
                  load,
                  'invite',
                )
              }
              busy={busy}
            />
          ) : opened.members.length >= MAX_MEMBERS ? (
            <p className="px-4 py-3.5 text-[13.5px] text-muted">The group is full.</p>
          ) : (
            <ActionRow label="Invite someone" disabled={busy} onClick={() => void act(async () => keepMembership({ ...membership, invite: await makeInvite(api, membership) }), load, 'invite')} />
          )}
        </Card>
      )}
      {error?.at === 'invite' && <Wrong>{error.said}</Wrong>}

      <Card order={8}>
        <SwitchRow label="Notifications" sub={PUSH_SAID} on={push} disabled={busy || pushing} onChange={(on) => void turnPush(on)} />
        {owner && (
          <SwitchRow
            label="Inkwell’s prompt of the day"
            sub="The same prompt for everyone in the group, each day."
            on={promptSet ?? opened.prompt}
            disabled={promptSet !== null}
            onChange={(on) => void turnPrompt(on)}
          />
        )}
        {owner && <Rename current={opened.title} onRename={(title) => act(() => renameGroup(api, membership, title), load, 'settings')} />}
      </Card>
      {error?.at === 'settings' && <Wrong>{error.said}</Wrong>}

      <Card order={9}>
        {asking === 'leave' || asking === 'delete' ? (
          <div className="nib-group-drawer px-4 py-3">
            <Confirm
              busy={busy}
              question={
                asking === 'leave'
                  ? // Its maker is its owner until they leave it, and it counts toward their subscription's groups until it's deleted (worker/subscriber MAX_GROUPS).
                    `Leave “${opened.title}”? You can come back only with a new invite.${owner ? ' If you made it, it still counts toward your five groups until it’s deleted.' : ''}`
                  : `Delete “${opened.title}” for everyone in it? Everything in it goes.`
              }
              yes={asking === 'leave' ? 'Leave' : 'Delete'}
              onYes={() =>
                void (asking === 'leave'
                  ? act(
                      () => leaveGroup(api, membership),
                      () => forgetMembership(membership.group).then(onGone),
                      'leave',
                    )
                  : act(
                      () => deleteGroup(api, membership),
                      () => forgetMembership(membership.group).then(onGone),
                      'leave',
                    ))
              }
              onNo={() => setAsking(null)}
            />
          </div>
        ) : (
          <>
            <Row onClick={() => setAsking('leave')}>Leave the group</Row>
            {owner && <Row onClick={() => setAsking('delete')}>Delete the group</Row>}
          </>
        )}
      </Card>
      {error?.at === 'leave' && <Wrong>{error.said}</Wrong>}
    </div>
  )
}

/** Where on a group's page something is done: the card what went wrong doing it is said beside. */
type Where = 'people' | 'invite' | 'settings' | 'leave'

/** What went wrong doing something, said beside where it was done, and heard as it comes (the audit of 12 December). */
const Wrong = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="-mt-2 px-1 text-[12.5px] text-muted">
    {children}
  </p>
)

/** Said, and heard, once a page's looks have failed twice running; nothing, and no room taken, while they work. */
const Stale = ({ on }: { on: boolean }) => (
  <p role="status" className={`text-[12.5px] text-muted ${on ? 'mt-1' : ''}`}>
    {on ? STALE : ''}
  </p>
)

function InviteCard({ code, onNew, onEnd, busy }: { code: string; onNew: () => void; onEnd: () => void; busy: boolean }) {
  const link = inviteLink(code)
  const [copied, setCopied] = useState(false)
  return (
    <>
      <div className="flex flex-col gap-2.5 px-4 py-4">
        {/* Each new code types itself in. */}
        <p key={code} aria-label="Invite code" className="font-mono text-[21px] tracking-[0.06em]">
          {Array.from(code).map((char, at) => (
            <span key={at} aria-hidden className="nib-group-char inline-block" style={{ '--j': at } as CSSProperties}>
              {char}
            </span>
          ))}
        </p>
        <p className="text-[12.5px] leading-[1.5] text-muted">Anyone with this code can join for {INVITE_DAYS} days, until the group is full. Give it only to those you mean to.</p>
        <div className="flex flex-wrap gap-2">
          {nativeApp && <Action onClick={() => void Share.share({ title: 'Join my writing group in Nib', text: `Join my writing group in Nib: ${link}` }).catch(() => {})}>Share link…</Action>}
          <Action quiet={nativeApp} onClick={() => void copyText(link).then(() => setCopied(true))}>
            <span key={String(copied)} className={copied ? 'nib-group-pop inline-block' : 'inline-block'}>
              {copied ? 'Copied' : 'Copy link'}
            </span>
          </Action>
        </div>
      </div>
      <Row disabled={busy} onClick={onNew}>
        New code
      </Row>
      <Row disabled={busy} onClick={onEnd}>
        End the invite
      </Row>
    </>
  )
}

/** `onRename`: whether it was renamed. One that wasn't stays open, the name typed kept, for what went wrong to be said under it. */
function Rename({ current, onRename }: { current: string; onRename: (title: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(current)
  if (!editing) {
    return (
      <Row
        onClick={() => {
          setTitle(current)
          setEditing(true)
        }}
        more
      >
        Rename the group
      </Row>
    )
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void onRename(title.trim()).then((renamed) => renamed && setEditing(false))
      }}
      className="nib-group-drawer flex flex-col gap-2.5 px-4 py-3"
    >
      <Field label="The group’s name" value={title} onChange={setTitle} />
      <div className="flex gap-2">
        <Action submit disabled={!title.trim() || title.trim() === current}>
          Rename
        </Action>
        <Action quiet onClick={() => setEditing(false)}>
          Cancel
        </Action>
      </div>
    </form>
  )
}

/** What blocking a member does, asked before it's done: from People, and from a report of what they shared or said. */
const blockQuestion = (name: string) => `Block ${name}? Their pieces and comments won’t show for you in this group, or come to you as notes. They aren’t told.`

function Confirm({ question, more, yes, busy, onYes, onNo }: { question: string; more?: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  // It takes the place of the button that asked it, which had the focus: the question has it, for a keyboard to go on
  // from and VoiceOver to read.
  const asked = useRef<HTMLParagraphElement>(null)
  useEffect(() => asked.current?.focus({ preventScroll: true }), [])
  return (
    <div className="flex flex-col gap-2.5 text-[13.5px] leading-[1.5]">
      <p ref={asked} tabIndex={-1} className="outline-none">
        {question}
        {/* Within the question, which has the focus: VoiceOver reads it with it. */}
        {more && <span className="mt-1.5 block text-muted">{more}</span>}
      </p>
      <div className="flex gap-2">
        <Action disabled={busy} onClick={onYes}>
          {yes}
        </Action>
        <Action quiet onClick={onNo}>
          Cancel
        </Action>
      </div>
    </div>
  )
}

/** A card of rows, as Settings has them, coming in at its place in line (`order`) with the rest of the page. */
function Card({ title, foot, order, children }: { title?: string; foot?: string; order: number; children: ReactNode }) {
  return (
    <div className="nib-group-in -mt-2" style={{ '--i': order } as CSSProperties}>
      <Group title={title} foot={foot}>
        {children}
      </Group>
    </div>
  )
}

const ROW = 'nib-tap flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[14.5px] hover:bg-item-hover disabled:cursor-default disabled:opacity-50'

/** A row that does something; `more`, that it opens more. */
function Row({ children, disabled, more = false, onClick }: { children: ReactNode; disabled?: boolean; more?: boolean; onClick: () => void }) {
  return (
    <button disabled={disabled} onClick={onClick} className={ROW}>
      <span className="flex-1">{children}</span>
      {more && (
        <span aria-hidden className="text-[18px] leading-none text-faint">
          ›
        </span>
      )}
    </button>
  )
}

/** One thing to do about a writer, from the ••• beside them. */
function MenuItem({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button role="menuitem" onClick={onClick} className="nib-tap cursor-pointer rounded-full border border-line px-3.5 py-1.5 text-[13px] font-medium hover:bg-item-hover pointer-coarse:min-h-10">
      {children}
    </button>
  )
}

/** A writer's own word for themselves in the group: you, owner, blocked. */
const Tag = ({ children }: { children: ReactNode }) => <span className="rounded-md bg-item-hover px-1.5 py-px text-[11.5px] text-muted">{children}</span>

/** `error`: the id of what went wrong, heard from the field after its hint; `invalid`, when it's what was typed (the audit of 2026-11-29). */
function Field({ label, value, onChange, hint, mono = false, error, invalid = false }: { label: string; value: string; onChange: (value: string) => void; hint?: string; mono?: boolean; error?: string; invalid?: boolean }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12.5px] font-medium text-muted">
        {label}
      </label>
      <input
        id={id}
        value={value}
        maxLength={NAME_MOST}
        aria-describedby={[hint && `${id}-hint`, error].filter(Boolean).join(' ') || undefined}
        aria-invalid={invalid || undefined}
        autoCapitalize={mono ? 'characters' : undefined}
        autoCorrect={mono ? 'off' : undefined}
        spellCheck={mono ? false : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-2 text-ink transition-[border-color,box-shadow] outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-accent)_18%,transparent)] ${mono ? 'font-mono text-[17px] tracking-[0.06em] uppercase' : 'text-[16px]'}`}
      />
      {hint && (
        <span id={`${id}-hint`} className="text-[12px] text-muted">
          {hint}
        </span>
      )}
    </div>
  )
}

/** A screen's own name, large, as the group's page has its own, and a line under it. */
function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="nib-group-in">
      <h2 className="text-[26px] leading-[1.15] font-bold tracking-[-0.02em] break-words">{children}</h2>
      {sub && <p className="mt-1 max-w-[56ch] text-[13.5px] leading-[1.5] text-muted">{sub}</p>}
    </header>
  )
}

/** The buttons a screen ends on, coming in after its cards. */
const Buttons = ({ children }: { children: ReactNode }) => (
  <div className="nib-group-in flex flex-wrap gap-2" style={{ '--i': 4 } as CSSProperties}>
    {children}
  </div>
)

/** Where something takes Nib Plus. */
const PlusTag = () => <span className="ml-1.5 rounded-md bg-item-hover px-1.5 py-px text-[11px] font-normal text-muted">Plus</span>

const Chevron = () => (
  <span aria-hidden className="text-[18px] leading-none text-faint">
    ›
  </span>
)

function Action({ children, onClick, submit = false, disabled = false, quiet = false }: { children: ReactNode; onClick?: (event: MouseEvent<HTMLButtonElement>) => void; submit?: boolean; disabled?: boolean; quiet?: boolean }) {
  return (
    <button
      type={submit ? 'submit' : 'button'}
      onClick={onClick}
      disabled={disabled}
      className={`nib-tap cursor-pointer rounded-md px-3 py-1.5 text-[12.5px] disabled:cursor-default disabled:opacity-50 pointer-coarse:min-h-11 ${quiet ? 'text-muted hover:bg-item-hover' : 'bg-ink font-medium text-paper'}`}
    >
      {children}
    </button>
  )
}

type Listed = PageNow['pieces'][number]

/** The pieces shared in a group, the newest first: each by its title, who shared it, and how many comments. */
function Pieces({ pieces, names, onPiece, order }: { pieces: Listed[]; names: Map<string, string>; onPiece: (piece: string) => void; order: number }) {
  return (
    <Card title="Pieces" order={order} foot="Comments on your pieces come back to you as notes to self, at their passages.">
      {pieces.length === 0 ? (
        <p className="px-4 py-3.5 text-[13.5px] leading-[1.5] text-muted">Nothing shared yet. In a note or page’s ••• menu, choose Share…, then Share with a writing group….</p>
      ) : (
        <ul className="[&>li+li]:border-t [&>li+li]:border-line">
          {pieces.map((piece, at) => (
            <li key={piece.id} className="nib-group-row" style={{ '--j': at } as CSSProperties}>
              <button onClick={() => onPiece(piece.id)} className="nib-tap flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-item-hover">
                <span className="min-w-0 flex-1 leading-[1.35]">
                  <span className="block truncate font-[family-name:var(--nib-serif)] text-[16px] font-semibold">{piece.title}</span>
                  <span className="mt-0.5 block text-[12.5px] text-muted">{piece.mine ? 'Yours' : `By ${names.get(piece.author) ?? 'someone who left'}`}</span>
                </span>
                <span role="img" aria-label={piece.comments === 1 ? '1 comment' : `${piece.comments} comments`} className="flex items-center gap-1 text-[13px] text-muted tabular-nums">
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" />
                  </svg>
                  {piece.comments}
                </span>
                <span aria-hidden className="text-[18px] leading-none text-faint">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

type Read = Awaited<ReturnType<typeof readPiece>>

/** Where on a piece's screen something is done, for what went wrong doing it to be said beside it: the comment being written, the comments, the piece. */
type Spot = 'comment' | 'comments' | 'piece'

/**
 * A passage as a comment quotes it (groups/pieces `commentOn`): its spaces one, and no longer than a quote is kept,
 * not cut through a character, which would leave half of one at the end of the note it makes in the writer's document.
 */
function quoted(passage: string): string {
  const cut = passage.replace(/\s+/g, ' ').trim().slice(0, MAX_QUOTE)
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut
}

/** The words of `range` that are in `element`, on one line. */
function wordsIn(range: Range, element: Element): string {
  if (!range.intersectsNode(element)) return ''
  const own = document.createRange()
  own.selectNodeContents(element)
  if (range.compareBoundaryPoints(Range.START_TO_START, own) > 0) own.setStart(range.startContainer, range.startOffset)
  if (range.compareBoundaryPoints(Range.END_TO_END, own) < 0) own.setEnd(range.endContainer, range.endOffset)
  return own.toString().replace(/\s+/g, ' ').trim()
}

/**
 * A piece, to read and to comment on: a paragraph at a time, from its own button, or a passage chosen in it as any
 * text is chosen; and the comments on it, each with the passage it's on, as they come. Its writer can stop sharing
 * it; whoever left a comment can take it back; the group's owner can remove either. Anyone else's can be reported to Nib.
 */
function PieceView({ api, membership, piece, plus, onBack }: { api: GroupsApi; membership: Kept; piece: string; plus: boolean; onBack: () => void }) {
  // Whether this is the one piece this writer shared without Plus (groups/store): stopping it says it's used up, without Plus.
  const mark = useFreeShare()
  const [freeOne, setFreeOne] = useState<string | null>(null)
  useEffect(() => {
    void loadFreeShare()
    const document = mark && mark.document !== null && isFreePiece(mark, membership, mark.document) ? mark.document : null
    let live = true
    void Promise.resolve(document && pieceIdFor(membership, document)).then((id) => live && setFreeOne(id === piece ? document : null))
    return () => {
      live = false
    }
  }, [mark, membership, piece])
  const [read, setRead] = useState<Read | null>(null)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  // Each member's place in the group, for the colour of their initial, as on the group's page.
  const [places, setPlaces] = useState<Map<string, number>>(new Map())
  const [error, setError] = useState<{ said: string; at: Spot } | null>(null)
  const [chosen, setChosen] = useState('')
  // The paragraph the passage chosen is all in, if it's in one: that paragraph's button comments on the passage.
  const [chosenIn, setChosenIn] = useState<number | null>(null)
  const [writing, setWriting] = useState<string | null>(null)
  // What a comment was begun from, for the keyboard to go back to once it's sent or put away.
  const opener = useRef<HTMLElement | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [owner, setOwner] = useState(false)
  const [reporting, setReporting] = useState<{ what: 'piece' | 'comment'; author: string; says: string } | null>(null)
  const textId = useId()
  const quoteId = useId()
  const root = useRef<HTMLDivElement>(null)
  // The piece as the group's page lists it, when it was last read: its comments counted, and when it was last shared.
  const listed = useRef<{ comments: number; updated: number } | null>(null)
  const misses = useRef(0)
  const [stale, setStale] = useState(false)

  /** The membership as kept now: someone blocked from here a moment ago is in it before this screen is drawn again. */
  const mine = () => readGroups()[membership.group] ?? membership

  /** The piece read, as it is now, if it was; and who's in the group, and how the page lists the piece, from its page. */
  function show(now: Read | null, page: PageNow) {
    if (now) setRead(now)
    setNames(new Map(page.group.members.map((one) => [one.id, one.name])))
    setPlaces(new Map(page.group.members.map((one, at) => [one.id, at])))
    setOwner(page.group.members.find((one) => one.me)?.owner === true)
    const one = page.pieces.find((each) => each.id === piece)
    listed.current = one ? { comments: one.comments, updated: one.updated } : null
    misses.current = 0
    setStale(false)
  }

  /** The piece, and the group's page; what went wrong, if anything, said at `at`. */
  async function load(at: Spot = 'piece'): Promise<Read | null> {
    try {
      const [now, page] = await Promise.all([readPiece(api, mine(), piece), openPage(api, mine(), thisWeek().week)])
      show(now, page)
      return now
    } catch (failed) {
      setError({ said: said(failed), at })
      return null
    }
  }
  useEffect(() => {
    void load()
    // Asked again as the group's page is, by the same one request: the piece read again only once that says its
    // comments, or its text, have changed. Not with Nib put away, nor the library, nor once out of the group.
    let looking = false
    let out = false
    const again = async () => {
      if (looking || out || document.visibilityState !== 'visible' || root.current?.closest('[inert]')) return
      looking = true
      try {
        const page = await openPage(api, mine(), thisWeek().week)
        const one = page.pieces.find((each) => each.id === piece)
        const changed = one !== undefined && (one.comments !== listed.current?.comments || one.updated !== listed.current?.updated)
        show(changed ? await readPiece(api, mine(), piece) : null, page)
      } catch (failed) {
        if (failed instanceof GroupHttpError && failed.status === 401 && failed.code === GROUP_REFUSED.member) out = true
        else if (++misses.current >= 2) setStale(true)
      }
      looking = false
    }
    const timer = window.setInterval(() => void again(), PAGE_LOOK_MS)
    const back = () => void again()
    document.addEventListener('visibilitychange', back)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece])

  // The passage chosen in the piece, kept as it's chosen: tapping a button can let go of a selection on a phone.
  useEffect(() => {
    const onChange = () => {
      const selection = window.getSelection()
      const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
      if (!range || !root.current?.contains(range.startContainer)) return
      // Its title, where that's its opening line, and its text: what's highlighted of them, and nothing between or after,
      // as a triple-click or a handle dragged past a line ends outside it.
      const parts = [...root.current.querySelectorAll<HTMLElement>('[data-block], [aria-label="The piece"] > *')]
      const picked = parts.map((part) => ({ part, words: wordsIn(range, part) })).filter((one) => one.words)
      // Let go of outside them, by a tap on a button: kept.
      if (picked.length === 0 && range.collapsed && !parts.some((part) => part.contains(range.startContainer))) return
      setChosen(picked.map((one) => one.words).join(' '))
      const block = picked.length === 1 ? picked[0].part.dataset.block : undefined
      setChosenIn(block === undefined ? null : Number(block))
    }
    document.addEventListener('selectionchange', onChange)
    return () => document.removeEventListener('selectionchange', onChange)
  }, [])

  /** A comment begun, on `passage`, from the button pressed. */
  function begin(passage: string, from: HTMLElement) {
    opener.current = from
    setWriting(quoted(passage))
  }
  /** The comment put away, sent or not: the keyboard back where it was begun. */
  function putAway() {
    setWriting(null)
    if (opener.current?.isConnected) opener.current.focus()
  }

  async function send(event: FormEvent) {
    event.preventDefault()
    if (writing === null) return
    setBusy(true)
    const sent = () => {
      setText('')
      setChosen('')
      setError(null)
      window.getSelection()?.removeAllRanges()
      putAway()
    }
    try {
      await commentOn(api, membership, piece, { quote: writing, text })
      sent()
      await load('comment')
    } catch (failed) {
      // No answer, it may have been taken all the same: the piece, read again, has a new comment of this writer's that
      // says this, or hasn't. Left as unsent when the server has it, the next press made it twice.
      const had = new Set(read?.comments.map((one) => one.id))
      const now = failed instanceof GroupUnanswered || failed instanceof TypeError ? await load('comment') : null
      if (now?.comments.some((one) => one.mine && !had.has(one.id) && one.text === text.trim().slice(0, MAX_COMMENT))) sent()
      else setError({ said: said(failed), at: 'comment' })
    }
    setBusy(false)
  }

  if (!read) return <p className="px-4 py-3 text-[13px] text-muted">{error?.said ?? 'Opening…'}</p>
  const who = (author: string) => (author === membership.member ? 'You' : (names.get(author) ?? 'Someone who left'))
  const initial = (author: string, className: string) => <Initial name={names.get(author) ?? '?'} order={places.get(author) ?? 0} className={className} />
  // Its opening line is over it as its title, not in it again: chosen and commented on there, as it was nowhere, and a
  // piece of one paragraph had nothing to comment on (found sharing one for real, 24 December).
  const opening = read.blocks[0]?.text === read.title
  const rest = read.blocks.map((block, index) => ({ ...block, index })).slice(opening ? 1 : 0)
  // Each paragraph's own way to comment: by keyboard and VoiceOver too, where a passage can't be chosen. Quiet till the
  // paragraph's pointed at, or it's tabbed to; always there on touch. On the passage chosen in it, if one is.
  const commentButton = (index: number) => (
    <button
      type="button"
      aria-label="Comment on this paragraph"
      // Pressed, the passage chosen stays chosen.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => begin(chosenIn === index && chosen ? chosen : read.blocks[index].text, event.currentTarget)}
      className="nib-tap -my-1.5 ml-1 inline-flex size-7 cursor-pointer items-center justify-center rounded-full align-middle text-muted opacity-0 select-none group-hover/block:opacity-100 hover:bg-item-hover hover:text-ink focus-visible:opacity-100 pointer-coarse:-my-2.5 pointer-coarse:size-9 pointer-coarse:opacity-100"
    >
      <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" />
      </svg>
    </button>
  )
  return (
    <div ref={root} className="flex flex-col gap-4 px-4 pt-2 pb-28">
      <header className="nib-group-in">
        <div className="group/block">
          <h2 data-block={opening ? 0 : undefined} className="inline font-[family-name:var(--nib-serif)] text-[26px] leading-[1.2] font-semibold break-words select-text">
            {read.title}
          </h2>
          {opening && read.blocks[0].t === 'p' && commentButton(0)}
        </div>
        <p className="mt-1.5 flex items-center gap-2 text-[13px] text-muted">
          {initial(read.author, 'size-6 text-[11px]')}
          <span>
            {read.mine ? 'Yours' : `By ${who(read.author)}`} · {read.words.toLocaleString()} words
          </span>
        </p>
        <Stale on={stale} />
      </header>
      {rest.length > 0 && (
        <article
          aria-label="The piece"
          className="nib-group-in flex flex-col gap-3 rounded-xl border border-line bg-paper px-5 py-4 font-[family-name:var(--nib-serif)] text-[16.5px] leading-[1.7] select-text"
          style={{ '--i': 1 } as CSSProperties}
        >
          {rest.map(({ index, ...block }) =>
            block.t === 'h' ? (
              <h3 key={index} className="text-[18px] font-semibold">
                {block.text}
              </h3>
            ) : (
              <p key={index} data-block={index} className="group/block">
                {block.text}
                {commentButton(index)}
              </p>
            ),
          )}
        </article>
      )}

      {writing === null ? (
        <div className="nib-group-in flex flex-wrap items-center gap-x-3 gap-y-2" style={{ '--i': 2 } as CSSProperties}>
          <Action disabled={!chosen} onClick={(event) => begin(chosen, event.currentTarget)}>
            Comment on the passage chosen
          </Action>
          {!chosen && <p className="text-[12.5px] text-muted">Choose a passage to comment on it.</p>}
        </div>
      ) : (
        <form onSubmit={(event) => void send(event)} className="nib-group-drawer flex flex-col gap-2.5 rounded-xl border border-line bg-paper px-4 py-3.5">
          <p id={quoteId} className="border-l-2 border-accent pl-3 font-[family-name:var(--nib-serif)] text-[14.5px] leading-[1.55] text-muted italic">
            “{writing}”
          </p>
          <label htmlFor={textId} className="text-[12.5px] font-medium text-muted">
            Your comment
          </label>
          {/* Gone to as it opens, from wherever it was begun, saying what it's on. */}
          <textarea
            id={textId}
            value={text}
            maxLength={MAX_COMMENT}
            rows={3}
            autoFocus
            aria-describedby={quoteId}
            onChange={(event) => setText(event.target.value)}
            className="rounded-lg border border-line bg-paper px-3 py-2 text-[16px] text-ink transition-[border-color,box-shadow] outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-accent)_18%,transparent)]"
          />
          <div className="flex gap-2">
            <Action submit disabled={busy || !text.trim()}>
              {busy ? 'Sending…' : 'Send'}
            </Action>
            <Action quiet onClick={putAway}>
              Cancel
            </Action>
          </div>
        </form>
      )}
      {error?.at === 'comment' && <Wrong>{error.said}</Wrong>}

      {read.comments.length > 0 && (
        <Card title="Comments" order={3}>
          <ul aria-label="Comments" className="[&>li+li]:border-t [&>li+li]:border-line">
            {read.comments.map((one, at) => (
              <Comment
                key={one.id}
                comment={one}
                at={at}
                who={who(one.author)}
                initial={initial(one.author, 'size-8 text-[13px]')}
                onDelete={
                  one.mine || owner
                    ? () =>
                        uncomment(api, membership, piece, one.id).then(
                          () => {
                            setError(null)
                            return load('comments')
                          },
                          (failed: unknown) => setError({ said: said(failed), at: 'comments' }),
                        )
                    : undefined
                }
                onReport={one.mine ? undefined : () => setReporting({ what: 'comment', author: one.author, says: `“${one.quote}”\n${one.text}` })}
              />
            ))}
          </ul>
        </Card>
      )}
      {error?.at === 'comments' && <Wrong>{error.said}</Wrong>}

      {reporting ? (
        <Report
          what={reporting.what}
          name={who(reporting.author)}
          says={reporting.says}
          group={membership.group}
          member={reporting.author}
          blocked={membership.blocked?.includes(reporting.author) === true}
          // Their comments go from here at once; the report stays, to be sent.
          onBlock={() => blockMember(membership.group, reporting.author, true).then(() => load('comments'))}
          onClose={() => {
            setReporting(null)
            // The piece's own writer blocked: it isn't shown in the group for this writer any more, nor here.
            if (mine().blocked?.includes(read.author)) onBack()
          }}
        />
      ) : stopping ? (
        <div className="nib-group-drawer rounded-xl border border-line bg-paper px-4 py-3.5">
          <Confirm
            busy={busy}
            question={
              read.mine
                ? STOP_SHARING_PIECE
                : 'Remove this piece from the group for everyone? Its comments go with it.'
            }
            more={read.mine && freeOne && !plus ? FREE_SHARE_STOPPED : undefined}
            yes={read.mine ? 'Stop' : 'Remove'}
            onYes={() => void unshare()}
            onNo={() => setStopping(false)}
          />
        </div>
      ) : (
        <Card order={4}>
          {read.mine ? (
            <Row onClick={() => setStopping(true)}>Stop sharing</Row>
          ) : (
            <Row onClick={() => setReporting({ what: 'piece', author: read.author, says: read.blocks.map((block) => block.text).join('\n\n') })}>Report this piece</Row>
          )}
          {!read.mine && owner && <Row onClick={() => setStopping(true)}>Remove from the group</Row>}
        </Card>
      )}
      {error?.at === 'piece' && <Wrong>{error.said}</Wrong>}
    </div>
  )

  async function unshare() {
    setBusy(true)
    try {
      await api.unshare(membership, piece)
      if (freeOne) await endFreeShare(membership, freeOne)
      onBack()
    } catch (failed) {
      setError({ said: said(failed), at: 'piece' })
      setBusy(false)
    }
  }
}

/** `onDelete`: one's own taken back, or anyone's removed by the group's owner, once asked, as Leave and Delete the group are. */
function Comment({ comment, at, who, initial, onDelete, onReport }: { comment: CommentRead; at: number; who: string; initial: ReactNode; onDelete?: () => Promise<unknown>; onReport?: () => void }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <li className="nib-group-row flex gap-3 px-4 py-3" style={{ '--j': at } as CSSProperties}>
      {initial}
      <div className="min-w-0 flex-1 text-[14px] leading-[1.5]">
        <p className="font-medium">{who}</p>
        <p className="mt-1 border-l-2 border-line pl-2.5 font-[family-name:var(--nib-serif)] text-[13.5px] text-muted italic">“{comment.quote}”</p>
        <p className="mt-1.5 break-words">{comment.text}</p>
        {asking && onDelete ? (
          <div className="mt-2">
            <Confirm
              busy={busy}
              question={comment.mine ? 'Delete your comment for everyone in the group?' : `Remove ${who}’s comment for everyone in the group?`}
              yes={comment.mine ? 'Delete' : 'Remove'}
              onYes={() => {
                setBusy(true)
                void onDelete().finally(() => {
                  setBusy(false)
                  setAsking(false)
                })
              }}
              onNo={() => setAsking(false)}
            />
          </div>
        ) : (onDelete || onReport) && (
          <div className="mt-1 flex gap-3">
            {onDelete && (
              <button onClick={() => setAsking(true)} className="nib-tap min-h-8 cursor-pointer text-[12.5px] text-muted hover:text-ink">
                {comment.mine ? 'Delete' : 'Remove'}
              </button>
            )}
            {onReport && (
              <button onClick={onReport} className="nib-tap min-h-8 cursor-pointer text-[12.5px] text-muted hover:text-ink">
                Report
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

/**
 * A piece or a comment reported to Nib (groups/report): written in the writer's own mail app, or copied for one, with
 * what it says only if they choose; the server can't read it to send it.
 */
function Report({ what, name, says, group, member, blocked: was, onBlock, onClose }: { what: 'piece' | 'comment'; name: string; says: string; group: string; member: string; blocked: boolean; onBlock: () => Promise<unknown>; onClose: () => void }) {
  const [sending, setSending] = useState(true)
  const [copied, setCopied] = useState(false)
  // Write the report pressed: on a device with no mail app nothing opens, and Copy it is the way.
  const [mailed, setMailed] = useState(false)
  const [blocked, setBlocked] = useState(was)
  // Block them too pressed: asked first, as People's Block is (the owner's choice, 12 December).
  const [asking, setAsking] = useState(false)
  const [blocking, setBlocking] = useState(false)
  const shown = useRef<HTMLDivElement>(null)
  // Asked from a comment far up a long piece: brought into view.
  useEffect(() => {
    shown.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  // The question answered, its buttons are gone: the focus goes back to the one that asked, or, blocked and so not to
  // be pressed again, to the first of the report's.
  const actions = useRef<HTMLDivElement>(null)
  const answered = useRef(false)
  useEffect(() => {
    if (asking) answered.current = true
    else if (answered.current) (actions.current?.querySelector<HTMLButtonElement>('[data-asks-in] button:enabled') ?? actions.current?.querySelector('button'))?.focus({ preventScroll: true })
  }, [asking])
  const { href, text } = report({ what, name, group, member, says: sending ? says : undefined })
  return (
    <div ref={shown} className="nib-group-drawer flex flex-col gap-3 rounded-xl border border-line bg-paper px-4 py-3.5 text-[13.5px] leading-[1.5]">
      <p>
        Report this {what} to Nib? Nib’s server can’t read what’s shared in a group, so Nib sees only what you send. It goes from your mail app to {REPORT_TO}.
      </p>
      <div className="flex items-center justify-between gap-3">
        <span>Send what it says</span>
        <Switch on={sending} label="Send what it says" onClick={() => setSending(!sending)} />
      </div>
      {asking ? (
        // Blocked here as from People: on this device only, and they aren't told. The report stays, to be sent.
        <Confirm
          busy={blocking}
          question={blockQuestion(name)}
          yes="Block"
          onYes={() => {
            setBlocking(true)
            void onBlock()
              .then(
                () => setBlocked(true),
                // Not blocked: Block them too is there to be pressed again.
                (error: unknown) => console.warn('Nib: could not block a member', error),
              )
              .finally(() => {
                setBlocking(false)
                setAsking(false)
              })
          }}
          onNo={() => setAsking(false)}
        />
      ) : (
        <div ref={actions} className="flex flex-wrap gap-2">
          <Action
            onClick={() => {
              openMail(href)
              setMailed(true)
            }}
          >
            Write the report
          </Action>
          <Action quiet onClick={() => void copyText(text).then(() => setCopied(true))}>
            {copied ? 'Copied' : 'Copy it'}
          </Action>
          <span data-asks-in className="contents">
            <Action quiet disabled={blocked} onClick={() => setAsking(true)}>
              {blocked ? 'Blocked' : 'Block them too'}
            </Action>
          </span>
          <Action quiet onClick={onClose}>
            Cancel
          </Action>
        </div>
      )}
      {mailed && <p className="text-[12.5px] text-muted">No mail app opened? Press Copy it, and send it to {REPORT_TO} from any email.</p>}
    </div>
  )
}

/**
 * The open note or page shared with one of the writer's groups, picked: with Nib Plus, as the server checks; shared
 * again in place if it is already. A locked one isn't shared.
 *
 * Without Plus (no `jws`), one piece, once (the owner's, 19 December; groups/store `FreeShare`): the first is shared
 * with no receipt, and said to be the one; that document is shared again in place, in that group; anything else asks
 * for Plus (`onPlus`), as does the one itself once the server says it's used (taken down by the group's owner).
 * Where this device isn't sure which piece the server has, the server is asked, and says. `known` false, the App
 * Store hasn't said yet whether there's Plus: nothing is shared until it has, or a subscriber's free share went in
 * the moment before their receipt came.
 */
export function ShareToGroup({
  api = (defaultApi ??= groupsApi()),
  item,
  jws,
  known = true,
  onPlus,
  onDone,
  onClose,
}: {
  api?: GroupsApi
  item: Pick<Item, 'id' | 'kind' | 'body'> & Partial<Item>
  jws: string | undefined
  known?: boolean
  onPlus: () => void
  onDone: (notice: string) => void
  onClose: () => void
}) {
  const all = useGroups()
  const groups = liveGroups(all)
  const free = freeShareOf(useFreeShare(), all, item.id)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => void loadGroups(), [])
  useEffect(() => void loadFreeShare(), [])
  /** Shared in `group` without Plus, as things stand. */
  const freeIn = (standing: typeof free, group: string) => standing.here === true || standing.here === group

  async function share(group: Kept) {
    if (!jws && !known) return
    setBusy(group.group)
    setError(null)
    // As kept, not as last drawn: a tap before the Keychain answered would have found none.
    await Promise.all([loadGroups(), loadFreeShare()])
    const membership = readGroups()[group.group] ?? group
    let mark = jws ? null : readFreeShare()
    let begun = false
    if (!jws) {
      if (!freeIn(freeShareOf(mark, readGroups(), item.id), membership.group)) {
        setBusy(null)
        return onPlus()
      }
      if (mark && mark.group !== membership.group) {
        // A first one begun in another group, and never heard back from: that group says whether it's there, before
        // another is shared in its place. A group that refuses this writer has nothing of theirs.
        let there = false
        try {
          there = await isShared(api, readGroups()[mark.group], mark.document!)
        } catch (failed) {
          if (!(failed instanceof GroupHttpError)) {
            setBusy(null)
            return setError(said(failed))
          }
        }
        if (there) {
          await keepFreeShare({ group: mark.group, member: mark.member, document: mark.document })
          setBusy(null)
          return onPlus()
        }
        mark = null
      }
      // The first, kept as begun before it's sent: sent, and its answer lost, it's still the one.
      if (!mark) {
        begun = true
        await keepFreeShare((mark = { group: membership.group, member: membership.member, document: item.id, unsure: true }))
      }
    }
    try {
      await sharePiece(api, membership, item, jws)
      const first = mark?.unsure === true
      if (first) await keepFreeShare({ group: membership.group, member: membership.member, document: item.id })
      window.dispatchEvent(new Event(PIECES_CHANGED))
      onDone(`Shared with “${group.title}”. Their comments come back as notes to self.${first ? ' That was your free share.' : ''}`)
    } catch (failed) {
      setBusy(null)
      if (mark && failed instanceof GroupHttpError && failed.status === 403 && failed.code === FREE_SHARE_USED) {
        // Used, the server says. The one this device knew: it's been taken down, by the group's owner. One begun
        // before, for another document: that one arrived, and is the one. Otherwise it's one this device never knew.
        const { group: g, member } = mark
        await keepFreeShare(!mark.unsure ? { group: g, member, document: mark.document, over: true } : mark.document !== null && mark.document !== item.id ? { group: g, member, document: mark.document } : { group: g, member, document: null, unsure: true })
        return onPlus()
      }
      // Refused outright (too long, or by the server for anything else): nothing was shared, so nothing was begun.
      if (begun && (failed instanceof RangeError || (failed instanceof GroupHttpError && failed.status >= 400 && failed.status < 500))) await keepFreeShare(null)
      setError(failed instanceof RangeError ? failed.message : said(failed))
    }
  }

  return (
    <Sheet label="Share with a writing group" onClose={onClose} className="nib-pop h-fit w-[min(420px,92vw)] rounded-2xl border border-line bg-paper p-5">
      <h2 className="text-[19px] font-bold tracking-[-0.01em]">Share with a writing group</h2>
      {isLocked(item as Item) ? (
        <p className="mt-2 text-[13px] text-muted">A locked note isn’t shared. Unlock it first.</p>
      ) : groups.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted">You’re in no writing groups yet. Make one, or join one, in Commands: Writing groups…</p>
      ) : (
        <>
          <p className="mt-1 text-[13px] leading-[1.5] text-muted">
            {!jws && known && free.first && 'Your one free share. '}Its text goes, as it is now; not its pictures, or your notes to self. Share it again to update it.
          </p>
          <ul className="mt-3 overflow-hidden rounded-xl border border-line [&>li+li]:border-t [&>li+li]:border-line">
            {groups.map((group, at) => (
              <li key={group.group} className="nib-group-row" style={{ '--j': at } as CSSProperties}>
                <button
                  disabled={busy !== null || (!jws && !known)}
                  onClick={() => void share(group)}
                  className="nib-tap flex min-h-13 w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left hover:bg-item-hover disabled:cursor-default disabled:opacity-50"
                >
                  <Initial name={group.title} order={at} className="size-8 rounded-[9px] text-[14px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">
                      {group.title}
                      {!jws && known && !freeIn(free, group.group) && <PlusTag />}
                    </span>
                    {busy === group.group && <span className="block text-[12px] text-muted">Sharing…</span>}
                  </span>
                  <Chevron />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className="mt-2 text-[12px] text-muted">{error}</p>}
      <div className="mt-3 flex justify-end">
        <Action quiet onClick={onClose}>
          Close
        </Action>
      </div>
    </Sheet>
  )
}

/** Sprint lengths offered, in minutes. */
const SPRINTS = [15, 25, 45]
/** How often a sprint's tile is drawn again while it runs. */
const SPRINT_TICK_MS = 15_000

/**
 * Writing together: what the group wrote this week, all of it together; its sprint, started with Nib Plus and joined
 * by anyone, each member's words in it by name and never what they wrote; and Inkwell's prompt of the day, once
 * the owner switches it on.
 */
function Together({
  api,
  membership,
  names,
  week,
  sprint,
  prompt,
  jws,
  onPlus,
  onJoinSprint,
  onLook,
}: {
  api: GroupsApi
  membership: Kept
  names: Map<string, string>
  /** What the group wrote this week, and its sprint, as the page has them now (groups/page). */
  week: number
  sprint: SprintNow
  prompt: boolean
  jws: string | undefined
  /** The Plus screen, saying why. */
  onPlus: (why: string) => void
  onJoinSprint: (group: string, sprint: GroupSprint) => void
  /** The page asked again, at once: its answer, or none. */
  onLook: () => Promise<PageNow | null>
}) {
  const [error, setError] = useState<string | null>(null)
  // One start at a time: pressed again before the answer, each press started one, and all but the first were refused (build 64, 12 December).
  const [starting, setStarting] = useState(false)
  // Drawn again as its sprint runs, whatever is or isn't heard back: its minutes left count down, and one that has
  // ended isn't shown running, or to be joined, for as long as the page can't be asked.
  const [, tick] = useState(0)
  const ends = sprint.sprint?.endsAt ?? 0
  useEffect(() => {
    if (ends <= Date.now()) return
    const timer = window.setInterval(() => tick((n) => n + 1), SPRINT_TICK_MS)
    return () => window.clearInterval(timer)
  }, [ends])

  async function start(minutes: number) {
    if (!jws) return onPlus(GROUPS_SPRINT_PLUS)
    if (starting) return
    setStarting(true)
    setError(null)
    try {
      const started = await startGroupSprint(api, membership, minutes, jws)
      onJoinSprint(membership.group, started)
      await onLook()
    } catch (failed) {
      // No answer, it may have started all the same: the page, asked again, says, and a sprint this writer started is theirs to be in.
      const running = failed instanceof GroupUnanswered || failed instanceof TypeError ? (await onLook())?.sprint.sprint : null
      if (running && running.by === membership.member && running.endsAt > Date.now()) onJoinSprint(membership.group, running)
      else setError(said(failed))
    }
    setStarting(false)
  }

  const now = Date.now()
  const words = (n: number) => (n === 1 ? 'word' : 'words')
  const running = sprint.sprint && sprint.sprint.endsAt > now ? sprint.sprint : null
  const joined = running && joinedSprint()?.sprint === running.id
  const who = (member: string) => (member === membership.member ? 'You' : (names.get(member) ?? 'Someone who left'))
  const counts = sprint.counts
  const total = counts.reduce((sum, one) => sum + one.words, 0)
  const most = Math.max(1, ...counts.map((one) => one.words))
  const weekShown = useCounted(week)
  const totalShown = useCounted(running ? total : null, 150)
  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-2 gap-2.5">
        <Tile label="This week" order={1}>
          <Big>{weekShown.toLocaleString()}</Big>
          <span className="text-[12.5px] text-muted">{words(week)} between you</span>
        </Tile>
        {running ? (
          <Tile label={`Sprint · ${Math.max(1, Math.ceil((running.endsAt - now) / 60_000))} min left`} order={2} live>
            <Big>{totalShown.toLocaleString()}</Big>
            <span className="text-[12.5px] leading-[1.4] text-muted">{words(total)} so far, started by {who(running.by).replace(/^You$/, 'you')}</span>
            <Bar part={(now - running.startedAt) / (running.endsAt - running.startedAt)} className="mt-auto" />
          </Tile>
        ) : (
          <Tile label="Sprint" order={2}>
            <span className="text-[12.5px] leading-[1.45] text-muted">
              {sprint.sprint && counts.length > 0 ? `None running. Last time, ${total.toLocaleString()} ${words(total)} between you.` : 'None running.'}
            </span>
          </Tile>
        )}
        {prompt && (
          <Tile label="Inkwell’s prompt for today" order={3} wide>
            <div className="flex items-start gap-2.5">
              <NibMark aria-hidden className="nib-group-nib mt-0.5 h-[30px] w-[19px] shrink-0 text-ink" />
              <p className="nib-group-ink font-[family-name:var(--nib-serif)] text-[16px] leading-[1.45]">{dayPrompt(now)}</p>
            </div>
          </Tile>
        )}
      </div>

      {running ? (
        <div className="nib-group-in" style={{ '--i': 4 } as CSSProperties}>
          <Group title="In the sprint">
            <ul aria-label="Words in the sprint" className="flex flex-col gap-2.5 px-4 py-3.5">
              {counts.length === 0 && <li className="text-[13px] text-muted">No words yet.</li>}
              {counts.map((one) => (
                <li key={one.member} className="flex items-center gap-2.5 text-[13.5px]">
                  <span className="max-w-[45%] min-w-0 shrink-0 truncate">{who(one.member)}</span>
                  <Bar part={one.words / most} className="min-w-10 flex-1" />
                  <span className="w-[88px] text-right text-muted tabular-nums">{one.words.toLocaleString()} words</span>
                </li>
              ))}
            </ul>
            {joined ? (
              <p className="px-4 py-3 text-[12.5px] leading-[1.45] text-muted">You’re in it: your words are counted as you write, in any note or page.</p>
            ) : (
              <ActionRow label="Join the sprint" onClick={() => onJoinSprint(membership.group, running)} />
            )}
          </Group>
        </div>
      ) : (
        <div className="nib-group-in" style={{ '--i': 4 } as CSSProperties}>
          <Group title="Start a sprint" foot="Everyone writes in their own Nib, and sees each other’s counts, never the words.">
            <div className="flex">
              {SPRINTS.map((minutes, at) => (
                <button
                  key={minutes}
                  disabled={starting}
                  onClick={() => void start(minutes)}
                  className={`nib-tap min-h-12 flex-1 cursor-pointer text-[14px] font-medium text-accent hover:bg-item-hover disabled:cursor-default disabled:opacity-50 ${at > 0 ? 'border-l border-line' : ''}`}
                >
                  {`${minutes} min`}
                  {!jws && <span className="ml-1.5 text-[10.5px] font-normal text-muted">Plus</span>}
                </button>
              ))}
            </div>
          </Group>
        </div>
      )}

      {error && <p className="mt-2 text-[12px] text-muted">{error}</p>}
    </div>
  )
}

/** One of the group page's tiles: what it shows, under its name. */
function Tile({ label, order, wide = false, live = false, children }: { label: string; order: number; wide?: boolean; live?: boolean; children: ReactNode }) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      style={{ '--i': order } as CSSProperties}
      className={`nib-group-in flex flex-col gap-1.5 rounded-xl border border-line bg-paper p-3.5 ${wide ? 'col-span-2' : 'min-h-[118px]'}`}
    >
      <h3 id={id} className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
        {/* Under way: a dot breathing, as a recording's does. */}
        {live && <span aria-hidden className="nib-group-live inline-block size-1.5 shrink-0 rounded-full bg-accent" />}
        {label}
      </h3>
      {children}
    </section>
  )
}

const Big = ({ children }: { children: ReactNode }) => (
  <span data-count className="text-[26px] leading-[1.1] font-bold tracking-[-0.02em] tabular-nums">
    {children}
  </span>
)

/**
 * A number shown counting up to `to`: from nothing the first time, from where it was after, as Customize's Motion lets
 * it (lib/motion), and at once with motion off. Nothing to count, nothing shown changes.
 */
function useCounted(to: number | null, delay = 0): number {
  const [shown, setShown] = useState(0)
  const showing = useRef(0)
  useEffect(() => {
    if (to === null) return
    const m = motion()
    const show = (count: number) => {
      showing.current = count
      setShown(count)
    }
    if (m === 0 || showing.current === to) return show(to)
    return countUp(showing.current, to, 900 * m, delay * m, show)
  }, [to, delay])
  return shown
}

/** How far: of a sprint's time, or of the most words in it. */
const Bar = ({ part, className = '' }: { part: number; className?: string }) => (
  <span aria-hidden className={`nib-group-bar block h-1.5 overflow-hidden rounded-full bg-item-hover ${className}`}>
    <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%` }} />
  </span>
)

/** Initials' colours, by a member's place in the group (its members in the order they joined): the same on every device, and no two alike in a group of five or fewer. */
const INITIAL_COLOURS = ['#4a7a8c', '#a0614b', '#6f6aa8', '#5b8a5b', '#a35b86']

/** A member's initial, in a circle of their colour. */
function Initial({ name, order, className }: { name: string; order: number; className: string }) {
  return (
    <span
      data-initial
      aria-hidden
      // Round, a writer's; a group's comes with corners of its own.
      className={`nib-group-initial inline-flex shrink-0 items-center justify-center font-semibold text-white ${/\brounded-/.test(className) ? '' : 'rounded-full'} ${className}`}
      style={{ background: INITIAL_COLOURS[order % INITIAL_COLOURS.length], '--i': order } as CSSProperties}
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? '?'}
    </span>
  )
}
