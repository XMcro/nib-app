// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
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
