// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { groupsApi } from '../groups/api'
import { fakeGroupServer } from '../groups/fakeServer'
import { createGroup, groupToMake, joinGroup, makeInvite, previewInvite, removeMember } from '../groups/index'
import { commentOn, notesFrom, placeNote, readPiece, sharePiece, sharedPieces, unsharePiece } from '../groups/pieces'
import { dayPrompt, groupSprint, sendWeek, startGroupSprint } from '../groups/together'
import { mondayOf } from '../lib/writingStats'
import { forgetMembership, keepMembership, readFreeShare, readGroups, keepFreeShare, replaceGroups } from '../groups/store'
import { GROUPS_PLUS, GROUPS_SHARE_PLUS, GROUPS_SPRINT_PLUS, GroupsPanel, ShareToGroup } from './GroupsPanel'
import { MAX_GROUPS } from '../../worker/subscriber'

// Customize's Motion (lib/motion): off unless a test turns it on, so counts show at once.
const moving = vi.hoisted(() => ({ m: 0 }))
vi.mock('../lib/motion', () => ({ motion: () => moving.m }))

// The writer's mail app, opened on a report (groups/report).
const mailed = vi.hoisted(() => vi.fn())
// This device's token for Apple's notifications (NibRemindersPlugin `pushToken`), or Nib's notifications off.
const device = vi.hoisted(() => ({ denied: false, failing: false }))
vi.mock('../lib/reminders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/reminders')>()),
  reminderPlugin: {
    pushToken: async () => {
      if (device.denied) throw Object.assign(new Error('Notifications are off for Nib.'), { code: 'denied' })
      // Apple gave this device no token: a build without the right to them, or no network.
      if (device.failing) throw new Error('Couldn’t turn on notifications for this device.')
      return { token: 'a'.repeat(64), sandbox: false }
    },
  },
}))
vi.mock('../groups/report', async (importOriginal) => ({ ...(await importOriginal<typeof import('../groups/report')>()), openMail: mailed }))

/** Writing groups in the library (components/GroupsPanel), against the groups' server itself (groups/fakeServer). */

let api: ReturnType<typeof groupsApi>
let server: ReturnType<typeof fakeGroupServer>

beforeEach(async () => {
  moving.m = 0
  localStorage.clear()
  await replaceGroups({})
  await keepFreeShare(null)
  server = fakeGroupServer()
  api = groupsApi('https://sync.test', server.fetcher)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const shown = (props: Partial<Parameters<typeof GroupsPanel>[0]> = {}) => {
  const handlers = { onBack: vi.fn(), onPlus: vi.fn() }
  render(<GroupsPanel api={api} jws="plus" {...handlers} {...props} />)
  return handlers
}

const RULES = 'Be kind. Don’t share anything abusive, hateful, sexually explicit or illegal, or anyone else’s writing as your own. Anyone in a group can report a piece or a comment to Nib, and Nib can take down a group that breaks these rules.'

describe('writing groups in the library', () => {
  it('with none, say what a group is, and offer to make one or join one', () => {
    shown()
    expect(screen.getByRole('heading', { level: 2, name: 'Writing groups' })).toBeTruthy()
    expect(screen.getByText(/Share pieces with a few writers you know/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'New group' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join with a code' })).toBeTruthy()
  })

  // The check of 2026-12-11: at the largest text the list is taller than the screen, and Join opened as far down as the
  // list had been scrolled, its field off the top.
  it('opens each screen at its top, however far the one before was scrolled', async () => {
    shown()
    const panel = screen.getByRole('button', { name: 'Join with a code' }).closest<HTMLElement>('.overflow-y-auto')!
    panel.scrollTop = 300
    await userEvent.click(screen.getByRole('button', { name: 'Join with a code' }))
    expect(screen.getByRole('heading', { name: 'Join with a code' })).toBeTruthy()
    expect(panel.scrollTop).toBe(0)
  })

  it('makes one with Nib Plus: its name and yours, then its page, with an invite to give', async () => {
    shown()
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Thursday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    // The rules, agreed to by making it (the audit of 2026-11-29: App Review asks for terms accepted before anyone posts).
    expect(screen.getByText(RULES)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByRole('heading', { name: 'Thursday writers' })).toBeTruthy()
    const members = screen.getByRole('list', { name: 'People' })
    expect(within(members).getByText('Ada')).toBeTruthy()
    expect(members.textContent).toContain('you')
    expect(members.textContent).toContain('owner')

    await userEvent.click(screen.getByRole('button', { name: 'Invite someone' }))
    const code = await screen.findByLabelText('Invite code')
    expect(code.textContent).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
    expect(screen.getByText(/Anyone with this code can join for 7 days/)).toBeTruthy()
  })

  // The audit of 2026-11-29 (Low 2): made, and its answer lost on the way back, a group was left with no one able to
  // open it, and trying again made another.
  it('makes the same group when tried again after its answer was lost, not a second one', async () => {
    const server = fakeGroupServer()
    let lose = true
    api = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      if (lose && init?.method === 'POST') {
        lose = false
        throw new TypeError('The network connection was lost.')
      }
      return answer
    }) as typeof fetch)
    shown()
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Thursday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByText('Couldn’t reach Nib’s server. Check the connection, and try again.')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByRole('heading', { name: 'Thursday writers' })).toBeTruthy()
    expect([...server.groups.values()].filter((group) => group.exists()).length).toBe(1)
  })

  // The audit of 2026-11-29: what went wrong making it is heard from its fields, and said as it comes.
  it('ties what went wrong making one to its fields', async () => {
    shown({ jws: 'lapsed' })
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Thursday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    const said = (await screen.findByRole('alert')).textContent!
    expect(screen.getByRole('textbox', { name: 'The group’s name', description: said })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Your name in it', description: `What the others in the group see you as. ${said}` })).toBeTruthy()
  })

  it('lists the groups this writer is in, each by its name and its initial, and the name they go by in it', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    const row = await screen.findByRole('button', { name: /^Thursday writers/ })
    expect(row.textContent).toContain('as Ada')
    expect(row.querySelector('[data-initial]')!.textContent).toBe('T')
    // A group's initial is square-cornered, a writer's round: told apart at a glance.
    expect(row.querySelector('[data-initial]')!.className).not.toMatch(/\brounded-full\b/)
  })

  // Under 16px, an iPhone zooms the whole page in on a field as it's tapped, and the panel runs off the side (seen 2026-11-27).
  it('types at 16px or more in every field, so an iPhone doesn’t zoom in', async () => {
    const big = (field: HTMLElement) => expect(field.className, field.outerHTML.slice(0, 80)).toMatch(/\btext-\[(1[6-9]|[2-9]\d)px\]/)
    shown()
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    big(screen.getByLabelText('The group’s name'))
    big(screen.getByLabelText('Your name in it'))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Join with a code' }))
    big(screen.getByLabelText('Invite code'))
  })

  it('without a subscription, asks for Nib Plus to make one', async () => {
    const { onPlus } = shown({ jws: undefined })
    await userEvent.click(screen.getByRole('button', { name: /^New group/ }))
    expect(onPlus).toHaveBeenCalledWith(GROUPS_PLUS)
  })

  it('joins by an invite’s link: says the group’s name, asks yours, then shows who’s in it', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code, jws: undefined })
    expect(await screen.findByRole('heading', { level: 2, name: 'Join “Thursday writers”' })).toBeTruthy()
    expect(screen.getByText('You’ve been invited to a writing group.')).toBeTruthy()
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ben')
    expect(screen.getByText(RULES)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Agree and join' }))
    const members = await screen.findByRole('list', { name: 'People' })
    expect(within(members).getByText('Ada')).toBeTruthy()
    expect(within(members).getByText('Ben')).toBeTruthy()
  })

  it('says a code that isn’t an invite, or has ended, is that', async () => {
    shown()
    await userEvent.click(screen.getByRole('button', { name: 'Join with a code' }))
    await userEvent.type(screen.getByLabelText('Invite code'), 'ZZZZ-ZZZZ-ZZZZ')
    await userEvent.click(screen.getByRole('button', { name: 'Look it up' }))
    expect(await screen.findByText('That code isn’t an invite, or the invite has ended.')).toBeTruthy()
    // The audit of 2026-11-29: said to be wrong from the field, with why, and the hint, along with it.
    const field = screen.getByRole('textbox', { name: 'Invite code' })
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'Invite code', description: 'Twelve letters and digits, from whoever invited you. That code isn’t an invite, or the invite has ended.' })).toBe(field)
    // The close of 2026-11-30: and unmarked as it's changed, not at the next Look it up.
    await userEvent.type(field, '{Backspace}')
    expect(field.getAttribute('aria-invalid')).toBeNull()
  })

  it('leaves a group only once that’s said again, and it’s gone from the list', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code })
    await screen.findByText('Join “Thursday writers”')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ben')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and join' }))
    await screen.findByRole('list', { name: 'People' })
    await userEvent.click(screen.getByRole('button', { name: 'Leave the group' }))
    expect(screen.getByText(/Leave “Thursday writers”\?/)).toBeTruthy()
    // Not its owner: nothing of theirs it counts against.
    expect(screen.queryByText(/If you made it/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(await screen.findByRole('button', { name: 'New group' })).toBeTruthy()
    expect(screen.queryByText('Thursday writers')).toBeNull()
  })

  it('tells its owner, leaving, that a group they made still counts toward their five until it’s deleted', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Leave the group' }))
    expect(MAX_GROUPS).toBe(5)
    expect(screen.getByText('Leave “Thursday writers”? You can come back only with a new invite. If you made it, it still counts toward your five groups until it’s deleted.')).toBeTruthy()
  })

  it('a group this writer was removed from says so, and is let go of', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code })
    await screen.findByText('Join “Thursday writers”')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ben')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and join' }))
    const members = await screen.findByRole('list', { name: 'People' })
    const ben = within(members).getByText('Ben').closest('li')!.getAttribute('data-member')!
    await removeMember(api, ada, ben)
    cleanup()
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    expect(await screen.findByText('This group has ended, or you’re no longer in it.')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Let it go' }))
    await waitFor(() => expect(screen.queryByText('Thursday writers')).toBeNull())
  })

  // The audit of 2026-11-29 (Low 5): every refusal of a signed request was read as this writer being out of the group,
  // and "Let it go" deleted its keys; a clock five minutes off was enough.
  it('says a clock that’s off is that, and keeps the group', async () => {
    const server = fakeGroupServer()
    const ada = await createGroup(groupsApi('https://sync.test', server.fetcher), { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    // This device's clock six minutes behind.
    api = groupsApi('https://sync.test', ((url: string, init?: RequestInit) =>
      server.fetcher(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'X-Nib-Time': String(Date.now() - 6 * 60_000) } })) as typeof fetch)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    expect(await screen.findByText('This device’s clock is too far off. Check its date and time.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Let it go' })).toBeNull()
    expect(screen.queryByText('This group has ended, or you’re no longer in it.')).toBeNull()
  })
})

const page = (...paragraphs: string[]) => ({
  id: 'doc-1',
  kind: 'page' as const,
  body: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'The crossing' }] }, ...paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))] },
})

/** Ada made the group and shared a piece; Ben joined, and is the one using Nib here. */
async function benReading() {
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  await keepMembership(ben)
  await sharePiece(api, ada, page('The ferry left at dawn.', 'Nobody waved from the pier.'), 'plus')
  return { ada, ben }
}

/** The passage `text` chosen in the piece shown, as a reader's finger or mouse would. */
function choose(text: string) {
  const node = [...document.querySelectorAll('h2, [aria-label="The piece"] > *')].map((p) => p.firstChild!).find((one) => one.textContent!.includes(text))!
  const at = node.textContent!.indexOf(text)
  const range = document.createRange()
  range.setStart(node, at)
  range.setEnd(node, at + text.length)
  window.getSelection()!.removeAllRanges()
  window.getSelection()!.addRange(range)
  document.dispatchEvent(new Event('selectionchange'))
}

describe('pieces in a group', () => {
  it('are listed by title and who shared them, read whole, and commented on at a passage chosen', async () => {
    const { ada } = await benReading()
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    const piece = await screen.findByLabelText('The piece')
    expect(piece.textContent).toContain('Nobody waved from the pier.')
    // Its title over it, once, not again as its first line.
    expect(screen.getByRole('heading', { level: 2, name: 'The crossing' })).toBeTruthy()
    expect(piece.textContent).not.toContain('The crossing')
    expect(screen.getByText(/By Ada/)).toBeTruthy()

    choose('Nobody waved')
    await userEvent.click(screen.getByRole('button', { name: 'Comment on the passage chosen' }))
    expect(screen.getByText('“Nobody waved”')).toBeTruthy()
    // 16px, or an iPhone zooms in on it.
    expect(screen.getByLabelText('Your comment').className).toMatch(/\btext-\[(1[6-9]|[2-9]\d)px\]/)
    await userEvent.type(screen.getByLabelText('Your comment'), 'Say why not?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    const comments = await screen.findByRole('list', { name: 'Comments' })
    await waitFor(() => expect(comments.textContent).toContain('Say why not?'))
    // Sent: nothing's chosen any more, until another passage is.
    expect(screen.getByRole('button', { name: 'Comment on the passage chosen' }).hasAttribute('disabled')).toBe(true)
    // Ben's own, on his device, with his initial.
    expect(comments.textContent).toContain('You')
    expect(within(comments).getAllByRole('listitem')[0].querySelector('[data-initial]')!.textContent).toBe('B')
    const [listed] = await sharedPieces(api, ada)
    expect((await readPiece(api, ada, listed.id)).comments.map((one) => [one.quote, one.text])).toEqual([['Nobody waved', 'Say why not?']])
  })

  it('are a card of their own: each with its comments counted, and where those comments go', async () => {
    const { ada } = await benReading()
    const [listed] = await sharedPieces(api, ada)
    const { commentOn } = await import('../groups/pieces')
    await commentOn(api, ada, listed.id, { quote: 'Nobody waved', text: 'hm' })
    await commentOn(api, ada, listed.id, { quote: 'The ferry', text: 'yes' })
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const row = await screen.findByRole('button', { name: /^The crossing/ })
    await waitFor(() => expect(row.textContent).toContain('By Ada'))
    expect(row.querySelector('[aria-label="2 comments"]')).not.toBeNull()
    expect(screen.getByText('Comments on your pieces come back to you as notes to self, at their passages.')).toBeTruthy()
  })

  it('without a passage chosen, says to choose one', async () => {
    await benReading()
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    expect(screen.getByRole('button', { name: 'Comment on the passage chosen' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('Choose a passage to comment on it.')).toBeTruthy()
  })

  it('one’s own stops being shared, once that’s said again', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    await sharePiece(api, ada, page('The ferry left at dawn.'), 'plus')
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await waitFor(async () => expect(await sharedPieces(api, ada)).toEqual([]))
    expect(await screen.findByText(/^Nothing shared yet\./)).toBeTruthy()
  })
})

describe('keeping a group safe', () => {
  it('blocks someone, once that’s said again: their pieces go from this writer’s view until they’re unblocked', async () => {
    await benReading()
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    expect(await screen.findByRole('button', { name: /^The crossing/ })).toBeTruthy()
    const people = screen.getByRole('list', { name: 'People' })
    const ada = within(people).getByText('Ada').closest('li')!
    // From the ••• beside them; Ben isn't the owner, so there's no Remove.
    await userEvent.click(within(ada).getByRole('button', { name: 'More for Ada' }))
    const menu = screen.getByRole('menu', { name: 'Ada' })
    expect(within(menu).getAllByRole('menuitem').map((one) => one.textContent)).toEqual(['Block'])
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Block' }))
    // Asked there, in the card, not at the foot of the page.
    const asked = within(people.closest('section')!).getByText(/^Block Ada\? Their pieces and comments won’t show for you in this group/)
    await userEvent.click(within(asked.parentElement!).getByRole('button', { name: 'Block' }))
    expect(await screen.findByText(/^Nothing shared yet\./)).toBeTruthy()
    expect(ada.textContent).toContain('blocked')
    await userEvent.click(within(ada).getByRole('button', { name: 'More for Ada' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unblock' }))
    expect(await screen.findByRole('button', { name: /^The crossing/ })).toBeTruthy()
  })

  it('the owner removes a writer from the ••• beside them, once that’s said again, and the invite ends with it', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const invite = await makeInvite(api, ada)
    await joinGroup(api, (await previewInvite(api, invite.code))!, 'Ben')
    await keepMembership({ ...ada, invite })
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const people = await screen.findByRole('list', { name: 'People' })
    await waitFor(() => expect(people.textContent).toContain('Ben'))
    // Not beside oneself.
    expect(within(people).queryByRole('button', { name: 'More for Ada' })).toBeNull()
    await userEvent.click(within(people).getByRole('button', { name: 'More for Ben' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from the group' }))
    // Its code is theirs too: they'd come back by it (worker/group `leave`).
    const asked = screen.getByText('Remove Ben from the group? The invite ends too, so they can’t come back by it.')
    await userEvent.click(within(asked.parentElement!).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(people.textContent).not.toContain('Ben'))
    expect(await screen.findByRole('button', { name: 'Invite someone' })).toBeTruthy()
  })

  it('reports a piece or a comment to Nib from the writer’s mail app, with what it says only if they choose', async () => {
    const { ada } = await benReading()
    const [piece] = await sharedPieces(api, ada)
    const { commentOn } = await import('../groups/pieces')
    await commentOn(api, ada, piece.id, { quote: 'Nobody waved', text: 'note to myself' })
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    // Ben isn't the group's owner: nothing of Ada's to remove.
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Report this piece' }))
    const mail = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Write the report' }))
      return decodeURIComponent(mailed.mock.lastCall![0] as string)
    }
    const whole = await mail()
    expect(whole).toMatch(/^mailto:support@nibprivacy\.com\?subject=Report in a writing group/)
    expect(whole).toContain('A piece shared in a writing group, by Ada.')
    expect(whole).toContain('Nobody waved from the pier.')
    await userEvent.click(screen.getByRole('switch', { name: 'Send what it says' }))
    expect(await mail()).not.toContain('Nobody waved from the pier.')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    const comments = screen.getByRole('list', { name: 'Comments' })
    await userEvent.click(within(comments).getByRole('button', { name: 'Report' }))
    const comment = await mail()
    expect(comment).toContain('A comment in a writing group, by Ada.')
    expect(comment).toContain('note to myself')
  })

  it('the owner removes anyone’s piece or comment', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ada)
    await sharePiece(api, ben, page('Something unkind.'), 'plus')
    const [piece] = await sharedPieces(api, ben)
    const { commentOn } = await import('../groups/pieces')
    await commentOn(api, ben, piece.id, { quote: 'Something', text: 'and more of it' })
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    const comments = await screen.findByRole('list', { name: 'Comments' })
    await userEvent.click(within(comments).getByRole('button', { name: 'Remove' }))
    // Asked first, as Leave and Delete the group are (the audit of 12 December).
    expect(within(comments).getByText('Remove Ben’s comment for everyone in the group?')).toBeTruthy()
    await userEvent.click(within(comments).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Comments' })).toBeNull())

    await userEvent.click(screen.getByRole('button', { name: 'Remove from the group' }))
    expect(screen.getByText(/^Remove this piece from the group for everyone\?/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText(/^Nothing shared yet\./)).toBeTruthy()
    expect(await sharedPieces(api, ben)).toEqual([])
  })
})

describe('notifications from a group', () => {
  it('are turned on for this device by a switch on its page, and off again', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const toggle = await screen.findByRole('switch', { name: 'Notifications' })
    expect(screen.getByText(/They don’t name the group or anyone in it/)).toBeTruthy()
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'))
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'))
  })

  it('say where to turn Nib’s notifications on, where they’re off', async () => {
    device.denied = true
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('switch', { name: 'Notifications' }))
    expect(await screen.findByText(/Notifications are off for Nib/)).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Notifications' }).getAttribute('aria-checked')).toBe('false')
    device.denied = false
  })

  it('say this device couldn’t have them, not that the server is out of reach, where Apple gave it no token', async () => {
    device.failing = true
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('switch', { name: 'Notifications' }))
    expect(await screen.findByText(/^Couldn’t turn on notifications for this device/)).toBeTruthy()
    expect(screen.queryByText(/Couldn’t reach Nib’s server/)).toBeNull()
    device.failing = false
  })
})

describe('sharing a document with a group', () => {
  it('offers the groups this writer is in, and shares it with the one picked, saying so', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    const onDone = vi.fn()
    render(<ShareToGroup api={api} item={page('The ferry left at dawn.')} jws="plus" onPlus={vi.fn()} onDone={onDone} onClose={vi.fn()} />)
    const told = vi.fn()
    window.addEventListener('nib-group-pieces-changed', told)
    const row = await screen.findByRole('button', { name: /^Thursday writers/ })
    expect(row.querySelector('[data-initial]')!.textContent).toBe('T')
    await userEvent.click(row)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Thursday writers”. Their comments come back as notes to self.'))
    // A group's page open under it shows the piece.
    expect(told).toHaveBeenCalled()
    window.removeEventListener('nib-group-pieces-changed', told)
    expect((await sharedPieces(api, ada)).map((one) => one.title)).toEqual(['The crossing'])
  })

})

// 1.21.0 (the owner's, 19 December; copy draft §50): a member without Nib Plus shares one piece, once.
describe('sharing a document with a group, without Nib Plus', () => {
  const FREE_LINE = 'Your one free share. Its text goes, as it is now; not its pictures, or your notes to self. Share it again to update it.'
  const LINE = 'Its text goes, as it is now; not its pictures, or your notes to self. Share it again to update it.'
  const other = (text: string) => ({ ...page(text), id: 'doc-2' })

  /** Ada made the group; Ben joined, has no Plus, and is the one using Nib here. */
  async function benIn(title = 'Thursday writers') {
    const ada = await createGroup(api, { title, name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ben)
    return { ada, ben }
  }
  function sheet(item: ReturnType<typeof page>, props: Partial<Parameters<typeof ShareToGroup>[0]> = {}) {
    const handlers = { onPlus: vi.fn(), onDone: vi.fn(), onClose: vi.fn() }
    const shown = render(<ShareToGroup api={api} item={item} jws={undefined} {...handlers} {...props} />)
    return { ...handlers, ...shown }
  }
  const row = (name = /^Thursday writers/) => screen.findByRole('button', { name })

  it('shares one piece, saying it’s the one: no Plus mark, no receipt sent, and the device remembers which', async () => {
    const { ben } = await benIn()
    const { onPlus, onDone } = sheet(page('The ferry left at dawn.'))
    expect((await row()).textContent).not.toContain('Plus')
    expect(screen.getByText(FREE_LINE)).toBeTruthy()
    server.seen.length = 0
    await userEvent.click(await row())
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Thursday writers”. Their comments come back as notes to self. That was your free share.'))
    expect(onPlus).not.toHaveBeenCalled()
    expect((await sharedPieces(api, ben)).map((one) => one.title)).toEqual(['The crossing'])
    expect(server.seen.length).toBe(1)
    expect(Object.keys(JSON.parse(server.seen[0]))).toEqual(['title', 'body'])
    expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1' })
  })

  it('brings that piece up to date when it’s open again, in the words every share has', async () => {
    const { ben } = await benIn()
    const first = sheet(page('The ferry left at dawn.'))
    await userEvent.click(await row())
    await waitFor(() => expect(first.onDone).toHaveBeenCalled())
    first.unmount()

    const { onPlus, onDone } = sheet(page('The ferry left at dusk.'))
    expect((await row()).textContent).not.toContain('Plus')
    expect(screen.getByText(LINE)).toBeTruthy()
    await userEvent.click(await row())
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Thursday writers”. Their comments come back as notes to self.'))
    expect(onPlus).not.toHaveBeenCalled()
    const [listed] = await sharedPieces(api, ben)
    expect((await readPiece(api, ben, listed.id)).blocks.map((block) => block.text).join(' ')).toContain('dusk')
  })

  it('asks for Nib Plus for anything else, marked so, and sends nothing', async () => {
    const { ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-1' })
    const { onPlus, onDone } = sheet(other('Another one.'))
    expect((await row()).textContent).toContain('Plus')
    expect(screen.getByText(LINE)).toBeTruthy()
    server.seen.length = 0
    await userEvent.click(await row())
    expect(onPlus).toHaveBeenCalledOnce()
    expect(onDone).not.toHaveBeenCalled()
    expect(server.seen).toEqual([])
    expect(GROUPS_SHARE_PLUS).toBe('You’ve shared your free piece. Sharing more with a writing group is part of Nib Plus.')
  })

  it('is one piece in one group: the same document asks for Plus in another', async () => {
    const { ben } = await benIn()
    await benIn('Sunday poets')
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-1' })
    const { onPlus } = sheet(page('The ferry left at dawn.'))
    expect((await row()).textContent).not.toContain('Plus')
    expect((await row(/^Sunday poets/)).textContent).toContain('Plus')
    await userEvent.click(await row(/^Sunday poets/))
    expect(onPlus).toHaveBeenCalledOnce()
  })

  it('learns from the server that it’s used, where this device didn’t know, and asks for Plus from then on', async () => {
    const { ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    const { onPlus, onDone } = sheet(other('Another one.'))
    expect(screen.getByText(FREE_LINE)).toBeTruthy()
    await userEvent.click(await row())
    await waitFor(() => expect(onPlus).toHaveBeenCalledOnce())
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
    // Which piece it was, this device doesn't know: the server goes on saying, for anything shared in this group.
    expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: null, unsure: true })
    await waitFor(() => expect(screen.getByText(LINE)).toBeTruthy())
    expect((await row()).hasAttribute('disabled')).toBe(false)
    await userEvent.click(await row())
    await waitFor(() => expect(onPlus).toHaveBeenCalledTimes(2))
    expect(onDone).not.toHaveBeenCalled()
  })

  // The review of 19 December: told by the server that it was used, this device took every piece for another, and the
  // free one itself asked for Plus where the server would have taken it (a second device, the memberships synced to it).
  it('still brings the free piece up to date from a device that never knew which it was, and knows from then on', async () => {
    const { ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: null, unsure: true })
    const { onPlus, onDone } = sheet(page('The ferry left at dusk.'))
    expect((await row()).textContent).not.toContain('Plus')
    await userEvent.click(await row())
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(onPlus).not.toHaveBeenCalled()
    expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1' })
    const [listed] = await sharedPieces(api, ben)
    expect((await readPiece(api, ben, listed.id)).blocks.map((block) => block.text).join(' ')).toContain('dusk')
    cleanup()
    const next = sheet(other('Another one.'))
    expect((await row()).textContent).toContain('Plus')
    await userEvent.click(await row())
    expect(next.onPlus).toHaveBeenCalledOnce()
  })

  it('is used up once the group’s owner has taken the piece down, as the server says when it’s shared again', async () => {
    const { ada, ben } = await benIn()
    const piece = await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-1' })
    await api.unshare(ada, piece)
    const { onPlus } = sheet(page('The ferry left at dusk.'))
    expect((await row()).textContent).not.toContain('Plus')
    await userEvent.click(await row())
    await waitFor(() => expect(onPlus).toHaveBeenCalledOnce())
    expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1', over: true })
    await waitFor(async () => expect((await row()).textContent).toContain('Plus'))
  })

  it('is used up by stopping it, which says so first; and not said to a member with Nib Plus', async () => {
    const { ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-1' })
    const withPlus = shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    expect(screen.queryByText('This was your free share. Sharing again takes Nib Plus.')).toBeNull()
    expect(withPlus.onPlus).not.toHaveBeenCalled()
    cleanup()

    shown({ jws: undefined })
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    expect(await screen.findByText('This was your free share. Sharing again takes Nib Plus.')).toBeTruthy()
    // Part of the question, which has the focus, so it's read with it.
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Stop sharing this piece? It goes from the group, and its comments with it. The notes they made in your document stay.This was your free share. Sharing again takes Nib Plus.'))
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await waitFor(async () => expect(await sharedPieces(api, ben)).toEqual([]))
    await waitFor(() => expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1', over: true }))
    cleanup()

    const { onPlus } = sheet(page('The ferry left at dawn.'))
    expect((await row()).textContent).toContain('Plus')
    await userEvent.click(await row())
    expect(onPlus).toHaveBeenCalledOnce()
  })

  it('says nothing more of a piece that isn’t the free one, stopped without Plus', async () => {
    const { ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), 'plus')
    shown({ jws: undefined })
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.queryByText('This was your free share. Sharing again takes Nib Plus.')).toBeNull()
  })

  it('is used up by a locked note’s piece being taken out of its group too', async () => {
    const { ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-1' })
    await unsharePiece(api, ben, 'doc-1')
    expect(readFreeShare()?.over).toBe(true)
  })

  it('stays used after leaving the group and joining it again, which is with another key', async () => {
    const { ada, ben } = await benIn()
    await sharePiece(api, ben, page('The ferry left at dawn.'), undefined)
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-1' })
    await api.leave(ben, ben.member)
    await forgetMembership(ben.group)
    const again = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(again)
    expect(again.member).not.toBe(ben.member)
    const { onPlus } = sheet(page('The ferry left at dawn.'))
    expect((await row()).textContent).toContain('Plus')
    server.seen.length = 0
    await userEvent.click(await row())
    expect(onPlus).toHaveBeenCalledOnce()
    expect(server.seen).toEqual([])
  })

  it('waits for the App Store’s answer before anything is shared: a subscriber’s isn’t spent in the moment before it', async () => {
    await benIn()
    const { rerender, onPlus, onDone, onClose } = sheet(page('The ferry left at dawn.'), { known: false })
    expect((await row()).hasAttribute('disabled')).toBe(true)
    expect(screen.queryByText(FREE_LINE)).toBeNull()
    expect(screen.getByText(LINE)).toBeTruthy()
    rerender(<ShareToGroup api={api} item={page('The ferry left at dawn.')} jws="plus" known onPlus={onPlus} onDone={onDone} onClose={onClose} />)
    await userEvent.click(await row())
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Thursday writers”. Their comments come back as notes to self.'))
    expect(readFreeShare()).toBeNull()
  })

  it('leaves a share with Nib Plus as it was: no mark kept, and none looked at', async () => {
    const { ben } = await benIn()
    await keepFreeShare({ group: ben.group, member: ben.member, document: 'doc-9', over: true })
    const { onPlus, onDone } = sheet(page('The ferry left at dawn.'), { jws: 'plus' })
    expect((await row()).textContent).not.toContain('Plus')
    await userEvent.click(await row())
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Thursday writers”. Their comments come back as notes to self.'))
    expect(onPlus).not.toHaveBeenCalled()
    expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-9', over: true })
  })

  it('doesn’t use it up when the share is refused outright: one too long to share', async () => {
    await benIn()
    const { onDone, onPlus } = sheet(page('word '.repeat(400_000)))
    await userEvent.click(await row())
    expect(await screen.findByText('Too long to share in a group: about 150,000 words at most.')).toBeTruthy()
    expect(onDone).not.toHaveBeenCalled()
    expect(onPlus).not.toHaveBeenCalled()
    expect(readFreeShare()).toBeNull()
    expect(screen.getByText(FREE_LINE)).toBeTruthy()
  })

  describe('when a first share’s answer never comes (the review of 19 December)', () => {
    /** The server's, with a share's answer lost on the way back: `arrives`, after the server has taken it; or before it got there. */
    function losing(arrives: boolean) {
      const real = api.share
      api.share = async (...args) => {
        if (arrives) await real(...args)
        throw new TypeError('Load failed')
      }
      return () => void (api.share = real)
    }
    /** Ben in two groups, and a first share of doc-1 in the first that he never heard back from. */
    async function unanswered(arrives: boolean) {
      const { ben } = await benIn()
      const { ben: inSunday } = await benIn('Sunday poets')
      const mend = losing(arrives)
      const first = sheet(page('The ferry left at dawn.'))
      await userEvent.click(await row())
      expect(await screen.findByText(/Couldn’t reach Nib’s server/)).toBeTruthy()
      expect(first.onDone).not.toHaveBeenCalled()
      // Begun, and kept so: it may be there.
      expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1', unsure: true })
      expect(screen.getByText(FREE_LINE)).toBeTruthy()
      mend()
      cleanup()
      return { ben, inSunday }
    }

    it('tried again, it’s shared in place, and said to be the one', async () => {
      const { ben } = await unanswered(true)
      const { onDone, onPlus } = sheet(page('The ferry left at dawn.'))
      await userEvent.click(await row())
      await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Thursday writers”. Their comments come back as notes to self. That was your free share.'))
      expect(onPlus).not.toHaveBeenCalled()
      expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1' })
      expect((await sharedPieces(api, ben)).length).toBe(1)
    })

    it('and it had arrived: another piece in another group asks for Plus, the first group asked whether it’s there', async () => {
      const { ben, inSunday } = await unanswered(true)
      const { onDone, onPlus } = sheet(other('Another one.'))
      expect((await row(/^Sunday poets/)).textContent).not.toContain('Plus')
      await userEvent.click(await row(/^Sunday poets/))
      await waitFor(() => expect(onPlus).toHaveBeenCalledOnce())
      expect(onDone).not.toHaveBeenCalled()
      expect(await sharedPieces(api, inSunday)).toEqual([])
      expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1' })
      await waitFor(async () => expect((await row(/^Sunday poets/)).textContent).toContain('Plus'))
    })

    it('and it had arrived: another piece in the same group asks for Plus, as the server says', async () => {
      const { ben } = await unanswered(true)
      const { onDone, onPlus } = sheet(other('Another one.'))
      await userEvent.click(await row())
      await waitFor(() => expect(onPlus).toHaveBeenCalledOnce())
      expect(onDone).not.toHaveBeenCalled()
      expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1' })
      expect((await sharedPieces(api, ben)).map((one) => one.title)).toEqual(['The crossing'])
    })

    it('and it never got there: the free share is still to use, on another piece, in another group', async () => {
      const { ben, inSunday } = await unanswered(false)
      const { onDone, onPlus } = sheet(other('Another one.'))
      await userEvent.click(await row(/^Sunday poets/))
      await waitFor(() => expect(onDone).toHaveBeenCalledWith('Shared with “Sunday poets”. Their comments come back as notes to self. That was your free share.'))
      expect(onPlus).not.toHaveBeenCalled()
      expect(readFreeShare()).toEqual({ group: inSunday.group, member: inSunday.member, document: 'doc-2' })
      expect(await sharedPieces(api, ben)).toEqual([])
      expect((await sharedPieces(api, inSunday)).length).toBe(1)
    })

    it('and the first group can’t be asked: nothing is shared, and nothing is said of Plus', async () => {
      const { ben, inSunday } = await unanswered(true)
      const pieces = api.pieces
      api.pieces = async () => {
        throw new TypeError('Load failed')
      }
      const { onDone, onPlus } = sheet(other('Another one.'))
      await userEvent.click(await row(/^Sunday poets/))
      expect(await screen.findByText(/Couldn’t reach Nib’s server/)).toBeTruthy()
      api.pieces = pieces
      expect(onDone).not.toHaveBeenCalled()
      expect(onPlus).not.toHaveBeenCalled()
      expect(await sharedPieces(api, inSunday)).toEqual([])
      expect(readFreeShare()).toEqual({ group: ben.group, member: ben.member, document: 'doc-1', unsure: true })
      expect((await row(/^Sunday poets/)).hasAttribute('disabled')).toBe(false)
    })
  })
})

describe('writing together in a group', () => {
  async function adaAndBen() {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    return { ada, ben }
  }

  it('says what the group wrote this week, all of it together', async () => {
    const { ada, ben } = await adaAndBen()
    await keepMembership(ben)
    const week = mondayOf(Date.now())
    await sendWeek(api, ada, week, 8200)
    await sendWeek(api, ben, week, 4200)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const tile = await screen.findByRole('region', { name: 'This week' })
    await waitFor(() => expect(tile.textContent).toContain('12,400'))
    expect(tile.textContent).toContain('words between you')
  })

  it('says a single word is one word', async () => {
    const { ben } = await adaAndBen()
    await keepMembership(ben)
    await sendWeek(api, ben, mondayOf(Date.now()), 1)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const tile = await screen.findByRole('region', { name: 'This week' })
    await waitFor(() => expect(tile.textContent).toBe('This week1word between you'))
  })

  it('counts the week’s words up from nothing as the page opens, where Nib’s motion is on', async () => {
    const { ada, ben } = await adaAndBen()
    await keepMembership(ben)
    await sendWeek(api, ada, mondayOf(Date.now()), 12400)
    moving.m = 1
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => frames.push(step))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const tile = await screen.findByRole('region', { name: 'This week' })
    await waitFor(() => expect(frames.length).toBeGreaterThan(0))
    const number = () => Number(tile.querySelector('[data-count]')!.textContent!.replace(/,/g, ''))
    act(() => frames.shift()!(1000))
    expect(number()).toBe(0)
    act(() => frames.shift()!(1300))
    expect(number()).toBeGreaterThan(0)
    expect(number()).toBeLessThan(12400)
    act(() => frames.shift()!(5000))
    expect(number()).toBe(12400)
  })

  it('opens on the group’s name, its writers’ initials, and how many of eight they are', async () => {
    const { ada, ben } = await adaAndBen()
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Thursday writers' })).toBeTruthy()
    expect(screen.getByText('2 of 8 writers · you own it')).toBeTruthy()
    const initials = [...document.querySelectorAll<HTMLElement>('header [data-initial]')]
    expect(initials.map((one) => one.textContent)).toEqual(['A', 'B'])
    // Each its own colour, and the same beside their name under People.
    expect(new Set(initials.map((one) => one.style.background)).size).toBe(2)
    const rows = [...within(screen.getByRole('list', { name: 'People' })).getAllByRole('listitem')].map((one) => one.querySelector<HTMLElement>('[data-initial]')!.style.background)
    expect(rows).toEqual(initials.map((one) => one.style.background))
    cleanup()
    await replaceGroups({})
    await keepMembership(ben)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    expect(await screen.findByText('2 of 8 writers')).toBeTruthy()
  })

  it('starts a sprint with Plus, joins it, and shows each member’s words in it by name', async () => {
    const { ada, ben } = await adaAndBen()
    await keepMembership(ada)
    const onJoinSprint = vi.fn()
    shown({ onJoinSprint })
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: '25 min' }))
    await waitFor(() => expect(onJoinSprint).toHaveBeenCalledWith(ada.group, expect.objectContaining({ endsAt: expect.any(Number) })))
    const sprint = (await groupSprint(api, ada)).sprint!
    await api.countSprint(ben, sprint.id, await (await import('../groups/crypto')).sealIn(ben.key, `sprint/${sprint.id}/${ben.member}`, 180, 64))
    cleanup()
    shown({ onJoinSprint })
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    const counts = await screen.findByRole('list', { name: 'Words in the sprint' })
    await waitFor(() => expect(counts.textContent).toContain('Ben'))
    expect(counts.textContent).toContain('180')
    // The sprint's tile: the time left, and every member's words in it together.
    const tile = screen.getByRole('region', { name: /^Sprint · \d+ min left$/ })
    expect(tile.textContent).toContain('180')
    expect(tile.textContent).toContain('words so far, started by you')
  })

  it('without Plus, a member joins a sprint someone started, and asks for Plus to start one', async () => {
    const { ada, ben } = await adaAndBen()
    await keepMembership(ben)
    const onJoinSprint = vi.fn()
    const { onPlus } = shown({ jws: undefined, onJoinSprint })
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^25 min/ }))
    // Saying why: starting a sprint, not making a group.
    expect(onPlus).toHaveBeenCalledWith(GROUPS_SPRINT_PLUS)
    const sprint = await startGroupSprint(api, ada, 15, 'plus')
    cleanup()
    shown({ jws: undefined, onJoinSprint })
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Join the sprint' }))
    expect(onJoinSprint).toHaveBeenCalledWith(ben.group, sprint)
  })

  it('is renamed by its owner from the group’s settings', async () => {
    const { ada } = await adaAndBen()
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Rename the group' }))
    const field = screen.getByLabelText('The group’s name')
    await userEvent.clear(field)
    await userEvent.type(field, 'Friday writers')
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Friday writers' })).toBeTruthy()
  })

  it('shows Inkwell’s prompt of the day once the owner switches it on', async () => {
    const { ada } = await adaAndBen()
    await keepMembership(ada)
    shown()
    await userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
    await userEvent.click(await screen.findByRole('switch', { name: 'Inkwell’s prompt of the day' }))
    const tile = await screen.findByRole('region', { name: 'Inkwell’s prompt for today' })
    expect(tile.textContent).toContain(dayPrompt())
  })
})

// The owner's word on build 64 (12 December): making a group took forever, everything on a group's page was slow, and
// who was in it changed only on leaving the page and coming back. The server's own record of that hour: every answer
// in under a second; the page asking four times over to open; and the phone waiting long past the answers.
describe('a group’s page, kept as it is now', () => {
  /** The api over one server, with every request counted, and answers held back while `hold` is set. */
  function watched() {
    const server = fakeGroupServer()
    const sent: { method: string; path: string }[] = []
    const gate = { hold: null as Promise<void> | null, lose: null as string | null }
    api = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      sent.push({ method, path: new URL(url).pathname })
      const answer = await server.fetcher(url, init)
      if (gate.lose === method) {
        gate.lose = null
        throw new TypeError('The network connection was lost.')
      }
      await gate.hold
      return answer
    }) as typeof fetch)
    return { server, sent, gate }
  }
  const open = async () => userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))

  it('opens with one request, not one for each part of it', async () => {
    const { sent } = watched()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    sent.length = 0
    await open()
    expect(await screen.findByRole('list', { name: 'People' })).toBeTruthy()
    expect(await screen.findByText(/Nothing shared yet/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'This week' })).toBeTruthy()
    expect(sent).toEqual([{ method: 'GET', path: `/v1/groups/${ada.group}/page` }])
  })

  it('shows someone who joins while it’s open, without leaving it and coming back', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      watched()
      const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
      await keepMembership(ada)
      shown()
      await open()
      const people = await screen.findByRole('list', { name: 'People' })
      expect(people.textContent).not.toContain('Ben')
      expect(screen.getByText(/^1 of 8 writers/)).toBeTruthy()
      const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
      await sharePiece(api, ben, { id: 'doc-1', kind: 'page', body: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'The crossing' }] }] } }, 'plus')
      // Not yet: only as the page asks again, every few seconds.
      expect(people.textContent).not.toContain('Ben')
      await act(async () => void vi.advanceTimersByTime(5000))
      await waitFor(() => expect(people.textContent).toContain('Ben'))
      expect(screen.getByText(/^2 of 8 writers/)).toBeTruthy()
      // And what they shared, the same way.
      expect(await screen.findByText('The crossing')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  // Shown arriving, with the burst a folder just made comes in with (the owner's word, 12 December): whoever joins
  // while the page is open, and this writer, on the group they've just joined; not everyone, every time it opens.
  it('shows someone who joins while it’s open as just arrived, and leaves the mark be', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const { sent } = watched()
      const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
      await keepMembership(ada)
      shown()
      await open()
      const people = await screen.findByRole('list', { name: 'People' })
      const fresh = () => [...people.querySelectorAll('[data-fresh]')].map((row) => row.textContent)
      expect(fresh()).toEqual([])
      await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
      await act(async () => void vi.advanceTimersByTime(5000))
      await waitFor(() => expect(people.textContent).toContain('Ben'))
      expect(fresh()).toEqual(['B' + 'Ben'])
      expect(people.querySelector('[data-fresh]')!.getAttribute('data-fresh')).toBe('live')
      // The next look, with no one new: the mark stays as it was. Taken off, the row's own coming-in would run again,
      // and Ben's row come in a second time (the review of 12 December).
      const row = people.querySelector('[data-fresh]')!
      for (let look = 0; look < 2; look++) {
        const before = sent.length
        await act(async () => void vi.advanceTimersByTime(5000))
        await vi.waitFor(() => expect(sent.length).toBeGreaterThan(before))
        await act(async () => void (await new Promise((done) => setTimeout(done, 50))))
      }
      expect(people.querySelector('[data-fresh]')).toBe(row)
      expect(fresh()).toEqual(['B' + 'Ben'])
      expect(row.getAttribute('data-fresh')).toBe('live')
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows this writer arriving in the group they’ve just joined, and not when it’s opened again', async () => {
    const { sent } = watched()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    const people = await screen.findByRole('list', { name: 'People' })
    await waitFor(() => expect(people.querySelectorAll('li')).toHaveLength(2))
    const mine = [...people.querySelectorAll('li')].find((row) => row.textContent!.includes('you'))!
    expect(mine.getAttribute('data-fresh')).toBe('joined')
    expect(people.querySelectorAll('[data-fresh]')).toHaveLength(1)
    // A look later, still as it was: not taken off, so not played again.
    const before = sent.length
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    await vi.waitFor(() => expect(sent.length).toBeGreaterThan(before))
    await act(async () => void (await new Promise((done) => setTimeout(done, 50))))
    expect(mine.getAttribute('data-fresh')).toBe('joined')
    // Back to the list and in again: there already.
    await userEvent.click(screen.getByRole('button', { name: 'Groups' }))
    await open()
    const again = await screen.findByRole('list', { name: 'People' })
    await waitFor(() => expect(again.querySelectorAll('li')).toHaveLength(2))
    expect(again.querySelectorAll('[data-fresh]')).toHaveLength(0)
  })

  it('asks again only while Nib is in front, and at once on coming back to it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    try {
      const { sent } = watched()
      const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
      await keepMembership(ada)
      shown()
      await open()
      await screen.findByRole('list', { name: 'People' })
      sent.length = 0
      visibility.mockReturnValue('hidden')
      await act(async () => void vi.advanceTimersByTime(60_000))
      expect(sent).toEqual([])
      visibility.mockReturnValue('visible')
      await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
      // Not Testing Library's waitFor, which looks again on an interval, and intervals stand still here.
      await vi.waitFor(() => expect(sent).toHaveLength(1))
    } finally {
      visibility.mockRestore()
      vi.useRealTimers()
    }
  })

  it('a switch shows what it was set to at once, before the server answers, and goes back if it can’t be done', async () => {
    const { gate } = watched()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    await open()
    const prompt = await screen.findByRole('switch', { name: 'Inkwell’s prompt of the day' })
    let answer!: () => void
    gate.hold = new Promise<void>((resolve) => (answer = resolve))
    await userEvent.click(prompt)
    // No answer yet: on already, and the prompt shown.
    expect(prompt.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('region', { name: 'Inkwell’s prompt for today' })).toBeTruthy()
    gate.hold = null
    answer()
    await waitFor(() => expect((prompt as HTMLButtonElement).disabled).toBe(false))
    expect(prompt.getAttribute('aria-checked')).toBe('true')

    const push = screen.getByRole('switch', { name: 'Notifications' })
    gate.hold = new Promise<void>((resolve) => (answer = resolve))
    await userEvent.click(push)
    expect(push.getAttribute('aria-checked')).toBe('true')
    gate.hold = null
    answer()
    await waitFor(() => expect((push as HTMLButtonElement).disabled).toBe(false))
    expect(push.getAttribute('aria-checked')).toBe('true')

    // Refused (Apple gives this device no token): back off, and said.
    await userEvent.click(push)
    await waitFor(() => expect(push.getAttribute('aria-checked')).toBe('false'))
    device.failing = true
    await userEvent.click(push)
    await waitFor(() => expect(screen.getByText('Couldn’t turn on notifications for this device. Try again in a while.')).toBeTruthy())
    expect(push.getAttribute('aria-checked')).toBe('false')
    device.failing = false
  })

  it('starts one sprint however many times its button is pressed before the answer', async () => {
    const { sent, gate } = watched()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    const onJoinSprint = vi.fn()
    shown({ onJoinSprint })
    await open()
    const start = await screen.findByRole('button', { name: '25 min' })
    let answer!: () => void
    gate.hold = new Promise<void>((resolve) => (answer = resolve))
    sent.length = 0
    await userEvent.click(start)
    await userEvent.click(start)
    await userEvent.click(screen.getByRole('button', { name: '15 min' }))
    gate.hold = null
    answer()
    await waitFor(() => expect(onJoinSprint).toHaveBeenCalledTimes(1))
    expect(sent.filter((one) => one.method === 'POST')).toHaveLength(1)
    expect(screen.queryByText(/sprint/i, { selector: 'p.mt-2' })).toBeNull()
  })

  it('makes the one group when the screen is left and come back to after its answer was lost', async () => {
    const { server, gate } = watched()
    shown()
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Thursday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    gate.lose = 'POST'
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByText('Couldn’t reach Nib’s server. Check the connection, and try again.')).toBeTruthy()
    // Given up on, and begun again: as the owner did, twice (12 December).
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Friday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByRole('heading', { name: 'Friday writers' })).toBeTruthy()
    expect([...server.groups.values()].filter((group) => group.exists()).length).toBe(1)

    // Made and kept, the next is another group, not that one again.
    cleanup()
    shown()
    await userEvent.click(await screen.findByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Sunday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByRole('heading', { name: 'Sunday writers' })).toBeTruthy()
    expect([...server.groups.values()].filter((group) => group.exists()).length).toBe(2)
  })

  it('joins once when joining is tried again after its answer was lost: one of this writer in the group, not two', async () => {
    const { gate } = watched()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    gate.lose = 'POST'
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    const people = await screen.findByRole('list', { name: 'People' })
    await waitFor(() => expect(within(people).getAllByRole('listitem')).toHaveLength(2))
    expect(people.textContent).toContain('Ben')
  })
})

/** What an independent review of the page's asking found (12 December): each failed before its fix. */
describe('a group’s page, on a connection that fails it', () => {
  /** The api over one server: the next `failGets` reads fail, and the next POST, once taken, loses its answer if `losePost`. */
  function failing() {
    const server = fakeGroupServer()
    const sent: { method: string; path: string }[] = []
    const gate = { failGets: 0, losePost: false }
    api = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      sent.push({ method, path: new URL(url).pathname })
      if (method === 'GET' && gate.failGets > 0) {
        gate.failGets -= 1
        throw new TypeError('Load failed')
      }
      const answer = await server.fetcher(url, init)
      if (method === 'POST' && gate.losePost) {
        gate.losePost = false
        throw new TypeError('The network connection was lost.')
      }
      return answer
    }) as typeof fetch)
    return { server, sent, gate }
  }
  const UNREACHED = 'Couldn’t reach Nib’s server. Check the connection, and try again.'
  const open = async () => userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
  afterEach(() => {
    vi.useRealTimers()
  })

  it('that couldn’t be opened, and then could by itself, no longer says the server couldn’t be reached', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { gate } = failing()
    await keepMembership(await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' }))
    shown()
    // The first look and its one retry both fail.
    gate.failGets = 2
    await open()
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    await act(async () => void vi.advanceTimersByTime(5000))
    await vi.waitFor(() => expect(screen.getByRole('list', { name: 'People' })).toBeTruthy())
    expect(screen.queryByText(UNREACHED)).toBeNull()
  })

  it('stops asking once the server says this writer isn’t in the group', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { sent } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ben)
    shown()
    await open()
    await screen.findByRole('list', { name: 'People' })
    await removeMember(api, ada, ben.member)
    await act(async () => void vi.advanceTimersByTime(5000))
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Let it go' })).toBeTruthy())
    sent.length = 0
    for (let i = 0; i < 6; i++) await act(async () => void vi.advanceTimersByTime(5000))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(sent).toEqual([])
  })

  it('doesn’t ask while the library it’s in is put away, and does again once it’s back', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { sent } = failing()
    await keepMembership(await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' }))
    // The library, as it holds its panel: inert while a note is open over it (components/Library).
    const library = document.createElement('div')
    document.body.append(library)
    render(<GroupsPanel api={api} jws="plus" onBack={vi.fn()} onPlus={vi.fn()} />, { container: library })
    await open()
    await screen.findByRole('list', { name: 'People' })
    library.setAttribute('inert', '')
    sent.length = 0
    for (let i = 0; i < 4; i++) await act(async () => void vi.advanceTimersByTime(5000))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(sent).toEqual([])
    library.removeAttribute('inert')
    await act(async () => void vi.advanceTimersByTime(5000))
    await vi.waitFor(() => expect(sent.length).toBe(1))
    library.remove()
  })

  it('the prompt switched on and taken by the server stays on, though the look after it fails', async () => {
    const { gate } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    shown()
    await open()
    const prompt = await screen.findByRole('switch', { name: 'Inkwell’s prompt of the day' })
    gate.failGets = 2
    await userEvent.click(prompt)
    await waitFor(() => expect((prompt as HTMLButtonElement).disabled).toBe(false))
    expect((await api.read(ada)).prompt).toBe(true)
    expect(prompt.getAttribute('aria-checked')).toBe('true')
  })

  it('joined, the answer lost, and the Join screen left and begun again: one of this writer in the group, not two', async () => {
    const { gate } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    // The join is taken by the server, its answer lost, and the read that would have said so fails too (and its retry).
    gate.losePost = true
    gate.failGets = 2
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await userEvent.click(screen.getByRole('button', { name: 'Join with a code' }))
    await userEvent.type(screen.getByLabelText('Invite code'), code)
    await userEvent.click(screen.getByRole('button', { name: 'Look it up' }))
    // Known this time by another name: in the group, and kept here, as the name the group has.
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Benjamin')
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    const people = await screen.findByRole('list', { name: 'People' })
    await waitFor(() => expect(within(people).getAllByRole('listitem').length).toBeGreaterThan(1))
    expect(within(people).getAllByRole('listitem')).toHaveLength(2)
    expect((await api.read(ada)).members).toHaveLength(2)
    expect(Object.values(readGroups()).map((one) => one.name)).toEqual(['Ben'])
    // And the next group joined is joined with another key.
    expect(localStorage.getItem('nib-group-joining')).toBeNull()
  })

  it('a comment sent, its answer lost: it’s there once, and isn’t there to be sent again as a second', async () => {
    const { gate } = failing()
    const { ada } = await benReading()
    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    choose('Nobody waved')
    await userEvent.click(screen.getByRole('button', { name: 'Comment on the passage chosen' }))
    await userEvent.type(screen.getByLabelText('Your comment'), 'Say why not?')
    gate.losePost = true
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    const comments = await screen.findByRole('list', { name: 'Comments' })
    await waitFor(() => expect(comments.textContent).toContain('Say why not?'))
    // Taken as sent: the comment's field is put away, with nothing said to have gone wrong.
    await waitFor(() => expect(screen.queryByLabelText('Your comment')).toBeNull())
    expect(screen.queryByText(UNREACHED)).toBeNull()
    const [listed] = await sharedPieces(api, ada)
    expect((await readPiece(api, ada, listed.id)).comments).toHaveLength(1)
  })

  it('a comment the server never had is still there to send, and said not to have gone', async () => {
    const { gate } = failing()
    const { ada } = await benReading()
    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    choose('Nobody waved')
    await userEvent.click(screen.getByRole('button', { name: 'Comment on the passage chosen' }))
    await userEvent.type(screen.getByLabelText('Your comment'), 'Say why not?')
    // Never reaches the server; the look after it does.
    const real = api.comment
    api.comment = async () => {
      throw new TypeError('Load failed')
    }
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    expect((screen.getByLabelText('Your comment') as HTMLTextAreaElement).value).toBe('Say why not?')
    api.comment = real
    void gate
    const [listed] = await sharedPieces(api, ada)
    expect((await readPiece(api, ada, listed.id)).comments).toHaveLength(0)
  })

  it('a sprint that has ended is no longer shown as running, though nothing can be asked', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const { gate } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ben)
    await startGroupSprint(api, ada, 15, 'plus')
    shown()
    await open()
    expect(await screen.findByRole('button', { name: 'Join the sprint' })).toBeTruthy()
    gate.failGets = 1000
    await act(async () => void vi.advanceTimersByTime(16 * 60_000))
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Join the sprint' })).toBeNull())
  })


  it('joined, the answer lost, and pressed again on the same bad connection, and again: still one of this writer in the group', async () => {
    const { gate } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    shown({ joining: code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    gate.losePost = true
    gate.failGets = 2
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    // Again: the group says this key is in it already, and the read that would show so fails again.
    gate.failGets = 2
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    await screen.findByText(/Already a member/)
    // The connection back.
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    await screen.findByRole('list', { name: 'People' })
    expect((await api.read(ada)).members).toHaveLength(2)
  })

  it('one group’s joining left unanswered, another group joined, and the first tried again: still one of this writer in the first', async () => {
    const { gate } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const cy = await createGroup(api, { title: 'Friday writers', name: 'Cy', jws: 'plus' })
    const a = await makeInvite(api, ada)
    const b = await makeInvite(api, cy)
    shown({ joining: a.code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    gate.losePost = true
    gate.failGets = 2
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    cleanup()
    shown({ joining: b.code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    await screen.findByRole('heading', { name: 'Friday writers' })
    cleanup()
    shown({ joining: a.code })
    await userEvent.type(await screen.findByLabelText('Your name in it'), 'Ben')
    await userEvent.click(screen.getByRole('button', { name: /^Agree and join/ }))
    await screen.findByRole('heading', { name: 'Thursday writers' })
    expect((await api.read(ada)).members).toHaveLength(2)
    expect((await api.read(cy)).members).toHaveLength(2)
  })

  it('what an action said went wrong stays said, after a look that failed before it and one that works after it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { gate } = failing()
    await keepMembership(await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' }))
    shown()
    await open()
    await screen.findByRole('list', { name: 'People' })
    // Renamed; the look after it, asked for, fails.
    await userEvent.click(screen.getByRole('button', { name: /^Rename the group/ }))
    const field = await screen.findByLabelText('The group’s name')
    await userEvent.clear(field)
    await userEvent.type(field, 'Thursday writers two')
    gate.failGets = 2
    await userEvent.click(screen.getByRole('button', { name: /^Rename$/ }))
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    device.failing = true
    try {
      await userEvent.click(screen.getByRole('switch', { name: 'Notifications' }))
      const refusal = 'Couldn’t turn on notifications for this device. Try again in a while.'
      expect(await screen.findByText(refusal)).toBeTruthy()
      await act(async () => void vi.advanceTimersByTime(5000))
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(screen.queryByText(refusal)).toBeTruthy()
    } finally {
      device.failing = false
    }
  })

  it('a sprint started, the connection dropped under its answer: this writer is in it, not told it couldn’t be started', async () => {
    const { gate } = failing()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    const onJoinSprint = vi.fn()
    shown({ onJoinSprint })
    await open()
    gate.losePost = true
    await userEvent.click(await screen.findByRole('button', { name: /^15/ }))
    await waitFor(() => expect(onJoinSprint).toHaveBeenCalledTimes(1))
    expect(onJoinSprint.mock.calls[0][0]).toBe(ada.group)
    expect(screen.queryByText(UNREACHED)).toBeNull()
  })

  it('a group begun whose id the server has as another’s is made as a new one in the one press, once', async () => {
    const { server } = failing()
    const kept = await groupToMake()
    const other = await groupToMake()
    await createGroup(api, { title: 'Theirs', name: 'Zed', jws: 'plus' }, { group: kept.group, me: other.me })
    localStorage.setItem('nib-group-making', JSON.stringify(kept))
    shown()
    await userEvent.click(screen.getByRole('button', { name: 'New group' }))
    await userEvent.type(screen.getByLabelText('The group’s name'), 'Thursday writers')
    await userEvent.type(screen.getByLabelText('Your name in it'), 'Ada')
    await userEvent.click(screen.getByRole('button', { name: 'Agree and make the group' }))
    expect(await screen.findByRole('heading', { name: 'Thursday writers' })).toBeTruthy()
    expect([...server.groups.values()].filter((group) => group.exists()).length).toBe(2)
    expect(localStorage.getItem('nib-group-making')).toBeNull()
  })

})

/** What the audit of 12 December found in writing groups: each failed before its fix. */
describe('a group, as the audit of 12 December found it', () => {
  const UNREACHED = 'Couldn’t reach Nib’s server. Check the connection, and try again.'
  const STALE = 'Not up to date: Nib can’t reach its server just now.'
  /** The api over one server, every request counted; the next `failGets` reads fail. */
  function counted() {
    const server = fakeGroupServer()
    const sent: { method: string; path: string }[] = []
    const gate = { failGets: 0 }
    api = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      sent.push({ method, path: new URL(url).pathname })
      if (method === 'GET' && gate.failGets > 0) {
        gate.failGets -= 1
        throw new TypeError('Load failed')
      }
      return server.fetcher(url, init)
    }) as typeof fetch)
    return { sent, gate }
  }
  const open = async () => userEvent.click(await screen.findByRole('button', { name: /^Thursday writers/ }))
  const openPiece = async () => {
    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    return screen.findByLabelText('The piece')
  }
  /** A look of the page's, by its timer, let finish. */
  const nextLook = async () => {
    await act(async () => void vi.advanceTimersByTime(5000))
    await act(async () => void (await new Promise((done) => setTimeout(done, 80))))
  }
  /** Ada's devices making the comments on her piece notes to self in her document (groups/useGroupComments): each placed, or not. */
  async function placed(ada: Awaited<ReturnType<typeof createGroup>>, ben: { member: string }, item: ReturnType<typeof page>) {
    const { notes } = await notesFrom(api, ada, [item.id], async () => new Map([[ben.member, 'Ben']]))
    return notes.map((one) => placeNote(item, one.quote, one.note))
  }
  afterEach(() => {
    vi.useRealTimers()
  })

  // U1: the only way to comment was a passage chosen with a mouse or a finger, then a button after the whole piece.
  it('comments on a paragraph from its own button, by keyboard alone, and the comment finds its passage in the writer’s document', async () => {
    const { ada, ben } = await benReading()
    const piece = await openPiece()
    const buttons = within(piece).getAllByRole('button', { name: 'Comment on this paragraph' })
    expect(buttons).toHaveLength(2)
    buttons[1].focus()
    await userEvent.keyboard('{Enter}')
    // Straight to the comment's field, which says what it's on.
    const field = screen.getByRole('textbox', { name: 'Your comment', description: '“Nobody waved from the pier.”' })
    expect(document.activeElement).toBe(field)
    await userEvent.keyboard('Say why not?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(screen.getByRole('list', { name: 'Comments' }).textContent).toContain('Say why not?'))
    const [note] = await placed(ada, ben, page('The ferry left at dawn.', 'Nobody waved from the pier.'))
    expect(note).toEqual(expect.objectContaining({ type: 'doc' }))
  })

  it('quotes a long paragraph only as far as a quote goes, not through a character, and the comment still finds it', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ben)
    // An emoji across the 600th character: its first half the 600th.
    const long = `${'word '.repeat(119)}abcd😀 and the rest of it, ${'on and '.repeat(80)}the end.`
    const item = page(long)
    await sharePiece(api, ada, item, 'plus')
    const piece = await openPiece()
    await userEvent.click(within(piece).getByRole('button', { name: 'Comment on this paragraph' }))
    await userEvent.type(screen.getByLabelText('Your comment'), 'Long.')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(screen.getByRole('list', { name: 'Comments' }).textContent).toContain('Long.'))
    const [listed] = await sharedPieces(api, ada)
    expect((await readPiece(api, ada, listed.id)).comments.map((one) => one.quote)).toEqual([long.slice(0, 599)])
    const [note] = await placed(ada, ben, item)
    expect(note).toEqual(expect.objectContaining({ type: 'doc' }))
  })

  it('comments on the passage chosen in a paragraph from that paragraph’s button', async () => {
    await benReading()
    const piece = await openPiece()
    choose('Nobody waved')
    await userEvent.click(within(piece).getAllByRole('button', { name: 'Comment on this paragraph' })[1])
    expect(screen.getByRole('textbox', { name: 'Your comment', description: '“Nobody waved”' })).toBeTruthy()
  })

  // Found sharing a piece for real, on 24 December: a note's opening line is its title here, and was left out of what can
  // be commented on; a note of one paragraph was an empty card, with nothing in it to choose.
  it('comments on a note’s opening line, shown as its title, from its own button or on a passage chosen in it', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await keepMembership(ben)
    const line = 'The lamp went out at four, and nobody said so until morning.'
    const note = { id: 'n1', kind: 'note' as const, body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: line }] }] } }
    await sharePiece(api, ada, note, 'plus')
    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^The lamp went out/ }))
    expect(await screen.findByRole('heading', { level: 2, name: line })).toBeTruthy()
    // It's all there is: no empty card under it.
    expect(screen.queryByLabelText('The piece')).toBeNull()

    choose('nobody said so')
    await userEvent.click(screen.getByRole('button', { name: 'Comment on the passage chosen' }))
    expect(screen.getByRole('textbox', { name: 'Your comment', description: '“nobody said so”' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    window.getSelection()!.removeAllRanges()
    cleanup()

    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^The lamp went out/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Comment on this paragraph' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Your comment', description: `“${line}”` }), 'Why four?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(screen.getByRole('list', { name: 'Comments' }).textContent).toContain('Why four?'))
    const { notes } = await notesFrom(api, ada, [note.id], async () => new Map([[ben.member, 'Ben']]))
    expect(notes.map((one) => placeNote(note, one.quote, one.note))).toEqual([expect.objectContaining({ type: 'doc' })])
  })

  // The check before build 85: a triple-click on a Mac, or a handle dragged past the line, ends outside it, and the
  // passage chosen before was kept, so the comment quoted one word of what was highlighted.
  it('takes a passage that runs past the title, or into the text, as what’s highlighted of the piece, and no other words', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    await sharePiece(api, ada, page('Nobody said so until morning.', 'Mara climbed the steps.'), 'plus')
    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^The crossing/ }))
    await screen.findByLabelText('The piece')
    const title = screen.getByRole('heading', { level: 2, name: 'The crossing' })
    const [first, second] = [...screen.getByLabelText('The piece').children]
    const byline = screen.getByText(/ words$/).closest('p')!
    const pick = (from: Node, start: number, to: Node, end: number) => {
      window.getSelection()!.setBaseAndExtent(from, start, to, end)
      document.dispatchEvent(new Event('selectionchange'))
    }
    const quoted = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Comment on the passage chosen' }))
      const field = screen.getByRole('textbox', { name: 'Your comment' })
      const quote = document.getElementById(field.getAttribute('aria-describedby')!)!.textContent
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      return quote
    }
    // A word first, as a selection grows from one: then past the end of the line, into who it's by.
    choose('cross')
    pick(title.firstChild!, 4, byline, 0)
    expect(await quoted()).toBe('“crossing”')
    // And on into the text, without who it's by and how long it is, which are nowhere in the writer's.
    choose('cross')
    pick(title.firstChild!, 4, first.firstChild!, 6)
    expect(await quoted()).toBe('“crossing Nobody”')
    // The last paragraph, chosen whole: it ends after the piece.
    choose('Mara')
    pick(second.firstChild!, 0, screen.getByRole('button', { name: 'Comment on the passage chosen' }).parentElement!, 0)
    expect(await quoted()).toBe('“Mara climbed the steps.”')
    // Only who it's by: nothing of the piece, so nothing to comment on, not the words chosen before.
    choose('cross')
    pick(byline, 0, byline, byline.childNodes.length)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Comment on the passage chosen' }).hasAttribute('disabled')).toBe(true))
  })

  // U12: said in a plain paragraph under the settings, far from what failed, and not heard.
  it('says what went wrong as an alert, beside the card it was done in', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const invite = await makeInvite(api, ada)
    await joinGroup(api, (await previewInvite(api, invite.code))!, 'Ben')
    await keepMembership({ ...ada, invite })
    shown()
    await open()
    const people = await screen.findByRole('list', { name: 'People' })
    await waitFor(() => expect(people.textContent).toContain('Ben'))
    api.leave = async () => {
      throw new TypeError('Load failed')
    }
    await userEvent.click(within(people).getByRole('button', { name: 'More for Ben' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from the group' }))
    await userEvent.click(within(people).getByRole('button', { name: 'Remove' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(UNREACHED)
    expect(people.closest('.nib-group-in')!.nextElementSibling).toBe(alert)
  })

  // U12 and the Low after it: a comment that couldn't be sent said so far down the page, and kept saying so after one that could.
  it('says a comment couldn’t be sent beside it, as an alert, and no longer once one is', async () => {
    await benReading()
    await openPiece()
    choose('Nobody waved')
    await userEvent.click(screen.getByRole('button', { name: 'Comment on the passage chosen' }))
    await userEvent.type(screen.getByLabelText('Your comment'), 'Say why not?')
    const real = api.comment
    api.comment = async () => {
      throw new TypeError('Load failed')
    }
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(UNREACHED)
    expect(screen.getByLabelText('Your comment').closest('form')!.nextElementSibling).toBe(alert)
    api.comment = real
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(screen.getByRole('list', { name: 'Comments' }).textContent).toContain('Say why not?'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says a piece couldn’t be taken back beside its card, as an alert', async () => {
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    await keepMembership(ada)
    await sharePiece(api, ada, page('The ferry left at dawn.'), 'plus')
    await openPiece()
    api.unshare = async () => {
      throw new TypeError('Load failed')
    }
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect((await screen.findByRole('alert')).textContent).toBe(UNREACHED)
  })

  // U19: one tap, beside Report, and a comment was gone for everyone.
  it('asks before a comment is deleted for everyone', async () => {
    const { ada, ben } = await benReading()
    const [listed] = await sharedPieces(api, ada)
    await commentOn(api, ben, listed.id, { quote: 'Nobody waved', text: 'mine' })
    await openPiece()
    const comments = await screen.findByRole('list', { name: 'Comments' })
    await userEvent.click(within(comments).getByRole('button', { name: 'Delete' }))
    expect(within(comments).getByText('Delete your comment for everyone in the group?')).toBeTruthy()
    await userEvent.click(within(comments).getByRole('button', { name: 'Cancel' }))
    expect((await readPiece(api, ada, listed.id)).comments).toHaveLength(1)
    await userEvent.click(within(comments).getByRole('button', { name: 'Delete' }))
    await userEvent.click(within(comments).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Comments' })).toBeNull())
    expect((await readPiece(api, ada, listed.id)).comments).toHaveLength(0)
  })

  // Low: offline, the page went on showing who was in it, the sprint's minutes and its comments, as if they were now.
  it('says it isn’t up to date once two looks in a row have failed, and no longer once one works', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { gate } = counted()
    await keepMembership(await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' }))
    shown()
    await open()
    await screen.findByRole('list', { name: 'People' })
    // A look is a read and its one retry.
    gate.failGets = 2
    await nextLook()
    expect(screen.queryByText(STALE)).toBeNull()
    gate.failGets = 2
    await nextLook()
    expect(screen.getByText(STALE)).toBeTruthy()
    await nextLook()
    expect(screen.queryByText(STALE)).toBeNull()
  })

  // Low: an open piece's comments were as they were when it was opened.
  it('shows comments left while a piece is open, asking only for the page till there are', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { sent } = counted()
    const { ada } = await benReading()
    await openPiece()
    sent.length = 0
    await nextLook()
    expect(sent).toEqual([{ method: 'GET', path: `/v1/groups/${ada.group}/page` }])
    const [listed] = await sharedPieces(api, ada)
    await commentOn(api, ada, listed.id, { quote: 'Nobody waved', text: 'Ada’s own' })
    sent.length = 0
    await nextLook()
    await vi.waitFor(() => expect(screen.getByRole('list', { name: 'Comments' }).textContent).toContain('Ada’s own'))
    expect(sent.map((one) => one.path)).toEqual([`/v1/groups/${ada.group}/page`, `/v1/groups/${ada.group}/pieces/${listed.id}`])
  })

  // Low: a rename that failed closed, the new name lost.
  it('a rename that fails stays open with the new name, and says so', async () => {
    await keepMembership(await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' }))
    shown()
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'Rename the group' }))
    const field = screen.getByLabelText('The group’s name')
    await userEvent.clear(field)
    await userEvent.type(field, 'Friday writers')
    api.rename = async () => {
      throw new TypeError('Load failed')
    }
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))
    expect(await screen.findByText(UNREACHED)).toBeTruthy()
    expect((screen.getByLabelText('The group’s name') as HTMLInputElement).value).toBe('Friday writers')
  })

  // Low: reporting was by mail alone, with nothing said if no mail app opened, and Block somewhere else.
  it('offers to block them too from a report, and says what to do if no mail app opens', async () => {
    const { ada } = await benReading()
    const cy = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Cy')
    const [listed] = await sharedPieces(api, ada)
    await commentOn(api, cy, listed.id, { quote: 'Nobody waved', text: 'something unkind' })
    await openPiece()
    const comments = await screen.findByRole('list', { name: 'Comments' })
    await userEvent.click(within(comments).getByRole('button', { name: 'Report' }))
    await userEvent.click(screen.getByRole('button', { name: 'Write the report' }))
    expect(screen.getByText('No mail app opened? Press Copy it, and send it to support@nibprivacy.com from any email.')).toBeTruthy()
    // Asked first, in People's own words (the owner's choice, 12 December): one press blocked, where People's asks.
    await userEvent.click(screen.getByRole('button', { name: 'Block them too' }))
    const question = screen.getByText('Block Cy? Their pieces and comments won’t show for you in this group, or come to you as notes. They aren’t told.')
    // The buttons it took the place of had the focus: it goes to the question, for a keyboard and for VoiceOver to read it,
    // and back to the report when it's answered (the check of this fix).
    expect(document.activeElement).toBe(question)
    expect(readGroups()[ada.group].blocked ?? []).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(readGroups()[ada.group].blocked ?? []).toEqual([])
    expect(screen.getByRole('button', { name: 'Write the report' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Block them too' }))
    await userEvent.click(screen.getByRole('button', { name: 'Block them too' }))
    await userEvent.click(screen.getByRole('button', { name: 'Block' }))
    await waitFor(() => expect(readGroups()[ada.group].blocked).toEqual([cy.member]))
    // Their comment goes from this writer's view; the report stays, to be sent.
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Comments' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Blocked' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Write the report' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    // The piece's own writer blocked from its report: once it's closed, back to the group, where the piece isn't shown.
    await userEvent.click(screen.getByRole('button', { name: 'Report this piece' }))
    await userEvent.click(screen.getByRole('button', { name: 'Block them too' }))
    await userEvent.click(screen.getByRole('button', { name: 'Block' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Blocked' }).then(() => screen.getByRole('button', { name: 'Cancel' })))
    expect(await screen.findByText(/^Nothing shared yet\./)).toBeTruthy()
  })
})
