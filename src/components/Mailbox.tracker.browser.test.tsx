import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { cleanup, render, screen } from '@testing-library/react'
import '../index.css'
import { installTrustedTypes } from '../lib/trustedTypes'
import { readFeatures, setFeature } from '../lib/features'
import { Mailbox } from './Mailbox'

/**
 * 1.21.0's letter in the mailbox (lib/letters), whichever is the latest: the tracker's card's switch is Submissions'
 * own in Settings → Features (copy draft §49).
 */
vi.mock('../lib/letters', async (original) => {
  const real = await original<typeof import('../lib/letters')>()
  return { ...real, latestLetter: () => real.LETTER_1_21_0 }
})

// As the app's page is (lib/csp).
beforeAll(() => {
  const meta = document.createElement('meta')
  meta.httpEquiv = 'Content-Security-Policy'
  meta.content = "require-trusted-types-for 'script'"
  document.head.append(meta)
  installTrustedTypes()
})

beforeEach(async () => {
  localStorage.clear()
  await page.viewport(390, 844)
})
afterEach(() => {
  cleanup()
  document.body.replaceChildren()
})

const until = (check: () => void, timeout = 9000) => vi.waitFor(check, { timeout, interval: 50 })

/** The letter, opened before so a tap brings it out unfolded, with the tracker's card up: its switch. */
async function trackerSwitch(): Promise<HTMLElement> {
  localStorage.setItem('nib-letters-read', '["1.20.0","1.21.0"]')
  render(<Mailbox />)
  await userEvent.click(screen.getByRole('button', { name: 'Mailbox' }))
  const stage = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="A letter from Nib"]')!
  await until(() => expect(stage().querySelector('.post-flat [data-show="tracker"].live')).not.toBeNull())
  await userEvent.click(stage().querySelector<HTMLElement>('.post-flat [data-show="tracker"]')!)
  await until(() => expect(document.activeElement?.className).toBe('bk'))
  return stage().querySelector<HTMLElement>('[role="dialog"] .post-tsw')!
}

it('turns Submissions on and off from the tracker’s card, as Settings → Features has it', async () => {
  expect(readFeatures().submissions).toBe(false)
  const toggle = await trackerSwitch()
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  await userEvent.click(toggle)
  expect(readFeatures().submissions).toBe(true)
  await userEvent.click(toggle)
  expect(readFeatures().submissions).toBe(false)
})

it('shows Submissions on where it’s on already (the review of 19 December)', async () => {
  setFeature('submissions', true)
  const toggle = await trackerSwitch()
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  await userEvent.click(toggle)
  expect(readFeatures().submissions).toBe(false)
})
