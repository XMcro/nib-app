// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'

/**
 * With stamps off, the day's pack and coins are kept all the same, quietly (lib/keptOff): nothing comes up, and once
 * stamps are on again a card says what was kept, once, after Settings has closed.
 */

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true }))

const { useRewardSheets } = await import('./useRewardSheets')
const { forgetKeptOff, keepOff, useKeptOff } = await import('../lib/keptOff')

type Args = Parameters<typeof useRewardSheets>[0]
const firsts = { begun: true, earned: false, celebrating: false, finished: null, showing: false } as unknown as Args['firsts']
const pack = {
  day: '2026-12-13',
  dayStamp: null,
  caughtUp: { day: '2026-12-12', rarity: 'common' },
  stamps: [{ rarity: 'common' }, { rarity: 'common' }, { rarity: 'legendary' }],
  prompt: '',
}

let openPack: ReturnType<typeof vi.fn<(quietly?: boolean) => typeof pack | null>>
let collect: ReturnType<typeof vi.fn<() => number | null>>
let setOn: (on: boolean) => void = () => {}
let setSettings: (open: boolean) => void = () => {}

function Kept() {
  const kept = useKeptOff()
  return <output data-testid="kept">{JSON.stringify(kept)}</output>
}

function App({ settled = true }: { settled?: boolean }) {
  const [on, on_] = useState(false)
  const [settingsOpen, settings_] = useState(false)
  const [waiting, setWaiting] = useState(true)
  const [login, setLogin] = useState<{ step: number; coins: number } | null>({ step: 3, coins: 40 })
  setOn = on_
  setSettings = settings_
  const rewards = {
    stamps: [],
    today: '2026-12-13',
    waiting,
    openPack: (quietly?: boolean) => {
      setWaiting(false)
      return openPack(quietly)
    },
    christmas: false,
    market: {
      points: 0,
      received: [],
      trades: [],
      login,
      collect: () => {
        setLogin(null)
        return collect()
      },
    },
  } as unknown as Args['rewards']
  const unprompted = { settled, coinsOpen: false, packOpen: false, offeringDaily: false, coinsWaiting: false } as unknown as Args['unprompted']
  const shown = useRewardSheets({ on, rewards, firsts, unprompted, everything: [], subscribed: false, stampsOnto: null, theme: 'paper' as Args['theme'], changeTheme: () => {}, writeFrom: () => {}, settingsOpen })
  return (
    <>
      {shown.sheets}
      {shown.buttons}
      <Kept />
    </>
  )
}

beforeEach(() => {
  localStorage.clear()
  forgetKeptOff()
  openPack = vi.fn((_quietly?: boolean) => pack as typeof pack | null)
  collect = vi.fn((): number | null => 40)
})
afterEach(cleanup)

const kept = () => JSON.parse(screen.getByTestId('kept').textContent!)

describe('stamps off', () => {
  it('keeps the day’s pack and coins quietly, and counts them, with nothing on screen', () => {
    render(<App />)
    expect(openPack).toHaveBeenCalledTimes(1)
    expect(openPack).toHaveBeenCalledWith(true)
    expect(collect).toHaveBeenCalledTimes(1)
    // Three from the pack and the December door it caught up, one of them legendary.
    expect(kept()).toEqual({ stamps: 4, rare: 1, coins: 40 })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByLabelText('Today’s pack')).toBeNull()
  })

  it('waits for the App Store and sync to have answered', () => {
    render(<App settled={false} />)
    expect(openPack).not.toHaveBeenCalled()
    expect(collect).not.toHaveBeenCalled()
  })

  it('counts nothing for a pack opened already elsewhere', () => {
    openPack = vi.fn((_quietly?: boolean) => null as typeof pack | null)
    collect = vi.fn((): number | null => null)
    render(<App />)
    expect(kept()).toEqual({ stamps: 0, rare: 0, coins: 0 })
  })

  it('turned on, says once what was kept, after Settings closes, and the count starts again', () => {
    keepOff({ stamps: 8, rare: 2, coins: 300 })
    render(<App />)
    act(() => {
      setSettings(true)
      setOn(true)
    })
    expect(screen.queryByRole('dialog', { name: 'Kept while Stamps was off' })).toBeNull()
    act(() => setSettings(false))
    const card = screen.getByRole('dialog', { name: 'Kept while Stamps was off' })
    expect(card.textContent).toContain('Nib went on collecting for you: 12 stamps, 3 of them rare or better, and 340 coins.')
    expect(kept()).toEqual({ stamps: 0, rare: 0, coins: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Kept while Stamps was off' })).toBeNull()
  })
})
