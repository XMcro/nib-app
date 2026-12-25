import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen } from '@testing-library/react'
import '../index.css'
import { installTrustedTypes } from '../lib/trustedTypes'
import { latestLetter, LETTERS, setLetters } from '../lib/letters'
import { Mailbox } from './Mailbox'

// Which device this is, for the one thing here that asks: how large the letter may be.
const device = vi.hoisted(() => ({ kind: 'iphone' }))
vi.mock('../lib/platform', async (original) => ({ ...(await original<typeof import('../lib/platform')>()), deviceKind: () => device.kind }))

// The 1.20.0 letter, the one that comes as a parcel and asks whether to keep them (lib/letters), as when it was the latest.
while (latestLetter().version !== '1.20.0') LETTERS.pop()

/**
 * The mailbox with the real letter in it (lib/post): opened, it no longer waits; what's switched in the letter is what
 * Settings has; and all of it is as it was left when Nib is opened again (here, the mailbox drawn afresh).
 */


// As the app's page is (lib/csp): text turns into HTML only through its policy, which refuses an element's innerHTML.
// Set for this file's page alone.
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

const stage = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="A letter from Nib"]')
const inStage = <T extends HTMLElement>(selector: string) => stage()?.querySelector<T>(selector) ?? null
const keep = (name: 'Keep them on' | 'Turn off') => [...(stage()?.querySelectorAll<HTMLElement>('.post-keep button') ?? [])].find((button) => button.textContent === name)!
const until = (check: () => void, timeout = 9000) => vi.waitFor(check, { timeout, interval: 50 })

/** Opened from the mailbox, untied by keyboard, and read to its end. */
async function openParcel() {
  await userEvent.click(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }))
  await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
  await userEvent.keyboard('{Enter}')
  await until(() => expect(localStorage.getItem('nib-letters-read')).toBe('["1.20.0"]'))
  await until(() => expect(Number(getComputedStyle(inStage('.post-keep')!).opacity)).toBe(1))
}

/** The ribbon's Show me card, once it has landed (its Back then has the focus): its switch. */
async function ribbonSwitch(): Promise<HTMLElement> {
  await userEvent.click(inStage('.post-flat [data-show="ribbon"]')!)
  await until(() => expect(document.activeElement?.className).toBe('bk'))
  return inStage('[role="dialog"] .post-tsw')!
}

describe('the mailbox', () => {
  it('holds the 1.20.0 parcel till it’s opened, and what’s chosen in it stays chosen', async () => {
    const first = render(<Mailbox />)
    await openParcel()

    // The ribbon's own switch, off to start, as Settings → Writing has it.
    const ribbon = await ribbonSwitch()
    expect(ribbon.getAttribute('aria-checked')).toBe('false')
    await userEvent.click(ribbon)
    expect(localStorage.getItem('nib-ribbon')).toBe('on')
    await userEvent.keyboard('{Escape}')
    await until(() => expect(inStage('[role="dialog"]')).toBeNull())

    await userEvent.click(keep('Keep them on'))
    expect(localStorage.getItem('nib-letters')).toBe('on')

    await userEvent.click(inStage('[aria-label="Close"]')!)
    expect(stage()).toBeNull()
    const box = screen.getByRole('button', { name: 'Mailbox' })
    expect(document.activeElement).toBe(box)

    // Opened again, as after a relaunch: nothing waits; the letter comes again unfolded, as it was answered.
    first.unmount()
    render(<Mailbox />)
    await userEvent.click(screen.getByRole('button', { name: 'Mailbox' }))
    await until(() => expect(inStage('.post-flat')).not.toBeNull())
    expect(keep('Keep them on').getAttribute('aria-checked')).toBe('true')
    expect(inStage('.post-seal')).not.toBeNull() // pressed beside the signature
    expect((await ribbonSwitch()).getAttribute('aria-checked')).toBe('true')
    await userEvent.keyboard('{Escape}')
    await until(() => expect(inStage('[role="dialog"]')).toBeNull())

    // Turned off in the letter: closed, the mailbox goes, and Settings' switch brings it back, with nothing waiting.
    await userEvent.click(keep('Turn off'))
    expect(localStorage.getItem('nib-letters')).toBe('off')
    await userEvent.keyboard('{Escape}')
    expect(stage()).toBeNull()
    expect(screen.queryByRole('button', { name: /Mailbox/ })).toBeNull()
    act(() => setLetters(true))
    expect(screen.getByRole('button', { name: 'Mailbox' })).toBeTruthy()
  }, 30000)

  it('keeps the parcel waiting if it’s closed before it’s untied', async () => {
    render(<Mailbox />)
    await userEvent.click(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }))
    await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
    await userEvent.keyboard('{Escape}')
    expect(stage()).toBeNull()
    expect(localStorage.getItem('nib-letters-read')).toBeNull()
    expect(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' })).toBeTruthy()
  }, 15000)

  // The Mac check of 15 December: with a Show me card open over the letter, VoiceOver was given the library behind it.
  // The page under it is held out of reach as under a sheet (lib/holdUnder), and comes back with the mailbox focused.
  it('holds the library and the writing out of reach while the letter is open', async () => {
    const under = document.createElement('div')
    under.setAttribute('data-under-sheets', '')
    document.body.append(under)
    render(<Mailbox />, { container: under })
    await userEvent.click(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }))
    await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
    expect(under.hasAttribute('inert')).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(stage()).toBeNull()
    expect(under.hasAttribute('inert')).toBe(false)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Mailbox: a parcel is waiting')
  }, 15000)

  // (D4) The letter comes most of a second after the tap, the door opening first: it was laid over whatever had come up
  // meanwhile (today's coins, Settings, a note opened on a phone).
  it('stays in its box if something else has the screen by the time its door is open, and opens at the next tap', async () => {
    render(<Mailbox />)
    await userEvent.click(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }))
    const sheet = document.createElement('div')
    sheet.setAttribute('role', 'dialog')
    sheet.setAttribute('aria-modal', 'true')
    document.body.append(sheet)
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(stage()).toBeNull()
    sheet.remove()
    await userEvent.click(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }))
    await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
  }, 20000)

  it('shows the parcel in the box only while it waits', async () => {
    render(<Mailbox />)
    const mail = () => screen.getByRole('button', { name: /Mailbox/ }).querySelectorAll<SVGGElement>('[data-mail]')
    expect([...mail()].every((group) => group.style.display === '')).toBe(true)
    localStorage.setItem('nib-letters-read', '["1.20.0"]')
    cleanup()
    render(<Mailbox />)
    expect([...mail()].every((group) => group.style.display === 'none')).toBe(true)
  })

  // Asked 15 December: at rest the mailbox looked the same whether or not anything waited in it.
  describe('while a parcel waits', () => {
    const box = () => screen.getByRole('button', { name: /Mailbox/ })
    /** The door's outline, as the icon's units: its highest point is y 1.3 shut, and 12.3 (its hinge) lying open. */
    const doorTop = () => Math.min(...[...box().querySelector('svg > path[data-door]')!.getAttribute('d')!.matchAll(/[\d.-]+ ([\d.-]+)/g)].map((point) => Number(point[1])))
    /** How far left of where it sits in the box the mail is drawn, in the icon's units: 0 inside, 4.4 all the way out. */
    const out = () => 6.1 + 4.4 - Number(/translate\(([\d.-]+)/.exec(box().querySelector('svg > g [data-mail]')!.getAttribute('transform')!)![1])

    it('rests with its door down and the parcel part of the way out, from the first frame', async () => {
      render(<Mailbox />)
      expect(doorTop()).toBeCloseTo(12.3, 1)
      expect(out()).toBeGreaterThan(1.5)
      expect(out()).toBeLessThan(3.5)
      // Out past the front of the box, where nothing hides it: the front's left side is at 4.5.
      const svg = box().querySelector('svg')!.getBoundingClientRect()
      const mail = box().querySelector('svg > g [data-mail] rect')!.getBoundingClientRect()
      expect((mail.left - svg.left) / (svg.width / 24)).toBeLessThan(4)
    })

    it('is shut, with nothing showing, once the parcel has been read', () => {
      localStorage.setItem('nib-letters-read', '["1.20.0"]')
      render(<Mailbox />)
      expect(doorTop()).toBeCloseTo(1.3, 1)
      expect(box().querySelector<SVGGElement>('svg > g [data-mail]')!.style.display).toBe('none')
    })

    it('slides the parcel the rest of the way out under a pointer, and back to where it rested when it leaves', async () => {
      render(<Mailbox />)
      const rested = out()
      await userEvent.hover(box())
      await until(() => expect(out()).toBeGreaterThan(4.3))
      expect(doorTop()).toBeCloseTo(12.3, 1)
      await userEvent.unhover(box())
      await until(() => expect(out()).toBeCloseTo(rested, 1))
      expect(doorTop()).toBeCloseTo(12.3, 1)
    })

    it('rests the same way with motion reduced', () => {
      document.documentElement.dataset.motion = 'none'
      try {
        render(<Mailbox />)
        expect(doorTop()).toBeCloseTo(12.3, 1)
        expect(out()).toBeGreaterThan(1.5)
        localStorage.setItem('nib-letters-read', '["1.20.0"]')
        cleanup()
        render(<Mailbox />)
        expect(doorTop()).toBeCloseTo(1.3, 1)
      } finally {
        delete document.documentElement.dataset.motion
      }
    })

    it('shuts its door once the parcel is out and being read, and rests open again if it’s closed unread', async () => {
      render(<Mailbox />)
      await userEvent.click(box())
      await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
      await until(() => expect(doorTop()).toBeCloseTo(1.3, 1))
      // The pointer off the mailbox, so it's the waiting that opens the door again and not the pointer.
      await userEvent.hover(stage()!, { position: { x: 200, y: 700 } })
      await userEvent.keyboard('{Escape}')
      await until(() => expect(stage()).toBeNull())
      await until(() => {
        expect(doorTop()).toBeCloseTo(12.3, 1)
        expect(out()).toBeGreaterThan(1.5)
        expect(out()).toBeLessThan(3.5)
      })
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(out()).toBeLessThan(3.5)
    }, 20000)
  })

  it('opens the letter half as large again on an iPad, and the sketch’s size on anything else', async () => {
    const scale = () => stage()?.querySelector<HTMLElement>('.post-view')?.style.transform
    await page.viewport(820, 1180)
    for (const [kind, size] of [
      ['ipad', 'scale(1.5)'],
      ['mac', 'scale(1)'],
      ['iphone', 'scale(1)'],
    ]) {
      device.kind = kind
      render(<Mailbox />)
      await userEvent.click(screen.getByRole('button', { name: 'Mailbox: a parcel is waiting' }))
      await until(() => expect(scale()).toBe(size))
      await until(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon'))
      await userEvent.keyboard('{Escape}')
      await until(() => expect(stage()).toBeNull())
      cleanup()
    }
    device.kind = 'iphone'
  }, 30000)

  it('isn’t there while letters are off', () => {
    setLetters(false)
    render(<Mailbox />)
    expect(screen.queryByRole('button', { name: /Mailbox/ })).toBeNull()
  })
})
