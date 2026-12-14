// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { JSONContent } from '@tiptap/react'
import { db } from '../db/db'
import * as items from '../db/items'
import { useSprint, type SprintDone } from '../lib/sprint'
import { groupsApi } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, previewInvite } from './index'
import { keepMembership, replaceGroups } from './store'
import { groupSprint, startGroupSprint } from './together'
import { joinedSprint, joinSprint, useGroupSprint } from './useGroupSprint'

/** This writer's words in a group sprint they joined, sent to the group as they write, and once more as it ends (groups/useGroupSprint). */

beforeEach(async () => {
  localStorage.clear()
  await replaceGroups({})
  await db.items.clear()
  vi.useRealTimers()
})

async function joined() {
  const api = groupsApi('https://sync.test', fakeGroupServer().fetcher)
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  await keepMembership(ben)
  const sprint = await startGroupSprint(api, ada, 25, 'plus')
  joinSprint(ben.group, sprint)
  return { api, ada, ben, sprint }
}

describe('a group sprint joined', () => {
  it('sends what’s written as it grows, and the last count as it ends, then is let go of', async () => {
    const { api, ada, ben, sprint } = await joined()
    const { rerender } = renderHook((props: { written: number | null; done: number | null }) =>
      useGroupSprint(props.written === null ? null : { endsAt: sprint.endsAt, written: props.written }, props.done === null ? null : { minutes: 25, written: props.done }, api),
      { initialProps: { written: 0, done: null } as { written: number | null; done: number | null } },
    )
    await act(async () => rerender({ written: 140, done: null }))
    await vi.waitFor(async () => expect((await groupSprint(api, ada)).counts).toEqual([{ member: ben.member, words: 140 }]))
    await act(async () => rerender({ written: null, done: 260 }))
    await vi.waitFor(async () => expect((await groupSprint(api, ada)).counts).toEqual([{ member: ben.member, words: 260 }]))
    expect(joinedSprint()).toBeNull()
  })

  it('sends nothing for a sprint of one’s own', async () => {
    const api = groupsApi('https://sync.test', fakeGroupServer().fetcher)
    const countSprint = vi.spyOn(api, 'countSprint')
    renderHook(() => useGroupSprint({ endsAt: Date.now() + 60_000, written: 50 }, null, api))
    await act(async () => {})
    expect(countSprint).not.toHaveBeenCalled()
  })
})

// B20 of the audit of 12 December: joining one sprint while another ran wrote over it, its words never summed up nor
// sent to its group, and its group's last count let go of the one joined after.
describe('a group sprint joined while another runs', () => {
  const words = (n: number): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: Array.from({ length: n }, () => 'word').join(' ') }] }] })

  it('ends the one running first, its words summed up and its group sent the last count, then is in the new one', async () => {
    const { api, ada, ben, sprint: first } = await joined()
    // Another group of Ben's, its sprint started while the first runs.
    const friday = await createGroup(api, { title: 'Friday writers', name: 'Ada', jws: 'plus' })
    const benFriday = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, friday)).code))!, 'Ben')
    await keepMembership(benFriday)
    const older = await items.create('page', words(100))
    const seen: (SprintDone | null)[] = []
    const { result } = renderHook(() => {
      const sprints = useSprint([], async () => {})
      useGroupSprint(sprints.sprint, sprints.done, api)
      seen.push(sprints.done)
      return sprints
    })
    // Joined as App joins one (App `joinGroupSprint`).
    const join = async (group: string, sprint: Awaited<ReturnType<typeof startGroupSprint>>) => {
      await result.current.stop()
      joinSprint(group, sprint)
      await result.current.start(Math.max(1, (sprint.endsAt - Date.now()) / 60_000), sprint.endsAt)
    }
    await act(() => result.current.start(Math.max(1, (first.endsAt - Date.now()) / 60_000), first.endsAt))
    await items.update(older, words(160))

    const second = await startGroupSprint(api, friday, 15, 'plus')
    await act(() => join(benFriday.group, second))

    // The first: its 60 words summed up, if only for a moment, and sent to its group as its last count.
    expect(seen).toContainEqual({ minutes: 1, written: 60 })
    await vi.waitFor(async () => expect((await groupSprint(api, ada)).counts).toEqual([{ member: ben.member, words: 60 }]))
    // The second: the one joined now, and still once the first's last count is sent.
    await act(() => new Promise((done) => setTimeout(done, 50)))
    expect(joinedSprint()?.sprint).toBe(second.id)
    expect(result.current.sprint?.endsAt).toBe(second.endsAt)
  })
})
