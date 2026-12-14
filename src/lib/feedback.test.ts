// @vitest-environment jsdom
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { setCountsAnswer } from './counts'
import { CALENDAR_KEY, rememberCardOffered } from './yearCard'
import { askDue, countLaunch, FEEDBACK_GIFT_MIN, feedbackEarns, FeedbackError, feedbackFits, giftStillOpen, launches, rememberGifted, rememberOffered, rememberShareGifted, sendFeedback, shareGiftStillOpen } from './feedback'
import { FEEDBACK_MIN } from './reported'

const held = vi.hoisted(() => ({ keychain: new Map<string, string>(), fails: false }))

vi.mock('./platform', () => ({ nativeApp: true, macApp: false, touchApp: true, deviceKind: () => 'ipad' }))
vi.mock('./keychain', () => ({
  keychain: {
    get: async ({ key, lasting }: { key: string; lasting?: boolean }) => {
      if (held.fails || !lasting) throw new Error('no')
      return { value: held.keychain.get(key) ?? null }
    },
    set: async ({ key, value, lasting }: { key: string; value: string; lasting?: boolean }) => {
      if (lasting) held.keychain.set(key, value)
    },
  },
}))

const launch = (times = 1) => {
  for (let i = 0; i < times; i++) countLaunch()
}

/** What deleting Nib and downloading it again does: the web view's storage goes, the Keychain stays. */
const downloadAgain = () => localStorage.clear()

beforeEach(() => {
  localStorage.clear()
  held.keychain.clear()
  held.fails = false
})

describe('what Nib asks once', () => {
  it('asks nothing at the first launch', async () => {
    launch()
    expect(await askDue()).toBeNull()
  })

  it('asks about counts at the second launch, and only until answered', async () => {
    launch(2)
    expect(await askDue()).toBe('counts')
    setCountsAnswer(false)
    expect(await askDue()).toBeNull()
  })

  it('offers feedback at the third launch', async () => {
    setCountsAnswer(true)
    launch(2)
    expect(await askDue()).toBeNull()
    launch()
    expect(launches()).toBe(3)
    expect(await askDue()).toBe('feedback')
  })

  it('still offers it at a later launch, if the third had no quiet moment', async () => {
    setCountsAnswer(true)
    launch(7)
    expect(await askDue()).toBe('feedback')
  })

  it('offers feedback once', async () => {
    setCountsAnswer(true)
    launch(3)
    await rememberOffered()
    launch(20)
    // Then only the writing buddy, once (lib/buddy).
    expect(await askDue()).toBe('buddy')
  })

  it('offers the writing buddy once, a launch after feedback, and not if it was set in Settings first', async () => {
    vi.resetModules()
    const fresh = await import('./feedback')
    const counts = await import('./counts')
    const buddy = await import('./buddy')
    counts.setCountsAnswer(true)
    for (let i = 0; i < 3; i++) fresh.countLaunch()
    expect(await fresh.askDue()).toBe('feedback')
    await fresh.rememberOffered()
    expect(await fresh.askDue()).toBeNull()
    fresh.countLaunch()
    expect(await fresh.askDue()).toBe('buddy')
    buddy.setBuddy(false)
    expect(await fresh.askDue()).toBeNull()

    // Turned on in Settings before its turn came: not offered.
    localStorage.clear()
    vi.resetModules()
    const again = await import('./feedback')
    ;(await import('./counts')).setCountsAnswer(true)
    ;(await import('./buddy')).setBuddy(true)
    for (let i = 0; i < 5; i++) again.countLaunch()
    await again.rememberOffered()
    // Not the buddy: the next turn, invitations to write, at the fifth launch.
    expect(await again.askDue()).toBe('invitations')
  })

  it('offers invitations to write once, on their own, a launch after the writing buddy, and not if set in Settings first', async () => {
    vi.resetModules()
    const fresh = await import('./feedback')
    ;(await import('./counts')).setCountsAnswer(true)
    ;(await import('./buddy')).setBuddy(false)
    await fresh.rememberOffered()
    for (let i = 0; i < 4; i++) fresh.countLaunch()
    expect(await fresh.askDue()).toBeNull()
    fresh.countLaunch()
    expect(await fresh.askDue()).toBe('invitations')
    const invitations = await import('./invitationSwitch')
    invitations.declineInvitations()
    expect(await fresh.askDue()).toBeNull()
    expect(invitations.invitationsOn()).toBe(false)
    // Turned on in Settings before its turn came: not offered.
    localStorage.clear()
    ;(await import('./counts')).setCountsAnswer(true)
    ;(await import('./buddy')).setBuddy(false)
    invitations.setInvitationsOn(true)
    for (let i = 0; i < 6; i++) fresh.countLaunch()
    expect(await fresh.askDue()).toBeNull()
  })

  it('offers the year’s card in December, once, after counts and before feedback', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 3, 12) })
    onTestFinished(() => void vi.useRealTimers())
    setCountsAnswer(true)
    launch(3)
    localStorage.setItem(CALENDAR_KEY, JSON.stringify({ '2026-12-01': 300 }))
    expect(await askDue()).toBe('card')
    rememberCardOffered(Date.now())
    expect(await askDue()).toBe('feedback')
  })

  it('does not offer feedback again after Nib is deleted and downloaded again', async () => {
    setCountsAnswer(true)
    launch(3)
    await rememberOffered()
    downloadAgain()
    setCountsAnswer(true)
    launch(3)
    expect(launches()).toBe(3)
    expect(await askDue()).toBeNull()
  })

  it('would rather not ask than risk asking twice, if the Keychain can’t say', async () => {
    setCountsAnswer(true)
    launch(3)
    held.fails = true
    expect(await askDue()).toBeNull()
  })

  it('lets the launch go uncounted when storage is full, rather than stop Nib opening', () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    onTestFinished(() => full.mockRestore())
    expect(() => countLaunch()).not.toThrow()
    expect(launches()).toBe(0)
  })
})

describe('the two weeks for feedback', () => {
  it('are open until given, even after Nib is deleted and downloaded again', async () => {
    expect(await giftStillOpen()).toBe(true)
    await rememberGifted()
    downloadAgain()
    expect(await giftStillOpen()).toBe(false)
  })

  it('stay shut if the Keychain can’t say', async () => {
    held.fails = true
    expect(await giftStillOpen()).toBe(false)
  })
})

describe('the two weeks for a first share of Nib with a friend', () => {
  it('are open until given, even after Nib is deleted and downloaded again', async () => {
    expect(await shareGiftStillOpen()).toBe(true)
    await rememberShareGifted()
    downloadAgain()
    expect(await shareGiftStillOpen()).toBe(false)
  })

  it('are kept apart from feedback’s: either given leaves the other open', async () => {
    await rememberGifted()
    expect(await shareGiftStillOpen()).toBe(true)
    held.keychain.clear()
    await rememberShareGifted()
    expect(await giftStillOpen()).toBe(true)
  })

  it('stay shut if the Keychain can’t say', async () => {
    held.fails = true
    expect(await shareGiftStillOpen()).toBe(false)
  })
})

describe('a feedback message', () => {
  // It had to be 200 characters, which kept out a short bug report; 200 now earns the two weeks, and a shorter one
  // goes without them (the owner's decision on the audit of 2026-11-29, Medium 5).
  it('has to be more than a word, and not a book; 200 characters earn the two weeks', () => {
    expect(feedbackFits('   hi   ')).toBe(false)
    expect(feedbackFits('Crashes!')).toBe(false)
    expect(feedbackFits(`  ${'x'.repeat(FEEDBACK_MIN - 1)}  `)).toBe(false)
    expect(feedbackFits('Sync fails')).toBe(true)
    expect(feedbackFits('Export to PDF crashes on my Mac.')).toBe(true)
    expect(feedbackFits('x'.repeat(4000))).toBe(true)
    expect(feedbackFits('x'.repeat(4001))).toBe(false)
    expect(FEEDBACK_GIFT_MIN).toBe(200)
    expect(feedbackEarns(`  ${'x'.repeat(199)}  `)).toBe(false)
    expect(feedbackEarns('x'.repeat(200))).toBe(true)
  })

  // A new Nib before the server takes short ones (worker/feedback deployed first, but not yet): it refuses them as it
  // did, and the writer is told what to do, not to try again in a little while.
  it('short, refused by a server from before short ones were taken, says it needs 200 for now', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'A message, a device and a version, please.' }), { status: 400 }))
    await expect(sendFeedback('Export to PDF crashes on my Mac.')).rejects.toThrow(new FeedbackError('That didn’t send: for now, a message needs 200 characters or more. Add a little and send it again.'))
    await expect(sendFeedback('x'.repeat(200))).rejects.toThrow(new FeedbackError('That didn’t send. Please try again in a little while.'))
  })

  it('goes with the kind of device and version and nothing else', async () => {
    let sent: Record<string, unknown> = {}
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string)
      return new Response('{}', { status: 200 })
    })
    await sendFeedback('  A word count per chapter.  ')
    expect(Object.keys(sent).sort()).toEqual(['device', 'text', 'version'])
    expect(sent.text).toBe('A word count per chapter.')
    expect(sent.device).toBe('ipad')
  })

  it('that’s a bug goes to its own address, with the system’s version and sync only if they were added', async () => {
    const calls: { url: string; sent: Record<string, unknown> }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, sent: JSON.parse(init.body as string) })
      return new Response('{}', { status: 200 })
    })
    await sendFeedback('Export stops halfway.', 'bug')
    await sendFeedback('Export stops halfway.', 'bug', { os: '27.1', sync: true })
    // Never with an idea, whatever it's handed.
    await sendFeedback('A word count per chapter.', 'idea', { os: '27.1', sync: true })
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/v1/feedback/bugs', '/v1/feedback/bugs', '/v1/feedback'])
    expect(calls.map((call) => Object.keys(call.sent).sort())).toEqual([['device', 'text', 'version'], ['details', 'device', 'text', 'version'], ['device', 'text', 'version']])
    expect(calls[1].sent.details).toEqual({ os: '27.1', sync: true })
  })

  it('that’s a bug, to a server from before bugs, says they can’t be taken yet; an idea never says so', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'Not found.' }), { status: 404 }))
    await expect(sendFeedback('Export stops halfway.', 'bug')).rejects.toThrow(new FeedbackError('Bug reports can’t be taken just yet. Your words are still here: please try again later.'))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(new FeedbackError('That didn’t send. Please try again in a little while.'))
  })

  // The 200 a short idea is told of is the gift's, and a server's from before short ones: neither is a bug's.
  it('that’s a bug, refused as not one Nib sends, isn’t told to run to 200 characters', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'Those details aren’t ones Nib sends.' }), { status: 400 }))
    await expect(sendFeedback('Export stops halfway.', 'bug', { os: '27.1', sync: true })).rejects.toThrow(new FeedbackError('That didn’t send. Please try again in a little while.'))
  })

  it('says what went wrong, offline, refused or failed', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline')
    })
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(/connection/)
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 429 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(/tomorrow/)
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 502 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toBeInstanceOf(FeedbackError)
  })

  it('refused, says why in the server’s words, so a full inbox isn’t told as too many from here', async () => {
    const full = 'So many people have written today that Nib’s inbox is full. Please try again tomorrow.'
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: full }), { status: 429 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(full)
  })

  it('with the inbox full till it is read, says so in the server’s words, not “a little while”', async () => {
    const unread = 'Nib’s inbox is full until its messages have been read. Please try again in a day or two.'
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: unread }), { status: 503 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(new FeedbackError(unread))
    vi.stubGlobal('fetch', async () => new Response('Service Unavailable', { status: 503 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(new FeedbackError('That didn’t send. Please try again in a little while.'))
  })

  it('shows the server’s words without the spaces around them', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: '  \n Try again tomorrow.  \n' }), { status: 429 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(new FeedbackError('Try again tomorrow.'))
  })

  it('shows words of up to 300 characters, emoji counted as one, and its own past that', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: '📝'.repeat(300) }), { status: 429 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(new FeedbackError('📝'.repeat(300)))
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'x'.repeat(301) }), { status: 429 }))
    await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(new FeedbackError('Too many messages from here today. Please try again tomorrow.'))
  })

  it('refused with no words it can use, says its own: from here, tomorrow', async () => {
    const own = 'Too many messages from here today. Please try again tomorrow.'
    for (const body of ['<html>Slow down</html>', JSON.stringify({ error: 42 }), JSON.stringify({ error: '' }), JSON.stringify({ error: 'x'.repeat(3000) })]) {
      vi.stubGlobal('fetch', async () => new Response(body, { status: 429 }))
      await expect(sendFeedback('A word count per chapter.')).rejects.toThrow(own)
    }
  })
})
