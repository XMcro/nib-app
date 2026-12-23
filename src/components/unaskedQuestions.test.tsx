// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { CountsAsk, FeedbackOffer } from './TellUs'
import { YearCardOffer } from './Goals'
import { BuddyOffer } from './Buddy'
import { InvitationsOffer } from './InvitationsOffer'
import { DailyCoins } from './DailyCoins'
import { DailyReminderOffer } from './DailyReminderOffer'
import { PackOpening } from './Pack'
import { WriterTypeSheet } from './WriterTypeSheet'

/**
 * What Nib asks once, come up of its own accord (lib/useUnprompted), and the day's coins: a tap meant for what was
 * under one as it came up reaches nothing, and none but its own buttons answers it (the owner's word, 14 December,
 * after the first tap after launch was found answering a question no one had seen).
 */

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const outside = () => screen.getByRole('dialog').parentElement!

type Callbacks = { answer: () => void; close: () => void }
const QUESTIONS: [string, (on: Callbacks) => ReactNode][] = [
  ['counts', ({ answer, close }) => <CountsAsk onAnswer={answer} onClose={close} />],
  ['feedback', ({ answer, close }) => <FeedbackOffer gift onSend={answer} onLater={answer} onClose={close} />],
  ['the year’s card', ({ answer, close }) => <YearCardOffer onAnswer={answer} onDone={close} />],
  ['Inkwell', ({ answer, close }) => <BuddyOffer onAnswer={answer} onClose={close} />],
  ['invitations', ({ answer, close }) => <InvitationsOffer onYes={async () => answer()} onNo={answer} onClose={close} />],
  // The owner's word, 14 December, before the merge: a tap outside declined it for good.
  ['the daily reminder', ({ answer, close }) => <DailyReminderOffer onSet={async () => answer()} onDecline={answer} onClose={close} />],
  // The owner's word, 14 December, after the merge: any close marked it asked for good.
  ['what they write', ({ answer, close }) => <WriterTypeSheet collector={false} onDone={answer} onClose={close} />],
]

describe.each(QUESTIONS)('the question about %s', (_name, question) => {
  it('takes no tap outside it in its first second: half a second in, the tap reaches nothing and answers nothing', () => {
    const answer = vi.fn()
    const close = vi.fn()
    render(question({ answer, close }))
    pass(500)
    fireEvent.mouseDown(outside())
    fireEvent.click(outside())
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(close).not.toHaveBeenCalled()
    expect(answer).not.toHaveBeenCalled()
  })

  it('closes unanswered for a tap outside it after that, and for Escape', () => {
    const answer = vi.fn()
    const close = vi.fn()
    render(question({ answer, close }))
    pass(1100)
    fireEvent.mouseDown(outside())
    expect(close).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(close).toHaveBeenCalledTimes(2)
    expect(answer).not.toHaveBeenCalled()
  })
})

describe('the questions’ own buttons', () => {
  it('answer them', () => {
    const answers = vi.fn()
    const close = vi.fn()
    const asks = [
      [() => <CountsAsk onAnswer={answers} onClose={close} />, 'No thanks'],
      [() => <FeedbackOffer gift onSend={() => {}} onLater={answers} onClose={close} />, 'Not now'],
      [() => <BuddyOffer onAnswer={answers} onClose={close} />, 'Not now'],
      [() => <InvitationsOffer onYes={async () => {}} onNo={answers} onClose={close} />, 'Not now'],
      [() => <DailyReminderOffer onSet={async () => {}} onDecline={answers} onClose={close} />, 'Not now'],
      [() => <WriterTypeSheet collector={false} onDone={answers} onClose={close} />, 'Done'],
    ] as const
    for (const [ask, button] of asks) {
      const { unmount } = render(ask())
      // Past the first second, in which "How do you write?" takes no tap on it at all.
      pass(1000)
      fireEvent.click(screen.getByRole('button', { name: button }))
      unmount()
    }
    expect(answers).toHaveBeenCalledTimes(asks.length)
    expect(close).not.toHaveBeenCalled()
  })
})

// Found by the break test of 14 December: undrawn, it had no button, so it could never be answered, and held back every
// question after it all December. And answered after midnight on New Year's Eve, it's the year it came up in that's kept.
describe('the year’s card that can’t be drawn', () => {
  it('still has its Not now, which answers it as of when it came up', async () => {
    const came = new Date('2026-12-31T23:59:59').getTime()
    vi.setSystemTime(came)
    const answer = vi.fn()
    const close = vi.fn()
    render(<YearCardOffer onAnswer={answer} onDone={close} />)
    await act(async () => void (await vi.advanceTimersByTimeAsync(100)))
    expect(screen.getByRole('alert').textContent).toBe('Couldn’t make the card.')
    vi.setSystemTime(came + 10_000)
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(answer).toHaveBeenCalledWith(came)
    expect(close).toHaveBeenCalledTimes(1)
  })
})

// The first second's taps are timed by a clock that runs on whatever the device's is set to (the owner's word, 14 December).
describe('a question come up just before the device’s clock was set back', () => {
  it('takes a tap outside it a second on', () => {
    const answer = vi.fn()
    const close = vi.fn()
    render(<CountsAsk onAnswer={answer} onClose={close} />)
    pass(1100)
    vi.setSystemTime(Date.now() - 3_600_000)
    fireEvent.mouseDown(outside())
    expect(close).toHaveBeenCalledTimes(1)
    expect(answer).not.toHaveBeenCalled()
  })
})

describe('today’s coins card', () => {
  it('opened by hand, closes for a tap outside it at once, collecting them as before', () => {
    const onCollect = vi.fn(() => 10)
    const onClose = vi.fn()
    render(<DailyCoins login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={onCollect} onClose={onClose} />)
    fireEvent.mouseDown(outside())
    expect(onCollect).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('come up of its own accord, takes no tap outside it in its first second, and after that collects and closes as before', () => {
    const onCollect = vi.fn(() => 10)
    const onClose = vi.fn()
    render(<DailyCoins offered login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={onCollect} onClose={onClose} />)
    pass(500)
    fireEvent.mouseDown(outside())
    expect(onCollect).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    pass(600)
    fireEvent.mouseDown(outside())
    expect(onCollect).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

// The owner's word, 14 December, before the merge: the pack that comes after the coins, as they do.
describe('today’s pack', () => {
  const pack = (offered: boolean, onClose = vi.fn()) => {
    render(<PackOpening day="2026-12-14" offered={offered} onOpen={() => null} onClose={onClose} />)
    return onClose
  }

  it('come up of its own accord, takes no tap outside it in its first second, and after that is put off as before', () => {
    const onClose = pack(true)
    pass(500)
    fireEvent.mouseDown(outside())
    expect(onClose).not.toHaveBeenCalled()
    pass(600)
    fireEvent.mouseDown(outside())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('opened by hand, is put off by a tap outside it at once', () => {
    const onClose = pack(false)
    fireEvent.mouseDown(outside())
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

// The owner's word, 14 December: a sheet that size takes no tap anywhere in its first second, and a kind picked answers it.
describe('“How do you write?”, inside it', () => {
  const kind = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) })

  it('takes no tap anywhere on it in its first second: a kind tapped half a second in isn’t picked, nor Done pressed', () => {
    const done = vi.fn()
    render(<WriterTypeSheet collector={false} onDone={done} onClose={vi.fn()} />)
    pass(500)
    fireEvent.click(kind('Author'))
    fireEvent.click(screen.getByRole('switch', { name: 'Books' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(kind('Author').getAttribute('aria-checked')).toBe('false')
    expect(localStorage.getItem('nib-features')).toBeNull()
    expect(done).not.toHaveBeenCalled()
    pass(600)
    fireEvent.click(kind('Author'))
    expect(kind('Author').getAttribute('aria-checked')).toBe('true')
  })

  // The owner's word, 14 December, after the round: Escape, the arrow keys and Return held for its first second, as taps are.
  it('takes no Escape, arrow key or Return in its first second, on it or with the focus nowhere', () => {
    const done = vi.fn()
    const close = vi.fn()
    render(<WriterTypeSheet collector={false} onDone={done} onClose={close} />)
    const passedOn = vi.fn()
    window.addEventListener('keydown', passedOn)
    onTestFinished(() => window.removeEventListener('keydown', passedOn))
    pass(500)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    fireEvent.keyDown(kind('Custom'), { key: 'ArrowLeft' })
    fireEvent.keyDown(kind('Note-taker'), { key: 'ArrowRight' })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Done' }), { key: 'Enter' })
    expect(passedOn).not.toHaveBeenCalled()
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(close).not.toHaveBeenCalled()
    expect(done).not.toHaveBeenCalled()
    expect(localStorage.getItem('nib-features')).toBeNull()
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
    pass(600)
    fireEvent.keyDown(kind('Custom'), { key: 'ArrowLeft' })
    expect(kind('All-rounder').getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(done).toHaveBeenCalledTimes(1)
  })

  // Found by the break test of 14 December, after the round: one pressed in the first second and held went on after it, as a press begun then doesn't.
  it('takes no Escape or arrow key pressed in its first second and held past it, on it or with the focus nowhere', () => {
    const close = vi.fn()
    render(<WriterTypeSheet collector={false} onDone={vi.fn()} onClose={close} />)
    const picked = () => screen.getAllByRole('radio').filter((one) => one.getAttribute('aria-checked') === 'true').map((one) => one.textContent)
    const before = picked()
    pass(700)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    fireEvent.keyDown(kind('Custom'), { key: 'ArrowRight' })
    pass(400)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', repeat: true })
    fireEvent.keyDown(kind('Custom'), { key: 'ArrowRight', repeat: true })
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(document.body, { key: 'Escape', repeat: true })
    expect(close).not.toHaveBeenCalled()
    expect(picked()).toEqual(before)
    expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
    // Pressed afresh, it's taken.
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(close).toHaveBeenCalledTimes(1)
  })

  // Found by the break test of 14 December: Nib ended with it up, the kind picked was kept and the sheet asked again.
  it('is answered as a kind is picked, before it’s closed', () => {
    render(<WriterTypeSheet collector={false} onDone={vi.fn()} onClose={vi.fn()} />)
    pass(1100)
    fireEvent.click(kind('Author'))
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')
  })

  it('takes no press begun in its first second and let go after it', () => {
    const done = vi.fn()
    render(<WriterTypeSheet collector={false} onDone={done} onClose={vi.fn()} />)
    const button = screen.getByRole('button', { name: 'Done' })
    pass(900)
    fireEvent.pointerDown(button)
    pass(200)
    fireEvent.click(button)
    expect(done).not.toHaveBeenCalled()
    fireEvent.pointerDown(button)
    fireEvent.click(button)
    expect(done).toHaveBeenCalledTimes(1)
  })

  // A switch changed answers it as a kind picked does (the owner's word, 14 December, after the round).
  it('with a kind picked or a switch changed, is answered however it’s closed; with neither, a tap outside or Escape leaves it unanswered', () => {
    const done = vi.fn()
    const close = vi.fn()
    const first = render(<WriterTypeSheet collector={false} onDone={done} onClose={close} />)
    pass(1100)
    fireEvent.mouseDown(outside())
    expect(close).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(close).toHaveBeenCalledTimes(2)
    expect(done).not.toHaveBeenCalled()
    first.unmount()

    const second = render(<WriterTypeSheet collector={false} onDone={done} onClose={close} />)
    pass(1100)
    fireEvent.click(kind('Screenwriter'))
    fireEvent.mouseDown(outside())
    expect(done).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(done).toHaveBeenCalledTimes(2)
    second.unmount()

    localStorage.removeItem('nib-writer-type-asked')
    render(<WriterTypeSheet collector={false} onDone={done} onClose={close} />)
    pass(1100)
    fireEvent.click(screen.getByRole('switch', { name: 'Books' }))
    expect(localStorage.getItem('nib-writer-type-asked')).toBe('true')
    fireEvent.mouseDown(outside())
    expect(done).toHaveBeenCalledTimes(3)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(done).toHaveBeenCalledTimes(4)
    expect(close).toHaveBeenCalledTimes(2)
  })
})

