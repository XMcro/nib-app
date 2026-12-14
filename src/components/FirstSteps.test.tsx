// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FirstSteps, FirstStepsDone } from './FirstSteps'

afterEach(cleanup)

/** First steps are about writing, and stay with stamps off (lib/features): only the stamp at their end isn't spoken of. */
describe('first steps, with stamps on and off', () => {
  it('on, promise a stamp for all four, and show it at the end', () => {
    render(<FirstSteps done={['write']} fresh={null} stamp onPutAway={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'First steps, 1 of 4 done' }))
    expect(screen.getByText('1 of 4 done. All four, and there’s a stamp for it.')).toBeTruthy()
    cleanup()
    render(<FirstStepsDone day="2026-12-12" stamp onClose={vi.fn()} />)
    expect(screen.getByText('You’ve found your way round Nib. This stamp is yours, with the keepsakes in the Stampbook.')).toBeTruthy()
    expect(document.querySelector('.nib-stamp')).not.toBeNull()
  })

  it('off, count the steps and say they’re done, with no word or picture of a stamp', () => {
    render(<FirstSteps done={['write']} fresh={null} stamp={false} onPutAway={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'First steps, 1 of 4 done' }))
    expect(screen.getByText('1 of 4 done.')).toBeTruthy()
    cleanup()
    render(<FirstStepsDone day="2026-12-12" stamp={false} onClose={vi.fn()} />)
    expect(screen.getByText('You’ve found your way round Nib.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/stamp/i)
    expect(document.querySelector('.nib-stamp')).toBeNull()
  })
})
