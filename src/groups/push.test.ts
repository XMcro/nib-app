// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { groupsApi } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, joinGroup, makeInvite, previewInvite } from './index'
import { sharePiece } from './pieces'
import { pushOnFor, renewPush, setGroupPush } from './push'

/** Notifications from a writing group, on this device (groups/push): its token for Apple's push service, given to the group's server while they're on. */

// The app's side (NibRemindersPlugin `pushToken`): Nib's notifications allowed, and this device's token.
const device = vi.hoisted(() => ({ token: 'a'.repeat(64), denied: false }))
vi.mock('../lib/reminders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/reminders')>()),
  reminderPlugin: {
    pushToken: vi.fn(async () => {
      if (device.denied) throw Object.assign(new Error('Notifications are off for Nib.'), { code: 'denied' })
      return { token: device.token, sandbox: false }
    }),
  },
}))

beforeEach(() => {
  localStorage.clear()
  Object.assign(device, { token: 'a'.repeat(64), denied: false })
})

async function two() {
  const server = fakeGroupServer()
  const api = groupsApi('https://sync.test', server.fetcher)
  const ada = await createGroup(api, { title: 'Thursday writers', name: 'Ada', jws: 'plus' })
  const ben = await joinGroup(api, (await previewInvite(api, (await makeInvite(api, ada)).code))!, 'Ben')
  let n = 0
  const benShares = () => sharePiece(api, ben, { id: `doc-${++n}`, kind: 'note', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Piece ${n}` }] }] } }, 'plus')
  return { api, ada, ben, server, benShares }
}

describe('notifications from a group, on this device', () => {
  it('turned on, are sent to it; turned off, are not', async () => {
    const { api, ada, server, benShares } = await two()
    expect(pushOnFor(ada.group)).toBe(false)
    await setGroupPush(api, ada, true)
    expect(pushOnFor(ada.group)).toBe(true)
    await benShares()
    expect(server.pushed.at(-1)).toEqual({ what: 'share', tokens: [device.token] })
    await setGroupPush(api, ada, false)
    expect(pushOnFor(ada.group)).toBe(false)
    const told = server.pushed.length
    // Past the ten minutes between notifications (worker/group NOTIFY_GAP_MS): not held back by that, but by being off.
    const later = Date.now() + 11 * 60_000
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later)
    try {
      await benShares()
    } finally {
      clock.mockRestore()
    }
    expect(server.pushed.length).toBe(told)
  })

  it('aren’t turned on where Nib’s notifications are off', async () => {
    const { api, ada } = await two()
    device.denied = true
    await expect(setGroupPush(api, ada, true)).rejects.toMatchObject({ denied: true })
    expect(pushOnFor(ada.group)).toBe(false)
  })

  it('follow a token Apple changed, as Nib opens, for the groups the writer is still in', async () => {
    const { api, ada, server, benShares } = await two()
    await setGroupPush(api, ada, true)
    device.token = 'b'.repeat(64)
    await renewPush(api, [ada])
    await benShares()
    expect(server.pushed.at(-1)).toEqual({ what: 'share', tokens: ['b'.repeat(64)] })
    // Left since: let go of.
    await renewPush(api, [])
    expect(pushOnFor(ada.group)).toBe(false)
  })
})
