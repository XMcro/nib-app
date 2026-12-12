import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANSWER_MS, groupsApi, GroupUnanswered, SLOWEST_UP } from './api'
import { fakeGroupServer } from './fakeServer'
import { createGroup, groupToMake, makeInvite, openGroup, previewInvite } from './index'

/**
 * A group's requests on a connection that doesn't answer (groups/api). On the owner's iPhone, build 64, the server
 * answered making a group in under a second each time, and the app went on waiting: for 25 seconds, and twice for as
 * long as it was left to (the server's own record of 12 December). Nothing gave up on a request, so a screen waiting
 * on one stayed as it was.
 */

type Sent = { method: string; path: string; time: string; signature: string; answered: boolean }

/**
 * The groups' server, with the answers `lost` picks never coming: the server takes the request all the same, and the
 * app's side of it waits until it's given up on, as a real one does.
 */
function lossy(lost: (sent: Sent, all: Sent[]) => boolean) {
  const server = fakeGroupServer()
  const sent: Sent[] = []
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string>
    const one: Sent = { method: init?.method ?? 'GET', path: new URL(String(url)).pathname, time: headers['X-Nib-Time'], signature: headers['X-Nib-Signature'], answered: true }
    sent.push(one)
    const answer = await server.fetcher(url, init)
    if (!lost(one, sent)) return answer
    one.answered = false
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
  }) as typeof fetch
  return { api: groupsApi('https://sync.test', fetcher), sent, server }
}

/**
 * Time moved on until `done` settles; how long that took, by the clock the app reads. Only while something waits on
 * the clock: while the work is the test's own (signing, sealing), the clock stands still, so what's measured is the
 * waiting alone.
 */
async function until<T>(done: Promise<T>): Promise<{ after: number; value?: T; error?: unknown }> {
  let settled: { value?: T; error?: unknown } | null = null
  done.then(
    (value) => (settled = { value }),
    (error: unknown) => (settled = { error }),
  )
  const from = Date.now()
  const started = performance.now()
  while (!settled && Date.now() - from < 300_000 && performance.now() - started < 10_000) {
    if (vi.getTimerCount() > 0) await vi.advanceTimersByTimeAsync(1000)
    await new Promise((resolve) => setImmediate(resolve))
  }
  if (!settled) throw new Error('never settled: waited on for good')
  return { after: Date.now() - from, ...(settled as { value?: T; error?: unknown }) }
}

const first = (method: string) => (one: Sent, all: Sent[]) => one.method === method && all.filter((other) => other.method === method).length === 1

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('a group’s request that gets no answer', () => {
  it('is given up on, not waited on for good', async () => {
    const { api, sent } = lossy(first('POST'))
    const making = await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))
    expect(making.error).toBeInstanceOf(GroupUnanswered)
    expect(making.after).toBeLessThanOrEqual(ANSWER_MS + 1000)
    // Making a group isn't sent again by itself: the screen that makes it sends the same group again (components/GroupsPanel).
    expect(sent.filter((one) => one.method === 'POST')).toHaveLength(1)
  })

  it('is sent again once where twice is the same as once: a read, signed afresh, and its second answer taken', async () => {
    const { api, sent } = lossy(first('GET'))
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const opened = await until(openGroup(api, ana))
    expect(opened.error).toBeUndefined()
    expect(opened.value!.members.map((one) => one.name)).toEqual(['Ana'])
    const reads = sent.filter((one) => one.method === 'GET')
    expect(reads.map((one) => one.answered)).toEqual([false, true])
    // The server takes a request once (worker/group `taken`), and only one signed lately: the same one sent again would be refused.
    expect(reads[1].signature).not.toBe(reads[0].signature)
    expect(Number(reads[1].time)).toBeGreaterThan(Number(reads[0].time))
  })

  it('a change sent again is taken, where it’s the same change: an invite made, its answer lost, is the one the owner has', async () => {
    const { api, sent, server } = lossy(first('PUT'))
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const invite = await until(makeInvite(api, ana))
    expect(invite.error).toBeUndefined()
    expect(sent.filter((one) => one.method === 'PUT').map((one) => one.answered)).toEqual([false, true])
    // The one the server has live is the one the owner was given: when it runs out, as both say it.
    expect((await until(openGroup(api, ana))).value!.invite).toBe(invite.value!.expiresAt)
    expect(server.groups.size).toBe(1)
  })

  it('unanswered twice, is given up on then: not asked for ever', async () => {
    const { api, sent } = lossy((one) => one.method === 'GET')
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const opened = await until(openGroup(api, ana))
    expect(opened.error).toBeInstanceOf(GroupUnanswered)
    expect(opened.after).toBeLessThanOrEqual(2 * ANSWER_MS + 1000)
    expect(sent.filter((one) => one.method === 'GET')).toHaveLength(2)
  })

  it('whose answer starts and never ends is given up on too', async () => {
    const server = fakeGroupServer()
    let reads = 0
    const api = groupsApi('https://sync.test', (async (url: string | URL | Request, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      if ((init?.method ?? 'GET') !== 'GET' || ++reads > 1) return answer
      // Its headers, and a body that never comes, ended only by being given up on.
      const body = new ReadableStream<Uint8Array>({ start: (controller) => init?.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))) })
      return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch)
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const opened = await until(openGroup(api, ana))
    expect(opened.error).toBeUndefined()
    expect(reads).toBe(2)
  })

  it('whose answer breaks off on the way is sent again, as one that never began is: not called too large', async () => {
    const server = fakeGroupServer()
    let reads = 0
    const api = groupsApi('https://sync.test', (async (url: string | URL | Request, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      if ((init?.method ?? 'GET') !== 'GET' || ++reads > 1) return answer
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => {
          controller.enqueue(new TextEncoder().encode('{"me":'))
          controller.error(new TypeError('Load failed'))
        },
      })
      return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch)
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const opened = await until(openGroup(api, ana))
    expect(opened.error).toBeUndefined()
    expect(reads).toBe(2)
  })

  it('whose answer is long in coming, but keeps coming, is waited on: the limit is on going quiet, not on its length', async () => {
    const server = fakeGroupServer()
    let reads = 0
    const api = groupsApi('https://sync.test', (async (url: string | URL | Request, init?: RequestInit) => {
      const answer = await server.fetcher(url, init)
      if ((init?.method ?? 'GET') !== 'GET') return answer
      reads++
      // The same answer, a byte at a time, each a little inside the limit after the last: far longer than the limit in all.
      const bytes = new Uint8Array(await answer.arrayBuffer()).slice(0)
      let at = 0
      // Ended by being given up on, as a real one is: without that, a limit on its whole length would pass this too.
      let ended = false
      const body = new ReadableStream<Uint8Array>({
        start: (controller) =>
          init?.signal?.addEventListener('abort', () => {
            ended = true
            controller.error(new DOMException('Aborted', 'AbortError'))
          }),
        pull: (controller) =>
          new Promise<void>((resolve) =>
            setTimeout(() => {
              if (ended) return resolve()
              if (at < 8) controller.enqueue(bytes.slice(at, ++at))
              else {
                controller.enqueue(bytes.slice(at))
                controller.close()
              }
              resolve()
            }, ANSWER_MS - 2000),
          ),
      })
      return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch)
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const opened = await until(openGroup(api, ana))
    expect(opened.error).toBeUndefined()
    expect(opened.after).toBeGreaterThan(5 * ANSWER_MS)
    expect(reads).toBe(1)
  })

  it('that carries a piece up is given as long as a slow connection takes to send it, and no longer', async () => {
    const waits: number[] = []
    const api = groupsApi('https://sync.test', ((_: string, init?: RequestInit) => {
      const from = Date.now()
      return new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () => {
          waits.push(Date.now() - from)
          reject(new DOMException('Aborted', 'AbortError'))
        }),
      )
    }) as typeof fetch)
    const who = { group: 'g'.repeat(22), member: 'a'.repeat(32), seed: (await groupToMake()).me.seed }
    const body = 'x'.repeat(1_500_000)
    const shared = await until(api.share(who, 'p'.repeat(22), { title: 't', body, jws: 'plus' }))
    expect(shared.error).toBeInstanceOf(GroupUnanswered)
    expect(waits).toHaveLength(2)
    for (const wait of waits) {
      expect(wait).toBeGreaterThanOrEqual(ANSWER_MS + body.length / SLOWEST_UP)
      expect(wait).toBeLessThan(ANSWER_MS + body.length / SLOWEST_UP + 2000)
    }
  })

  it('looking an invite up is given up on too, and asked once more', async () => {
    const server = fakeGroupServer()
    const looks: boolean[] = []
    const api = groupsApi('https://sync.test', (async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).includes('/v1/invites/')) return server.fetcher(url, init)
      looks.push(looks.length > 0)
      if (looks.length > 1) return server.fetcher(url, init)
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
    }) as typeof fetch)
    const ana = (await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }))).value!
    const invite = (await until(makeInvite(api, ana))).value!
    const found = await until(previewInvite(api, invite.code))
    expect(found.error).toBeUndefined()
    expect(found.value!.title).toBe('Thursdays')
    expect(looks).toEqual([false, true])
    // One that isn't there is said to be none, as before.
    expect((await until(api.lookup('n'.repeat(22)))).value).toBeNull()
  })

  it('made again with what it was first made with is the same group, with whatever names it’s given now', async () => {
    const { api, server } = lossy(first('POST'))
    const making = await groupToMake()
    expect((await until(createGroup(api, { title: 'Thursdays', name: 'Ana', jws: 'plus' }, making))).error).toBeInstanceOf(GroupUnanswered)
    const made = (await until(createGroup(api, { title: 'Fridays', name: 'Ana B', jws: 'plus' }, making))).value!
    expect(server.groups.size).toBe(1)
    const opened = (await until(openGroup(api, made))).value!
    expect(opened.title).toBe('Fridays')
    expect(opened.members.map((one) => one.name)).toEqual(['Ana B'])
  })
})
