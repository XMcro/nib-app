// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DailyCoins } from './DailyCoins'

beforeEach(() => localStorage.clear())

describe('today’s coins card', () => {
  // Plus is never offered in someone's first days with Nib (lib/upsell); the card offered it on day one (the audit of 2026-11-29).
  it('says nothing of Plus in the first days, and after them says what it gives', () => {
    const card = <DailyCoins login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={() => 10} onClose={() => {}} />
    const { unmount } = render(card)
    expect(screen.queryByText('Two and a half times as many with a Nib Plus subscription.')).toBeNull()
    unmount()
    localStorage.setItem('nib-upsell', JSON.stringify({ first: Date.now() - 4 * 86_400_000, times: 0 }))
    render(card)
    // The subscription's, as lib/market loginCoins gives them: days of Plus from coins don't (the audit of 12 December).
    expect(screen.getByText('Two and a half times as many with a Nib Plus subscription.')).toBeTruthy()
  })

  // It said the coins it came up with, and kept those worked out afresh: another device's yesterday, come meanwhile, made them more.
  it('says the coins kept once collected', async () => {
    render(<DailyCoins login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={() => 20} onClose={() => {}} />)
    expect(screen.getByText('+10')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Collect 10 coins' }))
    expect(screen.getByText('+20')).toBeTruthy()
  })

  // Its title is a heading, as a sheet's is, to find it by (the audit of 2026-11-29).
  it('is headed by the day it is', () => {
    render(<DailyCoins login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={() => 20} onClose={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Day 1 of 7' })).toBeTruthy()
  })

  // The audit of 12 December: collected on another device first, it flung its fountain and said +10 all the same.
  it('says the coins were collected already when there were none to give, with no fountain', async () => {
    const { container } = render(<DailyCoins login={{ step: 1, coins: 10 }} points={30} subscribed={false} onCollect={() => null} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Collect 10 coins' }))
    expect(screen.getByText('Today’s coins were collected already.')).toBeTruthy()
    expect(screen.queryByText('+10')).toBeNull()
    expect(container.ownerDocument.querySelector('.nib-coin-fly')).toBeNull()
    expect(container.ownerDocument.querySelector('.nib-coins-pop[data-collected]')).toBeNull()
  })

  // The audit of 12 December (U21): a tap outside it, once collected, closed it and the pack came 0.8 s later.
  describe('closed', () => {
    const card = (onCollect = vi.fn(() => 10)) => {
      const onClose = vi.fn()
      render(<DailyCoins login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={onCollect} onClose={onClose} />)
      return onClose
    }
    const outside = () => fireEvent.mouseDown(screen.getByRole('dialog').parentElement!)

    it('by a tap outside it once collected, or Escape, puts the pack off too', async () => {
      const onClose = card()
      await userEvent.click(screen.getByRole('button', { name: 'Collect 10 coins' }))
      outside()
      expect(onClose).toHaveBeenLastCalledWith(true)
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
      expect(onClose).toHaveBeenLastCalledWith(true)
    })

    it('by Done, leaves the pack to come', async () => {
      const onClose = card()
      await userEvent.click(screen.getByRole('button', { name: 'Collect 10 coins' }))
      await userEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenLastCalledWith()
    })

    // As it always has: a tap outside before Collect collects them, and the pack comes after.
    it('by a tap outside it before Collect, collects them first and leaves the pack to come', () => {
      const onCollect = vi.fn(() => 10)
      const onClose = card(onCollect)
      outside()
      expect(onCollect).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(onClose).not.toHaveBeenLastCalledWith(true)
    })
  })
})
