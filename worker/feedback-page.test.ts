// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INBOX_PAGE } from './feedback-page'

/** The owner's inbox page, its own script run in a page of its own markup, the server a stand-in. */

type Sent = { url: string; method: string; auth: string | null }
const IDEAS = [{ id: 2, day: '2026-12-10', device: 'mac', version: '1.10.17', text: 'A word count per chapter.' }, { id: 1, day: '2026-12-09', device: 'iphone', version: '1.10.17', text: 'Folders in folders.' }]
const BUGS = [{ id: 1, day: '2026-12-10', device: 'ipad', version: '1.10.17', text: 'Export stops halfway.', os: '27.1', sync: 1 }]
const list = (messages: unknown[]) => new Response(JSON.stringify({ messages }), { status: 200 })
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}
const state = () => document.getElementById('state')!.textContent
const wrong = () => !document.getElementById('wrong')!.hidden

async function open(answer: (sent: Sent) => Response | Promise<Response>) {
  const sent: Sent[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const one = { url, method: init.method ?? 'GET', auth: new Headers(init.headers).get('Authorization') }
    sent.push(one)
    return answer(one)
  })
  vi.stubGlobal('confirm', () => true)
  localStorage.setItem('nib-feedback-key', 'the-key')
  const page = new DOMParser().parseFromString(INBOX_PAGE, 'text/html')
  document.body.innerHTML = page.body.innerHTML
  new Function(page.querySelector('script')!.textContent!)()
  await settle()
  return sent
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the inbox page', () => {
  it('shows bugs and ideas, each said to be which, a bug with what its writer added', async () => {
    await open(({ url }) => list(url.includes('bug-reports') ? BUGS : IDEAS))
    expect(state()).toBe('3 messages.')
    expect([...document.querySelectorAll('#messages li')].map((item) => item.textContent)).toEqual([
      expect.stringContaining('Bug, iPad, Nib 1.10.17, iPadOS 27.1, sync on, 2026-12-10'),
      expect.stringContaining('Idea, Mac, Nib 1.10.17, 2026-12-10'),
      expect.stringContaining('Idea, iPhone, Nib 1.10.17, 2026-12-09'),
    ])
  })

  // The independent check of the rebuilt bug reports: the reload after the deletes went with no key, was refused, and
  // the page said the key was wrong.
  it('asks for nothing more, and calls no key wrong, if the key is forgotten while Delete all is at work', async () => {
    const waiting: (() => void)[] = []
    const finish = () => waiting.forEach((done) => done())
    const sent = await open(({ url, method }) => (method === 'DELETE' ? new Promise((resolve) => waiting.push(() => resolve(new Response(null, { status: 204 })))) : list(url.includes('bug-reports') ? BUGS : IDEAS)))
    document.getElementById('clear')!.click()
    await settle()
    document.getElementById('lock')!.click()
    const before = sent.length
    expect(waiting).toHaveLength(2)
    finish()
    await settle()
    expect(sent.slice(before)).toEqual([])
    expect(sent.every((one) => one.auth === 'Bearer the-key')).toBe(true)
    expect(wrong()).toBe(false)
  })

  it('says what’s left is shown only when it is: not over a reload that couldn’t reach the server', async () => {
    let reachable = true
    let deleted = false
    const sent = await open(({ url, method }) => {
      if (method === 'DELETE') {
        deleted = true
        return new Response(null, { status: url.includes('bug-reports') ? 502 : 204 })
      }
      return reachable ? list(url.includes('bug-reports') ? BUGS : deleted ? [] : IDEAS) : new Response(null, { status: 502 })
    })
    document.getElementById('clear')!.click()
    await settle()
    expect(sent.filter((one) => one.method === 'DELETE').map((one) => one.url)).toEqual(['/v1/feedback/messages?through=2', '/v1/feedback/bug-reports?through=1'])
    expect(state()).toBe('Not all of them deleted. What’s still here is shown: please try again.')
    expect(document.querySelectorAll('#messages li')).toHaveLength(1)
    reachable = false
    document.getElementById('clear')!.hidden = false
    document.getElementById('clear')!.click()
    await settle()
    expect(state()).toBe('Can’t reach the server. Reload to try again.')
  })
})
