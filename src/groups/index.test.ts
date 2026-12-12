import { describe, expect, it } from 'vitest'
import { groupsApi, GroupHttpError } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, deleteGroup, inviteLink, joinGroup, leaveGroup, makeInvite, openGroup, previewInvite, removeMember, renameGroup } from './index'

/** A writing group, made, joined and left, through the server itself (groups/fakeServer). */

const setUp = () => {
  const server = fakeGroupServer()
  return { ...server, api: groupsApi('https://sync.test', server.fetcher) }
}

describe('a writing group, between two writers', () => {
  it('is made with Plus, invited to by a code, previewed by name, and joined; each sees the other by name', async () => {
    const { api } = setUp()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    expect(ada.title).toBe('Thursday writers')

    const invite = await makeInvite(api, ada)
    expect(invite.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
    expect(inviteLink(invite.code)).toMatch(new RegExp(`/g#${invite.code}$`))

    const preview = await previewInvite(api, invite.code.toLowerCase())
    expect(preview?.title).toBe('Thursday writers')
    const ben = await joinGroup(api, preview!, 'Ben')

    const seenByBen = await openGroup(api, ben)
    expect(seenByBen.title).toBe('Thursday writers')
    expect(seenByBen.members.map((one) => [one.name, one.owner, one.me])).toEqual([
      ['Ada', true, false],
      ['Ben', false, true],
    ])
    expect((await openGroup(api, ada)).invite).toBe(invite.expiresAt)
  })

  // The audit of 2026-11-29 (Low 6): its owner's own build of Nib can give it a name longer than Nib keeps.
  it('is opened with its name cut to what’s kept, however long its owner made it', async () => {
    const { api } = setUp()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
    await renameGroup(api, ada, 'T'.repeat(250))
    expect((await openGroup(api, ben)).title).toBe('T'.repeat(200))
  })

  // The audit of 2026-11-29 (Low 7): names are free text, and one could pass for another member's, or for "You".
  it('shows each member’s name without what can’t be seen, and numbers one that reads as another’s, or as “You”', async () => {
    const { api } = setUp()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const join = async (name: string) => joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, name)
    const ben = await join('Ben')
    for (const name of ['Ben\u200b', 'You', 'ＢＥＮ ', '\u202euoY', '\u200b\u2066']) await join(name)
    const names = async (who: typeof ada) => (await openGroup(api, who)).members.map((one) => one.name)
    expect(await names(ada)).toEqual(['Ada', 'Ben', 'Ben (2)', 'You (2)', 'ＢＥＮ (3)', 'uoY', '?'])
    // This writer's own name is theirs: another's like it is numbered, never theirs.
    expect(await names(ben)).toEqual(['Ada', 'Ben', 'Ben (2)', 'You (2)', 'ＢＥＮ (3)', 'uoY', '?'])
  })

  // The check of the 30 November fixes: fillers that draw as nothing, a number typed by hand, and who "me" is.
  it('numbers a name that differs only by what draws as nothing, and never gives two the same number', async () => {
    const api = groupsApi('https://sync.test', fakeGroupServer().fetcher)
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const join = async (name: string) => joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, name)
    for (const name of ['Ben', 'Be\u034Fn', 'Ben\u3164', 'Ben\u2800', 'Ben (2)', 'Yo\u034Fu', 'Ada\u17B4']) await join(name)
    const names = (await openGroup(api, ada)).members.map((one) => one.name)
    expect(names[0]).toBe('Ada')
    expect(new Set(names).size).toBe(names.length)
    expect(names.filter((name) => name === 'Ben')).toHaveLength(1)
    expect(names).not.toContain('You')
    for (const name of names) expect(name).not.toMatch(/[\u034F\u3164\u2800\u17B4]/)
  })

  it('takes this writer to be the member whose key is kept here, whatever the server says', async () => {
    const server = fakeGroupServer()
    const honest = groupsApi('https://sync.test', server.fetcher)
    const ada = await createGroup(honest, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const ben = await joinGroup(honest, (await previewInvite(honest, (await makeInvite(honest, ada)).code))!, 'Ben')
    // A server that tells Ada she is Ben.
    const lying = groupsApi('https://sync.test', (async (url: string, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      const body = await answer.clone().json().catch(() => null)
      return body && typeof body === 'object' && 'me' in body ? Response.json({ ...body, me: ben.member }, { status: answer.status }) : answer
    }) as typeof fetch)
    expect((await openGroup(lying, ada)).members.map((one) => [one.name, one.me])).toEqual([['Ada', true], ['Ben', false]])
  })

  it('never tells the server a name, the group’s name, its key or a member’s seed', async () => {
    const { api, seen } = setUp()
    // Names with a space, which no key or signature has: 'Ben' alone turned up in one by chance.
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada Byron', jws: 'plus' })
    const preview = await previewInvite(api, (await makeInvite(api, ada)).code)
    const ben = await joinGroup(api, preview!, 'Ben Jonson')
    await renameGroup(api, ada, 'Friday writers')
    const said = seen.join('\n')
    for (const secret of ['Ada Byron', 'Ben Jonson', 'Thursday', 'Friday', ada.key, ada.seed, ben.seed]) expect(said).not.toContain(secret)
  })

  it('takes no one with a code that’s wrong, or ended', async () => {
    const { api } = setUp()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    expect(await previewInvite(api, 'ZZZZ-ZZZZ-ZZZZ')).toBeNull()
    expect(await previewInvite(api, 'not a code')).toBeNull()
    const preview = await previewInvite(api, code)
    // A new invite ends the old: one previewed before can no longer join.
    await makeInvite(api, ada)
    await expect(joinGroup(api, preview!, 'Ben')).rejects.toBeInstanceOf(GroupHttpError)
  })

  it('isn’t made without Plus', async () => {
    const { api } = setUp()
    await expect(createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'none' })).rejects.toMatchObject({ status: 403 })
  })

  it('is renamed by its owner, a member removed by its owner, left by a member, and deleted by its owner', async () => {
    const { api } = setUp()
    const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
    const { code } = await makeInvite(api, ada)
    const ben = await joinGroup(api, (await previewInvite(api, code))!, 'Ben')
    const cy = await joinGroup(api, (await previewInvite(api, code))!, 'Cy')

    await renameGroup(api, ada, 'Friday writers')
    expect((await openGroup(api, ben)).title).toBe('Friday writers')
    await expect(renameGroup(api, ben, 'Mine now')).rejects.toMatchObject({ status: 403 })

    await removeMember(api, ada, cy.member)
    await expect(openGroup(api, cy)).rejects.toMatchObject({ status: 401 })
    await leaveGroup(api, ben)
    expect((await openGroup(api, ada)).members.map((one) => one.name)).toEqual(['Ada'])

    await deleteGroup(api, ada)
    await expect(openGroup(api, ada)).rejects.toMatchObject({ status: 401 })
  })
})
