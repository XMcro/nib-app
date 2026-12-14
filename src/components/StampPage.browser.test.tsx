import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from 'vitest/browser'
import '../index.css'
import { BOOK } from '../lib/stampbook'
import { StampPage } from './StampPage'

afterEach(cleanup)

// The audit of 12 December: Sell all asked before a legendary or mythic went, and one sold from its page didn't.
describe('A repeat sold from its own page', () => {
  const shown = (rarity: 'legendary' | 'common') => {
    const entry = BOOK.find((one) => one.rarity === rarity)!
    const sell = vi.fn()
    render(<StampPage chosen={{ entry }} days={['2026-11-24', '2026-11-25']} today="2026-11-25" copies={2} onSell={sell} onBack={vi.fn()} />)
    return { entry, sell, button: screen.getByRole('button', { name: /^Sell one for / }) }
  }

  it('asks first when it’s legendary, and sells it only once asked', async () => {
    const { entry, sell, button } = shown('legendary')
    await userEvent.click(button)
    expect(sell).not.toHaveBeenCalled()
    expect(screen.getByText(`Sell one ${entry.name}, a legendary stamp, for 100 coins? You keep one.`)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(sell).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /^Sell one for / }))
    await userEvent.click(screen.getByRole('button', { name: 'Sell' }))
    expect(sell).toHaveBeenCalledTimes(1)
  })

  it('sells a common one at once, as before', async () => {
    const { sell, button } = shown('common')
    await userEvent.click(button)
    expect(sell).toHaveBeenCalledTimes(1)
  })
})
