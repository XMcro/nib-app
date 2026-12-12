// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/react'
import { groupsApi } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, openGroup, previewInvite } from './index'
import { openPage } from './page'
import { sharedPieces, sharePiece } from './pieces'
import { groupSprint, sendSprintCount, sendWeek, startGroupSprint, thisWeek, weekTotal } from './together'

/**
 * A group's page, all of it, in one request (groups/page): it asked for the group, its week, its sprint and its
 * pieces one by one, four signed requests to open and as many after anything done on it, and for its members only
 * as it opened (build 64, 12 December).
 */

const chapter: { id: string; kind: 'page'; body: JSONContent } = {
  id: 'doc-1',
  kind: 'page',
  body: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Chapter one' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'It was a dark night.' }] }] },
}

/** Ada's group with Ben in it, and how many requests the server has been sent. */
async function two() {
  const server = fakeGroupServer()
  const asked = { n: 0 }
  const api = groupsApi('https://sync.test', ((...args: Parameters<typeof fetch>) => {
    asked.n += 1
    return server.fetcher(...args)
  }) as typeof fetch)
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  return { api, ada, ben, asked }
}

describe('a group’s page', () => {
  it('is all had in one request: the group and who’s in it, the week, the sprint and the pieces, as each is had alone', async () => {
    const { api, ada, ben, asked } = await two()
    const { week } = thisWeek()
    await sendWeek(api, ada, week, 1500)
    await sendWeek(api, ben, week, 800)
    const sprint = await startGroupSprint(api, ada, 25, 'plus')
    await sendSprintCount(api, ben, sprint.id, 180)
    await sharePiece(api, ada, chapter, 'plus')

    const before = asked.n
    const page = await openPage(api, ben, week)
    expect(asked.n - before).toBe(1)

    expect(page.group).toEqual(await openGroup(api, ben))
    expect(page.group.members.map((one) => one.name)).toEqual(['Ada', 'Ben'])
    expect(page.week).toBe(await weekTotal(api, ben, week))
    expect(page.week).toBe(2300)
    expect(page.sprint).toEqual(await groupSprint(api, ben))
    expect(page.sprint.counts).toEqual([{ member: ben.member, words: 180 }])
    expect(page.pieces).toEqual(await sharedPieces(api, ben))
    expect(page.pieces.map((one) => one.title)).toEqual(['Chapter one'])
  })

  it('leaves out the pieces of anyone this writer blocked, as the list of pieces does', async () => {
    const { api, ada, ben } = await two()
    await sharePiece(api, ada, chapter, 'plus')
    expect((await openPage(api, { ...ben, blocked: [ada.member] }, thisWeek().week)).pieces).toEqual([])
  })

  it('shows someone who joined since it was last asked for', async () => {
    const { api, ada } = await two()
    const { week } = thisWeek()
    expect((await openPage(api, ada, week)).group.members.map((one) => one.name)).toEqual(['Ada', 'Ben'])
    const cy = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Cy')
    expect((await openPage(api, ada, week)).group.members.map((one) => one.name)).toEqual(['Ada', 'Ben', 'Cy'])
    expect((await openPage(api, cy, week)).group.members.find((one) => one.me)?.name).toBe('Cy')
  })
})
