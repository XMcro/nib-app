// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'

/**
 * The day's coins and its pack, as they come up unasked (lib/useUnprompted) and as they're shown (useRewardSheets),
 * in the app, the rest stood in for: what closing the coins card does to the pack after it, and the two with
 * Settings' switch off.
 */

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true }))
vi.mock('../lib/cloud', () => ({ keepInCloud: (looked: () => void) => (looked(), () => {}) }))
vi.mock('../lib/feedback', () => ({ askDue: async () => null, rememberOffered: async () => {} }))

const { useUnprompted } = await import('../lib/useUnprompted')
const { useRewardSheets } = await import('./useRewardSheets')
const { loadAll } = await import('./later')
const { setDailyCards } = await import('../lib/dailyCards')
// The pack's code, there at once, as it is once it's been opened.
await loadAll()

type Args = Parameters<typeof useRewardSheets>[0]
const firsts = { begun: true, earned: false, celebrating: false, finished: null, showing: false } as unknown as Args['firsts']
const synced = { known: true, code: null, status: { state: 'inactive' } } as unknown as Parameters<typeof useUnprompted>[0]['sync']
const collect = vi.fn(() => 10)
const openPack = vi.fn(() => null)

function Today() {
  const [login, setLogin] = useState<{ step: number; coins: number } | null>({ step: 1, coins: 10 })
  const rewards = {
    stamps: [],
    today: '2026-12-12',
    waiting: true,
    openPack,
    christmas: false,
    market: {
      points: 0,
      login,
      collect: () => {
        setLogin(null)
        return collect()
      },
    },
  } as unknown as Args['rewards']
  const unprompted = useUnprompted({ listed: [], writing: true, sync: synced, plusKnown: true, coinsDue: login !== null, packWaiting: true, today: '2026-12-12', firsts, held: false, sealed: false })
  const shown = useRewardSheets({ on: true, rewards, firsts, unprompted, everything: [], subscribed: false, stampsOnto: null, theme: 'paper' as Args['theme'], changeTheme: () => {}, writeFrom: () => {}, settingsOpen: false })
  return (
    <>
      {shown.sheets}
      {shown.buttons}
    </>
  )
}

const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const sheet = (name: string) => screen.queryByRole('dialog', { name })
const waiting = (name: string) => screen.queryByRole('button', { name })
/** The card come up of its own accord, a moment after Nib opens. */
function coinsUp() {
  render(<Today />)
  pass(700)
  return within(sheet('Today’s coins')!)
}
const outside = () => fireEvent.mouseDown(sheet('Today’s coins')!.parentElement!)

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('nib-daily-asked', 'true') // the daily reminder, already offered
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  collect.mockClear()
  openPack.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// The audit of 12 December (U21): after Collect, a tap outside the card closed it, the pack came 0.8 s later, and the
// next tap closed that: it looked like a Settings gear that didn't answer.
describe('the coins card closed', () => {
  it('by a tap outside it after Collect: the pack doesn’t come, and waits beside the way back as Later leaves it', () => {
    const card = coinsUp()
    fireEvent.click(card.getByRole('button', { name: 'Collect 10 coins' }))
    outside()
    expect(sheet('Today’s coins')).toBeNull()
    pass(2000)
    expect(sheet('Today’s pack')).toBeNull()
    expect(waiting('Today’s pack')).toBeTruthy()
    expect(collect).toHaveBeenCalledTimes(1)
  })

  it('with Escape after Collect: the same', () => {
    const card = coinsUp()
    fireEvent.click(card.getByRole('button', { name: 'Collect 10 coins' }))
    fireEvent.keyDown(sheet('Today’s coins')!, { key: 'Escape' })
    pass(2000)
    expect(sheet('Today’s pack')).toBeNull()
    expect(waiting('Today’s pack')).toBeTruthy()
  })

  it('with Done: the pack comes, as before', () => {
    const card = coinsUp()
    fireEvent.click(card.getByRole('button', { name: 'Collect 10 coins' }))
    fireEvent.click(card.getByRole('button', { name: 'Done' }))
    pass(700)
    expect(sheet('Today’s pack')).toBeTruthy()
  })

  it('by a tap outside it before Collect: the coins collected, and the pack comes, as before', () => {
    coinsUp()
    outside()
    expect(collect).toHaveBeenCalledTimes(1)
    pass(700)
    expect(sheet('Today’s pack')).toBeTruthy()
  })
})

// The audit of 12 December (U13): Settings → Goals, off.
describe('with the day’s coins and pack turned off', () => {
  beforeEach(() => setDailyCards(false))
  afterEach(() => setDailyCards(true))

  it('neither comes up; both wait beside the way back to the library, and open from there to collect and to open', () => {
    render(<Today />)
    pass(3000)
    expect(sheet('Today’s coins')).toBeNull()
    expect(sheet('Today’s pack')).toBeNull()
    fireEvent.click(waiting('Today’s coins')!)
    const card = within(sheet('Today’s coins')!)
    fireEvent.click(card.getByRole('button', { name: 'Collect 10 coins' }))
    expect(collect).toHaveBeenCalledTimes(1)
    expect(card.getByText('+10')).toBeTruthy()
    fireEvent.click(card.getByRole('button', { name: 'Done' }))
    expect(waiting('Today’s coins')).toBeNull()
    // Done brings no pack of itself, with them off: it waits to be opened.
    pass(2000)
    expect(sheet('Today’s pack')).toBeNull()
    fireEvent.click(waiting('Today’s pack')!)
    fireEvent.click(within(sheet('Today’s pack')!).getByRole('button', { name: 'Open the pack' }))
    expect(openPack).toHaveBeenCalledTimes(1)
  })
})
