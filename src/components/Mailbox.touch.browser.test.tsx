import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen } from '@testing-library/react'
import '../index.css'
import { installTrustedTypes } from '../lib/trustedTypes'
import { latestLetter, LETTERS } from '../lib/letters'
import { Mailbox } from './Mailbox'

// As the iPhone and iPad app, which leaves a field under a sheet its keyboard (lib/holdUnder). In a file of its own:
// set for all of Mailbox.browser.test, it took the Mac's way through holdUnder out of that file's tests (the break
// test of the audit's fixes, 15 December).
vi.mock('../lib/platform', async (original) => ({ ...(await original<typeof import('../lib/platform')>()), touchApp: true }))

// The 1.20.0 letter, the one that comes as a parcel and asks whether to keep them (lib/letters), as when it was the latest.
while (latestLetter().version !== '1.20.0') LETTERS.pop()

// As the app's page is (lib/csp): text turns into HTML only through its policy, which refuses an element's innerHTML.
beforeAll(() => {
  const meta = document.createElement('meta')
  meta.httpEquiv = 'Content-Security-Policy'
  meta.content = "require-trusted-types-for 'script'"
  document.head.append(meta)
  installTrustedTypes()
})

let errors: string[] = []
const onError = (event: ErrorEvent) => errors.push(event.message)

beforeEach(async () => {
  localStorage.clear()
  await page.viewport(390, 844)
  errors = []
  window.addEventListener('error', onError)
})
afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  window.removeEventListener('error', onError)
  expect(errors).toEqual([])
})

const until = (check: () => void, timeout = 9000) => vi.waitFor(check, { timeout, interval: 50 })

describe('the mailbox on an iPhone', () => {
  // The audit of 15 December (D3): on an iPhone a tap leaves the focus where it was. With the library's search holding
  // the keyboard, the page was left within reach under the letter for as long as it was open.
  it('holds the page out of reach on an iPhone too, with a field of it holding the keyboard when the mailbox is tapped', async () => {
    const under = document.createElement('div')
    under.setAttribute('data-under-sheets', '')
    document.body.append(under)
    const search = document.createElement('input')
    under.append(search)
    render(<Mailbox />, { container: under.appendChild(document.createElement('div')) })
    search.focus()
    // As a finger's tap is there: a click that moves no focus.
    act(() => screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }).click())
    await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
    expect(under.hasAttribute('inert')).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(under.hasAttribute('inert')).toBe(false)
  }, 15000)
})
