// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CountsAsk, FeedbackDialog, FeedbackOffer, ShareNibDialog } from './TellUs'

const mocks = vi.hoisted(() => ({ send: vi.fn(), how: vi.fn(), os: '27.1' as string | null, open: true, gifted: vi.fn(), share: vi.fn(), shareOpen: true as boolean | Promise<boolean>, shareGifted: vi.fn() }))

vi.mock('../lib/platform', () => ({ nativeApp: true, macApp: true, touchApp: false, deviceKind: () => 'mac', systemVersion: () => mocks.os }))
vi.mock('../lib/feedback', async (actual) => ({
  ...(await actual<typeof import('../lib/feedback')>()),
  sendFeedback: (text: string, kind?: string, details?: unknown) => {
    mocks.how(kind, details)
    return mocks.send(text)
  },
  giftStillOpen: async () => mocks.open,
  rememberGifted: () => mocks.gifted(),
  shareGiftStillOpen: async () => mocks.shareOpen,
  rememberShareGifted: () => mocks.shareGifted(),
}))
vi.mock('@capacitor/share', () => ({ Share: { share: (options: unknown) => mocks.share(options) } }))

const WORDS = 'A word count for each chapter, please. '.repeat(6).trim()
const type = (text: string) => fireEvent.change(screen.getByLabelText('Your feedback'), { target: { value: text } })
const sendButton = () => screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement

function dialog(subscribed = false) {
  const onGift = vi.fn(() => Date.UTC(2026, 10, 22, 12))
  const onClose = vi.fn()
  render(<FeedbackDialog subscribed={subscribed} onGift={onGift} onClose={onClose} />)
  return { onGift, onClose }
}

beforeEach(() => {
  localStorage.clear()
  mocks.send = vi.fn(async () => {})
  mocks.how = vi.fn()
  mocks.os = '27.1'
  mocks.gifted = vi.fn(async () => {})
  mocks.open = true
  mocks.share = vi.fn(async () => ({ activityType: 'com.apple.UIKit.activity.Message' }))
  mocks.shareOpen = true
  mocks.shareGifted = vi.fn(async () => {})
})

describe('asking about counts', () => {
  // Left any other way, it's unanswered, and asked again at a later launch (the owner's word, 14 December): it counted as no.
  it('takes a yes or a no, and leaving it answers nothing', async () => {
    const onAnswer = vi.fn()
    const onClose = vi.fn()
    render(<CountsAsk onAnswer={onAnswer} onClose={onClose} />)
    // Past its first second, when a tap on it reaches nothing (components/SmallSheet).
    await new Promise((resolve) => setTimeout(resolve, 1100))
    fireEvent.click(screen.getByRole('button', { name: 'Send counts' }))
    expect(onAnswer).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'No thanks' }))
    expect(onAnswer).toHaveBeenLastCalledWith(false)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onAnswer).toHaveBeenCalledTimes(2)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('the feedback offer', () => {
  it('offers the two weeks and says where the button is', () => {
    render(<FeedbackOffer gift onSend={() => {}} onLater={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog').textContent).toMatch(/2 weeks of Nib Plus/)
    expect(screen.getByRole('dialog').textContent).toMatch(/everything but sync/)
    expect(screen.getByRole('dialog').textContent).toMatch(/Settings, under Help & about/)
  })

  it('offers nothing to someone who already has Plus', () => {
    render(<FeedbackOffer gift={false} onSend={() => {}} onLater={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog').textContent).not.toMatch(/2 weeks/)
  })
})

describe('the feedback form', () => {
  it('won’t send until there’s something to say', () => {
    dialog()
    expect(sendButton().disabled).toBe(true)
    type('hi')
    expect(sendButton().disabled).toBe(true)
    type('Sync fails')
    expect(sendButton().disabled).toBe(false)
    type(WORDS)
    expect(sendButton().disabled).toBe(false)
  })

  it('counts up to the 10 characters it asks for, leaving out spaces at the ends, and sends from there', () => {
    dialog(true)
    expect(screen.getByText('0 of at least 10 characters')).toBeTruthy()
    type(`  ${'x'.repeat(9)}  `)
    expect(screen.getByText('9 of at least 10 characters')).toBeTruthy()
    expect(sendButton().disabled).toBe(true)
    type('x'.repeat(10))
    expect(screen.getByText('10 characters')).toBeTruthy()
    expect(sendButton().disabled).toBe(false)
  })

  it('counts an emoji as one character, as the server does', () => {
    dialog(true)
    type('😀'.repeat(200))
    expect(screen.getByText('200 characters')).toBeTruthy()
  })

  // A short message goes, without the two weeks; the form says which side of 200 it's on before it's sent (the
  // owner's decision on the audit of 2026-11-29, Medium 5).
  it('says, while the two weeks are to give, how far a message is from earning them, and when it has', async () => {
    dialog()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/Your first message of 200 characters or more earns 2 weeks of Nib Plus/))
    type('Export to PDF crashes on my Mac.')
    expect(screen.getByText('32 of 200 characters for the 2 weeks of Plus')).toBeTruthy()
    expect(sendButton().disabled).toBe(false)
    type(`  ${'x'.repeat(200)}  `)
    expect(screen.getByText('200 characters, enough for the 2 weeks of Plus')).toBeTruthy()
  })

  it('sends a short message without the two weeks, and leaves them to give', async () => {
    const { onGift } = dialog()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/200 characters or more earns/))
    type('Sync fails on my Mac.')
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(mocks.send).toHaveBeenCalledWith('Sync fails on my Mac.')
    expect(onGift).not.toHaveBeenCalled()
    expect(mocks.gifted).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('Your message is on its way.')
  })

  it('says when there’s too much, and won’t send it', () => {
    dialog()
    type('x'.repeat(4001))
    expect(screen.getByText('4,001 characters: that’s over 4,000')).toBeTruthy()
    expect(sendButton().disabled).toBe(true)
  })

  it('tells a screen reader the count along with the field', () => {
    dialog()
    const count = document.getElementById(screen.getByLabelText('Your feedback').getAttribute('aria-describedby')!)
    expect(count?.textContent).toBe('0 of at least 10 characters')
  })

  // The audit of 2026-11-29: too much is said to be wrong from the field, and a message that didn't go is heard from it too.
  it('marks too much as wrong, and ties what went wrong to the field', async () => {
    const { FeedbackError } = await vi.importActual<typeof import('../lib/feedback')>('../lib/feedback')
    dialog()
    const field = screen.getByRole('textbox', { name: 'Your feedback' })
    type('x'.repeat(4001))
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'Your feedback', description: '4,001 characters: that’s over 4,000' })).toBe(field)
    type(WORDS)
    expect(field.getAttribute('aria-invalid')).toBeNull()
    mocks.send = vi.fn(async () => {
      throw new FeedbackError('Couldn’t reach Nib.')
    })
    fireEvent.click(sendButton())
    await screen.findByRole('alert')
    expect(screen.getByRole('textbox', { name: 'Your feedback', description: /Couldn’t reach Nib\./ })).toBe(field)
  })

  it('gives the two weeks once the message has gone, and says until when', async () => {
    const { onGift } = dialog()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/first message of 200 characters or more earns/))
    type(WORDS)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(mocks.send).toHaveBeenCalledWith(WORDS)
    expect(onGift).toHaveBeenCalledTimes(1)
    expect(mocks.gifted).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toMatch(/open until 22 November|open until November 22/)
  })

  it('gives nothing if the message didn’t go, and keeps the words', async () => {
    const { FeedbackError } = await vi.importActual<typeof import('../lib/feedback')>('../lib/feedback')
    mocks.send = vi.fn(async () => {
      throw new FeedbackError('Couldn’t reach Nib.')
    })
    const { onGift } = dialog()
    type(WORDS)
    fireEvent.click(sendButton())
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t reach Nib.')
    expect(onGift).not.toHaveBeenCalled()
    expect((screen.getByLabelText('Your feedback') as HTMLTextAreaElement).value).toBe(WORDS)
  })

  it('gives nothing a second time', async () => {
    mocks.open = false
    const { onGift } = dialog()
    type(WORDS)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(onGift).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).not.toMatch(/open until/)
  })

  it('gives nothing to someone who already has Plus', async () => {
    const { onGift } = dialog(true)
    type(WORDS)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(onGift).not.toHaveBeenCalled()
  })

  it('won’t lose typed words to Escape or a tap outside', () => {
    const { onClose } = dialog()
    type(WORDS)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  // Cancel, after a send that failed or before one, put away what was typed for good (the audit of 2026-11-29).
  it('keeps what was typed for next time after Cancel, and after a send that failed, till it’s sent', async () => {
    const { FeedbackError } = await vi.importActual<typeof import('../lib/feedback')>('../lib/feedback')
    mocks.send = vi.fn(async () => {
      throw new FeedbackError('Couldn’t reach Nib.')
    })
    dialog()
    type(WORDS)
    fireEvent.click(sendButton())
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    cleanup()
    dialog()
    expect((screen.getByLabelText('Your feedback') as HTMLTextAreaElement).value).toBe(WORDS)
    mocks.send = vi.fn(async () => {})
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    cleanup()
    dialog()
    expect((screen.getByLabelText('Your feedback') as HTMLTextAreaElement).value).toBe('')
  })

  it('takes the keyboard on a Mac', () => {
    dialog()
    expect(document.activeElement).toBe(screen.getByLabelText('Your feedback'))
  })
})

describe('the bug report form', () => {
  const BUG = 'Export to PDF stops halfway on a long note. '.repeat(6).trim()
  const typeBug = (text: string) => fireEvent.change(screen.getByLabelText('What went wrong'), { target: { value: text } })
  const box = () => screen.getByRole('checkbox') as HTMLInputElement
  function report({ synced = false } = {}) {
    const onGift = vi.fn(() => Date.UTC(2026, 10, 22, 12))
    render(<FeedbackDialog kind="bug" subscribed={false} synced={synced} onGift={onGift} onClose={() => {}} />)
    return { onGift }
  }

  it('asks what went wrong, takes a sentence, and says nothing of the two weeks', () => {
    report()
    expect(screen.getByRole('dialog').textContent).toMatch(/^Report a bugWhat went wrong, and what were you doing just before\?/)
    expect(screen.getByRole('dialog').textContent).not.toMatch(/2 weeks|Plus/)
    typeBug('It froze.')
    expect(sendButton().disabled).toBe(true)
    typeBug('It froze!!')
    expect(sendButton().disabled).toBe(false)
    typeBug(BUG)
    expect(screen.getByRole('dialog').textContent).toMatch(/263 characters(?!,)/)
    expect(screen.getByRole('dialog').textContent).not.toMatch(/2 weeks|Plus/)
  })

  // A line of 12px was all there was to touch (the independent check): on a touch screen the row is 44 points, as Nib's are.
  it('has a row for its box that a finger can find', () => {
    report()
    expect(box().closest('label')!.className).toMatch(/pointer-coarse:min-h-11/)
  })

  it('goes as a bug with nothing added, its box unticked until its writer ticks it', async () => {
    report({ synced: true })
    expect(box().checked).toBe(false)
    expect(screen.getByRole('dialog').textContent).toMatch(/Add system details: macOS 27\.1, sync on/)
    typeBug(BUG)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(mocks.send).toHaveBeenCalledWith(BUG)
    expect(mocks.how).toHaveBeenCalledWith('bug', null)
    expect(screen.getByRole('status').textContent).toBe('Your report is on its way. Thanks for helping fix it.')
  })

  it('adds the system’s version and whether sync is on once the box is ticked, as the line beside it says', async () => {
    report()
    expect(screen.getByRole('dialog').textContent).toMatch(/Add system details: macOS 27\.1, sync off/)
    fireEvent.click(box())
    typeBug(BUG)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(mocks.how).toHaveBeenCalledWith('bug', { os: '27.1', sync: false })
  })

  it('has no box where Nib can’t tell the system’s version, and adds nothing', async () => {
    mocks.os = null
    report()
    expect(screen.queryByRole('checkbox')).toBeNull()
    typeBug(BUG)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(mocks.how).toHaveBeenCalledWith('bug', null)
  })

  it('earns no two weeks, however long, and leaves them to give', async () => {
    const { onGift } = report()
    typeBug(BUG)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(onGift).not.toHaveBeenCalled()
    expect(mocks.gifted).not.toHaveBeenCalled()
  })

  // The review of the pull request: Send feedback open, then Commands → Report a bug…, was one form become the other,
  // with the two weeks it had found still to give.
  it('earns none even as a form that was feedback’s a moment ago', async () => {
    const onGift = vi.fn(() => Date.UTC(2026, 10, 22, 12))
    const { rerender } = render(<FeedbackDialog subscribed={false} onGift={onGift} onClose={() => {}} />)
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/first message of 200 characters or more earns/))
    rerender(<FeedbackDialog kind="bug" subscribed={false} onGift={onGift} onClose={() => {}} />)
    typeBug(BUG)
    expect(screen.getByRole('dialog').textContent).not.toMatch(/2 weeks|Plus/)
    fireEvent.click(sendButton())
    await screen.findByRole('status')
    expect(onGift).not.toHaveBeenCalled()
    expect(mocks.gifted).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('Your report is on its way. Thanks for helping fix it.')
  })

  it('keeps its own unsent words, apart from feedback’s', () => {
    report()
    typeBug(BUG)
    cleanup()
    dialog()
    expect((screen.getByLabelText('Your feedback') as HTMLTextAreaElement).value).toBe('')
    type(WORDS)
    cleanup()
    report()
    expect((screen.getByLabelText('What went wrong') as HTMLTextAreaElement).value).toBe(BUG)
  })
})

describe('sharing Nib with a friend', () => {
  function sharing(subscribed = false, given = false) {
    const onGift = vi.fn(() => Date.UTC(2026, 11, 15, 12))
    const onClose = vi.fn()
    render(<ShareNibDialog subscribed={subscribed} given={given} onGift={onGift} onClose={onClose} />)
    return { onGift, onClose }
  }
  const shareButton = () => screen.getByRole('button', { name: 'Share…' }) as HTMLButtonElement

  it('offers the two weeks, and hands Nib’s App Store page to the share sheet', async () => {
    sharing()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/2 weeks of Nib Plus/))
    expect(screen.getByRole('dialog').textContent).toMatch(/everything but sync/)
    fireEvent.click(shareButton())
    await screen.findByRole('status')
    expect(mocks.share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://apps.apple.com/app/nib-private-notes/id6815422995' }))
  })

  it('gives the two weeks once the share sheet says it shared, and says until when', async () => {
    const { onGift } = sharing()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/2 weeks/))
    fireEvent.click(shareButton())
    await screen.findByRole('status')
    expect(onGift).toHaveBeenCalledTimes(1)
    expect(mocks.shareGifted).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toMatch(/open until 15 December|open until December 15/)
    expect(screen.getByRole('status').textContent).toMatch(/everything but sync/)
  })

  it('gives the two weeks even if Share was pressed before Nib had looked whether they’re still to give', async () => {
    let answer = (_open: boolean) => {}
    mocks.shareOpen = new Promise<boolean>((resolve) => (answer = resolve))
    const { onGift } = sharing()
    fireEvent.click(shareButton())
    answer(true)
    await screen.findByRole('status')
    expect(onGift).toHaveBeenCalledTimes(1)
    expect(mocks.shareGifted).toHaveBeenCalledTimes(1)
  })

  it('gives nothing when the share sheet is closed without sharing, and can be tried again', async () => {
    mocks.share = vi.fn(async () => {
      throw new Error('Share canceled')
    })
    const { onGift, onClose } = sharing()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/2 weeks/))
    fireEvent.click(shareButton())
    await waitFor(() => expect(shareButton().disabled).toBe(false))
    expect(mocks.share).toHaveBeenCalledTimes(1)
    expect(onGift).not.toHaveBeenCalled()
    expect(mocks.shareGifted).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('says so if it didn’t share, and gives nothing', async () => {
    mocks.share = vi.fn(async () => {
      throw new Error('No view to present from')
    })
    const { onGift } = sharing()
    fireEvent.click(shareButton())
    expect((await screen.findByRole('alert')).textContent).toBe('That didn’t share. Please try again.')
    expect(onGift).not.toHaveBeenCalled()
  })

  it('remembers here, once shared, two weeks another device had: Nib downloaded again here gives none before the trades come back', async () => {
    sharing(false, true)
    fireEvent.click(shareButton())
    await screen.findByRole('status')
    expect(mocks.shareGifted).toHaveBeenCalledTimes(1)
  })

  it('still shares, with nothing to give, a second time, given on another device, or with Plus already', async () => {
    for (const [open, subscribed, given] of [[false, false, false], [true, false, true], [true, true, false]]) {
      mocks.shareOpen = open
      const { onGift } = sharing(subscribed, given)
      await new Promise((resolve) => setTimeout(resolve))
      expect(screen.getByRole('dialog').textContent).not.toMatch(/2 weeks/)
      fireEvent.click(shareButton())
      expect((await screen.findByRole('status')).textContent).not.toMatch(/open until/)
      expect(onGift).not.toHaveBeenCalled()
      expect(mocks.shareGifted).toHaveBeenCalledTimes(given ? 1 : 0)
      mocks.shareGifted.mockClear()
      cleanup()
    }
  })
})
