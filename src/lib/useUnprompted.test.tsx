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
const asked = vi.hoisted(() => ({ due: null as 'card' | null }))
vi.mock('./feedback', () => ({ askDue: async () => asked.due, rememberOffered: async () => {} }))
vi.mock('./dailyReminder', () => ({ dailyAsked: () => true }))
// Apple's prompt for a review (NibStore review).
const review = vi.hoisted(() => vi.fn(async () => ({ asked: true })))
vi.mock('./plus', () => ({ store: { review } }))

const { useUnprompted } = await import('./useUnprompted')
const { cardCame } = await import('./quiet')
const { firstUse, goodMoment } = await import('./review')
const { ROW_MS } = await import('./quiet')
const { cheer, hush, SAY_MS, spoke } = await import('./cheers')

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
    expect(result.current.coinsOpen).toBe(true)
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
    expect(result.current.coinsOpen).toBe(true)
  })

  it('don’t wait five seconds on a sync that only looks when asked', () => {
    const manual = { known: true, code: 'a-code', status: { state: 'manual' } } as unknown as Props['sync']
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ sync: manual }) })
    pass(1000)
    expect(result.current.coinsOpen).toBe(true)
  })

  it('do wait, five seconds at most, on a sync that hasn’t yet looked', () => {
    const syncing = { known: true, code: 'a-code', status: { state: 'syncing' } } as unknown as Props['sync']
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ sync: syncing }) })
    pass(4000)
    expect(result.current.coinsOpen).toBe(false)
    pass(1000)
    pass(700)
    expect(result.current.coinsOpen).toBe(true)
  })

  // Two unasked is the most in a row, and the pack counted as the third.
  it('are the one arrival: the pack follows its coins though something else came up just before them', () => {
    const { result, rerender } = renderHook((props: Props) => useUnprompted(props), { initialProps: day() })
    act(() => cardCame())
    pass(700)
    expect(result.current.coinsOpen).toBe(true)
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
    expect(result.current.coinsOpen).toBe(true)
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
    expect(result.current.coinsOpen).toBe(true)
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

describe('what Nib asks once', () => {
  it('offers the year’s card, after the day’s coins and pack, and remembers the year it did', async () => {
    localStorage.clear()
    asked.due = 'card'
    const { result } = renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false }) })
    await act(async () => void vi.advanceTimersByTime(5 * 700))
    expect(result.current.asking).toBe('card')
    expect(localStorage.getItem('nib-goal-card')).toBe(JSON.stringify(String(new Date().getFullYear())))
  })
})

// Apple's own prompt (NibStore review), on the day of a good moment (lib/review), last of all and at a pause.
describe('asking for a review', () => {
  const asks = (more: Partial<Props> = {}) => renderHook((props: Props) => useUnprompted(props), { initialProps: day({ coinsDue: false, packWaiting: false, ...more }) })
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
