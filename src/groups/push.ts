import { readJson, writeJson } from '../lib/jsonStorage'
import { reminderPlugin } from '../lib/reminders'
import type { GroupsApi } from './api'
import type { Membership } from './index'

/**
 * Notifications from writing groups (worker/apns), on this device, group by group: this device's token for Apple's
 * push service, which a group's server is given while they're on for it. Kept on this device only: each of the
 * writer's devices has its own token, and turns them on for itself. They say only what happened, never which group or
 * who: the server can't read either.
 */

const KEY = 'nib-group-push'
type Kept = { token: string; groups: string[] }

const kept = () => readJson<Kept | null>(KEY, null)

/** This device had no token to give: Nib's notifications are off (`denied`), or Apple gave it none. Not the group's server. */
export class PushRefused extends Error {
  readonly denied: boolean
  constructor(denied: boolean) {
    super(denied ? 'Notifications are off for Nib.' : 'This device has no token for notifications.')
    this.denied = denied
  }
}

const deviceToken = () =>
  reminderPlugin.pushToken().catch((error: unknown) => {
    throw new PushRefused((error as { code?: string }).code === 'denied')
  })

/** Whether they're on for this group, on this device. */
export const pushOnFor = (group: string) => kept()?.groups.includes(group) === true

/** On or off for a group, on this device. On asks for Nib's notifications the first time, and is refused (`PushRefused`) where this device can't have them. */
export async function setGroupPush(api: GroupsApi, membership: Membership, on: boolean) {
  const was = kept()
  if (on) {
    const { token, sandbox } = await deviceToken()
    await api.pushOn(membership, token, sandbox)
    writeJson(KEY, { token, groups: [...new Set([...(was?.groups ?? []), membership.group])] } satisfies Kept)
    return
  }
  // Already gone from the server, as for a device Apple said is gone: off here all the same.
  if (was) await api.pushOff(membership, was.token).catch(() => {})
  writeJson(KEY, { token: was?.token ?? '', groups: (was?.groups ?? []).filter((group) => group !== membership.group) } satisfies Kept)
}

/** As Nib opens: the token again for each group they're on for, as Apple can change it; one the writer has left, let go. */
export async function renewPush(api: GroupsApi, memberships: Membership[]) {
  const was = kept()
  if (!was || was.groups.length === 0) return
  const live = memberships.filter((membership) => was.groups.includes(membership.group))
  writeJson(KEY, { ...was, groups: live.map((membership) => membership.group) } satisfies Kept)
  if (live.length === 0) return
  const { token, sandbox } = await deviceToken()
  for (const membership of live) {
    if (token !== was.token) await api.pushOff(membership, was.token).catch(() => {})
    await api.pushOn(membership, token, sandbox)
  }
  writeJson(KEY, { token, groups: live.map((membership) => membership.group) } satisfies Kept)
}
