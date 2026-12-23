// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'

/** When the day's coins and its pack come up of their own accord (lib/useUnprompted), on an iPhone, the rest stood in for. */

// An iPhone, or for a test that says, a Mac.
const device = vi.hoisted(() => ({ touch: true }))
vi.mock('./platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./platform')>()),
  nativeApp: true,
  get touchApp() {
    return device.touch
  },
}))
vi.mock('./cloud', () => ({ keepInCloud: (looked: () => void) => (looked(), () => {}) }))
// What's due to be asked once (lib/feedback): nothing, unless a test says.
const asked = vi.hoisted(() => ({ due: null as 'card' | 'feedback' | 'buddy' | null, remembered: { offered: 0 }, wait: 0, launches: 0 }))
vi.mock('./feedback', () => ({
  // The Keychain's answer, at once or after `wait` ms.
  askDue: () => new Promise((resolve) => (asked.wait ? setTimeout(() => resolve(asked.due), asked.wait) : resolve(asked.due))),
  rememberOffered: async () => void asked.remembered.offered++,
  countLaunch: () => void asked.launches++,
}))
// The daily reminder: offered already, unless a test says.
const reminder = vi.hoisted(() => ({ asked: true }))
vi.mock('./dailyReminder', () => ({ dailyAsked: () => reminder.asked }))
// Apple's prompt for a review (NibStore review).
const review = vi.hoisted(() => vi.fn(async () => ({ asked: true })))
vi.mock('./plus', () => ({ store: { review } }))

const { useUnprompted } = await import('./useUnprompted')
const { cardCame } = await import('./quiet')
const { firstUse, goodMoment } = await import('./review')
const { ROW_MS } = await import('./quiet')
const { LAUNCH_AWAY_MS } = await import('./launch')
const { cheer, hush, SAY_MS, spoke } = await import('./cheers')
const { setDailyCards } = await import('./dailyCards')
const { setFeature } = await import('./features')

type Props = Parameters<typeof useUnprompted>[0]
const firsts = { begun: true, earned: false, celebrating: false, celebrate: () => {}, grant: () => {} } as unknown as Props['firsts']
const synced = { known: true, code: null, status: { state: 'inactive' } } as unknown as Props['sync']
const day = (more: Partial<Props> = {}): Props => ({
  listed: [],
  writing: true,
  sync: synced,
  plusKnown: true,
  coinsDue: true,
  packWaiting: true,
  today: '2026-11-17',
  firsts,
  held: false,
  sealed: false,
  ...more,
})
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const back = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))
/** The caret in the writing, as iOS leaves it when Nib comes back. */
function caretInWriting() {
  const writing = document.createElement('div')
  writing.className = 'ProseMirror'
  writing.tabIndex = 0
  document.body.append(writing)
  writing.focus()
  return writing
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  asked.due = null
  asked.wait = 0
  device.touch = true
  hush()
  cleanup()
  document.body.replaceChildren()
  vi.useRealTimers()
})

describe('the day’s coins and its pack, coming up unasked', () => {
  it('come a moment after Nib opens: the coins, then, those collected, the pack', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
    act(() => result.current.closeCoins())
    rerender(day({ coinsDue: false }))
    pass(700)
    expect(result.current.packOpen).toBe('offered')
  })

  // The library is read again with every save, and what sync brings: each began the wait afresh.
  it('aren’t put off by a save', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    pass(600)
    rerender(day({ listed: [] }))
    pass(150)
    expect(result.current.coinsOpen).toBe('offered')
  })

  it('don’t wait five seconds on a sync that only looks when asked', () => {
    const manual = { known: true, code: 'a-code', status: { state: 'manual' } } as unknown as Props['sync']
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ sync: manual }) })
    pass(1000)
    expect(result.current.coinsOpen).toBe('offered')
  })

  it('do wait, five seconds at most, on a sync that hasn’t yet looked', () => {
    const syncing = { known: true, code: 'a-code', status: { state: 'syncing' } } as unknown as Props['sync']
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ sync: syncing }) })
    pass(4000)
    expect(result.current.coinsOpen).toBe(false)
    pass(1000)
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
  })

  // Two unasked is the most in a row, and the pack counted as the third.
  it('are the one arrival: the pack follows its coins though something else came up just before them', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    act(() => cardCame())
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
    act(() => result.current.closeCoins())
    rerender(day({ coinsDue: false }))
    pass(700)
    expect(result.current.packOpen).toBe('offered')
  })

  it('still wait their turn as a third: a pack with no coins before it, after two others', () => {
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false }) })
    act(() => (cardCame(), cardCame()))
    pass(1400)
    expect(result.current.packOpen).toBe(false)
  })

  // The audit of 12 December (U21): after Collect, a tap outside the coins card closed it, the pack came 0.8 s later, and
  // the next tap closed that. A tap outside, or Escape, is "not now" for the pack too.
  it('closed once collected by a tap outside or Escape: the pack put off, as its Later does, and offered again at the next launch', () => {
    const { result, rerender, unmount } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
    act(() => result.current.closeCoins(true))
    rerender(day({ coinsDue: false }))
    pass(2000)
    expect(result.current.packOpen).toBe(false)
    unmount()
    const next = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false }) })
    pass(700)
    expect(next.result.current.packOpen).toBe('offered')
  })
  // Found by the check of that fix: left up over midnight, the card closed by a tap outside put off the new day's pack.
  it('closed by a tap outside after midnight: only the pack of the day the card was for is put off', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
    // Collected, and the day turns with the card still up.
    rerender(day({ coinsDue: false }))
    rerender(day({ today: '2026-11-18' }))
    act(() => result.current.closeCoins(true))
    pass(2100)
    // The new day's coins, then its pack once they're collected and Done closes the card.
    expect(result.current.coinsOpen).toBe('offered')
    rerender(day({ today: '2026-11-18', coinsDue: false }))
    act(() => result.current.closeCoins())
    pass(2100)
    expect(result.current.packOpen).toBe('offered')
  })
})

// The audit of 12 December (U13): the two came up every day, and couldn't be turned off.
describe('the day’s coins and its pack, turned off in Settings', () => {
  beforeEach(() => setDailyCards(false))
  afterEach(() => setDailyCards(true))

  it('don’t come up as Nib opens, nor on a new day', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    pass(2100)
    expect(result.current.coinsOpen).toBe(false)
    expect(result.current.packOpen).toBe(false)
    rerender(day({ today: '2026-11-18' }))
    pass(2100)
    expect(result.current.coinsOpen).toBe(false)
    expect(result.current.packOpen).toBe(false)
  })

  it('leave the caret, and the keyboard, where they are on coming back on a new day', () => {
    const writing = caretInWriting()
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    pass(700)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      rerender(day({ today: '2026-11-18' }))
    })
    expect(document.activeElement).toBe(writing)
    pass(1400)
    expect(result.current.coinsOpen).toBe(false)
  })

  // Uncollected, they held back all that comes after them, for good.
  it('don’t hold back what comes after them', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('card')
  })

  it('leave the coins to be asked for, once the App Store has said whether Plus is on, and open them when they are', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ plusKnown: false }) })
    expect(result.current.coinsWaiting).toBe(false)
    rerender(day())
    expect(result.current.coinsWaiting).toBe(true)
    act(() => result.current.openCoins())
    expect(result.current.coinsOpen).toBe(true)
    expect(result.current.coinsWaiting).toBe(false)
    act(() => result.current.closeCoins())
    rerender(day({ coinsDue: false }))
    expect(result.current.coinsWaiting).toBe(false)
    // Turned on again, they come up as ever, and aren't waiting to be asked for.
    act(() => setDailyCards(true))
    rerender(day({ today: '2026-11-18' }))
    expect(result.current.coinsWaiting).toBe(false)
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
  })
})

describe('coming back to the front with the caret in the writing', () => {
  it('puts the keyboard away for a new day’s coins, which then come', () => {
    const writing = caretInWriting()
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    pass(700)
    // The day is read again as Nib comes back (lib/useStamps), in the same breath.
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      rerender(day({ today: '2026-11-18' }))
    })
    expect(document.activeElement).not.toBe(writing)
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
  })

  it('leaves the caret where it is with nothing new to bring', () => {
    const writing = caretInWriting()
    renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    back()
    pass(700)
    expect(document.activeElement).toBe(writing)
  })

  // Come back to while something held it all (focus mode, say), the coming back was taken as seen, and the coins then waited on the caret for good.
  it('puts the keyboard away once what held the coins back has gone', () => {
    const writing = caretInWriting()
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ held: true }) })
    back()
    expect(document.activeElement).toBe(writing)
    rerender(day({ held: false }))
    expect(document.activeElement).not.toBe(writing)
    pass(700)
    expect(result.current.coinsOpen).toBe('offered')
  })

  it('doesn’t take the keyboard from writing that goes on past midnight', () => {
    const writing = caretInWriting()
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    back()
    pass(700)
    rerender(day({ today: '2026-11-18' }))
    pass(1400)
    expect(document.activeElement).toBe(writing)
    expect(result.current.coinsOpen).toBe(false)
  })
})

/** A finger on the screen, or a click on a Mac: what Nib asks once waits for one this launch, and a pause after it. */
const touch = () => act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))

describe('what Nib asks once', () => {
  beforeEach(() => {
    localStorage.clear()
    asked.remembered.offered = 0
  })

  // Kept as offered only once answered or put off with its own button (components/Goals YearCardOffer, App): a tap
  // outside closes it unanswered, and it comes back at a later launch (the owner's word, 14 December).
  it('offers the year’s card, after the day’s coins and pack, and remembers nothing for its coming up', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('card')
    expect(localStorage.getItem('nib-goal-card')).toBeNull()
  })

  it('offers feedback and remembers nothing for its coming up', async () => {
    asked.due = 'feedback'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('feedback')
    expect(asked.remembered.offered).toBe(0)
  })

  // The first tap after launch went to a question come up a moment before, and answered it (the owner's word, 14 December).
  it('asks nothing before Nib has been touched this launch, however long it waits', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(result.current.asking).toBeNull()
  })

  it('asks once touched and then left alone two seconds, each touch starting the two afresh', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    touch()
    await act(async () => void vi.advanceTimersByTime(1400))
    expect(result.current.asking).toBeNull()
    touch()
    await act(async () => void vi.advanceTimersByTime(1900))
    expect(result.current.asking).toBeNull()
    await act(async () => void vi.advanceTimersByTime(800))
    expect(result.current.asking).toBe('card')
  })

  // The owner's word, 14 December, before the merge: a pause is timed by a clock that runs on whatever the device's is set to.
  it('waits its two seconds whatever the device’s clock is set to meanwhile', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    vi.setSystemTime(Date.now() - 3_600_000)
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('card')
  })

  // Found by the break test of 14 December: the Keychain took its time, and a touch meanwhile wasn't waited out.
  it('asks nothing this launch when touched while it looks for what’s due', async () => {
    asked.due = 'card'
    asked.wait = 1500
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    touch()
    // Each timer and what it starts in its turn: the Keychain's answer comes 1.5 s after the touch.
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)))
    expect(result.current.asking).toBeNull()
  })

  // A keyboard, or VoiceOver, whose double tap is a click with no finger down: they were never asked.
  it('takes a key or a click for a touch', async () => {
    for (const event of [new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }), new MouseEvent('click', { bubbles: true })]) {
      asked.due = 'card'
      const { result, unmount } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
      act(() => void document.body.dispatchEvent(event))
      await act(async () => void vi.advanceTimersByTime(5 * 700))
      expect(result.current.asking).toBe('card')
      unmount()
    }
  })

  // A finger held on the library, as in a drag, isn't a pause.
  it('waits its two seconds from the finger lifted', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(3000))
    act(() => void document.body.dispatchEvent(new Event('pointerup', { bubbles: true })))
    await act(async () => void vi.advanceTimersByTime(1400))
    expect(result.current.asking).toBeNull()
    await act(async () => void vi.advanceTimersByTime(1400))
    expect(result.current.asking).toBe('card')
  })

  // Come back to, Nib is as good as opened afresh: the first tap then would have met the question.
  it('waits for a touch afresh after Nib has been away', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    try {
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      await act(async () => void vi.advanceTimersByTime(30_000))
    } finally {
      delete (document as { visibilityState?: unknown }).visibilityState
    }
    back()
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.asking).toBeNull()
    touch()
    await act(async () => void vi.advanceTimersByTime(2800))
    expect(result.current.asking).toBe('card')
  })

  // A launch is where touches are counted from: one in an earlier launch's page (the hook mounted afresh) doesn't count.
  it('counts touches from this launch only', async () => {
    asked.due = 'card'
    const first = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    first.unmount()
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.asking).toBeNull()
  })
})

// Apple's own prompt (NibStore review), on the day of a good moment (lib/review), last of all and at a pause.
describe('asking for a review', () => {
  // Touched as it opens: the review comes after what Nib asks once, which waits for that.
  const asks = (more: Partial<Props> = {}) => {
    const hook = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, ...more }) })
    touch()
    return hook
  }
  // What Nib asks once has its five ticks first, then the review its own.
  const turns = async (n = 2) => {
    for (let turn = 0; turn < n; turn++) await act(async () => void vi.advanceTimersByTime(5 * 700))
  }

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    // A device long past the first week (lib/review).
    firstUse(Date.now() - 400 * 86_400_000)
    review.mockClear()
    review.mockResolvedValue({ asked: true })
  })

  it('asks at a pause after a good moment, once, and keeps when it did', async () => {
    asks()
    await turns()
    expect(review).not.toHaveBeenCalled()
    act(() => goodMoment())
    await turns()
    expect(review).toHaveBeenCalledTimes(1)
    expect(Date.now() - Number(localStorage.getItem('nib-review-asked'))).toBeLessThan(10_000)
    // Looked at again, coming back to the front: what's kept is what holds it back.
    act(() => goodMoment())
    back()
    await turns(3)
    expect(review).toHaveBeenCalledTimes(1)
  })

  it('doesn’t in the first week of this device’s use', async () => {
    localStorage.clear()
    firstUse(Date.now() - 2 * 86_400_000)
    goodMoment()
    asks()
    await turns(3)
    expect(review).not.toHaveBeenCalled()
  })

  // Not straight after one either: the coins alone, the pack alone, the daily reminder's offer, the Plus offer.
  it('waits ten minutes after anything else that came up unasked, even one', async () => {
    asks()
    // Nib opening is where the cards are counted from (lib/quiet watchTyping): this one comes after.
    act(() => cardCame())
    act(() => goodMoment())
    await turns(3)
    expect(review).not.toHaveBeenCalled()
    await act(async () => void vi.advanceTimersByTime(ROW_MS))
    expect(review).toHaveBeenCalledTimes(1)
  })

  it('doesn’t in a launch where Nib asked something else', async () => {
    asked.due = 'card'
    goodMoment()
    const { result } = asks()
    await turns(3)
    expect(result.current.asking).toBe('card')
    act(() => result.current.endAsking())
    await turns(3)
    expect(review).not.toHaveBeenCalled()
  })

  it('waits for the caret to leave the writing, and a minute from the last key', async () => {
    asks()
    // What Nib asks once has looked, and asked nothing: then the writing, and the moment.
    await turns()
    const writing = caretInWriting()
    act(() => goodMoment())
    await turns(3)
    expect(review).not.toHaveBeenCalled()
    // A key typed (jsdom has no contentEditable: a field stands in), and the caret out of the writing.
    const field = document.createElement('textarea')
    document.body.append(field)
    act(() => void field.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })))
    act(() => writing.blur())
    await turns(3)
    expect(review).not.toHaveBeenCalled()
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(review).toHaveBeenCalledTimes(1)
  })

  // A Mac's writing has no keyboard to come up, so a pause there is only the keys (lib/quiet): the caret is looked at too.
  it('waits for the caret to leave the writing on a Mac too, however long since the last key', async () => {
    device.touch = false
    asks()
    await turns()
    const writing = caretInWriting()
    act(() => goodMoment())
    await act(async () => void vi.advanceTimersByTime(120_000))
    expect(review).not.toHaveBeenCalled()
    act(() => writing.blur())
    await turns(1)
    expect(review).toHaveBeenCalledTimes(1)
  })

  it('waits while the shut vault’s screen is up, or the buddy has something to say', async () => {
    goodMoment()
    const { rerender } = asks({ sealed: true })
    await turns(3)
    expect(review).not.toHaveBeenCalled()
    act(() => cheer({ kind: 'goal' }))
    rerender(day({ coinsDue: false, packWaiting: false, sealed: false }))
    await turns(3)
    expect(review).not.toHaveBeenCalled()
    // Said, it stays by the corner a while.
    act(() => spoke())
    await act(async () => void vi.advanceTimersByTime(SAY_MS))
    expect(review).not.toHaveBeenCalled()
    await turns(1)
    expect(review).toHaveBeenCalledTimes(1)
  })

  it('keeps nothing when Apple wasn’t asked, behind Lock Nib’s cover or with Nib away', async () => {
    review.mockResolvedValue({ asked: false })
    goodMoment()
    asks()
    await turns()
    expect(review).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('nib-review-asked')).toBeNull()
  })
})

// The owner's word, 14 December, before the merge: offered as the first pack is put away, it came up under the next tap.
describe('the daily reminder’s offer', () => {
  // Stamps on (lib/features): the reminder is for the day's pack.
  beforeEach(() => {
    reminder.asked = false
    setFeature('stamps', true)
  })
  afterEach(() => {
    reminder.asked = true
    localStorage.clear()
  })

  it('waits, after the pack is put away, for Nib to be left alone two seconds', () => {
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    act(() => result.current.offerDaily())
    expect(result.current.offeringDaily).toBe(false)
    act(() => void vi.advanceTimersByTime(1400))
    touch()
    act(() => void vi.advanceTimersByTime(1400))
    expect(result.current.offeringDaily).toBe(false)
    act(() => void vi.advanceTimersByTime(1400))
    expect(result.current.offeringDaily).toBe(true)
  })
})

// Found by the break test of 14 December: Stamps turned off while it waited.
describe('the daily reminder’s offer, with Stamps off', () => {
  beforeEach(() => void (reminder.asked = false))
  afterEach(() => void (reminder.asked = true))

  it('isn’t made', () => {
    setFeature('stamps', false)
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    act(() => result.current.offerDaily())
    act(() => void vi.advanceTimersByTime(5000))
    expect(result.current.offeringDaily).toBe(false)
  })
})

// The owner's word, 14 December, after the merge: never two questions in one launch, and "How do you write?" one of them,
// as the others are asked.
describe('how they write, asked of a writer from before', () => {
  beforeEach(() => localStorage.clear())

  it('is asked as what Nib asks once, touched and left alone first, and nothing else that launch: Inkwell’s question waits for the next', async () => {
    asked.due = 'buddy'
    const first = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, typeDue: true }) })
    await act(async () => void vi.advanceTimersByTime(10 * 700))
    expect(first.result.current.asking).toBeNull()
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(first.result.current.asking).toBe('type')
    act(() => first.result.current.endAsking())
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(first.result.current.asking).toBeNull()

    first.unmount()
    const next = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, typeDue: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(next.result.current.asking).toBe('buddy')
  })
})


// The owner's word, 14 December, after the merge: never two questions in one launch.
describe('one question a launch', () => {
  beforeEach(() => {
    reminder.asked = false
    setFeature('stamps', true)
    firstUse(Date.now() - 400 * 86_400_000)
    review.mockClear()
  })
  afterEach(() => {
    reminder.asked = true
    localStorage.clear()
  })
  const opened = () => renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })

  it('makes no daily reminder offer after what Nib asks once has asked, and says so to the Plus offer', async () => {
    asked.due = 'feedback'
    const { result } = opened()
    touch()
    expect(result.current.questionAsked()).toBe(false)
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('feedback')
    expect(result.current.questionAsked()).toBe(true)
    act(() => result.current.endAsking())
    touch()
    act(() => result.current.offerDaily())
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.offeringDaily).toBe(false)
  })

  it('asks nothing else, nor the review, once the daily reminder has been offered', async () => {
    asked.due = 'feedback'
    const { result } = opened()
    touch()
    act(() => result.current.offerDaily())
    await act(async () => void vi.advanceTimersByTime(2800))
    expect(result.current.offeringDaily).toBe(true)
    act(() => result.current.setOfferingDaily(false))
    act(() => goodMoment())
    await act(async () => void vi.advanceTimersByTime(ROW_MS + 60_000))
    expect(result.current.asking).toBeNull()
    expect(review).not.toHaveBeenCalled()
  })

  it('asks nothing once the Plus offer has come', async () => {
    asked.due = 'feedback'
    const { result } = opened()
    act(() => result.current.questionCame())
    touch()
    act(() => result.current.offerDaily())
    act(() => goodMoment())
    await act(async () => void vi.advanceTimersByTime(ROW_MS + 60_000))
    expect(result.current.asking).toBeNull()
    expect(result.current.offeringDaily).toBe(false)
    expect(review).not.toHaveBeenCalled()
  })
})

// Found by the break test of 14 December, after the merge.
describe('one question a launch, and what else comes', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => void (asked.wait = 0))

  it('says where notes are kept the launch "How do you write?" came, as it does after anything else: a while after it', async () => {
    const say = vi.fn()
    const { result } = renderHook((props: Props) => useUnprompted(props), {
      initialProps: day({ coinsDue: false, packWaiting: false, typeDue: true, onlyHereDue: true, sayOnlyHere: say }),
    })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('type')
    act(() => result.current.endAsking())
    await act(async () => void vi.advanceTimersByTime(ROW_MS + 60_000))
    expect(say).toHaveBeenCalledTimes(1)
  })

  // The hand test of 16 December: it came as Nib opened, before any touch, and the library's pen moved up as it came, from under a first tap.
  it('says where notes are kept only once Nib has been touched this launch and left alone two seconds, as what Nib asks once', async () => {
    const say = vi.fn()
    renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, onlyHereDue: true, sayOnlyHere: say }) })
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(say).not.toHaveBeenCalled()
    touch()
    await act(async () => void vi.advanceTimersByTime(1400))
    expect(say).not.toHaveBeenCalled()
    await act(async () => void vi.advanceTimersByTime(1400))
    expect(say).toHaveBeenCalledTimes(1)
  })

  it('brings up no question already on its way once the Plus offer has come', async () => {
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, typeDue: true }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(3 * 700))
    act(() => result.current.questionCame())
    await act(async () => void vi.advanceTimersByTime(10 * 700))
    expect(result.current.asking).toBeNull()
  })

  it('asks nothing the Keychain answers for once the Plus offer has come while it looked', async () => {
    asked.due = 'feedback'
    asked.wait = 1000
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    act(() => result.current.questionCame())
    await act(async () => void vi.advanceTimersByTime(1500))
    expect(result.current.asking).toBeNull()
  })
})

// The owner's word, 14 December: on a Mac, Nib come back to after eight hours in the background is a new launch.
describe('a new launch, on a Mac', () => {
  beforeEach(() => {
    device.touch = false
    asked.launches = 0
    localStorage.clear()
  })
  afterEach(() => void (device.touch = true))
  function away(ms: number) {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    vi.setSystemTime(Date.now() + ms)
    delete (document as { visibilityState?: unknown }).visibilityState
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
  }

  // Found by the break test of 14 December: the question up was cleared from the count with it still up.
  it('takes a question still up as the new launch begins for that launch’s one', async () => {
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, typeDue: true }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('type')
    away(LAUNCH_AWAY_MS)
    act(() => result.current.endAsking())
    touch()
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.asking).toBeNull()
  })

  it('takes the Plus offer still up as the new launch begins for that launch’s one too', async () => {
    asked.due = 'feedback'
    const hook = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, held: true, questionUp: true }) })
    act(() => hook.result.current.questionCame())
    away(LAUNCH_AWAY_MS)
    hook.rerender(day({ coinsDue: false, packWaiting: false, held: false, questionUp: false }))
    touch()
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(hook.result.current.asking).toBeNull()
  })

  // Found by the break test of 14 December: as Nib opened again on an iPhone offers it again.
  it('offers the day’s pack again, put off before', async () => {
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: true }) })
    await act(async () => void vi.advanceTimersByTime(3000))
    expect(result.current.packOpen).toBe('offered')
    act(() => result.current.closePack())
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.packOpen).toBe(false)
    away(LAUNCH_AWAY_MS)
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.packOpen).toBe('offered')
  })

  it('asks its one question afresh, and not after less than eight hours away', async () => {
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    touch()
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('card')
    act(() => result.current.endAsking())
    asked.due = 'feedback'
    away(LAUNCH_AWAY_MS - 60_000)
    touch()
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.asking).toBeNull()
    expect(asked.launches).toBe(0)
    away(LAUNCH_AWAY_MS)
    expect(asked.launches).toBe(1)
    touch()
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(result.current.asking).toBe('feedback')
  })
})

