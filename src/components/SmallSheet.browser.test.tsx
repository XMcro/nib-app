import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { useState, type ReactElement } from 'react'
import '../index.css'
import { holdUnder } from '../lib/holdUnder'
import { BuddyOffer } from './Buddy'
import { DailyReminderOffer } from './DailyReminderOffer'
import { FirstStepsDone } from './FirstSteps'
import { InvitationsOffer } from './InvitationsOffer'
import { CountsAsk, FeedbackOffer } from './TellUs'
import { TrackerOff } from './TrackerOff'

afterEach(cleanup)

const none = () => {}
/** Each of the seven: its title, its yes, the words over its yes as they were, where it's kept in Settings, and the sheet. */
const SEVEN: [string, string, string, string | null, () => ReactElement][] = [
  [
    'Meet Inkwell?',
    'Say hello',
    'Inkwell is a small nib in the corner that answers questions about Nib and about writing, and cheers you on now and then. It’s free, and everything it does stays on this device.',
    'You can turn it off in Settings, under Features.',
    () => <BuddyOffer onAnswer={none} onClose={none} />,
  ],
  [
    'Help make Nib better?',
    'Send counts',
    'Nib can send a daily count of which features get used, like how many times Export was used. Never your writing or your titles, and nothing that says who you are or which device it came from.',
    'You can change this in Settings.',
    () => <CountsAsk onAnswer={none} onClose={none} />,
  ],
  [
    'What should Nib do next?',
    'Send feedback',
    'Tell us what you’d like to see in Nib, and get 2 weeks of Nib Plus for free: everything but sync.',
    'You’ll always find it in Settings, under Help & about.',
    () => <FeedbackOffer gift onSend={none} onLater={none} onClose={none} />,
  ],
  [
    'A reminder to write?',
    'Remind me',
    'A notification at this time on each day your pack is still waiting, so a day’s stamps don’t slip by. On this device only.',
    'It’s in Settings, under Goals, to change.',
    () => <DailyReminderOffer onSet={async () => {}} onDecline={none} onClose={none} />,
  ],
  [
    'A nudge now and then?',
    'Yes, nudge me',
    'A short line to bring you back to the page, about your streak, your book or today’s pack, around the time you usually write. One a day at most, the daily reminder included, and none once you’ve written. Made on this device, and nothing leaves it.',
    'It’s in Settings, under Goals, to change.',
    () => <InvitationsOffer onYes={async () => {}} onNo={none} onClose={none} />,
  ],
  [
    'Submissions now starts off',
    'Done',
    'From this update the submission tracker is off until you turn it on, as To-dos and Stamps are. Every submission of yours is kept, and its follow-up reminder still comes.',
    'Also in Settings → Features.',
    () => <TrackerOff onClose={none} />,
  ],
  ['First steps, done', 'Close', 'You’ve found your way round Nib. This stamp is yours, with the keepsakes in the Stampbook.', null, () => <FirstStepsDone day="2026-12-19" stamp onClose={none} />],
]

/** Each of the seven, as it's laid out once it has come up. */
async function shown(sheet: ReactElement) {
  render(sheet)
  const dialog = screen.getByRole('dialog')
  await Promise.all(dialog.getAnimations().map((one) => one.finished))
  return dialog
}

/** The small sheets, B (the smaller screens, approved 19 December): one look for all seven. */
describe('the small sheets', () => {
  it('on a phone, come up from the bottom, the width of the screen, with a yes a thumb can’t miss', async () => {
    await page.viewport(390, 844)
    for (const [title, yes, , , sheet] of SEVEN) {
      const dialog = await shown(sheet())
      const box = dialog.getBoundingClientRect()
      expect([title, Math.round(box.bottom), Math.round(box.left), Math.round(box.width)]).toEqual([title, 844, 0, 390])
      const button = within(dialog).getByRole('button', { name: yes }).getBoundingClientRect()
      expect([title, button.height >= 44, button.width > 300]).toEqual([title, true, true])
      expect([title, within(dialog).getByRole('heading', { name: title }).tagName]).toEqual([title, 'H2'])
      cleanup()
    }
  })

  it('on a Mac or an iPad, sit in the middle, all one width', async () => {
    await page.viewport(1280, 800)
    for (const [title, , , , sheet] of SEVEN) {
      const box = (await shown(sheet())).getBoundingClientRect()
      expect([title, Math.round(box.width), Math.abs((box.top + box.bottom) / 2 - 400) < 2]).toEqual([title, 400, true])
      cleanup()
    }
  })

  it('say where each is kept in Settings on a line of its own, the words as they were', async () => {
    await page.viewport(1280, 800)
    for (const [title, , words, where, sheet] of SEVEN) {
      const dialog = await shown(sheet())
      const paragraphs = [...dialog.querySelectorAll('p')].map((p) => p.textContent!.replace(/\s+/g, ' ').trim())
      expect([title, ...paragraphs]).toEqual([title, words, ...(where ? [where] : [])])
      cleanup()
    }
  })

  // Found by the review of 19 December: from the bottom of a phone, the yes is where a thumb was already going, as to the
  // New pen, and a question would be answered unseen (the owner's word, 14 December: not the first tap).
  it('on a phone, take no tap on them in their first second, as a tap meant for what was under them', async () => {
    await page.viewport(390, 844)
    const answer = vi.fn()
    render(<CountsAsk onAnswer={answer} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Send counts' }))
    expect(answer).not.toHaveBeenCalled()
    await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
    await userEvent.click(screen.getByRole('button', { name: 'Send counts' }))
    expect(answer).toHaveBeenCalledWith(true)
  })

  // Found by the review of 19 December: on a phone on its side the phone's sizes made most of them taller than the screen,
  // with Not now and where it's kept out of sight. An iPhone SE on its side is 375 points high.
  it('on a phone on its side, fit the screen whole, Not now and where it’s kept in sight', async () => {
    await page.viewport(600, 375)
    for (const [title, , , , sheet] of SEVEN) {
      const box = (await shown(sheet())).getBoundingClientRect()
      expect([title, box.top >= 0, Math.round(box.bottom) <= 375]).toEqual([title, true, true])
      cleanup()
    }
  })
})

/** Each yes, felt: a moment for it, played on a still copy of the sheet (the smaller screens' moments, approved 19 December). */
describe('the small sheets’ moments', () => {
  const ghost = () => document.querySelector<HTMLElement>('.nib-ghost')
  const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
  /** Up, and past its first second, when a tap on it reaches nothing. */
  async function up(sheet: ReactElement) {
    await page.viewport(1280, 800)
    render(sheet)
    await pause(1100)
  }
  afterEach(() => {
    delete document.documentElement.dataset.motion
    document.querySelectorAll('.nib-ghost, [data-lands], [data-made]').forEach((one) => one.remove())
  })
  /** A place a moment lands, as the app's buttons are: `name` its data-lands, `style` where it is. */
  function target(name: string, style: string, into: HTMLElement = document.body) {
    const button = into.appendChild(document.createElement('button'))
    button.dataset.lands = name
    button.style.cssText = `position:fixed;width:44px;height:44px;${style}`
    button.append(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
    button.firstElementChild!.setAttribute('width', '20')
    button.firstElementChild!.setAttribute('height', '20')
    return button
  }
  const middle = (element: Element) => {
    const at = element.getBoundingClientRect()
    return [Math.round(at.left + at.width / 2), Math.round(at.top + at.height / 2)]
  }

  it('keep a yes at once, play its moment on a still copy of the sheet, and take the copy away once it has played', async () => {
    const answer = vi.fn()
    await up(<CountsAsk onAnswer={answer} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Send counts' }))
    expect(answer).toHaveBeenCalledWith(true)
    expect(ghost()?.textContent).toContain('Help make Nib better?')
    expect(ghost()?.getAttribute('aria-hidden')).toBe('true')
    await pause(900)
    expect(ghost()?.querySelector('[data-tick]')).toBeTruthy()
    await vi.waitFor(() => expect(ghost()).toBeNull(), { timeout: 4000 })
  })

  it('with Motion off, move nothing: the copy goes in a moment, with a tick where something was set (Reduce Motion goes the same way, lib/motion)', async () => {
    document.documentElement.dataset.motion = 'none'
    await up(<CountsAsk onAnswer={none} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Send counts' }))
    expect(ghost()?.querySelector('[data-tick]')).toBeTruthy()
    expect(ghost()!.getAnimations({ subtree: true }).some((one) => JSON.stringify((one.effect as KeyframeEffect).getKeyframes()).includes('transform'))).toBe(false)
    await vi.waitFor(() => expect(ghost()).toBeNull(), { timeout: 2000 })
  })

  it('sink quietly on Not now, the no kept at once', async () => {
    const answer = vi.fn()
    await up(<CountsAsk onAnswer={answer} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'No thanks' }))
    expect(answer).toHaveBeenCalledWith(false)
    expect(ghost()).toBeTruthy()
    await vi.waitFor(() => expect(ghost()).toBeNull(), { timeout: 900 })
  })

  it('play a reminder’s only once it’s set: refused, nothing plays, and it says why', async () => {
    const { ReminderError } = await import('../lib/reminders')
    const onSet = vi.fn().mockRejectedValueOnce(new ReminderError('denied', 'Notifications are off for Nib.')).mockResolvedValue(undefined)
    await up(<DailyReminderOffer onSet={onSet} onDecline={none} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Remind me' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(ghost()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Remind me' }))
    await vi.waitFor(() => expect(ghost()).toBeTruthy())
    expect(ghost()!.style.visibility).not.toBe('hidden')
    // Without the refusal's words, gone from the sheet as it asked again (the review of 19 December).
    expect(ghost()!.querySelector('[role="alert"]')).toBeNull()
  })

  it('play nothing for a yes that came after the sheet was answered otherwise: a Mac’s question doesn’t hold the app', async () => {
    let allow!: () => void
    function Asked() {
      const [open, setOpen] = useState(true)
      return open ? <DailyReminderOffer onSet={() => new Promise<void>((resolve) => (allow = resolve))} onDecline={() => setOpen(false)} onClose={() => setOpen(false)} /> : null
    }
    await up(<Asked />)
    await userEvent.click(screen.getByRole('button', { name: 'Remind me' }))
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
    // Sunk; then, later, the Mac's question answered yes.
    await pause(1000)
    await act(async () => allow())
    await pause(100)
    expect(ghost()).toBeNull()
  })

  it('swallow taps while the sheet still shows, as it did: they reach the app only once it goes', async () => {
    const beneath = document.body.appendChild(document.createElement('button'))
    beneath.dataset.made = ''
    beneath.style.cssText = 'position:fixed;inset:0'
    function Asked() {
      const [open, setOpen] = useState(true)
      return open ? <CountsAsk onAnswer={() => setOpen(false)} onClose={none} /> : null
    }
    await up(<Asked />)
    const yes = screen.getByRole('button', { name: 'Send counts' })
    const [x, y] = middle(yes)
    await userEvent.click(yes)
    expect(beneath.contains(document.elementFromPoint(x, y))).toBe(false)
    await vi.waitFor(() => expect(ghost()).toBeNull(), { timeout: 4000 })
    expect(document.elementFromPoint(x, y)).toBe(beneath)
  })

  it.each<[string, string, (close: () => void) => ReactElement, string]>([
    ['the tracker’s Done', 'Done', (close) => <TrackerOff onClose={close} />, ''],
    ['First steps’ Close', 'Close', (close) => <FirstStepsDone day="2026-12-19" stamp onClose={close} />, ''],
    ['Say hello, with Motion off', 'Say hello', (close) => <BuddyOffer onAnswer={close} onClose={none} />, 'none'],
    // With less of it, all of it's through sooner than a second tap comes (the review of 19 December).
    ['the tracker’s Done, with less Motion', 'Done', (close) => <TrackerOff onClose={close} />, 'less'],
  ])('swallow the second tap of a double tap on a yes whose sheet goes at once: %s (the audit of 19 December)', async (_, yes, sheet, motion) => {
    if (motion) document.documentElement.dataset.motion = motion
    const beneath = document.body.appendChild(document.createElement('button'))
    beneath.dataset.made = ''
    beneath.style.cssText = 'position:fixed;inset:0'
    function Asked() {
      const [open, setOpen] = useState(true)
      return open ? sheet(() => setOpen(false)) : null
    }
    await up(<Asked />)
    const button = screen.getByRole('button', { name: yes })
    const [x, y] = middle(button)
    const pressed = performance.now()
    await userEvent.click(button)
    expect(beneath.contains(document.elementFromPoint(x, y))).toBe(false)
    await pause(150)
    expect(beneath.contains(document.elementFromPoint(x, y))).toBe(false)
    await vi.waitFor(() => expect(document.elementFromPoint(x, y)).toBe(beneath), { timeout: 4000, interval: 10 })
    // Not sooner than a second tap comes, however short its going.
    expect(performance.now() - pressed).toBeGreaterThanOrEqual(340)
  })

  it('swallow taps till Inkwell has landed and what comes next opens, not over what was tapped meanwhile (the audit of 19 December)', async () => {
    const { afterMoment } = await import('./SmallMoments')
    const beneath = document.body.appendChild(document.createElement('button'))
    beneath.dataset.made = ''
    beneath.style.cssText = 'position:fixed;inset:0'
    target('inkwell', 'left:12px;bottom:48px')
    const next = vi.fn()
    function Asked() {
      const [open, setOpen] = useState(true)
      const answer = () => {
        setOpen(false)
        afterMoment(next)
      }
      return open ? <BuddyOffer onAnswer={answer} onClose={none} /> : null
    }
    await up(<Asked />)
    const yes = screen.getByRole('button', { name: 'Say hello' })
    const [x, y] = middle(yes)
    await userEvent.click(yes)
    // Its hop over, and in flight.
    await pause(1200)
    expect(next).not.toHaveBeenCalled()
    expect(beneath.contains(document.elementFromPoint(x, y))).toBe(false)
    await vi.waitFor(() => expect(next).toHaveBeenCalled(), { timeout: 4000 })
    await vi.waitFor(() => expect(document.elementFromPoint(x, y)).toBe(beneath), { timeout: 2000 })
  })

  it('land only where it can be seen: not in the library hidden behind the writing, nor under it', async () => {
    const library = document.body.appendChild(document.createElement('div'))
    library.dataset.made = ''
    library.style.visibility = 'hidden'
    const hidden = target('settings', 'right:10px;top:10px', library)
    const under = document.body.appendChild(document.createElement('main'))
    under.dataset.made = ''
    under.inert = true
    const covered = target('settings', 'right:10px;top:10px', under)
    const shown = target('settings', 'right:60px;top:10px')
    await up(<DailyReminderOffer onSet={async () => {}} onDecline={none} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Remind me' }))
    await vi.waitFor(() => expect(shown.firstElementChild!.getAnimations().length).toBeGreaterThan(0), { timeout: 4000 })
    expect(hidden.firstElementChild!.getAnimations()).toHaveLength(0)
    expect(covered.firstElementChild!.getAnimations()).toHaveLength(0)
  })

  it('on a screen too short for its picture, fly nothing from the corner', async () => {
    target('inkwell', 'left:12px;bottom:48px')
    target('submissions', 'right:80px;top:10px')
    await page.viewport(600, 375)
    render(<BuddyOffer onAnswer={none} onClose={none} />)
    await pause(1100)
    await userEvent.click(screen.getByRole('button', { name: 'Say hello' }))
    for (let i = 0; i < 6; i++) {
      await pause(250)
      expect(document.querySelector('[data-flyer]')).toBeNull()
    }
    cleanup()
    render(<TrackerOff onClose={none} />)
    await pause(1100)
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
    await pause(700)
    expect(document.querySelector('[data-flyer]')).toBeNull()
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
  })

  it('with Motion off, have what flies appear where it lands, nothing turning; and the feedback grow as sketched', async () => {
    document.documentElement.dataset.motion = 'none'
    const book = target('stampbook', 'right:60px;top:10px')
    await up(<FirstStepsDone day="2026-12-19" stamp onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await pause(250)
    const [x, y] = middle(document.querySelector('[data-flyer]')!)
    const [bx, by] = middle(book.firstElementChild!)
    expect(Math.abs(x - bx) + Math.abs(y - by)).toBeLessThan(3)
    const moved = document.getAnimations().filter((one) => (one.effect as KeyframeEffect).target?.closest('.nib-ghost, [data-lands]') && JSON.stringify((one.effect as KeyframeEffect).getKeyframes()).includes('transform'))
    expect(moved).toHaveLength(0)
    await vi.waitFor(() => expect(ghost()).toBeNull(), { timeout: 2000 })
    cleanup()
    await up(<FeedbackOffer gift onSend={none} onLater={none} onClose={none} />)
    const height = screen.getByRole('dialog').offsetHeight
    await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    await vi.waitFor(() => expect(ghost()!.querySelector<HTMLElement>('.nib-small-sheet')!.offsetHeight).toBe(height + 60), { timeout: 2000 })
  })

  it('give the nudge’s banner Nib’s own mark, as a notification shows its app', async () => {
    await up(<InvitationsOffer onYes={async () => {}} onNo={none} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Yes, nudge me' }))
    await vi.waitFor(() => expect(ghost()?.querySelector('svg[viewBox="0 0 64 103.4"]')).toBeTruthy(), { timeout: 2000 })
  })

  it('play no stamp’s burst again in the copy', async () => {
    target('stampbook', 'right:60px;top:10px')
    await up(<FirstStepsDone day="2026-12-19" stamp onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await pause(150)
    const again = document.getAnimations().filter((one) => one instanceof CSSAnimation && (one.effect as KeyframeEffect).target?.closest('.nib-ghost'))
    expect(again.map((one) => (one as CSSAnimation).animationName)).toEqual([])
  })

  it('keep the answer, and leave nothing over the app, whatever goes wrong with a moment', async () => {
    const { afterMoment, answered } = await import('./SmallMoments')
    await up(<CountsAsk onAnswer={none} onClose={none} />)
    const next = vi.fn()
    await expect(
      answered(screen.getByRole('dialog'), 'counts', () => {
        throw new Error('not kept')
      }),
    ).rejects.toThrow('not kept')
    expect(ghost()).toBeNull()
    const kept = vi.fn()
    await answered(screen.getByRole('dialog'), 'nothing' as 'counts', kept)
    expect(kept).toHaveBeenCalled()
    afterMoment(next)
    await vi.waitFor(() => expect(next).toHaveBeenCalled())
    await vi.waitFor(() => expect(ghost()).toBeNull())
  })

  it('fly Inkwell to its corner, unseen there till it lands, and open what comes next only then', async () => {
    const { afterMoment } = await import('./SmallMoments')
    const corner = document.body.appendChild(document.createElement('button'))
    corner.dataset.lands = 'inkwell'
    corner.style.cssText = 'position:fixed;left:12px;bottom:48px;width:48px;height:48px'
    corner.innerHTML = '<svg width="32" height="40"></svg>'
    const next = vi.fn()
    await up(<BuddyOffer onAnswer={() => afterMoment(next)} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Say hello' }))
    expect(getComputedStyle(corner.firstElementChild!).visibility).toBe('hidden')
    await pause(500)
    expect(next).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(next).toHaveBeenCalled(), { timeout: 4000 })
    expect(getComputedStyle(corner.firstElementChild!).visibility).toBe('visible')
  })

  it('keep what a picture is painted with as the sheet goes: Plus’s Inkwell, a stamp', async () => {
    function Asked() {
      const [open, setOpen] = useState(true)
      return open ? <BuddyOffer plus onAnswer={() => setOpen(false)} onClose={none} /> : null
    }
    await up(<Asked />)
    await userEvent.click(screen.getByRole('button', { name: 'Say hello' }))
    const painted = ghost()!.querySelector<SVGElement>('[data-picture] svg')!.style.fill
    expect(painted).toMatch(/^url\(/)
    expect(document.getElementById(painted.replace(/^url\("?#|"?\)$/g, ''))).toBeTruthy()
  })

  // WebKit paints a copy from the first of two same ids, the sheet's, and from nothing once the sheet has gone:
  // Plus's Inkwell was missing for all its hop on an iPhone (the device check of 19 December).
  it.each([
    ['Plus’s Inkwell', 'Say hello', () => <BuddyOffer plus onAnswer={none} onClose={none} />],
    ['a stamp', 'Close', () => <FirstStepsDone day="2026-12-19" stamp onClose={none} />],
  ])('give a copied picture ids of its own, and paint it with them: %s', async (_, yes, sheet) => {
    await up(sheet())
    await userEvent.click(screen.getByRole('button', { name: yes }))
    const copy = ghost()!
    const ids = [...copy.querySelectorAll('[id]')].map((one) => one.id)
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1)
    const used = [...copy.querySelectorAll('*')].flatMap((one) => [...one.attributes].flatMap((attribute) => [...attribute.value.matchAll(/url\(["']?#([^"')]+)["']?\)/g)].map((found) => found[1])))
    expect(used.length).toBeGreaterThan(0)
    for (const id of used) expect(copy.querySelector(`[id="${id}"]`)).toBeTruthy()
  })

  it('paint what flies over the copy as it fades, not under it (the device check of 19 December)', async () => {
    target('inkwell', 'left:12px;bottom:48px')
    await up(<BuddyOffer onAnswer={none} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Say hello' }))
    await vi.waitFor(() => expect(ghost()!.querySelector('[data-flyer]')).toBeTruthy(), { timeout: 2000 })
    const [shade, flyer] = [ghost()!.firstElementChild!, ghost()!.querySelector('[data-flyer]')!]
    const level = (one: Element) => Number.parseInt(getComputedStyle(one).zIndex) || 0
    expect(level(flyer)).toBeGreaterThanOrEqual(level(shade))
    expect(shade.compareDocumentPosition(flyer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('fly the plane into the bar as Submissions is turned on', async () => {
    const bar = document.body.appendChild(document.createElement('button'))
    bar.dataset.lands = 'submissions'
    bar.style.cssText = 'position:fixed;right:80px;top:10px;width:32px;height:32px'
    bar.innerHTML = '<svg width="19" height="19"></svg>'
    await up(<TrackerOff onClose={none} />)
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
    await vi.waitFor(() => expect(ghost()?.querySelector('svg')).toBeTruthy(), { timeout: 1500 })
    expect(getComputedStyle(bar.firstElementChild!).visibility).toBe('hidden')
    await vi.waitFor(() => expect(ghost()).toBeNull(), { timeout: 3000 })
    expect(getComputedStyle(bar.firstElementChild!).visibility).toBe('visible')
    // Now in the bar, not the sheet; back in the sheet as it's turned off.
    const plane = () => getComputedStyle(document.querySelector('[role="dialog"] [data-picture] > *')!).visibility
    expect(plane()).toBe('hidden')
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
    expect(plane()).toBe('visible')
    // On and off again before it flies: nothing flies, and the plane stays in the sheet.
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
    await pause(1500)
    expect(document.querySelector('[data-flyer]')).toBeNull()
    expect(plane()).toBe('visible')
  })

  // Its sheet stays open as it's turned, holding the page under it inert (lib/holdUnder): on an iPhone the plane never
  // flew (the device check of 19 December).
  it('fly the plane into the bar behind its sheet, held inert as the sheet stays open', async () => {
    const under = document.body.appendChild(document.createElement('div'))
    under.dataset.made = ''
    under.dataset.underSheets = ''
    const bar = target('submissions', 'right:80px;top:10px', under)
    await up(<TrackerOff onClose={none} />)
    expect(under.inert).toBe(true)
    await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
    await vi.waitFor(() => expect(document.querySelector('[data-flyer]')).toBeTruthy(), { timeout: 1500 })
    await vi.waitFor(() => expect(bar.firstElementChild!.getAnimations().length).toBeGreaterThan(0), { timeout: 3000 })
  })

  // What flies is a copy of the copy's picture, which is hidden as it goes: with the same ids, the stamp painted with the
  // hidden one's, and flew without its paper, its shadow and its dots (the review of 19 December).
  it('give what flies ids of its own too, and paint it with them', async () => {
    target('stampbook', 'right:80px;top:10px')
    await up(<FirstStepsDone day="2026-12-19" stamp onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await vi.waitFor(() => expect(ghost()?.querySelector('[data-flyer]')).toBeTruthy(), { timeout: 2000 })
    const flyer = ghost()!.querySelector('[data-flyer]')!
    for (const one of ghost()!.querySelectorAll('[id]')) expect(document.querySelectorAll(`[id="${one.id}"]`)).toHaveLength(1)
    const used = [...flyer.querySelectorAll('*')].flatMap((one) => [...one.attributes].flatMap((attribute) => [...attribute.value.matchAll(/url\(["']?#([^"')]+)["']?\)/g)].map((found) => found[1])))
    expect(used.length).toBeGreaterThan(0)
    for (const id of used) expect(flyer.querySelector(`[id="${id}"]`)).toBeTruthy()
  })

  // Only its own sheet's hold is let through: not another's come up over it, nor one come up as a moment plays after its
  // sheet has gone, Settings opened from the Mac's menu say (the review of 19 December).
  it('fly the plane nowhere with another sheet over its own', async () => {
    const under = document.body.appendChild(document.createElement('div'))
    under.dataset.made = ''
    under.dataset.underSheets = ''
    target('submissions', 'right:80px;top:10px', under)
    await up(<TrackerOff onClose={none} />)
    const another = holdUnder({})
    try {
      await userEvent.click(screen.getByRole('switch', { name: 'Submissions' }))
      for (let i = 0; i < 6; i++) {
        await pause(250)
        expect(document.querySelector('[data-flyer]')).toBeNull()
      }
    } finally {
      another()
    }
  })

  it('land nowhere behind a sheet come up as the moment plays', async () => {
    const under = document.body.appendChild(document.createElement('div'))
    under.dataset.made = ''
    under.dataset.underSheets = ''
    target('inkwell', 'left:12px;bottom:48px', under)
    await up(<BuddyOffer onAnswer={none} onClose={none} />)
    await userEvent.click(screen.getByRole('button', { name: 'Say hello' }))
    const another = holdUnder({})
    try {
      for (let i = 0; i < 8; i++) {
        await pause(250)
        expect(document.querySelector('[data-flyer]')).toBeNull()
      }
    } finally {
      another()
    }
  })
})
