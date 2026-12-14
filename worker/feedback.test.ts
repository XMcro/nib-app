import { describe, expect, it } from 'vitest'
import { FEEDBACK_MAX, FEEDBACK_MIN } from '../src/lib/reported'
import { ALERT_EVERY_MS, alertPhone, BUGS_PATH, Feedback, feedbackRequests, handleFeedback, IDEAS_PATH, INBOX_URL, MOST_KEPT, PER_DAY, PER_NETWORK, PER_WIDE } from './feedback'
import type { QuotaRequests } from './quota'
import { sqlite } from './testing'

const WORDS = 'A word count per chapter, please. '.repeat(6).trim()
const SECOND = 'And a second thought. '.repeat(10).trim()
const BODY = { text: `  ${WORDS}  `, device: 'ipad', version: '1.10.10' }
const KEY = 'the-owner-s-key'
const NOW = Date.UTC(2026, 10, 9, 15, 30)
const ORIGIN = 'https://sync.nibprivacy.com'

type Row = { id: number; day: string; device: string; version: string; text: string }
type BugRow = Row & { os: string | null; sync: number | null }

function server({ fails = false, key = KEY as string | undefined } = {}) {
  const feedback = new Feedback(sqlite())
  const requests = feedbackRequests(feedback)
  const inbox = fails ? { ...requests, add: async () => Promise.reject(new Error('no')) } : requests
  const used = new Map<string, number>()
  const names: string[] = []
  let alerts = 0
  let at = NOW
  const quota = (name: string): QuotaRequests => ({
    used: async () => ({ status: 200, body: { used: used.get(name) ?? 0 } }),
    spend: async (limit, refusal) => {
      names.push(name)
      const n = used.get(name) ?? 0
      if (n >= limit) return { status: 429, body: { error: refusal } }
      used.set(name, n + 1)
      return { status: 200, body: {} }
    },
    refund: async () => {
      names.push(name)
      used.set(name, (used.get(name) ?? 0) - 1)
      return { status: 200, body: {} }
    },
  })
  const deps = { inbox, alert: () => void alerts++, quota, secret: 'the-secret', key, now: () => at }
  const postTo = (path: string, body: unknown, ip = '198.51.100.7') =>
    handleFeedback(new Request(`${ORIGIN}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), deps)
  const post = (body: unknown, ip?: string) => postTo(IDEAS_PATH, body, ip)
  const postBug = (body: unknown, ip?: string) => postTo(BUGS_PATH, body, ip)
  const owner = (method: string, path: string, given: string | null = KEY) => handleFeedback(new Request(`${ORIGIN}${path}`, { method, headers: given === null ? {} : { Authorization: `Bearer ${given}` } }), deps)
  const read = async () => ((await (await owner('GET', '/v1/feedback/messages')).json()) as { messages: Row[] }).messages
  const readBugs = async () => ((await (await owner('GET', '/v1/feedback/bug-reports')).json()) as { messages: BugRow[] }).messages
  return { post, postBug, postTo, owner, read, readBugs, feedback, deps, used, names, alerts: () => alerts, later: (ms: number) => void (at += ms) }
}

describe('a feedback message', () => {
  it('is kept with the device, the version and the day, and nothing of who sent it', async () => {
    const { post, read, names } = server()
    expect((await post(BODY)).status).toBe(200)
    const messages = await read()
    expect(messages).toEqual([{ id: 1, day: '2026-11-09', device: 'ipad', version: '1.10.10', text: WORDS }])
    expect(JSON.stringify(messages) + names.join()).not.toContain('198.51.100.7')
  })

  it('sets off one alert, once it is safely kept', async () => {
    const { post, alerts } = server()
    await post(BODY)
    expect(alerts()).toBe(1)
  })

  it('takes only a known device and a real version', async () => {
    const { post, read } = server()
    expect((await post({ ...BODY, version: '1.0<script>' })).status).toBe(400)
    expect((await post({ ...BODY, device: 'pager' })).status).toBe(400)
    expect(await read()).toEqual([])
  })

  it('has to say something and not too much', async () => {
    const { post, read } = server()
    expect((await post({ ...BODY, text: '   hi   ' })).status).toBe(400)
    expect((await post({ ...BODY, text: 'x'.repeat(FEEDBACK_MIN - 1) })).status).toBe(400)
    expect((await post({ ...BODY, text: 'x'.repeat(FEEDBACK_MAX + 1) })).status).toBe(400)
    expect((await post({ ...BODY, text: 12345678901 })).status).toBe(400)
    expect(await read()).toEqual([])
  })

  // It had to be 200 characters, which kept out a short bug report; now only the first message's two weeks of Plus
  // wait for 200, and the app gives them (the owner's decision on the audit of 2026-11-29, Medium 5). A Nib from
  // before, which sends 200 or more, is taken as it was; and short ones meet the same limits for the day.
  it('takes a short one, past a word, and one of 200 or more from a Nib from before, under the same limits', async () => {
    const { post, read } = server()
    expect(FEEDBACK_MIN).toBe(10)
    expect((await post({ ...BODY, text: 'Crashes!' })).status).toBe(400)
    expect((await post({ ...BODY, text: '  Sync fails  ' })).status).toBe(200)
    expect((await post({ ...BODY, text: 'x'.repeat(200), version: '1.10.16' })).status).toBe(200)
    expect((await read()).map(({ text, version }) => [text, version])).toEqual([
      ['x'.repeat(200), '1.10.16'],
      ['Sync fails', '1.10.10'],
    ])
    for (let i = 2; i < PER_NETWORK; i++) expect((await post({ ...BODY, text: 'Sync fails' })).status).toBe(200)
    expect((await post({ ...BODY, text: 'Sync fails' })).status).toBe(429)
  })

  it('is refused past a network’s limit for the day, with no alert', async () => {
    const { post, read, alerts } = server()
    for (let i = 0; i < PER_NETWORK; i++) expect((await post(BODY)).status).toBe(200)
    const refused = await post(BODY)
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: 'Too many messages from here today. Please try again tomorrow.' })
    expect(await read()).toHaveLength(PER_NETWORK)
    expect(alerts()).toBe(1)
  })

  it('is refused past the wider network’s limit in the same words, from here', async () => {
    const { post } = server()
    for (let i = 0; i < PER_WIDE; i++) expect((await post(BODY, `198.51.100.${i}`)).status).toBe(200)
    const refused = await post(BODY, '198.51.100.250')
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: 'Too many messages from here today. Please try again tomorrow.' })
  })

  it('is taken from 500 people a day, all told, as a newsletter brings them, and past that says the inbox is full, not that they sent too many', async () => {
    const { post, read } = server()
    const someone = (i: number) => `203.${Math.floor(i / 256)}.${i % 256}.7`
    for (let i = 0; i < 500; i++) expect((await post(BODY, someone(i))).status).toBe(200)
    const refused = await post(BODY, someone(500))
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: 'So many people have written today that Nib’s inbox is full. Please try again tomorrow.' })
    expect(await read()).toHaveLength(500)
  })

  it('sets off no more than one alert an hour, however many are kept', async () => {
    const { post, read, alerts, later } = server()
    for (let i = 0; i < 3; i++) await post(BODY, `198.51.100.${i}`)
    later(ALERT_EVERY_MS - 1)
    await post(BODY, '198.51.100.9')
    expect(alerts()).toBe(1)
    later(1)
    await post(BODY, '198.51.100.10')
    expect(alerts()).toBe(2)
    expect(await read()).toHaveLength(5)
  })

  it('that could not be kept says so, sets off no alert, and does not count against the limit', async () => {
    const { post, used, alerts } = server({ fails: true })
    expect((await post(BODY)).status).toBe(502)
    expect(alerts()).toBe(0)
    expect([...used.values()].every((n) => n === 0)).toBe(true)
  })

  // Kept until deleted, so a flood can't grow without end.
  it('is refused once as many as the inbox holds are waiting, and goes in again when one is deleted', async () => {
    const { post, owner, feedback, alerts } = server()
    for (let i = 0; i < MOST_KEPT; i++) feedback.add('a message', 'mac', '1.10.10', '2026-11-09')
    const refused = await post(BODY)
    expect(refused.status).toBe(503)
    expect(await refused.json()).toEqual({ error: 'Nib’s inbox is full until its messages have been read. Please try again in a day or two.' })
    expect(alerts()).toBe(0)
    await owner('DELETE', '/v1/feedback/messages/1')
    expect((await post(BODY)).status).toBe(200)
  })

  // Full, it's refused again until its messages are read: a place given back each time let one network's tries
  // never run out, each reaching four objects (the audit of 2026-11-29, Low 19). Given back only when the inbox
  // couldn't be reached, as above.
  it('counts a try against the day’s limit when the inbox is full, so one network’s tries end', async () => {
    const { post, feedback } = server()
    for (let i = 0; i < MOST_KEPT; i++) feedback.add('a message', 'mac', '1.10.10', '2026-11-09')
    const statuses = []
    for (let i = 0; i < PER_NETWORK + 2; i++) statuses.push((await post(BODY)).status)
    expect(statuses).toEqual([...Array(PER_NETWORK).fill(503), 429, 429])
  })

  // The check of the 30 November fixes: each try at a full inbox also took one of everyone's 500 a day, so tries
  // from a hundred networks left everyone refused till midnight, the inbox read and emptied or not.
  it('counts a try at a full inbox against where it came from, and not against everyone’s day', async () => {
    const { post, feedback, used, owner } = server()
    for (let i = 0; i < MOST_KEPT; i++) feedback.add('a message', 'mac', '1.10.10', '2026-11-09')
    for (let i = 0; i < 40; i++) expect((await post(BODY, `198.51.${i}.7`)).status).toBe(503)
    expect(used.get('feedback everyone') ?? 0).toBe(0)
    await owner('DELETE', '/v1/feedback/messages/1')
    expect((await post(BODY, '203.0.113.9')).status).toBe(200)
    expect(used.get('feedback everyone')).toBe(1)
  })

  it('cannot be sent from a page on another site, which can only post text/plain unasked', async () => {
    const { deps, read } = server()
    const response = await handleFeedback(new Request(`${ORIGIN}/v1/feedback`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://evil.example' }, body: JSON.stringify(BODY) }), deps)
    expect(response.status).toBe(415)
    expect(await read()).toEqual([])
  })
})

describe('the alert', () => {
  const CIPHER = '0123456789abcdef0123456789abcdef'
  const encoder = new TextEncoder()

  async function sent(respond: () => Promise<Response>, cipher = CIPHER) {
    const calls: { url: string; init: RequestInit }[] = []
    await alertPhone({ device: 'the-device', cipher }, async (url, init) => {
      calls.push({ url: String(url), init: init! })
      return respond()
    })
    return calls
  }
  const ok = async () => new Response('{"code":200}')
  const fields = (call: { init: RequestInit }) => JSON.parse(String(call.init.body)) as { device_key: string; ciphertext: string; iv: string }

  /** As the Bark app opens one: the key's and iv's own characters as bytes, and the tag after the text. */
  async function opened(call: { init: RequestInit }, cipher = CIPHER) {
    const { ciphertext, iv } = fields(call)
    const key = await crypto.subtle.importKey('raw', encoder.encode(cipher), 'AES-GCM', false, ['decrypt'])
    const bytes = Uint8Array.from(atob(ciphertext), (char) => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: encoder.encode(iv) }, key, bytes)))
  }

  it('goes to Bark sealed, with the key, the iv and the sealed text and nothing else', async () => {
    const [call] = await sent(ok)
    expect(call.url).toBe('https://api.day.app/push')
    expect(call.init.method).toBe('POST')
    expect(Object.keys(fields(call)).sort()).toEqual(['ciphertext', 'device_key', 'iv'])
    expect(fields(call).device_key).toBe('the-device')
    expect(String(call.init.body)).not.toMatch(/waiting|Nib feedback|inbox/)
  })

  it('opens, for the Bark app, to one fixed sentence and the link to the private page', async () => {
    expect(await opened((await sent(ok))[0])).toEqual({ title: 'Nib feedback', body: 'A new message is waiting.', url: INBOX_URL })
  })

  it('can’t be opened with another key', async () => {
    await expect(opened((await sent(ok))[0], 'ffffffffffffffffffffffffffffffff')).rejects.toThrow()
  })

  // The app takes the iv's characters as its bytes, and wants exactly 12 for GCM.
  it('has a new iv of 12 characters each time, so no two look alike', async () => {
    const [[one], [two]] = await Promise.all([sent(ok), sent(ok)])
    expect(fields(one).iv).toMatch(/^[\w-]{12}$/)
    expect(fields(one).iv).not.toBe(fields(two).iv)
    expect(fields(one).ciphertext).not.toBe(fields(two).ciphertext)
  })

  it('takes nothing but the keys, so no words can be handed to it', () => {
    expect(alertPhone.length).toBe(1)
  })

  it.each([
    ['refused', async () => new Response('{"code":400}', { status: 400 })],
    ['unreachable', async () => Promise.reject(new TypeError('network'))],
  ])('fails quietly when the service is %s: the message is already kept', async (_, respond) => {
    await expect(sent(respond)).resolves.toHaveLength(1)
  })

  it('fails quietly, sending nothing, with a key of the wrong length', async () => {
    await expect(sent(ok, 'too short')).resolves.toHaveLength(0)
  })
})

describe('reading them', () => {
  it.each([
    ['no key', null],
    ['the wrong key', 'guess'],
  ])('is not found with %s', async (_, given) => {
    const { post, owner, read } = server()
    await post(BODY)
    const list = await owner('GET', '/v1/feedback/messages', given)
    expect(list.status).toBe(404)
    expect(await list.text()).not.toContain('word count')
    expect((await owner('DELETE', '/v1/feedback/messages/1', given)).status).toBe(404)
    expect(await read()).toHaveLength(1)
  })

  it('is not found for anyone while the Worker has no key', async () => {
    const { owner } = server({ key: undefined })
    expect((await owner('GET', '/v1/feedback/messages', 'undefined')).status).toBe(404)
  })

  it('lists the newest first', async () => {
    const { post, read } = server()
    await post(BODY)
    await post({ ...BODY, text: SECOND })
    expect((await read()).map((message) => message.text)).toEqual([SECOND, WORDS])
  })

  it('deletes the one asked for and no other', async () => {
    const { post, owner, read } = server()
    await post(BODY)
    await post({ ...BODY, text: SECOND })
    expect((await owner('DELETE', '/v1/feedback/messages/1')).status).toBe(204)
    expect((await read()).map((message) => message.id)).toEqual([2])
  })

  // After a flood, a thousand Deletes by hand is no way to get the inbox back.
  it('deletes all it was shown at the owner’s word, and none that came since', async () => {
    const { post, owner, read } = server()
    for (let i = 0; i < 3; i++) await post(BODY, `198.51.100.${i}`)
    expect((await owner('DELETE', '/v1/feedback/messages?through=2')).status).toBe(204)
    expect((await read()).map((message) => message.id)).toEqual([3])
  })

  it.each(['/v1/feedback/messages', '/v1/feedback/messages?through=', '/v1/feedback/messages?through=abc', '/v1/feedback/messages?through=-1', '/v1/feedback/messages?through=1.5'])('deletes nothing for %s', async (path) => {
    const { post, owner, read } = server()
    await post(BODY)
    expect((await owner('DELETE', path)).status).toBe(404)
    expect(await read()).toHaveLength(1)
  })

  it('deletes none of them for anyone without the key', async () => {
    const { post, owner, read } = server()
    await post(BODY)
    expect((await owner('DELETE', '/v1/feedback/messages?through=1', 'not-the-key')).status).toBe(404)
    expect(await read()).toHaveLength(1)
  })

  it.each(['/v1/feedback/messages/abc', '/v1/feedback/messages/1/2', '/v1/feedback/messages/0', '/v1/feedback/messages/-1', '/v1/feedback/messages/'])('deletes nothing for %s', async (path) => {
    const { post, owner, read } = server()
    await post(BODY)
    expect((await owner('DELETE', path)).status).toBe(404)
    expect(await read()).toHaveLength(1)
  })
})

describe('the private page', () => {
  const page = async (ask = server()) => ask.owner('GET', '/v1/feedback/inbox', null)

  it('opens without a key and holds no message', async () => {
    const ask = server()
    await ask.post(BODY)
    const response = await page(ask)
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('text/html')
    expect(await response.text()).not.toContain('word count')
  })

  // What's shown was written by anyone at all.
  it('can run only its own script, and puts a message on the page only as text', async () => {
    const response = await page()
    const csp = response.headers.get('Content-Security-Policy')!
    const nonce = /script-src 'nonce-([^']+)'/.exec(csp)![1]
    const html = await response.text()
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("connect-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(html).toContain(`<script nonce="${nonce}">`)
    expect(html).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/)
    expect(html).toContain('.textContent = message.text')
  })

  it('has a new nonce each time, is never stored, and is left out of search', async () => {
    const [one, two] = await Promise.all([page(), page()])
    expect(one.headers.get('Content-Security-Policy')).not.toBe(two.headers.get('Content-Security-Policy'))
    expect(one.headers.get('Cache-Control')).toBe('no-store')
    expect(one.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(one.headers.get('Referrer-Policy')).toBe('no-referrer')
  })

  it('is not found under any other path or method', async () => {
    const { owner } = server()
    expect((await owner('POST', '/v1/feedback/inbox')).status).toBe(404)
    expect((await owner('GET', '/v1/feedback/other')).status).toBe(404)
    expect((await owner('GET', '/v1/feedback')).status).toBe(404)
  })
})

describe('a bug report', () => {
  const BUG = { text: 'Export to PDF stops halfway on a long note.', device: 'iphone', version: '1.10.17' }

  it('can be a sentence, and is kept apart from the ideas', async () => {
    const { postBug, read, readBugs } = server()
    expect((await postBug(BUG)).status).toBe(200)
    expect(await readBugs()).toEqual([{ id: 1, day: '2026-11-09', device: 'iphone', version: '1.10.17', text: BUG.text, os: null, sync: null }])
    expect(await read()).toEqual([])
  })

  it('keeps the system details its writer chose to add, and nothing else', async () => {
    const { postBug, readBugs } = server()
    expect((await postBug({ ...BUG, details: { os: '18.2', sync: true } })).status).toBe(200)
    expect((await postBug({ ...BUG, details: { os: '18.2', sync: true, model: 'iPhone16,2' } })).status).toBe(400)
    expect((await postBug({ ...BUG, details: { os: 'iOS <b>', sync: true } })).status).toBe(400)
    expect((await postBug({ ...BUG, details: { os: '18.2', sync: 'yes' } })).status).toBe(400)
    expect(await readBugs()).toMatchObject([{ os: '18.2', sync: 1 }])
  })

  it('needs as many characters as an idea does, and no more', async () => {
    const { postBug, readBugs } = server()
    expect((await postBug({ ...BUG, text: 'x'.repeat(FEEDBACK_MIN - 1) })).status).toBe(400)
    expect(await readBugs()).toEqual([])
    expect((await postBug({ ...BUG, text: 'x'.repeat(FEEDBACK_MIN) })).status).toBe(200)
    expect(await readBugs()).toHaveLength(1)
  })

  it('is the only kind that brings details, and only at its own address', async () => {
    const { post, postTo, read } = server()
    expect((await post({ ...BODY, details: { os: '18.2', sync: false } })).status).toBe(400)
    expect((await postTo('/v1/feedback/love-letters', BUG)).status).toBe(404)
    expect(await read()).toEqual([])
  })

  it('is an idea when sent to the ideas address, whatever its body says', async () => {
    const { post, read, readBugs } = server()
    expect((await post({ ...BODY, kind: 'bug' })).status).toBe(200)
    expect(await read()).toHaveLength(1)
    expect(await readBugs()).toEqual([])
  })

  // So a Worker or an open inbox page from before bugs, which only knows the ideas' address, can never delete one unseen.
  it('is deleted only at its own address, and deleting ideas leaves it', async () => {
    const { post, postBug, owner, read, readBugs } = server()
    await post(BODY)
    await postBug(BUG)
    await postBug({ ...BUG, text: `${BUG.text} Again.` })
    expect((await owner('DELETE', '/v1/feedback/messages/1')).status).toBe(204)
    expect((await owner('DELETE', '/v1/feedback/messages?through=9')).status).toBe(204)
    expect(await read()).toEqual([])
    expect((await readBugs()).map((bug) => bug.id)).toEqual([2, 1])
    expect((await owner('DELETE', '/v1/feedback/bug-reports/1')).status).toBe(204)
    expect((await readBugs()).map((bug) => bug.id)).toEqual([2])
    expect((await owner('DELETE', '/v1/feedback/bug-reports?through=2')).status).toBe(204)
    expect(await readBugs()).toEqual([])
  })

  it('is read and deleted by no one without the key', async () => {
    const { postBug, owner, readBugs } = server()
    await postBug(BUG)
    expect((await owner('GET', '/v1/feedback/bug-reports', 'not-the-key')).status).toBe(404)
    expect((await owner('DELETE', '/v1/feedback/bug-reports/1', 'not-the-key')).status).toBe(404)
    expect((await owner('DELETE', '/v1/feedback/bug-reports?through=1', null)).status).toBe(404)
    expect(await readBugs()).toHaveLength(1)
  })

  // Both kinds took from the one 500 a day for everyone, so a flood of ideas from enough networks kept every bug
  // report out till midnight (the audit of 2026-12-12, S7).
  it('has a day’s limit for everyone of its own, so a flood of ideas can’t keep bug reports out, nor bug reports ideas', async () => {
    const someone = (i: number) => `203.${Math.floor(i / 256)}.${i % 256}.7`
    const full = { error: 'So many people have written today that Nib’s inbox is full. Please try again tomorrow.' }
    const ideas = server()
    for (let i = 0; i < PER_DAY; i++) expect((await ideas.post(BODY, someone(i))).status).toBe(200)
    expect((await ideas.post(BODY, someone(PER_DAY))).status).toBe(429)
    expect((await ideas.postBug(BUG, someone(PER_DAY + 1))).status).toBe(200)
    const bugs = server()
    for (let i = 0; i < PER_DAY; i++) expect((await bugs.postBug(BUG, someone(i))).status).toBe(200)
    const refused = await bugs.postBug(BUG, someone(PER_DAY))
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual(full)
    expect((await bugs.post(BODY, someone(PER_DAY + 1))).status).toBe(200)
  })

  it('at a full inbox, gives back its own place in everyone’s day', async () => {
    const { postBug, feedback, used } = server()
    for (let i = 0; i < MOST_KEPT; i++) feedback.add('a bug', 'mac', '1.10.10', '2026-11-09', 'bug')
    expect((await postBug(BUG)).status).toBe(503)
    expect([...used.entries()].filter(([name]) => name.endsWith('everyone')).every(([, n]) => n === 0)).toBe(true)
  })

  // As a Worker from before bugs counts only its ideas, so it and this one agree on whether there's room.
  it('is counted toward MOST_KEPT apart from the ideas', async () => {
    const { post, postBug, feedback } = server()
    for (let i = 0; i < MOST_KEPT; i++) feedback.add('a message', 'mac', '1.10.10', '2026-11-09')
    expect((await post(BODY)).status).toBe(503)
    expect((await postBug(BUG)).status).toBe(200)
    for (let i = 1; i < MOST_KEPT; i++) feedback.add('a bug', 'mac', '1.10.10', '2026-11-09', 'bug')
    expect((await postBug(BUG, '198.51.100.8')).status).toBe(503)
  })
})

describe('the ideas table', () => {
  it('stays just as a Worker from before bugs reads it', () => {
    const sql = sqlite()
    sql.run('CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, device TEXT NOT NULL, version TEXT NOT NULL, text TEXT NOT NULL)')
    sql.run("INSERT INTO messages (day, device, version, text) VALUES ('2026-11-01', 'mac', '1.10.10', 'older')")
    const feedback = new Feedback(sql)
    feedback.add('A bug, kept elsewhere.', 'iphone', '1.10.17', '2026-11-09', 'bug', { os: '18.2', sync: true })
    expect(sql.all('PRAGMA table_info(messages)').map((column) => column.name)).toEqual(['id', 'day', 'device', 'version', 'text'])
    expect(feedback.list()).toEqual([{ id: 1, day: '2026-11-01', device: 'mac', version: '1.10.10', text: 'older' }])
  })
})
