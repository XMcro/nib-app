// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DailyCoins } from './DailyCoins'

beforeEach(() => localStorage.clear())

describe('today’s coins card', () => {
  // Plus is never offered in someone's first days with Nib (lib/upsell); the card offered it on day one (the audit of 2026-11-29).
  it('says nothing of Plus in the first days, and after them says what it gives', () => {
    const card = <DailyCoins login={{ step: 1, coins: 10 }} points={0} subscribed={false} onCollect={() => 10} onClose={() => {}} />
    const { unmount } = render(card)
    expect(screen.queryByText('Two and a half times as many with Nib Plus.')).toBeNull()
    unmount()
    localStorage.setItem('nib-upsell', JSON.stringify({ first: Date.now() - 4 * 86_400_000, times: 0 }))
    render(card)
    expect(screen.getByText('Two and a half times as many with Nib Plus.')).toBeTruthy()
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
})
