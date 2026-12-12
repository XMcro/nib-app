import { Group, groupRequests, Invite, inviteRequests } from '../../worker/group'
import { handleGroups, type GroupDeps } from '../../worker/groups'
import type { Claims } from '../../worker/jws'
import { FreeQuota, quotaRequests } from '../../worker/quota'
import { Subscriber, subscriberRequests } from '../../worker/subscriber'
import { sqlite } from '../../worker/testing'

/**
 * The writing groups' server itself (worker/groups and worker/group, on real SQLite), behind a `fetch`: what the
 * app's calls (groups/api) reach in tests, signed and checked as the Worker checks them, on the real clock. A
 * receipt is "plus" for Nib Plus, anything else for none. `seen`: every body the server was sent, to look for what
 * it should never be told. Test-only.
 */
export function fakeGroupServer() {
  const groups = new Map<string, Group>()
  const invites = new Map<string, Invite>()
  const subscribers = new Map<string, Subscriber>()
  const quotas = new Map<string, FreeQuota>()
  const subscriber: GroupDeps['subscriber'] = (key) => subscriberRequests(subscribers.get(key) ?? subscribers.set(key, new Subscriber(sqlite())).get(key)!)
  const invite: GroupDeps['invite'] = (id) => inviteRequests(invites.get(id) ?? invites.set(id, new Invite(sqlite())).get(id)!, Date.now, { alarm: async () => {} })
  // Notifications the server would have Apple send (worker/apns): to which devices, of what.
  const pushed: { what: string; tokens: string[] }[] = []
  const deps: GroupDeps = {
    group: (id) =>
      groupRequests(groups.get(id) ?? groups.set(id, new Group(sqlite())).get(id)!, Date.now, {
        alarm: async () => {},
        invite,
        subscriber,
        push: (devices, what) => void pushed.push({ what, tokens: devices.map((device) => device.token) }),
      }),
    invite,
    subscriber,
    quota: (key) => quotaRequests(quotas.get(key) ?? quotas.set(key, new FreeQuota(sqlite())).get(key)!, { alarm: async () => {} }),
    secret: 'a test secret',
    verify: async (jws): Promise<Claims> => {
      if (jws !== 'plus') throw new Error('not a receipt')
      return { originalTransactionId: 'a buyer', expiresAt: Date.now() + 30 * 86_400_000, purchasedAt: Date.now() - 86_400_000 } as Claims
    },
    off: false,
    blocked: [],
    now: Date.now,
  }
  const seen: string[] = []
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const request = new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'CF-Connecting-IP': '203.0.113.9' } })
    if (init?.body) seen.push(String(init.body))
    return handleGroups(request, deps)
  }) as typeof fetch
  return { fetcher, seen, groups, pushed }
}
