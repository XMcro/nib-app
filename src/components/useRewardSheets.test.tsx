// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { useRewardSheets } from './useRewardSheets'

// The pack's code couldn't be had: offline, or an update meanwhile took away the file it was in.
vi.mock('./Pack', () => {
  throw new Error('Load failed')
})

type Args = Parameters<typeof useRewardSheets>[0]

function Sheets(args: Args) {
  return useRewardSheets(args).sheets
}

// The audit of 12 December: the pack, offered as Nib opened, its code not had, left nothing on screen, and the pack
// still open as far as Nib knew, so nothing else that comes up unasked could come for the rest of the launch.
describe('the pack offered, its code not had', () => {
  it('is put off, for what comes after it to come', async () => {
    const closePack = vi.fn()
    const unprompted = { coinsOpen: false, closeCoins: vi.fn(), packOpen: 'offered', openPack: vi.fn(), closePack, offeringDaily: false, setOfferingDaily: vi.fn(), offerDaily: vi.fn() }
    const rewards = { stamps: [], today: '2026-12-12', waiting: true, openPack: vi.fn(), christmas: false, market: { points: 0, received: [], trades: [], login: null, collect: vi.fn() } }
    render(
      <Sheets
        on
        rewards={rewards as unknown as Args['rewards']}
        firsts={{ finished: null, celebrating: false } as unknown as Args['firsts']}
        unprompted={unprompted as unknown as Args['unprompted']}
        everything={[]}
        subscribed={false}
        stampsOnto={null}
        theme={'paper' as Args['theme']}
        changeTheme={vi.fn()}
        writeFrom={vi.fn()}
        settingsOpen={false}
      />,
    )
    await waitFor(() => expect(closePack).toHaveBeenCalledTimes(1))
  })
})
