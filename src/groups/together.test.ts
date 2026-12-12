// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { groupsApi } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, openGroup, previewInvite } from './index'
import { dayPrompt, groupSprint, sendSprintCount, sendWeek, startGroupSprint, thisWeek, weekTotal } from './together'

/** Writing together in a group (groups/together): sprints with word counts only, the week's total, Inkwell's prompt. */

async function two() {
  const api = groupsApi('https://sync.test', fakeGroupServer().fetcher)
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  return { api, ada, ben }
}

describe('a group sprint', () => {
  it('is started with Plus, and each member sees the others’ word counts by name, never what they wrote', async () => {
    const { api, ada, ben } = await two()
    await expect(startGroupSprint(api, ben, 25, 'none')).rejects.toMatchObject({ status: 403 })
    const sprint = await startGroupSprint(api, ada, 25, 'plus')
    expect(sprint.endsAt - sprint.startedAt).toBe(25 * 60_000)
    await sendSprintCount(api, ada, sprint.id, 310)
    await sendSprintCount(api, ben, sprint.id, 120)
    await sendSprintCount(api, ben, sprint.id, 180)
    const seen = await groupSprint(api, ben)
    expect(seen.sprint?.id).toBe(sprint.id)
    expect(seen.counts).toEqual([
      { member: ada.member, words: 310 },
      { member: ben.member, words: 180 },
    ])
  })
})

describe('the group’s week', () => {
  it('adds up every member’s words this week, sealed on the way', async () => {
    const { api, ada, ben } = await two()
    // By the clock, as the server takes only this week and last: a week written here as a date was refused a fortnight on.
    const { week } = thisWeek()
    const before = new Date(Date.parse(`${week}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
    await sendWeek(api, ada, week, 8200)
    await sendWeek(api, ben, week, 4200)
    await sendWeek(api, ben, before, 900)
    expect(await weekTotal(api, ada, week)).toBe(12_400)
  })
})

describe('Inkwell’s prompt of the day', () => {
  it('is the same for every member on a day, and another the next; shown in the group once its owner switches it on', async () => {
    const { api, ada, ben } = await two()
    const today = Date.UTC(2026, 10, 27, 12)
    expect(dayPrompt(today)).toBe(dayPrompt(today + 60_000))
    expect(dayPrompt(today)).not.toBe(dayPrompt(today + 86_400_000))
    expect((await openGroup(api, ben)).prompt).toBe(false)
    await api.setPrompt(ada, true)
    expect((await openGroup(api, ben)).prompt).toBe(true)
  })
})

describe('after the audit of 29 November', () => {
  // Low 12: a count was tied to its sprint or week, not to who sent it, so the server could say one member's was another's.
  it('takes a count only as the member’s who sent it', async () => {
    const server = fakeGroupServer()
    const api = groupsApi('https://sync.test', server.fetcher)
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    const sprint = await startGroupSprint(api, ada, 25, 'plus')
    await sendSprintCount(api, ada, sprint.id, 310)
    const { week } = thisWeek()
    await sendWeek(api, ada, week, 800)
    // A server that says Ada's counts are Ben's.
    const lying = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      return new Response((await answer.text()).replaceAll(ada.member, ben.member), { status: answer.status, headers: answer.headers })
    }) as typeof fetch)
    expect((await groupSprint(lying, ben)).counts).toEqual([])
    expect(await weekTotal(lying, ben, week)).toBe(0)
    expect((await groupSprint(api, ben)).counts).toEqual([{ member: ada.member, words: 310 }])
    expect(await weekTotal(api, ben, week)).toBe(800)
  })
})
